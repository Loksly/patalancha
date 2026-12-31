/**
 * La Piscina: a hotel party at night around a huge lit pool. Everything here is made to stay behind the
 * game: the decor is dark with a neon edge, and nothing is as bright as a duck, the Grime or a gate.
 */
import { BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, type IUniform } from 'three';
import { Herd, toyMaterial } from '../materials';
import { donut, drinks, divingBoard, flamingo, garland, garlandBulbs, lounger, mattress, palm, palmBulbs } from '../poolDecor';
import type { WorldLook } from '../stage';
import { Blackout } from './blackout';
import { narrows } from './narrows';
import { rails } from './rails';
import { Tubes } from './tube';

export const POOL_NIGHT: WorldLook = {
  sky: [0x14104a, 0x6a48b8], fog: 0x1d1760, sun: 0xfff2ea, sunPower: 2.1, ambient: [0xd8dcff, 0x4830a0, 0.95],
  channel: { shallow: 0x3f5ce0, deep: 0x1e1a90, glow: 0x30fff0, flow: 2.2, scale: 1, halfWidth: 4.7, shine: 0.08, lines: 0.36, calm: 0.3 },
  // Never seen: the pool below is drawn by Poolside.
  sea: { shallow: 0x123a90, deep: 0x081c58, glow: 0x2f80e0, flow: 0.35, scale: 0.34, halfWidth: 0 },
  rim: [0x10d8ff, 0xff20c0], lanes: true, table: true,
};

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

const HASH_GLSL = 'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }';
const END_GLSL = '#include <tonemapping_fragment>\n#include <colorspace_fragment>';

/** The pool itself: electric blue, spotlights under the water and the neon drawn long across it. */
function water(time: { value: number }, moon: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    fog: true,
    uniforms: Object.assign(UniformsUtils.clone(UniformsLib.fog), {
      uTime: time, uMoon: moon, uDeep: { value: new Color(0x040c34) }, uBlue: { value: new Color(0x0a3490) }, uSpot: { value: new Color(0x30b8ff) },
      uCyan: { value: new Color(0x20e0ff) }, uPink: { value: new Color(0xff30c0) }, uShine: { value: new Color(0xd8d0ff) },
    }),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime, uMoon; uniform vec3 uDeep, uBlue, uSpot, uCyan, uPink, uShine; varying vec3 vW;
      #include <fog_pars_fragment>
      ${HASH_GLSL}
      void main(){
        vec2 q = vW.xz;
        float ripple = sin(q.x * .7 + uTime * 1.1 + sin(q.y * .45)) * sin(q.y * .9 - uTime * .8 + sin(q.x * .3));
        vec3 c = mix(uDeep, uBlue, .42 + ripple * .12);
        // Tiles on the bottom, bent by the water.
        vec2 t = abs(fract((q + vec2(ripple, -ripple) * .25) / 3.2) - .5);
        c *= 1. - .16 * smoothstep(.44, .49, max(t.x, t.y));
        // Spotlights: one in most squares of a wide grid, each breathing at its own slow pace.
        vec2 cell = floor(q / 17.), at = (cell + .3 + .4 * vec2(hash(cell), hash(cell + 7.))) * 17.;
        float d = length(q - at) + ripple * .5, breathe = .72 + .28 * sin(uTime * 1.1 + hash(cell + 3.) * 6.28);
        c += uSpot * breathe * (exp(-d * d * .085) * .55 + smoothstep(.9, .55, d) * .7) * step(.2, hash(cell + 11.));
        // Reflections, drawn long towards the camera.
        float lane = floor(q.x / 2.6), pick = hash(vec2(lane, 1.));
        float wobble = sin(q.y * 1.3 + uTime * 1.7 + lane) * .28;
        float streak = smoothstep(.34, .06, abs(fract(q.x / 2.6 + wobble * .4) - .5));
        float run = smoothstep(.45, .95, sin(q.y * .19 + pick * 40.) * sin(q.y * .57 + pick * 17.) * .5 + .5);
        c += (pick > .5 ? uCyan : uPink) * streak * run * step(.62, fract(pick * 7.)) * .42;
        // The moon's own path.
        float path = exp(-pow((q.x - uMoon + ripple * .8) * .35, 2.));
        c += uShine * path * smoothstep(.55, .95, sin(q.y * 2.4 + sin(q.x * 1.7) + uTime) * .5 + .5) * .3;
        gl_FragColor = vec4(c, 1.);
        ${END_GLSL}
        #include <fog_fragment>
      }`,
  });
}

/**
 * The far end of the party, painted behind everything: stars, a big moon and the hotel with its windows
 * going on and off. Only a low strip of it ever shows, so it is all kept close to the water.
 */
function skyline(time: { value: number }, moon: { value: { x: number; y: number; z: number } }, power: { value: number }): Mesh {
  const m = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { uTime: time, uPower: power, uMoonAt: moon, uHaze: { value: new Color(POOL_NIGHT.fog) }, uLow: { value: new Color(0x7a3c9c) }, uHigh: { value: new Color(0x0b0a30) }, uWall: { value: new Color(0x14103c) }, uEdge: { value: new Color(0x48d8ff) }, uLamp: { value: new Color(0xffcc66) }, uMoon: { value: new Color(0xfff4d8) } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime, uPower; uniform vec3 uMoonAt, uHaze, uLow, uHigh, uWall, uEdge, uLamp, uMoon; varying vec2 p;
      ${HASH_GLSL}
      void main(){
        vec3 c = mix(uLow, uHigh, smoothstep(0., 22., p.y));
        vec2 star = floor(p / 1.3);
        c += step(.985, hash(star)) * smoothstep(.3, .08, length(fract(p / 1.3) - .5)) * step(4., p.y);
        float d = length(p - uMoonAt.xy) / uMoonAt.z;
        c += uMoon * .22 * exp(-d * 1.4);
        float crater = .12 * (smoothstep(.34, .26, length((p - uMoonAt.xy) / uMoonAt.z - vec2(.3, .25))) + smoothstep(.24, .16, length((p - uMoonAt.xy) / uMoonAt.z - vec2(-.35, -.1))));
        c = mix(c, uMoon * (1. - crater), smoothstep(1.03, .97, d));
        // The hotel: blocks of different heights, low where the moon comes up.
        float block = floor((p.x + 3.) / 11.), edge = abs(fract((p.x + 3.) / 11.) - .5) * 11.;
        float low = smoothstep(uMoonAt.z * 1.2, uMoonAt.z * 3., abs((block + .5) * 11. - 3. - uMoonAt.x));
        float top = mix(1.4, 4.5 + 9. * hash(vec2(block, 2.)), low);
        if (p.y < top && edge < 5.1) {
          c = uWall;
          c += uEdge * .55 * max(smoothstep(.3, .1, top - p.y), smoothstep(4.8, 5., edge));
          vec2 w = vec2((p.x + 3.) / 1.25, p.y / 1.35), id = floor(w);
          float frame = step(.22, fract(w.x)) * step(fract(w.x), .78) * step(.25, fract(w.y)) * step(fract(w.y), .75);
          float turn = floor(uTime * .14 + hash(id) * 9.);
          float lit = max(step(.68, hash(id + turn * 13.)), step(hash(id + 21.), uPower - 1.)) * step(hash(id + 31.), uPower);
          c = mix(c, uLamp * (.6 + .4 * hash(id + 5.)), frame * lit * step(edge, 4.4) * step(p.y, top - .9) * .9);
        }
        c = mix(c, uHaze, smoothstep(3., 0., p.y) * .45);
        gl_FragColor = vec4(c, 1.);
        ${END_GLSL}
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(520, 110).translate(0, 55, 0), m);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/** Lamps: their own colour, a little over white so the bloom catches them. */
function lamp(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb * 1.7;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'lamp';
  return m;
}

/**
 * Strings of lights pass high over the game: they melt away before they get between the camera and the
 * flock, and the next one only shows up once it is well ahead.
 */
function fading(m: MeshStandardMaterial): MeshStandardMaterial {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.transparent = true;
  m.onBeforeCompile = (s, gl) => {
    base.call(m, s, gl);
    s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float away = length(vViewPosition);
      gl_FragColor.a *= smoothstep(17., 25., away) * (1. - smoothstep(46., 58., away));`);
  };
  m.customProgramCacheKey = () => `${key.call(m)}-fading`;
  return m;
}

/** The toy rubber of the Grime with a lilac light round its edge; `tone` is how tough it is dressed. */
function rimmed(tone: IUniform<number>): MeshStandardMaterial {
  const m = toyMaterial({ tone }), base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, gl) => {
    base.call(m, s, gl);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight += vec3(.95, .5, 1.) * pow(1. - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.) * .25 + diffuseColor.rgb * .03;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${key.call(m)}-night`;
  return m;
}

/** How far ahead of the flock the hotel stands: nearer on a tall screen, which sees less of the distance. */
const far = (portrait: boolean): number => (portrait ? 62 : 74);

export class Poolside {
  readonly group = new Group();
  readonly grime: MeshStandardMaterial;
  readonly tubes = new Tubes();
  readonly rails = rails();
  readonly narrows = narrows();
  readonly blackout = new Blackout();
  /** How much of the hotel has its lights on. */
  readonly power = { value: 1 };
  private readonly time = { value: 0 };
  private readonly moonX = { value: 0 };
  /** Centre and radius of the moon on the wall. */
  private readonly moonAt = { value: { x: -9, y: 4.5, z: 2.8 } };
  private readonly pool: Mesh;
  private readonly wall = skyline(this.time, this.moonAt, this.power);
  /** The wall at our back, for when the camera turns round to watch the arrival. */
  private readonly behind = skyline(this.time, this.moonAt, this.power).rotateY(Math.PI);
  private readonly floats: Herd[];
  private readonly palms: Herd;
  private readonly palmLights: Herd;
  private readonly boards: Herd;
  private readonly garlands: Herd;
  private readonly bulbs: Herd;
  private readonly loungers: Herd;
  private readonly all: Herd[];

  constructor(tone: IUniform<number> = { value: 0 }) {
    this.grime = rimmed(tone);
    // Dim bodies and a strong edge of their own colour: silhouettes that never compete with the ducks.
    const neon = toyMaterial({ roughness: 0.45, rim: 3.4, bleed: 0.06 }), lit = lamp();
    neon.color.setScalar(0.27);
    const herd = (g: BufferGeometry, capacity: number, material = neon) => Object.assign(new Herd(g, material, capacity, false), { culled: true });
    this.floats = [flamingo(), donut(0xff5cb8), mattress(), drinks(), donut(0x38d8e8)].map((g) => herd(g, 12));
    this.palms = herd(palm(), 16);
    this.palmLights = herd(palmBulbs(), 16, lit);
    this.boards = herd(divingBoard(), 3);
    this.garlands = herd(garland(), 3, fading(new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })));
    this.bulbs = herd(garlandBulbs(), 3, fading(lamp()));
    this.loungers = herd(lounger(), 1);
    this.all = [...this.floats, this.palms, this.palmLights, this.boards, this.garlands, this.bulbs, this.loungers];
    this.pool = new Mesh(new PlaneGeometry(520, 1).rotateX(-Math.PI / 2), water(this.time, this.moonX));
    this.group.add(this.wall, this.behind, this.pool, this.tubes.group, this.rails.mesh, this.narrows.mesh, this.blackout.group, ...this.all.map((h) => h.mesh));
  }

  /** `near` is the flock distance, `deck` the height of the channel there; `until` is the finish, past which only the party round the tub stands. */
  update(near: number, until: number, seaY: number, centre: (s: number) => number, deck: number, time: number, arriving: boolean, portrait: boolean, reduced: boolean): void {
    // With less motion the lights and the water hold still.
    const t = reduced ? 0 : time, end = far(portrait), x0 = centre(near);
    this.time.value = t;
    this.tubes.update(near, time);
    Object.assign(this.moonAt.value, portrait ? { x: -10, y: 4.2, z: 2.8 } : { x: -24, y: 7, z: 4.2 });
    this.moonX.value = x0 + this.moonAt.value.x;
    this.pool.position.set(x0, seaY, -near - (end - 24) / 2);
    this.pool.scale.z = arriving ? end * 2 : end + 24;
    if (arriving) this.pool.position.z = -near;
    this.wall.position.set(x0, seaY, -near - end);
    this.behind.position.set(x0, seaY, -near + end);
    this.behind.visible = arriving;
    for (const h of this.all) h.begin();
    // Floats bob close to the channel, palms stand further out, and both are cycled so twins are apart.
    for (let k = Math.floor((near - 20) / 8); k < (near + end) / 8; k++) {
      for (const side of [-1, 1]) {
        const s = k * 8 + hash(k, side) * 3 + (side > 0 ? 4 : 0);
        if (s > until || s > near + end - 6) continue;
        const n = this.floats.length, type = (((k * 2 + (side > 0 ? 1 : 0)) % n) + n) % n;
        const x = centre(s) + side * (8.6 + hash(k + 9, side) * 3.4);
        const bob = Math.sin(t * 0.9 + k * 2 + side) * 0.18;
        // Turned towards the channel, give or take.
        this.floats[type]!.put(x, seaY + bob, -s, -side * (1.1 + hash(side, k) * 0.9) + Math.sin(t * 0.25 + k) * 0.12, bob * 0.1, 0, 0.82 + hash(k, side + 3) * 0.25);
      }
    }
    for (let k = Math.floor((near - 24) / 21); k < (near + end) / 21; k++) {
      for (const side of [-1, 1]) {
        const s = k * 21 + hash(k + 4, side) * 7 + (side > 0 ? 10 : 0);
        if (s > until || s > near + end - 4) continue;
        const x = centre(s) + side * (14.5 + hash(k, side + 8) * 6), size = 0.85 + hash(side + 2, k) * 0.3;
        // Trunks lean in over the water.
        const yaw = side > 0 ? Math.PI : 0;
        this.palms.put(x, seaY, -s, yaw, 0, 0, size);
        this.palmLights.put(x, seaY, -s, yaw, 0, 0, size);
      }
    }
    for (let k = Math.floor((near - 20) / 71); k < (near + end) / 71; k++) {
      const s = k * 71 + 40, side = k % 2 ? 1 : -1;
      if (s > until || s > near + end - 6) continue;
      this.boards.put(centre(s) + side * 13, seaY, -s, side > 0 ? Math.PI : 0, 0, 0, 1);
    }
    // One string at a time, hung from the height of the channel so a climb or a fall never drags it through.
    const lift = portrait ? 7 : 4.5;
    for (let k = Math.floor((near - 12) / 62); k < (near + end) / 62; k++) {
      const s = k * 62 + 30;
      if (s < 0 || s > until - 20) continue;
      this.garlands.put(centre(s), deck - 9 + lift, -s, 0, 0, 0, 1);
      this.bulbs.put(centre(s), deck - 9 + lift, -s, 0, 0, 0, 1);
    }
    if (near + end > until) this.poolParty(until, seaY, centre(until), t);
    for (const h of this.all) { h.commit(); h.mesh.visible = h.mesh.count > 0; }
  }

  /** Round the tub at the finish: two palms, somewhere to lie down, floats and a string of lights. */
  private poolParty(finish: number, seaY: number, x: number, t: number): void {
    const z = -(finish + 12), bob = Math.sin(t * 0.9) * 0.15;
    for (const side of [-1, 1]) {
      const yaw = side > 0 ? Math.PI : 0;
      this.palms.put(x + side * 9.5, seaY, z + 4, yaw, 0, 0, 0.95);
      this.palmLights.put(x + side * 9.5, seaY, z + 4, yaw, 0, 0, 0.95);
    }
    this.loungers.put(x - 8.2, seaY, z - 3.5, 0.7, 0, 0, 1);
    this.floats[0]!.put(x + 8.4, seaY + bob, z - 2.5, -1.9, 0, 0, 0.85);
    this.floats[3]!.put(x + 6.8, seaY - bob, z - 8, 0, 0, 0, 0.8);
    this.garlands.put(x, seaY + 1, z + 5, 0, 0, 0, 1);
    this.bulbs.put(x, seaY + 1, z + 5, 0, 0, 0, 1);
  }
}
