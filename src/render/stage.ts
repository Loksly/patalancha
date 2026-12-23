import {
  Object3D, NeutralToneMapping, AmbientLight, BackSide, BoxGeometry, Color, DirectionalLight, Fog, Group, HalfFloatType, HemisphereLight, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PCFShadowMap, PMREMGenerator, PerspectiveCamera, PlaneGeometry, SRGBColorSpace, Scene, ShaderMaterial, Shape, ExtrudeGeometry, SphereGeometry, Vector2, Vector3, WebGLRenderTarget, WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { GpuTimer } from './timer';
import { bakeCells, waterMaterial, WaterField, type WaterLook } from './water';

export type Quality = 'low' | 'medium' | 'high';
export interface WorldLook { sky: [number, number]; fog: number; sun: number; sunPower: number; ambient: [number, number, number]; channel: WaterLook; sea: WaterLook; rim: [number, number]; }
export const BATHROOM: WorldLook = {
  sky: [0x2f8fe0, 0xbdf1ff], fog: 0x9fe3fb, sun: 0xfff0d2, sunPower: 2.5, ambient: [0xd8f1ff, 0x4a7fd0, 0.85],
  channel: { shallow: 0x2fd0ea, deep: 0x0784d6, glow: 0x9ff4ff, flow: 2.2, scale: 1, halfWidth: 4.7 },
  sea: { shallow: 0x1268c4, deep: 0x083f97, glow: 0x4fb4f5, flow: 0.35, scale: 0.34, halfWidth: 0 },
  rim: [0xffffff, 0xff5d7e],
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
const shows = (o: Object3D): boolean => o.visible && (!o.parent || shows(o.parent));

export class Stage {
  readonly gl: WebGLRenderer; readonly scene = new Scene(); readonly camera = new PerspectiveCamera(46, 1, 0.5, 220); readonly field = new WaterField();
  /** World z where the channel stops. */
  readonly end = { value: -1e7 };
  readonly sun: DirectionalLight; readonly timer: GpuTimer; private composer?: EffectComposer; private readonly follow = new Group(); private readonly water; private readonly look = new Vector3();
  constructor(canvas: HTMLCanvasElement, world: WorldLook, private quality: Quality = 'high') {
    this.gl = new WebGLRenderer({ canvas, antialias: quality !== 'high', powerPreference: 'high-performance' });
    this.timer = new GpuTimer(this.gl.getContext() as WebGL2RenderingContext);
    this.gl.debug.checkShaderErrors = !!import.meta.env?.DEV;
    this.gl.toneMapping = NeutralToneMapping; this.gl.toneMappingExposure = 1.0; this.gl.outputColorSpace = SRGBColorSpace;
    this.gl.shadowMap.enabled = quality !== 'low'; this.gl.shadowMap.type = PCFShadowMap;
    this.scene.fog = new Fog(world.fog, 52, 125); this.scene.background = new Color(world.fog);
    this.scene.environment = studio(this.gl, world); this.scene.environmentIntensity = 0.42;
    this.sun = new DirectionalLight(world.sun, world.sunPower); this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(quality === 'high' ? 2048 : 1024);
    Object.assign(this.sun.shadow.camera, { left: -14, right: 14, top: 26, bottom: -26, near: 1, far: 80 }); this.sun.shadow.normalBias = 0.05; this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target, new HemisphereLight(...world.ambient), new AmbientLight(0xffffff, 0.12));
    const cells = bakeCells();
    this.water = waterMaterial(cells, world.channel, this.field, this.end);
    const surface = new Mesh(new PlaneGeometry(world.channel.halfWidth * 2 + 0.3, 150).rotateX(-Math.PI / 2), this.water); surface.receiveShadow = true; surface.position.z = -55;
    const sea = new Mesh(new PlaneGeometry(320, 260).rotateX(-Math.PI / 2), waterMaterial(cells, world.sea)); sea.position.set(0, -9, -80); sea.receiveShadow = true;
    this.follow.add(surface, sea, this.rim(world, 1), this.rim(world, -1)); this.scene.add(this.follow);
  }
  /** Inflatable candy-striped channel edge. Stripes are painted in world space, so it can follow the camera for ever. */
  private rim(world: WorldLook, side: number): Mesh {
    const h = world.channel.halfWidth, s = new Shape(); s.absarc(h + 0.52, 0.12, 0.62, 0, Math.PI * 2, false);
    const g = new ExtrudeGeometry(s, { depth: 150, steps: 1, bevelEnabled: false, curveSegments: 20 }); g.translate(0, 0, -130); if (side < 0) g.rotateZ(Math.PI).translate(0, 0.24, 0);
    const m = new MeshStandardMaterial({ roughness: 0.22 });
    m.onBeforeCompile = (p) => {
      p.uniforms.uEnd = this.end;
      p.uniforms.cA = { value: new Color(world.rim[0]) }; p.uniforms.cB = { value: new Color(world.rim[1]) };
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform vec3 cA, cB; uniform float uEnd;')
        .replace('#include <color_fragment>', `if (vW.z < uEnd) discard;
          float seg = vW.z / 3.2; float f = fract(seg), aa = fwidth(seg) * 1.5; float st = smoothstep(.5 - aa, .5 + aa, f) * (1. - smoothstep(1. - aa, 1., f));
          diffuseColor.rgb = mix(cA, cB, st); float seam = min(min(abs(f - .5), f), 1. - f); diffuseColor.rgb *= mix(.72, 1., smoothstep(0., .05, seam));`)
        .replace('#include <normal_fragment_maps>', 'float sg = fract(vW.z / 1.6) - .5; normal = normalize(normal + (viewMatrix * vec4(0., 0., sg * abs(sg) * 1.5, 0.)).xyz);');
    };
    const mesh = new Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; return mesh;
  }
  setQuality(q: Quality): void {
    this.quality = q;
    this.sun.castShadow = q !== 'low';
    const size = q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.setScalar(size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
  }
  resize(w: number, h: number, dpr: number): void {
    this.gl.setPixelRatio(dpr); this.gl.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.composer?.dispose(); this.composer = undefined;
    if (this.quality !== 'high') return;
    this.composer = new EffectComposer(this.gl, new WebGLRenderTarget(w * dpr, h * dpr, { type: HalfFloatType, samples: 2 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera)); this.composer.addPass(new UnrealBloomPass(new Vector2(w * dpr * 0.25, h * dpr * 0.25), 0.18, 0.45, 1.4)); this.composer.addPass(new OutputPass());
  }
  /** Frames the lane whatever the screen shape: portrait looks down on it, landscape sits lower and wider. */
  frame(z: number, sway: number, trauma: number, time: number, zoom = 1): void {
    const portrait = this.camera.aspect < 0.9, k = trauma * trauma, n = (s: number) => Math.sin(time * 41 + s) * Math.sin(time * 27 + s * 2.3);
    this.camera.fov = portrait ? 52 : 40; this.camera.updateProjectionMatrix();
    const up = portrait ? 19.5 : 12.5, back = portrait ? 13.5 : 14;
    this.camera.position.set(sway * 0.35 + n(1) * k * 1.1, up + n(2) * k * 0.9, z + back + n(3) * k * 0.7);
    this.look.set(sway * 0.2 + n(4) * k * 0.5, 0, z - (portrait ? 7 : 8.5));
    this.camera.position.sub(this.look).multiplyScalar(zoom).add(this.look);
    this.camera.lookAt(this.look); this.camera.rotateZ(n(5) * k * 0.035);
    this.follow.position.z = z; this.sun.position.set(-11, 26, z + 6); this.sun.target.position.set(0, 0, z - 12);
  }
  render(z: number, dt: number): void { this.timer.begin(); this.field.update(this.gl, z, dt); this.water.sync?.(); this.draw(dt); this.timer.end(); }
  private draw(dt: number): void { if (this.composer) this.composer.render(dt); else this.gl.render(this.scene, this.camera); }
  /** Compile the scene's shaders without blocking, where the driver can do it in parallel. */
  compile(): Promise<unknown> {
    // The shader variant depends on what is drawn into.
    this.gl.setRenderTarget(this.composer?.readBuffer ?? null);
    const done = this.gl.compileAsync(this.scene, this.camera);
    this.gl.setRenderTarget(null);
    return done;
  }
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

  /** `warm` for a screen already being watched: one hidden or empty object per frame, never seen. */
  async warmGently(): Promise<void> {
    const idle: Mesh[] = [];
    this.scene.traverse((o) => { if ((o as Mesh).isMesh && (!shows(o) || (o instanceof InstancedMesh && o.count === 0))) idle.push(o as Mesh); });
    for (const mesh of idle) {
      const undo: (() => void)[] = [];
      for (let o: Object3D | null = mesh; o; o = o.parent) if (!o.visible) { const hidden = o; hidden.visible = true; undo.push(() => { hidden.visible = false; }); }
      if (mesh.frustumCulled) { mesh.frustumCulled = false; undo.push(() => { mesh.frustumCulled = true; }); }
      if (mesh instanceof InstancedMesh && mesh.count === 0) { mesh.count = 1; undo.push(() => { mesh.count = 0; }); }
      this.draw(0);
      for (const u of undo) u();
      // Drawn over before the browser shows anything: the player never sees the odd one out.
      this.draw(0);
      await nextFrame();
    }
  }

  /** One throwaway frame with everything in it, so shaders, textures and buffers are ready before they are needed. */
  warm(): void {
    const undo: (() => void)[] = [];
    this.scene.traverse((o) => {
      if (!o.visible) { o.visible = true; undo.push(() => { o.visible = false; }); }
      if (o.frustumCulled) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); }
      // Untouched instances have no size, so one of each draws nothing but still uploads.
      if (o instanceof InstancedMesh && o.count === 0) { o.count = 1; undo.push(() => { o.count = 0; }); }
    });
    this.draw(0);
    for (const u of undo) u();
  }
}
