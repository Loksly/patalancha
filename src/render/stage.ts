import { type Camera,
  Object3D, NeutralToneMapping, AmbientLight, BackSide, BoxGeometry, Color, DirectionalLight, Fog, HalfFloatType, HemisphereLight, InstancedBufferGeometry, InstancedMesh, Mesh, MeshBasicMaterial, type Light, type Material,
  PCFShadowMap, PMREMGenerator, PerspectiveCamera, PlaneGeometry, RGBFormat, SRGBColorSpace, Scene, ShaderMaterial, SphereGeometry, Texture, UnsignedInt101111Type, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Channel, channelShapes, LaneHalos, laneFront } from './channel';
import type { Piece } from './game/track';
import { GpuTimer } from './timer';
import { bakeCells, waterFocus, waterMaterial, WaterField, type WaterLook } from './water';

export type Quality = 'low' | 'medium' | 'high';
export interface WorldLook { sky: [number, number]; fog: number; sun: number; sunPower: number; ambient: [number, number, number]; channel: WaterLook; sea: WaterLook; rim: [number, number]; /** Lane floats instead of inflatable edges. */ lanes?: boolean; /** A copper pipe instead. */ copper?: boolean; /** A table lies below instead of the open water. */ table?: boolean; }
export const BATHROOM: WorldLook = {
  sky: [0x2f8fe0, 0xbdf1ff], fog: 0x9fe3fb, sun: 0xfff0d2, sunPower: 2.5, ambient: [0xd8f1ff, 0x4a7fd0, 0.85],
  channel: { shallow: 0x2fd0ea, deep: 0x0784d6, glow: 0x9ff4ff, flow: 2.2, scale: 1, halfWidth: 4.7 },
  sea: { shallow: 0x1268c4, deep: 0x083f97, glow: 0x4fb4f5, flow: 0.35, scale: 0.34, halfWidth: 0 },
  rim: [0xffffff, 0xff5d7e],
};

/** Copper evening over soapy mint-green washing-up water, with a lemon and white rim. */
export const KITCHEN: WorldLook = {
  sky: [0xb8502f, 0xffd7a0], fog: 0xd98a55, sun: 0xffdcae, sunPower: 2.5, ambient: [0xfff0de, 0x7c4030, 0.8],
  channel: { shallow: 0x86efc6, deep: 0x17a583, glow: 0xdcfff0, flow: 2.2, scale: 1, halfWidth: 4.7 },
  sea: BATHROOM.sea,
  rim: [0xffffff, 0xffe60a], table: true,
};

/** A little photo studio of soft boxes, so rubber and water have something pretty to reflect. */
export function studio(gl: WebGLRenderer, w: WorldLook) {
  const s = new Scene();
  const dome = new Mesh(new SphereGeometry(20, 24, 16), new ShaderMaterial({ side: BackSide, uniforms: { a: { value: new Color(w.sky[1]) }, b: { value: new Color(w.sky[0]) } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 a, b; varying vec3 p; void main(){ float h = normalize(p).y; gl_FragColor = vec4(mix(mix(b * .35, a * .8, smoothstep(-.5, .1, h)), b * .9 + .1, smoothstep(.1, .9, h)), 1.); }' }));
  s.add(dome);
  for (const [x, y, z, sx, sy, p] of [[-7, 9, -5, 5, 3, 13], [8, 7, 2, 2.5, 6, 8], [0, 12, 6, 8, 2, 7], [-9, 3, 7, 1.5, 5, 5]] as const) {
    const m = new Mesh(new BoxGeometry(sx, sy, 0.2), new MeshBasicMaterial({ color: new Color(p, p * 0.97, p * 0.92) })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  }
  const pm = new PMREMGenerator(gl), t = pm.fromScene(s, 0.02).texture; pm.dispose(); return t;
}

const nextFrame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));
/** Puts one in a crowd or a pool of particles with nobody in it, so that it is really drawn; `undo` takes it out again. */
function fill(o: Mesh, undo: (() => void)[]): void {
  if (o instanceof InstancedMesh && o.count === 0) { o.count = 1; undo.push(() => { o.count = 0; }); }
  const g = o.geometry as InstancedBufferGeometry;
  if (g.instanceCount === 0) { g.instanceCount = 1; undo.push(() => { g.instanceCount = 0; }); }
}

/** A mesh and a material it wears, now or later. */
export interface Dressed { mesh: Mesh; material: Material }
/** The layer of what is drawn alone. */
const SOLO = 31;

/** Stretches of channel drawn at once: the trunk, up to three branches, their landings and what follows. */
const CHANNELS = 7;
/** The shadow map: its camera takes in 28 units across by 52 along, so it is twice as long as it is wide. */
const shadowSize = (q: Quality): [number, number] => (q === 'high' ? [1024, 2048] : [512, 1024]);
/** Where the flock is in the air, the lip behind it, and how far (0..1) the camera has gone over to the side. */
export interface LeapShot { x: number; y: number; z: number; lipY: number; lipZ: number; side: number; angle: number; amount: number; tall: number }
const ENDLESS: Piece = { x: 0, y: 0, from: -40, to: 1e7, bend: 0, s0: 0, s1: 1e7, sibling: 0 };

export class Stage {
  readonly gl: WebGLRenderer; readonly scene = new Scene(); readonly camera = new PerspectiveCamera(46, 1, 0.5, 220); readonly field = new WaterField();
  private readonly channels: Channel[];
  private pieces: readonly Piece[] = [ENDLESS];
  /** Only made for a world with lane floats. */
  private halos?: LaneHalos;
  private readonly sea: Mesh;
  /** Where the water field is centred. */
  private centre = 0;
  private readonly fill: HemisphereLight;
  private readonly environments = new Map<WorldLook, Texture>();
  readonly sun: DirectionalLight; readonly timer: GpuTimer; private composer?: EffectComposer; private readonly look = new Vector3(); private readonly swing = new Vector3();
  constructor(canvas: HTMLCanvasElement, world: WorldLook, private quality: Quality = 'high') {
    this.gl = new WebGLRenderer({ canvas, antialias: quality !== 'high', powerPreference: 'high-performance' });
    this.timer = new GpuTimer(this.gl.getContext() as WebGL2RenderingContext);
    this.gl.debug.checkShaderErrors = !!import.meta.env?.DEV;
    this.gl.toneMapping = NeutralToneMapping; this.gl.toneMappingExposure = 1.0; this.gl.outputColorSpace = SRGBColorSpace;
    this.gl.shadowMap.enabled = quality !== 'low'; this.gl.shadowMap.type = PCFShadowMap;
    this.scene.fog = new Fog(world.fog, 52, 125); this.scene.background = new Color(world.fog);
    this.environments.set(world, studio(this.gl, world)); this.scene.environment = this.environments.get(world)!; this.scene.environmentIntensity = 0.42;
    this.sun = new DirectionalLight(world.sun, world.sunPower); this.sun.castShadow = true; this.sun.shadow.mapSize.set(...shadowSize(quality));
    Object.assign(this.sun.shadow.camera, { left: -14, right: 14, top: 26, bottom: -26, near: 1, far: 80 }); this.sun.shadow.normalBias = 0.05; this.sun.shadow.radius = 3;
    this.fill = new HemisphereLight(...world.ambient);
    this.scene.add(this.sun, this.sun.target, this.fill, new AmbientLight(0xffffff, 0.12));
    const cells = bakeCells(), shapes = channelShapes(world.channel.halfWidth);
    this.channels = Array.from({ length: CHANNELS }, () => new Channel({ water: world.channel, rim: world.rim, lanes: world.lanes, copper: world.copper }, shapes, cells, this.field));
    this.sea = new Mesh(new PlaneGeometry(520, 420).rotateX(-Math.PI / 2), waterMaterial(cells, world.sea)); this.sea.position.set(0, -9, -80); this.sea.receiveShadow = true;
    this.scene.add(this.sea, ...this.channels.map((c) => c.group));
  }
  /** Makes what a world is lit with and only it has, ahead of its first level. */
  readyWorld(w: WorldLook): void {
    if (!this.environments.has(w)) this.environments.set(w, studio(this.gl, w));
    if (!w.lanes || this.halos) return;
    this.halos = new LaneHalos(w.channel.halfWidth, w.rim, CHANNELS);
    this.halos.mesh.visible = false;
    this.scene.add(this.halos.mesh);
  }
  /** Repaint everything for another world. No shader changes, so nothing is compiled again. */
  setWorld(w: WorldLook): void {
    this.readyWorld(w);
    this.scene.environment = this.environments.get(w)!;
    (this.scene.fog as Fog).color.set(w.fog);
    (this.scene.background as Color).set(w.fog);
    this.sun.color.set(w.sun);
    this.sun.intensity = w.sunPower;
    this.fill.color.set(w.ambient[0]);
    this.fill.groundColor.set(w.ambient[1]);
    this.fill.intensity = w.ambient[2];
    for (const c of this.channels) c.repaint({ water: w.channel, rim: w.rim, lanes: w.lanes, copper: w.copper });
    this.sea.visible = !w.table;
    if (this.halos) this.halos.mesh.visible = !!w.lanes;
  }

  /** The stretches of channel of this level, as things stand. */
  setPieces(pieces: readonly Piece[]): void { this.pieces = pieces; this.place(0); }
  private place(s: number): void {
    let n = 0;
    for (const p of this.pieces) {
      if (n >= CHANNELS || p.to < s - 30 || p.from > s + 90) continue;
      const c = this.channels[n++]!;
      c.set(p, s);
      c.group.position.z = -s;
      c.group.visible = true;
    }
    for (; n < CHANNELS; n++) this.channels[n]!.group.visible = false;
    if (this.halos?.mesh.visible) this.halos.set(this.channels);
  }
  get level(): Quality { return this.quality; }
  setQuality(q: Quality): void {
    // Other shaders for everything.
    if (q !== this.quality) this.drawn = new WeakMap();
    this.quality = q;
    this.sun.castShadow = q !== 'low';
    const [wide, long] = shadowSize(q);
    if (this.sun.shadow.mapSize.x !== wide) { this.sun.shadow.mapSize.set(wide, long); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
  }
  resize(w: number, h: number, dpr: number): void {
    this.gl.setPixelRatio(dpr); this.gl.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.composer?.dispose(); this.composer = undefined;
    if (this.quality !== 'high') return;
    // Neither the picture nor its halo needs alpha: where the chip can draw into it, a format half the size.
    const small = this.gl.extensions.has('EXT_color_buffer_float'), pixel = small ? { format: RGBFormat, type: UnsignedInt101111Type } : { type: HalfFloatType };
    this.composer = new EffectComposer(this.gl, new WebGLRenderTarget(w * dpr, h * dpr, { ...pixel, samples: 2 }));
    const bloom = new UnrealBloomPass(new Vector2(w * dpr, h * dpr), 0.175, 0.15, 1.4);
    this.composer.addPass(new RenderPass(this.scene, this.camera)); this.composer.addPass(bloom); this.composer.addPass(new OutputPass());
    // Adding a pass gives it the full size. The halo starts at a quarter of it (the pass halves what it is told), with a tighter radius to match.
    bloom.setSize(w * dpr / 2, h * dpr / 2);
    for (const target of [bloom.renderTargetBright, ...bloom.renderTargetsHorizontal, ...bloom.renderTargetsVertical]) Object.assign(target.texture, pixel);
  }
  /**
   * Frames the lane whatever the screen shape: portrait looks down on it, landscape sits lower and wider.
   * (x, y) is where the lane is at this `z`. During a `leap` the camera swings out to the side and drops
   * with the flock, far enough round to see the water it came over and near enough to behind that
   * steering right still goes right.
   */
  frame(x: number, y: number, z: number, sway: number, trauma: number, time: number, zoom = 1, leap: LeapShot | null = null, seaY = -9, facing = 0, lift = 0): void {
    const portrait = this.camera.aspect < 0.9, k = trauma * trauma, n = (s: number) => Math.sin(time * 41 + s) * Math.sin(time * 27 + s * 2.3);
    this.camera.fov = portrait ? 52 : 40; this.camera.updateProjectionMatrix();
    // Facing a boss the camera comes down, to meet it more nearly eye to eye.
    const up = (portrait ? 19.5 : 12.5) - facing * (portrait ? 6 : 3), back = (portrait ? 13.5 : 14) + facing * (portrait ? 1.5 : 0);
    this.camera.position.set(x + sway * 0.35, y + up, z + back);
    this.look.set(x + sway * 0.2, y + facing * (portrait ? 1.5 : 2.7), z - (portrait ? 7 : 8.5));
    this.camera.position.sub(this.look).multiplyScalar(zoom).add(this.look);
    this.camera.position.y += lift;
    if (leap) {
      const far = (portrait ? 27 : 20) + leap.tall * 4, angle = leap.angle * leap.side;
      this.swing.set(leap.x + Math.sin(angle) * far, leap.y + (portrait ? 10 : 7), leap.z + Math.cos(angle) * far);
      this.camera.position.lerp(this.swing, leap.amount);
      // Between the flock and the lip it left, so both are in the picture.
      this.swing.set(leap.x, leap.y + (leap.lipY - leap.y) * 0.4 - 0.5, leap.z + (leap.lipZ - leap.z) * 0.4);
      this.look.lerp(this.swing, leap.amount);
    }
    this.camera.position.x += n(1) * k * 1.1; this.camera.position.y += n(2) * k * 0.9; this.camera.position.z += n(3) * k * 0.7; this.look.x += n(4) * k * 0.5;
    this.camera.lookAt(this.look); this.camera.rotateZ(n(5) * k * 0.035);
    this.centre = x;
    laneFront.value = waterFocus.value = -z;
    this.place(-z);
    this.sea.position.set(x, seaY, z - 80);
    this.sun.position.set(x - 11, y + 26, z + 6); this.sun.target.position.set(x, y, z - 12);
  }
  render(z: number, dt: number): void { this.timer.begin(); this.update(z, dt); for (const c of this.channels) c.water.sync?.(); this.draw(dt); this.timer.end(); }
  /** Keeps the wakes going on frames that are not drawn. */
  update(z: number, dt: number): void { this.field.update(this.gl, z, dt, this.centre); }
  private draw(dt: number): void { if (this.composer) this.composer.render(dt); else this.gl.render(this.scene, this.camera); }
  /** Compile the scene's shaders without blocking, where the driver can do it in parallel. `also` are meshes in another material they will wear. */
  compile(also: readonly Dressed[] = []): Promise<unknown> {
    // The shader variant depends on what is drawn into.
    this.gl.setRenderTarget(this.composer?.readBuffer ?? null);
    const done = [this.gl.compileAsync(this.scene, this.camera)];
    for (const { mesh, material } of also) {
      const own = mesh.material;
      mesh.material = material;
      done.push(this.gl.compileAsync(mesh, this.camera, this.scene));
      mesh.material = own;
    }
    this.gl.setRenderTarget(null);
    return Promise.all(done);
  }
  /**
   * Compiles another scene and draws it once, a piece at a time: asked for all at once, the driver
   * holds everything else up for over a second. That is the price of going straight on when `urgent`. `redraw` paints over each draw before the browser
   * shows anything.
   */
  async warmScene(scene: Scene, camera: Camera, redraw: () => void, urgent: () => boolean, hold?: () => boolean): Promise<void> {
    const meshes: Mesh[] = [];
    scene.traverse((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh); });
    // Asked for one a frame and waited for together: the driver builds several side by side.
    const each = async (piece: (one: Mesh, alone: () => () => void) => void): Promise<void> => {
      for (const one of meshes) {
        // Nobody waiting: a piece a frame. Somebody is: all of it, one after another.
        while (!urgent()) {
          await nextFrame();
          if (!hold?.()) break;
        }
        // Only this one, hidden or not, and as if it had something to draw; the returned call undoes it.
        piece(one, () => {
          const undo: (() => void)[] = [];
          for (const mesh of meshes) if (mesh !== one && mesh.visible) { mesh.visible = false; undo.push(() => { mesh.visible = true; }); }
          for (let o: Object3D | null = one; o; o = o.parent) if (!o.visible) { const hidden = o; hidden.visible = true; undo.push(() => { hidden.visible = false; }); }
          if (one.frustumCulled) { one.frustumCulled = false; undo.push(() => { one.frustumCulled = true; }); }
          fill(one, undo);
          return () => { for (const u of undo) u(); };
        });
      }
    };
    const built: Promise<unknown>[] = [];
    await each((one, alone) => {
      // The shader variant depends on what is drawn into.
      this.gl.setRenderTarget(null);
      const restore = alone();
      built.push(this.gl.compileAsync(one, camera, scene));
      restore();
    });
    await Promise.all(built);
    // Waited for, its first picture draws them all at once soon enough.
    if (urgent()) return;
    await each((_, alone) => {
      const restore = alone();
      this.gl.render(scene, camera);
      restore();
      redraw();
    });
  }
  /** The stage's own picture again. */
  repaint(): void { this.draw(0); }
  private hurried = false;
  private shown: (() => void)[] = [];
  /**
   * The first pictures, a little at a time. Drawing everything at once compiles every shader the
   * precompiler cannot reach (shadows, water, bloom) in one long freeze on a phone; here each frame
   * pays for one thing only.
   */
  async reveal(): Promise<void> {
    const hidden: Mesh[] = [];
    this.scene.traverse((o) => { if ((o as Mesh).isMesh && o.visible) { o.visible = false; hidden.push(o as Mesh); } });
    this.shown = hidden.map((o) => () => { o.visible = true; });
    this.field.update(this.gl, 0, 1 / 60);
    await nextFrame();
    this.gl.render(this.scene, this.camera);
    await nextFrame();
    const passes = this.composer?.passes.slice(1) ?? [];
    for (const pass of passes) pass.enabled = false;
    // The scene pass alone, then each effect on top of it.
    for (let i = 0; i <= passes.length && !this.hurried; i++) {
      if (i) passes[i - 1]!.enabled = true;
      this.draw(0);
      await nextFrame();
    }
    for (const pass of passes) pass.enabled = true;
    while (this.shown.length && !this.hurried) {
      this.shown.shift()!();
      this.draw(0);
      await nextFrame();
    }
    this.hurry();
  }

  /** Play cannot wait: show everything now and let whatever is left be paid at once. */
  hurry(): void {
    this.hurried = true;
    for (const show of this.shown.splice(0)) show();
    for (const pass of this.composer?.passes ?? []) pass.enabled = true;
  }

  /** What each mesh has been drawn as so far: the shaders of that are built and its shape is on the GPU. */
  private drawn = new WeakMap<Mesh, Set<string>>();
  /** True only the first time it is asked about each. */
  private meet({ mesh, material }: Dressed): boolean {
    const looks = this.drawn.get(mesh) ?? new Set<string>(), look = `${mesh.geometry.id} ${material.id} ${material.version} ${mesh.castShadow} ${mesh.receiveShadow}`;
    if (looks.has(look)) return false;
    this.drawn.set(mesh, looks.add(look));
    return true;
  }
  private dressed(skip?: ReadonlySet<Object3D>): Dressed[] {
    const found: Dressed[] = [];
    const visit = (o: Object3D): void => {
      if (skip?.has(o)) return;
      if ((o as Mesh).isMesh) found.push({ mesh: o as Mesh, material: (o as Mesh).material as Material });
      o.children.forEach(visit);
    };
    visit(this.scene);
    return found;
  }
  /** Draws only these, hidden or empty as they may be, where nobody sees it. */
  private solo(these: readonly Dressed[]): void {
    const undo: (() => void)[] = [];
    for (const { mesh, material } of these) {
      const { mask } = mesh.layers, { material: own, frustumCulled } = mesh;
      mesh.layers.enable(SOLO);
      mesh.material = material;
      mesh.frustumCulled = false;
      undo.push(() => { mesh.layers.mask = mask; mesh.material = own; mesh.frustumCulled = frustumCulled; });
      for (let o: Object3D | null = mesh; o; o = o.parent) if (!o.visible) { const hidden = o; hidden.visible = true; undo.push(() => { hidden.visible = false; }); }
      fill(mesh, undo);
    }
    // The shaders depend on the lights, so those are always there.
    this.scene.traverse((o) => { if ((o as Light).isLight) o.layers.enable(SOLO); });
    this.camera.layers.set(SOLO);
    // And on what is drawn into. Straight to the screen, whoever asked draws over it.
    this.gl.setRenderTarget(this.composer?.readBuffer ?? null);
    this.gl.render(this.scene, this.camera);
    this.gl.setRenderTarget(null);
    this.camera.layers.set(0);
    for (const u of undo.reverse()) u();
  }

  /**
   * Has everything that was never drawn ready before it is needed, a little per frame and unseen, for a
   * screen already being watched. `also` as in `compile`. Waits while `busy`.
   */
  async warmGently(also: readonly Dressed[] = [], busy?: () => boolean): Promise<void> {
    let since = performance.now();
    for (const one of [...this.dressed(), ...also]) {
      if (busy?.()) {
        while (busy()) await nextFrame();
        since = performance.now();
      }
      if (!this.meet(one)) continue;
      this.solo([one]);
      if (!this.composer) this.draw(0);
      if (performance.now() - since < 4) continue;
      await nextFrame();
      since = performance.now();
    }
  }

  /** The same all at once, for a level about to start: only what is new in it is drawn. `skip` is what it does not have. */
  warm(skip?: ReadonlySet<Object3D>): void {
    const fresh = this.dressed(skip).filter((one) => this.meet(one));
    if (fresh.length) this.solo(fresh);
  }
}
