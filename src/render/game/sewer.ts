/**
 * La Alcantarilla: where everything that slips down a plughole ends up, and it turns out to be lovely.
 * Purple brick vaults over a lake of lime, copper pipes, lamps of mushrooms and the lost ducks waving
 * from their ledges. Nothing here is a real light, and nothing on it competes with the emerald channel.
 */
import {
  AdditiveBlending, BufferGeometry, CircleGeometry, Color, DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils,
} from 'three';
import type { Game } from '../../sim/state';
import type { Forge } from '../forge';
import type { Fx } from '../fx';
import { Herd, toyMaterial } from '../materials';
import { Pipes } from './pipes';
import { poolGroup, type BathDress } from '../pool';
import {
  arch, BOAT_LANTERN_X, caps, clamp as clampGeometry, eyes, froth, geyserRim, halo, jet, LANTERN_X, lanternGlass, ledge, paperBoat, pier, pipeElbow, spout as spoutGeometry, stems, tuft, valve,
} from '../sewerDecor';
import type { WorldLook } from '../stage';
import { bendAt, BRANCH, BRANCH3, unchosen } from './track';

export const SEWER: WorldLook = {
  sky: [0x140728, 0x4a2670], fog: 0x2a1446, sun: 0xfff0e4, sunPower: 2.4, ambient: [0xe8dcff, 0x3a2a66, 0.95],
  // Dark and clean: on lime the ducks would be lost.
  channel: { shallow: 0x0d8466, deep: 0x044336, glow: 0x9dffb8, flow: 2.2, scale: 1, halfWidth: 4.7, shine: 0.03, lines: 0.24, calm: 0.3 },
  // Never seen: the lake below is drawn here.
  sea: { shallow: 0x3c8c10, deep: 0x1c4c08, glow: 0xb8ff30, flow: 0.35, scale: 0.34, halfWidth: 0 },
  rim: [0xc87238, 0xb05e2a], copper: true, table: true,
};

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

const HASH_GLSL = 'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }';
const END_GLSL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

/** The lake: the one place for the loud lime, darker alongside the channel so its copper edge reads. */
function lake(time: { value: number }, centre: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    fog: true,
    uniforms: Object.assign(UniformsUtils.clone(UniformsLib.fog), {
      uTime: time, uCentre: centre, uDeep: { value: new Color(0x0c2410) }, uMid: { value: new Color(0x24580c) }, uLime: { value: new Color(0xa0f018) },
    }),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime, uCentre; uniform vec3 uDeep, uMid, uLime; varying vec3 vW;
      #include <fog_pars_fragment>
      ${HASH_GLSL}
      float noise(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
      void main(){
        vec2 q = vW.xz;
        float soft = noise(q * .16 + vec2(uTime * .12, sin(uTime * .2))) * .65 + noise(q * .41 - vec2(0., uTime * .18)) * .35;
        vec3 c = mix(uDeep, uMid, smoothstep(.3, .85, soft));
        // Pools that glow from underneath, each breathing in its own time.
        vec2 cell = floor(q / 9.), at = (cell + .3 + .4 * vec2(hash(cell), hash(cell + 7.))) * 9.;
        float pool = step(.45, hash(cell + 11.)) * smoothstep(3.4, 0., length(q - at) + (soft - .5) * 2.4);
        c += uLime * pool * pool * (.34 + .1 * sin(uTime * .9 + hash(cell + 3.) * 6.));
        // Bubbles that swell and go out.
        cell = floor(q / 2.5); at = (cell + .2 + .6 * vec2(hash(cell + 2.), hash(cell + 9.))) * 2.5;
        float beat = fract(uTime * (.15 + .2 * hash(cell + 3.)) + hash(cell + 5.));
        c += uLime * .5 * step(.82, hash(cell + 13.)) * smoothstep(.22 * beat + .05, .02, length(q - at)) * (1. - beat);
        c *= mix(.3, 1., smoothstep(5.5, 10.5, abs(q.x - uCentre)));
        gl_FragColor = vec4(c, 1.);
        ${END_GLSL}
        #include <fog_fragment>
      }`,
  });
}

/** The end of the vault, painted behind everything: brick and dark tunnels with lime falling out of them. */
function vault(time: { value: number }): Mesh {
  const m = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { uTime: time, uHaze: { value: new Color(SEWER.fog) }, uBrick: { value: new Color(0x471c60) }, uMortar: { value: new Color(0x16052a) }, uHole: { value: new Color(0x0c0418) }, uLime: { value: new Color(0x9cff20) }, uStone: { value: new Color(0x70428a) } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime; uniform vec3 uHaze, uBrick, uMortar, uHole, uLime, uStone; varying vec2 p;
      ${HASH_GLSL}
      void main(){
        vec2 cell = vec2(p.x / 3.2, p.y / 1.5); cell.x += step(1., mod(cell.y, 2.)) * .5;
        vec2 g = abs(fract(cell) - .5);
        vec3 c = uBrick * (.72 + .5 * hash(floor(cell)));
        c = mix(c, uMortar, max(smoothstep(.45, .49, g.x), smoothstep(.39, .47, g.y)));
        // Arches in a row, each a tunnel.
        float span = 17., k = floor(p.x / span + .5), x = p.x - k * span;
        float spring = 3.5 + 2.5 * hash(vec2(k, 1.));
        float d = p.y < spring ? abs(x) - 5.2 : length(vec2(x, p.y - spring)) - 5.2;
        c = mix(c, uStone * (.8 + .3 * step(.5, fract(atan(p.y - spring, x) * 3.5))), smoothstep(1.1, 1., d));
        c = mix(c, mix(uHole, uLime * .28, smoothstep(9., -2., p.y)), smoothstep(.1, -.1, d));
        // Some pour lime.
        float fall = step(.45, hash(vec2(k, 2.))) * smoothstep(1.9, 1.5, abs(x)) * step(p.y, spring + 3.);
        c = mix(c, uLime * (.6 + .2 * sin(x * 7.) + .2 * sin(p.y * 1.7 + uTime * 5. + floor(x * 3.) * 2.)), fall * .9);
        c += uLime * .22 * exp(-max(0., p.y) * .28);
        // Organ pipes of copper between two of the arches.
        float n = floor((p.x + 24.) / 1.35), top = 10. - abs(n - 4.) * .9;
        if (n >= 0. && n < 9. && p.y < top) {
          float u = fract((p.x + 24.) / 1.35);
          c = mix(vec3(.12, .03, .012), vec3(.62, .25, .08), sin(u * 3.14159)) * (1. + .6 * step(top - .45, p.y));
        }
        c = mix(c, uHaze, mix(.62, .22, smoothstep(0., 16., p.y)));
        gl_FragColor = vec4(c, 1.);
        ${END_GLSL}
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(520, 110).translate(0, 55, 0), m);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/** Lamps: lit from inside, brightest where they are seen through most. The instance's shade dims them. */
function lamp(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float core = pow(saturate(dot(normalize(normal), normalize(vViewPosition))), 2.);
        outgoingLight = diffuseColor.rgb * (.55 + 1.75 * core * core) + diffuseColor.r * vec3(.4, .26, .1) * core * core;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'lamp';
  return m;
}

/** The lights are out: brick and copper keep only part of the day, less the further from the channel. */
function dimmed(m: MeshStandardMaterial, centre: { value: number }, most = 0.66, least = 0.38): MeshStandardMaterial {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, gl) => {
    base.call(m, s, gl);
    s.uniforms.uCentre = centre;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAside; uniform float uCentre;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vAside = abs((modelMatrix * instanceMatrix * vec4(transformed, 1.)).x - uCentre);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAside;')
      .replace('#include <opaque_fragment>', `outgoingLight *= mix(${most.toFixed(2)}, ${least.toFixed(2)}, smoothstep(6., 15., vAside));
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${key.call(m)}-dim${most}`;
  return m;
}

/** The lime that pours out of a pipe: streaks that run down it. */
function running(time: { value: number }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vJet;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJet = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vJet; uniform float uTime;')
      .replace('#include <opaque_fragment>', `float run = sin((vJet.y - vJet.z) * 2.3 + uTime * 9. + sin(vJet.x * 6.) * 2.);
        if (run < -.82) discard;
        outgoingLight = diffuseColor.rgb * (.95 + .5 * run) + smoothstep(.6, 1., run) * .5;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'jet';
  return m;
}

/** Arches pass over the game: they melt away before they get between the camera and the flock. */
function fading(m: MeshStandardMaterial): MeshStandardMaterial {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.transparent = true;
  m.onBeforeCompile = (s, gl) => {
    base.call(m, s, gl);
    s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      gl_FragColor.a *= smoothstep(38., 46., length(vViewPosition));`);
  };
  m.customProgramCacheKey = () => `${key.call(m)}-vault`;
  return m;
}

/** The Grime on dark water: brighter than elsewhere and edged with lilac, or it would sink into it in the grey. */
function glowing(): MeshStandardMaterial {
  const m = toyMaterial(), base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, gl) => {
    base.call(m, s, gl);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight += vec3(.95, .5, 1.) * pow(1. - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.) * .45 + diffuseColor.rgb * .22;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${key.call(m)}-sewer`;
  return m;
}

/** Froth going up: streaks that climb, thinning towards the top. */
function column(time: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uTime: time },
    vertexShader: `varying vec3 p; uniform float uTime;
      void main(){ p = position; vec3 q = position; q.xz *= 1. + .05 * sin(position.y * 14. - uTime * 11. + atan(position.z, position.x) * 5.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
    fragmentShader: `varying vec3 p; uniform float uTime;
      void main(){ float a = atan(p.z, p.x);
        float streak = .5 + .5 * sin(a * 17. + sin(p.y * 9. - uTime * 9.) * 1.6);
        float crest = smoothstep(.8, .98, p.y);
        gl_FragColor = vec4(mix(vec3(.55, .95, .85), vec3(1.), max(streak, crest)), .5 + .35 * max(streak * .6, crest));
        ${END_GLSL}
      }`,
  });
}

/** A slanted beam from the grate high up: added light, soft at the sides, gone before it reaches the camera. */
function shaft(): Mesh {
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: `varying vec2 q; varying float far;
      void main(){ q = uv; vec4 v = modelViewMatrix * vec4(position, 1.); far = length(v.xyz); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 q; varying float far;
      void main(){
        float side = smoothstep(.0, .5, q.x) * smoothstep(1., .5, q.x);
        float rays = .8 + .2 * sin(q.x * 23.);
        gl_FragColor = vec4(1., .9, .62, side * rays * (1. - q.y * .65) * .5 * smoothstep(16., 34., far));
        ${END_GLSL}
      }`,
  });
  // Leaning, as if the sun came in from one side.
  const g = new PlaneGeometry(5.5, 24).translate(0, 12, 0).applyMatrix4(new Matrix4().makeShear(0, 0, -0.35, 0, 0, 0));
  const mesh = new Mesh(g, m);
  mesh.renderOrder = 3;
  mesh.visible = false;
  return mesh;
}

/** Aqua and froth, so it is not mistaken for the channel it sits in. */
const GEYSER: BathDress = { brew: { middle: '.66, 1., .86', edge: '.05, .55, .62', pace: 1.5 }, rim: geyserRim };
/** How long in the water before the geyser takes the flock up, how long it takes, and how high. */
const WAIT = 1, RISE = 0.5, HEIGHT = 3;

/** From one pier of the side arcades to the next, and how high its top is. */
const SPAN_BAY = 14, PIER = 12.55;
/** The colours that things shine with. */
type Rgb = readonly [number, number, number];
const WARM: Rgb = [1, 0.62, 0.22], CORAL: Rgb = [1, 0.25, 0.4], TEAL: Rgb = [0.1, 0.8, 0.75], LIME: Rgb = [0.45, 0.95, 0.08], SUN: Rgb = [1, 0.9, 0.6];
/** How far ahead of the flock the vault ends: nearer on a tall screen, which sees less of the distance. */
const far = (portrait: boolean): number => (portrait ? 60 : 62);

export class Sewer {
  readonly group = new Group();
  readonly grime = glowing();
  /** How far off the water the geyser holds whoever bathes in it. */
  readonly lift = { value: 0 };
  private readonly time = { value: 0 };
  private readonly centre = { value: 0 };
  private readonly water: Mesh;
  private readonly wall = vault(this.time);
  /** The wall at our back, for when the camera turns round to watch the arrival. */
  private readonly behind = vault(this.time).rotateY(Math.PI);
  readonly pipework: Pipes;
  private readonly columns: Mesh[];
  /** Froth that shoots up past the flock at the rim, and the flock's shadow, which stays on the water. */
  private readonly spouts: Mesh[];
  private readonly shadow: Mesh;
  private readonly piers: Herd;
  private readonly arches: Herd;
  private readonly pipes: Herd;
  private readonly peekers: Herd;
  private readonly jets: Herd;
  private readonly stems: Herd;
  private readonly caps: Herd;
  private readonly boats: Herd;
  private readonly ledges: Herd;
  private readonly glass: Herd;
  private readonly lost: Herd;
  private readonly valves: Herd;
  private readonly clamps: Herd;
  private readonly tufts: Herd;
  private readonly halos: Herd;
  private readonly all: Herd[];
  private readonly shaft: Mesh;
  /** Where the one shaft of daylight falls in this level. */
  private sunny?: { level: Game['level']; s: number };
  private since: number | undefined;

  constructor(private readonly rubber: MeshStandardMaterial, forge: Forge) {
    const brick = (): MeshStandardMaterial => dimmed(toyMaterial({ roughness: 0.75, rim: 0.4, bleed: 0.05 }), this.centre);
    const matte = brick(), copper = toyMaterial({ roughness: 0.3, metalness: 0.55, rim: 0.5, bleed: 0.1 }), lit = lamp();
    const herd = (g: BufferGeometry, capacity: number, material = matte) => new Herd(g, material, capacity, false);
    this.piers = herd(pier(), 16);
    this.arches = herd(arch(13), 10, fading(brick()));
    this.pipes = herd(pipeElbow(), 10, dimmed(toyMaterial({ roughness: 0.3, metalness: 0.55, rim: 0.5, bleed: 0.1 }), this.centre, 0.78, 0.5));
    this.peekers = herd(eyes(), 10, lit);
    this.jets = herd(jet(), 10, running(this.time));
    this.stems = herd(stems(), 16);
    this.caps = herd(caps(), 16, lit);
    this.boats = herd(paperBoat(), 8, rubber);
    this.ledges = herd(ledge(), 16);
    this.glass = herd(lanternGlass(), 24, lit);
    this.lost = forge.later(new Herd(new BufferGeometry(), rubber, 56, false), ['duck', 'classic', 'far']);
    this.tufts = herd(tuft(), 10, lit);
    // Not a lit material: the herd only needs something to draw with.
    this.halos = herd(halo(), 80, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }) as unknown as MeshStandardMaterial);
    this.halos.mesh.renderOrder = 2;
    // Drawn after the water: a faded arch still writes depth, and would punch a hole in whatever came later.
    this.arches.mesh.renderOrder = 4;
    this.valves = herd(valve(), 6, rubber);
    this.clamps = herd(clampGeometry(), 30, copper);
    this.all = [this.piers, this.arches, this.pipes, this.peekers, this.jets, this.stems, this.caps, this.boats, this.ledges, this.glass, this.lost, this.tufts, this.valves, this.clamps, this.halos];
    this.shaft = shaft();
    this.water = new Mesh(new PlaneGeometry(520, 1).rotateX(-Math.PI / 2), lake(this.time, this.centre));
    const rising = column(this.time), shape = froth();
    this.columns = [new Mesh(shape, rising), new Mesh(shape, rising)];
    const plume = spoutGeometry();
    this.spouts = [0, 1, 2].map(() => new Mesh(plume, rising));
    this.shadow = new Mesh(new CircleGeometry(1, 32).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x021410, transparent: true, depthWrite: false }));
    this.shadow.renderOrder = 1.5;
    for (const m of [...this.columns, ...this.spouts, this.shadow]) m.visible = false;
    this.pipework = new Pipes(rubber);
    this.group.add(this.pipework.group);
    this.group.add(this.wall, this.behind, this.water, this.shaft, this.shadow, ...this.spouts, ...this.columns, ...this.all.map((h) => h.mesh));
  }

  /** The pool of this world. */
  bath = (w: number, length: number): Group => poolGroup(w, length, this.rubber, false, GEYSER);

  /** The geyser takes a moment to gather before it lifts whoever is in it. */
  private geyser(game: Game, at: (s: number) => { x: number; y: number }, fx: Fx, calm: boolean): void {
    if (!game.flock.soak) this.since = undefined;
    else if (this.since === undefined || this.since > game.time) this.since = game.time;
    const want = this.since === undefined ? 0 : clamp01((game.time - this.since - WAIT) / RISE);
    this.lift.value = want * want * (3 - 2 * want) * HEIGHT;
    let used = 0, held: (typeof game.baths)[number] | undefined;
    for (const bath of game.baths) {
      const mid = bath.s + bath.item.length / 2;
      if (used >= this.columns.length || !this.lift.value || Math.abs(mid - game.flock.s) > bath.item.length) continue;
      held = bath;
      const o = at(mid), c = this.columns[used++]!;
      c.position.set(bath.x + o.x, o.y + 0.05, -mid);
      c.scale.set(bath.item.w * 0.36, this.lift.value, bath.item.length * 0.4);
      c.visible = true;
      // Water thrown off the top of the column.
      if (calm || Math.random() > 0.4) continue;
      fx.lift = 0;
      const a = Math.random() * Math.PI * 2;
      fx.spray(bath.x + o.x + Math.cos(a) * bath.item.w * 0.45, o.y + this.lift.value, -mid + Math.sin(a) * bath.item.length * 0.4, 3);
    }
    for (; used < this.columns.length; used++) this.columns[used]!.visible = false;
    this.airborne(game, held, at, calm);
  }

  /** What says how high the flock is: its shadow left below, and froth that shoots up beside it. */
  private airborne(game: Game, bath: Game['baths'][number] | undefined, at: (s: number) => { x: number; y: number }, calm: boolean): void {
    this.shadow.visible = !!bath;
    for (const spout of this.spouts) spout.visible = !!bath && !calm;
    if (!bath) return;
    const f = game.flock, up = this.lift.value / HEIGHT, o = at(f.s), wide = Math.max(0.8, f.halfW);
    // A little aside and behind, so that it comes apart from the ducks as they go up.
    this.shadow.position.set(f.x + o.x + up * 0.6, o.y + 0.13, -f.s + up * 0.7);
    this.shadow.scale.set(wide, 1, wide * 1.1);
    (this.shadow.material as MeshBasicMaterial).opacity = 0.66 * up;
    const a = bath.item.w / 2, b = bath.item.length / 2, mid = bath.s + b;
    // One on each side of the flock and one beyond it, on the rim of the pool.
    this.spouts.forEach((spout, i) => {
      const along = Math.max(-0.85, Math.min(0.85, (f.s - mid + (i === 2 ? wide + 1.5 : i * 1.2 - 0.6)) / b));
      const side = i === 2 ? (f.x > bath.x ? -1 : 1) : i ? 1 : -1;
      const s = mid + along * b, p = at(s);
      spout.position.set(bath.x + p.x + side * a * Math.sqrt(1 - along * along), p.y + 0.05, -s);
      spout.scale.set(0.3, this.lift.value * (1.45 + 0.2 * Math.sin(game.time * 9 + i * 2)), 0.3);
    });
  }

  /** `near` is the flock distance, `until` the finish. */
  update(game: Game, near: number, until: number, seaY: number, at: (s: number) => { x: number; y: number }, time: number, arriving: boolean, portrait: boolean, calm: boolean, fx: Fx): void {
    // With less motion the water, the eyes and the waving hold still.
    const t = calm ? 0 : time, end = far(portrait), x0 = at(near).x;
    this.time.value = t;
    this.pipework.update(near, t);
    this.centre.value = x0;
    this.water.position.set(x0, seaY, -near - (end - 24) / 2);
    this.water.scale.z = arriving ? end * 2 : end + 24;
    if (arriving) this.water.position.z = -near;
    this.wall.position.set(x0, seaY, -near - end);
    this.behind.position.set(x0, seaY, -near + end);
    this.behind.visible = arriving;
    for (const h of this.all) h.begin();

    /** How much further out the decor of `side` has to stand at `s` to leave the branches of a fork their water. */
    const room = (s: number, side: -1 | 1): number => {
      let more = 0, fork = 0;
      for (const i of game.level.items) {
        if (i.t !== 'fork') continue;
        const ways = i.paths.length, taken = game.choices[fork++] ?? unchosen(ways), far = ways === 3 ? BRANCH3 : BRANCH;
        const mine = ways === 3 ? (taken - 1) * BRANCH3 : taken ? BRANCH : -BRANCH;
        // Seen from the path taken, the others lie to one side or to both.
        more += Math.abs(bendAt(s, side * far - mine, i.s - 8, i.s + i.length + 8));
      }
      return more;
    };

    /** Calls `put` for every `step` of the way that shows, on each side. */
    const along = (step: number, shift: number, put: (s: number, side: -1 | 1, k: number, x: number) => void): void => {
      for (let k = Math.floor((near - 22) / step); k < (near + end) / step; k++) {
        for (const side of [-1, 1] as const) {
          const s = k * step + (side > 0 ? shift : 0) + hash(k, side + step) * step * (step === SPAN_BAY ? 0 : 0.2);
          if (s > until || s > near + end - 4) continue;
          put(s, side, k, at(s).x + side * room(s, side));
        }
      }
    };

    /** A round of light: on the water, or tipped up to face the camera when it hangs in the air. */
    const glow = (x: number, y: number, z: number, r: number, color: readonly [number, number, number], strength: number, pitch = 0): void => {
      this.halos.put(x, y, z, 0, pitch, 0, r);
      this.halos.tint(color[0] * strength, color[1] * strength, color[2] * strength);
    };
    /** A lantern, lit, with its own warmth round it. */
    const lantern = (x: number, y: number, z: number, k: number): void => {
      const flicker = calm ? 1 : 0.92 + Math.sin(time * 9 + k) * 0.08;
      this.glass.put(x, y, z, 0, 0, 0, 1, 1, 0, flicker);
      glow(x, y, z + 0.4, 1.9, WARM, 0.75 * flicker, 0.95);
    };
    /** Two or three lost ducks side by side from `x`, none much bigger than one of ours, waving. */
    const huddle = (x: number, y: number, z: number, side: number, k: number, wave: number): void => {
      const n = hash(k, side + 8) < 0.5 ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const turn = i === n - 1 ? wave : wave * -0.4;
        this.lost.put(x + (i - 1) * 0.95, y + Math.abs(turn) * 0.4, z + (i % 2) * 0.45, -side * 0.45 + (i - 1) * 0.3, 0, turn, i ? 0.78 : 0.9, i ? 0.78 : 0.9, 0, 0.78);
      }
    };

    // Round a fork the channels are the picture, and the draw calls go to them.
    const forked = (s: number): boolean => game.level.items.some((i) => i.t === 'fork' && s > i.s - 40 && s < i.s + i.length + 30);
    // A tall screen has what stands beside a fork pushed out of its sight, but would still pay for drawing it.
    const unseen = (s: number): boolean => portrait && forked(s);

    // The vault: brick piers, every other one with an arch over to its twin, and something alive on top.
    along(SPAN_BAY, 0, (s, side, k, x) => {
      const px = x + side * 13.4;
      this.piers.put(px, seaY, -s, 0, 0, 0, 1);
      if (side > 0 && k % 2 === 0) {
        // Its feet on the two piers, however far apart a fork has pushed them.
        const left = at(s).x - 13.4 - room(s, -1), span = px - left;
        this.arches.put(left + span / 2, seaY + 12.6, -s, 0, 0, 0, span / 26, 0.72 + hash(k, 3) * 0.1);
      }
      else if (unseen(s)) return;
      else if ((k + (side > 0 ? 1 : 0)) % 2) {
        this.tufts.put(px, seaY + PIER, -s, hash(k, side) * 6, 0, 0, 1.25, 1.25, 0, 0.75);
        glow(px, seaY + PIER + 1.2, -s + 0.6, 2.4, CORAL, 0.3, 0.95);
      } else if (k % 2) {
        // The ledge's own post is lost inside the pier.
        this.ledges.put(px, seaY + PIER - 6.5, -s, 0, 0, 0, 1);
        huddle(px - 0.4, seaY + PIER + 0.45, -s + 0.3, side, k, 0);
        lantern(px + LANTERN_X, seaY + PIER + 2.35, -s + 0.2, k);
      }
    });
    // Pipes that spit, with somebody looking out who ducks back in when the flock gets close.
    along(34, 17, (s, side, k, x) => {
      if (forked(s)) return;
      const size = 0.95 + hash(k, side) * 0.12, yaw = -side * 0.55, px = x + side * 11.4, py = seaY + 9 * size;
      this.pipes.put(px, seaY, -s, yaw, 0, 0, size);
      const mx = px + Math.sin(yaw) * 0.85 * size, mz = -s + Math.cos(yaw) * 0.85 * size;
      if ((k + (side > 0 ? 1 : 0)) % 2) {
        const reach = 3.6 * size;
        glow(mx + Math.sin(yaw) * reach, seaY + 0.16, mz + Math.cos(yaw) * reach, 4.2, LIME, calm ? 0.55 : 0.55 + Math.sin(time * 5 + k) * 0.08);
        const swell = 1 + (calm ? 0 : Math.sin(time * 7 + k) * 0.05);
        this.jets.put(mx, py - 0.5, mz, yaw, 0, 0, size * swell, size);
      } else {
        const shy = clamp01((s - near - 13) / 3), blink = calm || (time * 0.7 + hash(k, 9) * 5) % 4 > 0.14 ? 1 : 0.1;
        if (shy) this.peekers.put(mx, py, mz, yaw, 0, 0, size * shy, size * shy * blink);
      }
    });
    // Mushrooms that light up as the flock draws near, and spill their colour on the lime around.
    along(33, 6, (s, side, k, x) => {
      if (unseen(s)) return;
      const size = 0.72 + hash(k, side + 5) * 0.3, mx = x + side * (9.6 + hash(k + 3, side) * 2.2);
      const lit = clamp01((34 - (s - near)) / 10), yaw = hash(k, side + 2) * 1.4 - 0.7 + (side > 0 ? Math.PI * 0.85 : 0);
      this.stems.put(mx, seaY, -s, yaw, 0, 0, size);
      this.caps.put(mx, seaY, -s, yaw, 0, 0, size, size, 0, 0.42 + lit * 0.38);
      glow(mx, seaY + 0.12, -s + 1, 7.5 * size, CORAL, 0.5 + lit * 0.45);
      glow(mx + side * 2, seaY + 0.14, -s + 3, 4.2 * size, TEAL, 0.45 + lit * 0.4);
      glow(mx, seaY + 8.2 * size, -s + 1.2, 4.4 * size, CORAL, 0.28 + lit * 0.3, 0.95);
    });
    // The lost ducks, each huddle with its lantern: on a ledge or on a paper boat, waving.
    along(29, 20, (s, side, k, x) => {
      if (unseen(s)) return;
      const boat = (k + (side > 0 ? 1 : 0)) % 2 === 0, px = x + side * (boat ? 8.6 : 7.6);
      const bob = calm ? 0 : Math.sin(time * 1.6 + k * 2 + side), wave = calm || s - near > 26 ? 0 : Math.sin(time * 7 + k) * 0.28;
      const z = -s - 7, y = boat ? seaY + 1 + bob * 0.12 : seaY + 7;
      if (boat) {
        const yaw = side * 0.25 + bob * 0.08, size = 1.3;
        this.boats.put(px, y - 0.6, z, yaw, 0, 0, size);
        this.lost.put(px - Math.cos(yaw) * 1.65, y + 0.2 + Math.abs(wave) * 0.4, z + Math.sin(yaw) * 1.65, -side * 0.45, 0, wave, 0.9, 0.9, 0, 0.8);
        const lx = px + Math.cos(yaw) * BOAT_LANTERN_X * size, lz = z - Math.sin(yaw) * BOAT_LANTERN_X * size;
        lantern(lx, y + 1.95, lz + 0.05, k);
        glow(px, seaY + 0.1, z, 5.5, WARM, 0.55);
      } else {
        this.ledges.put(px, seaY, z, 0, 0, 0, 1);
        huddle(px - 0.35, y, z + 0.2, side, k, wave);
        lantern(px + LANTERN_X, y + 1.9, z + 0.05, k);
        glow(px, seaY + 0.1, z + 1, 5.5, WARM, 0.45);
      }
    });

    this.daylight(game, near, at, glow);
    this.edges(game, near, end, until, at, time, calm, forked);
    for (const h of this.all) { h.commit(); h.mesh.visible = h.mesh.count > 0; }
    this.geyser(game, at, fx, calm);
  }

  /** The grate lets the sun in once a level, on the first clear straight past half way. */
  private daylight(game: Game, near: number, at: (s: number) => { x: number; y: number },
    glow: (x: number, y: number, z: number, r: number, color: readonly [number, number, number], strength: number) => void): void {
    const level = game.level;
    if (this.sunny?.level !== level) {
      let s = level.length * 0.5;
      const busy = (from: number): boolean => level.items.some((i) => (i.t === 'fork' || i.t === 'leap' || i.t === 'jacuzzi') && i.s > from - 45 && i.s < from + 25);
      while (s < level.length - 30 && busy(s)) s += 10;
      this.sunny = { level, s };
    }
    const s = this.sunny.s, o = at(s);
    this.shaft.visible = s - near < 75 && s > near - 10;
    if (!this.shaft.visible) return;
    this.shaft.position.set(o.x - 2.2, o.y, -s);
    glow(o.x - 2.2, o.y + 0.2, -s + 0.5, 4.5, SUN, 0.5);
  }

  /** Clamps and red wheels on the copper edge, wherever the channel is in one piece. */
  private edges(game: Game, near: number, end: number, until: number, at: (s: number) => { x: number; y: number }, time: number, calm: boolean, forked: (s: number) => boolean): void {
    const broken = (s: number): boolean => game.level.items.some((i) =>
      (i.t === 'fork' && s > i.s - 4 && s < i.s + i.length + 4) || (i.t === 'leap' && s > i.s - 2 && s < i.s + 34));
    const last = Math.min(until + 4, near + end);
    for (let s = Math.floor((near - 12) / 6.4) * 6.4; s < last; s += 6.4) {
      if (s < 0 || broken(s)) continue;
      const o = at(s);
      for (const side of [-1, 1]) this.clamps.put(o.x + side * 5.22, o.y + 0.12, -s, 0, 0, 0, 1);
    }
    for (let k = Math.floor((near - 12) / 27); k * 27 < last; k++) {
      const s = k * 27 + 14, side = k % 2 ? 1 : -1;
      if (s < 0 || s > last || broken(s) || forked(s)) continue;
      const o = at(s), turn = calm ? 0.5 : clamp01((14 - (s - near)) / 18) * 6 + time * 0.3;
      this.valves.put(o.x + side * 5.85, o.y + 0.35, -s, turn * side, 0, 0, 1);
    }
  }
}
