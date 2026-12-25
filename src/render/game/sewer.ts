/**
 * La Alcantarilla: where everything that slips down a plughole ends up, and it turns out to be lovely.
 * Purple brick vaults over a lake of lime, copper pipes, lamps of mushrooms and the lost ducks waving
 * from their ledges. Nothing here is a real light, and nothing on it competes with the emerald channel.
 */
import {
  BufferGeometry, Color, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils,
} from 'three';
import type { Game } from '../../sim/state';
import type { Forge } from '../forge';
import { Herd, toyMaterial } from '../materials';
import { poolGroup, type BathDress } from '../pool';
import { arch, caps, clamp as clampGeometry, eyes, froth, geyserRim, jet, LANTERN_X, lanternGlass, ledge, paperBoat, pier, pipeElbow, stems, valve } from '../sewerDecor';
import type { WorldLook } from '../stage';

export const SEWER: WorldLook = {
  sky: [0x1c0a38, 0x7a44a8], fog: 0x3a1d5c, sun: 0xfff0e4, sunPower: 2.4, ambient: [0xe8dcff, 0x3a2a66, 0.95],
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
      void main(){
        vec2 q = vW.xz;
        float a = sin(q.x * .42 + sin(q.y * .31 + uTime * .5) * 1.9), b = sin(q.y * .37 - uTime * .35 + sin(q.x * .29) * 2.1);
        float swirl = a * b;
        vec3 c = mix(uDeep, uMid, smoothstep(-.6, .7, swirl));
        // Thin curls of light, like syrup being stirred.
        c = mix(c, uLime, smoothstep(.05, .0, abs(swirl - .25)) * .7);
        // Bubbles that swell and go out.
        vec2 cell = floor(q / 4.), at = (cell + .2 + .6 * vec2(hash(cell), hash(cell + 7.))) * 4.;
        float beat = fract(uTime * (.15 + .2 * hash(cell + 3.)) + hash(cell + 5.));
        c += uLime * .6 * step(.6, hash(cell + 11.)) * smoothstep(.14, .02, abs(length(q - at) - beat * .9)) * (1. - beat);
        c *= mix(.3, 1., smoothstep(5.5, 10.5, abs(q.x - uCentre)));
        gl_FragColor = vec4(c, 1.);
        ${END_GLSL}
        #include <fog_fragment>
      }`,
  });
}

/** The end of the vault, painted behind everything: brick, dark tunnels with lime falling out of them and the grate the sun comes in by. */
function vault(time: { value: number }): Mesh {
  const m = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { uTime: time, uHaze: { value: new Color(SEWER.fog) }, uBrick: { value: new Color(0x6a2c8c) }, uMortar: { value: new Color(0x220a3c) }, uHole: { value: new Color(0x0c0418) }, uLime: { value: new Color(0x9cff20) }, uStone: { value: new Color(0xa468c0) }, uSun: { value: new Color(0xfff0c0) } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime; uniform vec3 uHaze, uBrick, uMortar, uHole, uLime, uStone, uSun; varying vec2 p;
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
        // The grate high up, and the one shaft of daylight it lets in.
        float shaft = smoothstep(4.5, 1., abs(p.x - 12. - (22. - p.y) * .35)) * smoothstep(0., 6., p.y) * step(p.y, 22.);
        c += uSun * shaft * .2;
        vec2 gr = p - vec2(12., 23.);
        float hole = smoothstep(3.6, 3.3, length(gr * vec2(1., 1.6)));
        float bars = step(.3, fract(gr.x / 1.4 + .5));
        c = mix(c, uMortar, hole);
        c = mix(c, uSun, hole * bars);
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

/** Lamps: their own colour, a little over white so the bloom catches them. The instance's shade dims them. */
function lamp(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb * 1.6;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'lamp';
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
      gl_FragColor.a *= smoothstep(30., 44., length(vViewPosition));`);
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

/** Aqua and froth, so it is not mistaken for the channel it sits in. */
const GEYSER: BathDress = { brew: { middle: '.66, 1., .86', edge: '.05, .55, .62', pace: 1.5 }, rim: geyserRim };
/** How long in the water before the geyser takes the flock up, how long it takes, and how high. */
const WAIT = 1, RISE = 0.5, HEIGHT = 0.9;

/** From one pier of the side arcades to the next. */
const SPAN_BAY = 14;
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
  private readonly columns: Mesh[];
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
  private readonly all: Herd[];
  private since: number | undefined;

  constructor(private readonly rubber: MeshStandardMaterial, forge: Forge) {
    const matte = toyMaterial({ roughness: 0.75, rim: 0.7, bleed: 0.08 }), copper = toyMaterial({ roughness: 0.3, metalness: 0.55, rim: 0.5, bleed: 0.1 }), lit = lamp();
    const herd = (g: BufferGeometry, capacity: number, material = matte) => new Herd(g, material, capacity, false);
    this.piers = herd(pier(), 16);
    this.arches = herd(arch(13), 22, fading(toyMaterial({ roughness: 0.75, rim: 0.7, bleed: 0.08 })));
    this.pipes = herd(pipeElbow(), 10, copper);
    this.peekers = herd(eyes(), 10, lit);
    this.jets = herd(jet(), 10, running(this.time));
    this.stems = herd(stems(), 16);
    this.caps = herd(caps(), 16, lit);
    this.boats = herd(paperBoat(), 8, rubber);
    this.ledges = herd(ledge(), 8);
    this.glass = herd(lanternGlass(), 16, lit);
    this.lost = forge.later(new Herd(new BufferGeometry(), rubber, 16, false), ['duck', 'classic', 'far']);
    this.valves = herd(valve(), 6, rubber);
    this.clamps = herd(clampGeometry(), 30, copper);
    this.all = [this.piers, this.arches, this.pipes, this.peekers, this.jets, this.stems, this.caps, this.boats, this.ledges, this.glass, this.lost, this.valves, this.clamps];
    this.water = new Mesh(new PlaneGeometry(520, 1).rotateX(-Math.PI / 2), lake(this.time, this.centre));
    const rising = column(this.time), shape = froth();
    this.columns = [new Mesh(shape, rising), new Mesh(shape, rising)];
    this.group.add(this.wall, this.behind, this.water, ...this.columns, ...this.all.map((h) => h.mesh));
  }

  /** The pool of this world. */
  bath = (w: number, length: number): Group => poolGroup(w, length, this.rubber, false, GEYSER);

  /** The geyser takes a moment to gather before it lifts whoever is in it. */
  private geyser(game: Game, at: (s: number) => { x: number; y: number }): void {
    if (!game.flock.soak) this.since = undefined;
    else if (this.since === undefined || this.since > game.time) this.since = game.time;
    const want = this.since === undefined ? 0 : clamp01((game.time - this.since - WAIT) / RISE);
    this.lift.value = want * want * (3 - 2 * want) * HEIGHT;
    let used = 0;
    for (const bath of game.baths) {
      const mid = bath.s + bath.item.length / 2;
      if (used >= this.columns.length || !this.lift.value || Math.abs(mid - game.flock.s) > bath.item.length) continue;
      const o = at(mid), c = this.columns[used++]!;
      c.position.set(bath.x + o.x, o.y + 0.05, -mid);
      c.scale.set(bath.item.w / 2, this.lift.value, bath.item.length / 2);
      c.visible = true;
    }
    for (; used < this.columns.length; used++) this.columns[used]!.visible = false;
  }

  /** `near` is the flock distance, `until` the finish. */
  update(game: Game, near: number, until: number, seaY: number, at: (s: number) => { x: number; y: number }, time: number, arriving: boolean, portrait: boolean, calm: boolean): void {
    // With less motion the water, the eyes and the waving hold still.
    const t = calm ? 0 : time, end = far(portrait), x0 = at(near).x;
    this.time.value = t;
    this.centre.value = x0;
    this.water.position.set(x0, seaY, -near - (end - 24) / 2);
    this.water.scale.z = arriving ? end * 2 : end + 24;
    if (arriving) this.water.position.z = -near;
    this.wall.position.set(x0, seaY, -near - end);
    this.behind.position.set(x0, seaY, -near + end);
    this.behind.visible = arriving;
    for (const h of this.all) h.begin();

    /** Calls `put` for every `step` of the way that shows, on each side. */
    const along = (step: number, shift: number, put: (s: number, side: -1 | 1, k: number, x: number) => void): void => {
      for (let k = Math.floor((near - 22) / step); k < (near + end) / step; k++) {
        for (const side of [-1, 1] as const) {
          const s = k * step + (side > 0 ? shift : 0) + hash(k, side + step) * step * (step === SPAN_BAY ? 0 : 0.2);
          if (s > until || s > near + end - 4) continue;
          put(s, side, k, at(s).x);
        }
      }
    };

    // The vault: brick piers, and arches from one to the other that fade as they come.
    along(SPAN_BAY, 0, (s, side, k, x) => {
      this.piers.put(x + side * 13.4, seaY, -s, 0, 0, 0, 1);
      const mid = k * SPAN_BAY + SPAN_BAY / 2;
      if (mid < until) this.arches.put(at(mid).x + side * 13.4, seaY + 12.3, -mid, Math.PI / 2, 0, 0, SPAN_BAY / 26, SPAN_BAY / 26 * 0.66);
      if (side > 0 && k % 2 === 0) this.arches.put(x, seaY + 12.6, -s, 0, 0, 0, 1.03, 0.72 + hash(k, 3) * 0.1);
    });
    // Pipes that spit, with somebody looking out who ducks back in when the flock gets close.
    along(34, 17, (s, side, k, x) => {
      const size = 0.95 + hash(k, side) * 0.12, yaw = -side * 0.55, px = x + side * 11.4, py = seaY + 9 * size;
      this.pipes.put(px, seaY, -s, yaw, 0, 0, size);
      const mx = px + Math.sin(yaw) * 0.85 * size, mz = -s + Math.cos(yaw) * 0.85 * size;
      if ((k + (side > 0 ? 1 : 0)) % 2) {
        const swell = 1 + (calm ? 0 : Math.sin(time * 7 + k) * 0.05);
        this.jets.put(mx, py - 0.5, mz, yaw, 0, 0, size * swell, size);
      } else {
        const shy = clamp01((s - near - 13) / 3), blink = calm || (time * 0.7 + hash(k, 9) * 5) % 4 > 0.14 ? 1 : 0.1;
        if (shy) this.peekers.put(mx, py, mz, yaw, 0, 0, size * shy, size * shy * blink);
      }
    });
    // Mushrooms that light up as the flock draws near.
    along(33, 6, (s, side, k, x) => {
      const size = 0.72 + hash(k, side + 5) * 0.3, mx = x + side * (9.6 + hash(k + 3, side) * 2.2);
      const lit = clamp01((34 - (s - near)) / 10), yaw = hash(k, side + 2) * 1.4 - 0.7 + (side > 0 ? Math.PI * 0.85 : 0);
      this.stems.put(mx, seaY, -s, yaw, 0, 0, size);
      this.caps.put(mx, seaY, -s, yaw, 0, 0, size, size, 0, 0.1 + lit * 0.5);
    });
    // The lost ducks, each with a lantern: on a ledge or on a paper boat, waving.
    along(29, 20, (s, side, k, x) => {
      const boat = (k + (side > 0 ? 1 : 0)) % 2 === 0, px = x + side * (boat ? 8.2 : 7.4);
      const bob = calm ? 0 : Math.sin(time * 1.6 + k * 2 + side), wave = calm || s - near > 26 ? 0 : Math.sin(time * 7 + k) * 0.28;
      const z = -s - 7, y = boat ? seaY + 1 + bob * 0.12 : seaY + 7;
      const turn = side < 0 ? Math.PI : 0, yaw = turn + (boat ? side * 0.5 + bob * 0.08 : 0);
      if (boat) this.boats.put(px, y - 0.6, z, yaw, 0, 0, 1);
      else this.ledges.put(px, seaY, z, yaw, 0, 0, 1);
      this.lost.put(px - side * 0.35, y + Math.abs(wave) * 0.5, z + 0.2, -side * 0.45, 0, wave, 1.9);
      this.glass.put(px + Math.cos(yaw) * LANTERN_X, y, z - Math.sin(yaw) * LANTERN_X, yaw, 0, 0, 0.9, 0.9, 0, calm ? 1 : 0.92 + Math.sin(time * 9 + k) * 0.08);
    });

    this.edges(game, near, end, until, at, time, calm);
    for (const h of this.all) { h.commit(); h.mesh.visible = h.mesh.count > 0; }
    this.geyser(game, at);
  }

  /** Clamps and red wheels on the copper edge, wherever the channel is in one piece. */
  private edges(game: Game, near: number, end: number, until: number, at: (s: number) => { x: number; y: number }, time: number, calm: boolean): void {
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
      if (s < 0 || s > last || broken(s)) continue;
      const o = at(s), turn = calm ? 0.5 : clamp01((14 - (s - near)) / 18) * 6 + time * 0.3;
      this.valves.put(o.x + side * 5.85, o.y + 0.35, -s, turn * side, 0, 0, 1);
    }
  }
}
