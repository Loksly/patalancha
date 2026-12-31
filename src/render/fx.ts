/** Stateless GPU effects: every particle is written once when it is born and the vertex shader does the rest. */
import {
  AddEquation, BufferAttribute, Color, CustomBlending, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh,
  OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, type BufferGeometry,
} from 'three';
import { blasts, clock } from './materials';
import type { WaterField } from './water';

const MOTION = `
  attribute vec3 iPos, iVel, iCol; attribute vec4 iLife; /* start, life, size, seed */ attribute vec2 iForce; /* drag, gravity */
  uniform float uTime;
  float age(){ return (uTime - iLife.x) / iLife.y; }
  vec3 travel(float t){ float k = max(iForce.x, .001); return iPos + iVel * (1. - exp(-k * t)) / k - vec3(0., .5 * iForce.y * t * t, 0.); }`;

export class Pool {
  readonly mesh: Mesh;
  /** When each slot's particle dies, on the clock; `cursor` looks for dead ones, `head` for victims when none is left. */
  private readonly death: Float64Array; private cursor = 0; private head = 0; private top = 0;
  /** Runs of slots written since the last flush. */
  private runs: [number, number][] = [];
  private readonly at: Record<string, InstancedBufferAttribute> = {};
  /** Height of the water where the next particles are born. */
  lift = 0;
  constructor(base: BufferGeometry, mat: ShaderMaterial, readonly cap: number, extra?: [string, number]) {
    const g = new InstancedBufferGeometry(); g.index = base.index;
    g.setAttribute('position', base.getAttribute('position')); if (base.getAttribute('normal')) g.setAttribute('normal', base.getAttribute('normal'));
    const defs: [string, number][] = [['iPos', 3], ['iVel', 3], ['iCol', 3], ['iLife', 4], ['iForce', 2]];
    if (extra) defs.push(extra);
    for (const [n, s] of defs) { const a = new InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(DynamicDrawUsage); g.setAttribute(n, a); this.at[n] = a; }
    (this.at.iLife!.array as Float32Array).fill(-1e3);
    this.death = new Float64Array(cap).fill(-Infinity);
    g.instanceCount = 0;
    this.mesh = new Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** The lowest dead slot, so the live ones stay packed at the start; with none, the oldest written over. */
  private slot(): number {
    while (this.cursor < this.cap && this.death[this.cursor]! > clock.value) this.cursor++;
    if (this.cursor < this.cap) return this.cursor++;
    const i = this.head; this.head = (i + 1) % this.cap; return i;
  }
  add(p: number[], v: number[], c: Color, life: number, size: number, drag: number, gravity: number, delay = 0, extra?: number[]): void {
    const i = this.slot();
    this.death[i] = clock.value + delay + life; this.top = Math.max(this.top, i + 1);
    this.at.iPos!.set([p[0]!, p[1]! + this.lift, p[2]!], i * 3); this.at.iVel!.set(v, i * 3); this.at.iCol!.set([c.r, c.g, c.b], i * 3);
    this.at.iLife!.set([clock.value + delay, life, size, Math.random()], i * 4); this.at.iForce!.set([drag, gravity], i * 2);
    if (extra) this.at.iKind!.set(extra, i * extra.length);
    const run = this.runs[this.runs.length - 1];
    if (run && i === run[1]) run[1]++; else this.runs.push([i, i + 1]);
  }
  /** Once a frame: sends what was written and draws no further than the last one alive. */
  flush(): void {
    // Ranges pile up until the mesh is next drawn: the upload clears them.
    for (const [from, to] of this.runs) for (const a of Object.values(this.at)) { a.addUpdateRange(from * a.itemSize, (to - from) * a.itemSize); a.needsUpdate = true; }
    this.runs = []; this.cursor = 0;
    while (this.top && this.death[this.top - 1]! <= clock.value) this.top--;
    (this.mesh.geometry as InstancedBufferGeometry).instanceCount = this.top;
    this.mesh.visible = this.top > 0;
  }
}

/** Chunky toon smoke: solid, dissolving, no sorting needed. */
const puffMaterial = () => new ShaderMaterial({
  uniforms: { uTime: clock },
  vertexShader: `${MOTION}
    varying vec3 vN, vP, vC; varying float vA, vSeed;
    void main(){ float a = age(); vA = a; vC = iCol; vSeed = iLife.w;
      if (a < 0. || a > 1.) { gl_Position = vec4(0., 0., 9., 1.); return; }
      float t = a * iLife.y; float s = iLife.z * (1. - pow(1. - min(a * 1.9, 1.), 3.)) * (1. - .3 * smoothstep(.55, 1., a));
      vec3 q = position; float w = sin(q.x * 5. + vSeed * 40.) * sin(q.y * 4. + vSeed * 17. + a * 2.) * sin(q.z * 5. + vSeed * 9.);
      q *= 1. + w * .17; float r = vSeed * 6.28 + a * 1.5; mat2 R = mat2(cos(r), -sin(r), sin(r), cos(r)); q.xz = R * q.xz; vec3 n = normal; n.xz = R * n.xz;
      vP = position; vN = normalize(normalMatrix * n); gl_Position = projectionMatrix * viewMatrix * vec4(travel(t) + q * s, 1.); }`,
  fragmentShader: `varying vec3 vN, vP, vC; varying float vA, vSeed;
    void main(){ vec3 n = normalize(vN);
      float h = sin(vP.x * 9. + vSeed * 30.) * sin(vP.y * 10. + vSeed * 11.) * sin(vP.z * 9. - vSeed * 23.) * .35 + .5 + (1. - abs(n.z)) * -.15;
      if (h < smoothstep(.62, 1., vA) * 1.0 - .02) discard;
      float light = smoothstep(-.2, .7, n.y * .72 - n.x * .35 + n.z * .28);
      vec3 hot = vec3(2.2, 1.8, 1.1), base = vC, shade = vC * vC * .5 + vC * .1;
      vec3 c = mix(shade, base * 1.15 + .1, light); c = mix(hot, c, smoothstep(.0, .24, vA + (1. - light) * .07));
      c += pow(1. - abs(n.z), 3.) * .22 * (base + .3);
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** kind: 0 droplet, 1 spark, 2 powder, 3 soap bubble, 4 shock ring lying on the water, 5 flash. */
const bitMaterial = () => new ShaderMaterial({
  uniforms: { uTime: clock },
  vertexShader: `${MOTION}
    attribute float iKind; varying vec2 vUv; varying vec3 vC; varying float vA, vK, vSeed;
    void main(){ float a = age(); vA = a; vC = iCol; vK = iKind; vSeed = iLife.w; vUv = position.xy * 2.;
      if (a < 0. || a > 1.) { gl_Position = vec4(0., 0., 9., 1.); return; }
      float t = a * iLife.y, s = iLife.z; vec3 p = travel(t);
      if (iKind == 4.) { s *= 1. - pow(1. - a, 2.6); gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(position.x, 0., -position.y) * s, 1.); return; }
      if (iKind == 3.) { p.x += sin(t * 2.3 + vSeed * 20.) * .28; p.z += cos(t * 1.9 + vSeed * 13.) * .28; s *= smoothstep(0., .12, a) * (1. + smoothstep(.96, 1., a) * .5); }
      else if (iKind == 5.) s *= .6 + a; else s *= 1. - a * a * .75;
      vec4 mv = viewMatrix * vec4(p, 1.); vec2 q = position.xy;
      if (iKind < 1.5) { vec3 v = (viewMatrix * vec4(iVel * exp(-iForce.x * t) - vec3(0., iForce.y * t, 0.), 0.)).xyz; float l = length(v.xy);
        vec2 d = l > .01 ? v.xy / l : vec2(0., 1.); float st = 1. + min(l * (iKind == 1. ? .13 : .05), 3.5); q = d * q.y * st + vec2(d.y, -d.x) * q.x / sqrt(st); }
      mv.xy += q * s; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vC; varying float vA, vK, vSeed;
    void main(){ float d = length(vUv); if (d > 1.) discard; vec4 o;
      if (vK == 0.) { float k = smoothstep(1., .8, d); vec3 c = mix(vC * .75, vC + .25, smoothstep(.9, -.6, vUv.y + d * .3)); c += smoothstep(.32, .1, length(vUv - vec2(-.3, .38))) * 1.2; o = vec4(c * k, k * .92); }
      else if (vK == 1.) { float k = smoothstep(1., 0., d); o = vec4((vC * 1.5 + k * k * 1.4) * k, k * .15) * (1. - vA * vA); }
      else if (vK == 2.) { float k = pow(1. - d, 1.4) * (1. - vA) * .75; o = vec4(vC * k, k); }
      else if (vK == 3.) { float rim = smoothstep(.55, .97, d) * smoothstep(1., .95, d); vec3 film = .5 + .5 * cos(6.28 * (d * .9 + vUv.y * .35 + vSeed + uTime * .12) + vec3(0., 2.1, 4.2));
        float hi = smoothstep(.2, .06, length(vUv - vec2(-.42, .45))) + smoothstep(.1, .03, length(vUv - vec2(.4, -.45))) * .6; float pop = 1. - smoothstep(.965, 1., vA);
        o = vec4((film * vC * rim * .95 + hi * .85 + film * .05) * pop, (rim * .35 + hi * .8 + .03) * pop); }
      else if (vK == 4.) { float w = mix(.32, .06, vA); float k = smoothstep(w, 0., abs(d - (1. - w))) * pow(1. - vA, 1.3); o = vec4((vC * .6 + .9) * k, k * .75); }
      else { float k = pow(1. - d, 2.2) * pow(1. - vA, 2.); o = vec4((vC + .8) * k * 2.4, k * .4); }
      gl_FragColor = vec4(o.rgb, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.a = o.a; }`,
  transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
});

/**
 * A shot drop: there are hundreds and each is a few pixels wide, so a ball of 80 triangles with the
 * size, the swirl of two whites and the shade of a little bath bomb.
 */
export function dropGeometry(): BufferGeometry {
  const g = new IcosahedronGeometry(0.82, 1).translate(0, 0.85, 0), at = g.getAttribute('position'), color = new BufferAttribute(new Float32Array(at.count * 3), 3);
  const white = new Color(0xffffff), pale = new Color(0xbff4ff), c = new Color();
  for (let i = 0; i < at.count; i++) {
    const swirl = Math.sin(Math.atan2(at.getZ(i), at.getX(i)) * 3 + at.getY(i) * 5.5);
    c.copy(swirl > 0 ? pale : white).multiplyScalar(0.9);
    color.setXYZ(i, c.r, c.g, c.b);
  }
  g.setAttribute('color', color);
  return g;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const POWDER: [number, number][] = [[0xff2f92, 0xffb3dc], [0x12c8ff, 0xb8f4ff], [0xff8a00, 0xffe14d], [0x8a3dff, 0xe0b8ff], [0x19d977, 0xd6ff7a]];

export class Fx {
  readonly group = new Group();
  /** 0..1, read by the camera rig. Decays by itself. */
  trauma = 0;
  /** With less motion nothing flashes: a blast keeps its powder, its water and its bubbles. */
  calm = false;
  private readonly puffs = new Pool(new IcosahedronGeometry(1, 2), puffMaterial(), 420);
  private readonly bits = new Pool(new PlaneGeometry(1, 1), bitMaterial(), 5000, ['iKind', 1]);
  private nextBlast = 0;
  private readonly white = new Color(1, 1, 1); private readonly water = new Color(0x9be8ff);
  constructor(private readonly field: WaterField, private readonly density = 1) { this.puffs.mesh.renderOrder = 1; this.bits.mesh.renderOrder = 5; this.group.add(this.puffs.mesh, this.bits.mesh); this.dark(); }
  /** Puts out what is left of the flashes: they live in uniforms every scene shares. */
  dark(): void { for (const c of blasts.light.value) c.setScalar(0); }

  private bit(kind: number, p: number[], v: number[], c: Color, life: number, size: number, drag: number, g: number, delay = 0) { this.bits.add(p, v, c, life, size, drag, g, delay, [kind]); }

  private lift_ = 0;
  /** Height of the water under whatever is emitted from now on. */
  set lift(y: number) { this.lift_ = y; this.puffs.lift = y; this.bits.lift = y; }

  /** The signature blast: flash, coloured powder, water crown, sparks, bubbles, and dye left in the water. */
  bathBomb(x: number, z: number, radius: number, palette: [number, number]): void {
    const a = new Color(palette[0]), b = new Color(palette[1]), k = radius / 4, n = (q: number) => Math.round(q * this.density * Math.min(1.6, Math.sqrt(k)));
    if (!this.calm) this.bit(5, [x, 1.2, z], [0, 0, 0], b, 0.22, radius * 3.4, 1, 0);
    this.bit(4, [x, 0.12, z], [0, 0, 0], b, 0.55, radius * 3.4, 1, 0); this.bit(4, [x, 0.14, z], [0, 0, 0], a, 0.8, radius * 2.5, 1, 0, 0.06);
    for (let i = 0; i < n(44); i++) {
      const t = rnd(0, 6.28), up = rnd(0.1, 1), r = rnd(4, 11) * k, c = Math.random() < 0.6 ? a : b;
      this.puffs.add([x + Math.cos(t) * 0.4, 0.5, z + Math.sin(t) * 0.4], [Math.cos(t) * r * (1.15 - up * 0.6), up * 9 * k, Math.sin(t) * r * (1.15 - up * 0.6)], c, rnd(0.6, 1.2), rnd(0.45, 1.0) * k, 3.4, -0.6, rnd(0, 0.05));
    }
    for (let i = 0; i < n(11); i++) { // comets trailing powder
      const t = (i / 11) * 6.28 + rnd(-0.2, 0.2), v = [Math.cos(t) * rnd(6, 10) * k, rnd(8, 14) * k, Math.sin(t) * rnd(6, 10) * k];
      for (let j = 0; j < 9; j++) { const q = j * 0.045, kk = 1.4, e = (1 - Math.exp(-kk * q)) / kk;
        this.puffs.add([x + v[0]! * e, 0.8 + v[1]! * e - 9 * q * q, z + v[2]! * e], [v[0]! * 0.06, v[1]! * 0.04, v[2]! * 0.06], j % 3 ? a : b, 0.75 - j * 0.03, (0.46 - j * 0.032) * k, 2, 0.8, q); }
    }
    for (let i = 0; i < n(110); i++) { const t = rnd(0, 6.28), s = rnd(3, 9) * k; this.bit(0, [x + Math.cos(t) * k, 0.2, z + Math.sin(t) * k], [Math.cos(t) * s, rnd(6, 15) * Math.sqrt(k), Math.sin(t) * s], i % 4 ? this.water : b, rnd(0.6, 1.2), rnd(0.14, 0.42), 0.7, 22); }
    for (let i = 0; i < n(60); i++) { const t = rnd(0, 6.28), s = rnd(9, 24) * k; this.bit(1, [x, 0.9, z], [Math.cos(t) * s, rnd(2, 15) * k, Math.sin(t) * s], i % 2 ? b : new Color(0xffe27a), rnd(0.25, 0.6), rnd(0.16, 0.36), 3, 8); }
    for (let i = 0; i < n(46); i++) this.bit(2, [x + rnd(-1, 1) * radius * 0.7, rnd(0.3, 2.4), z + rnd(-1, 1) * radius * 0.7], [rnd(-1, 1), rnd(0.4, 1.6), rnd(-1, 1)], Math.random() < 0.5 ? a : b, rnd(1.2, 2.4), rnd(0.8, 2.1) * k, 1, 0, rnd(0, 0.15));
    for (let i = 0; i < n(20); i++) this.bubble(x + rnd(-1, 1) * radius * 0.6, rnd(0.4, 2), z + rnd(-1, 1) * radius * 0.6, rnd(0.25, 0.95), rnd(0.05, 0.4));
    this.field.dye(x, z, radius * 1.25, a, 0.95); this.field.dye(x + rnd(-1, 1), z + rnd(-1, 1), radius * 0.6, b, 0.6);
    for (let i = 0; i < 7; i++) { const t = rnd(0, 6.28); this.field.dye(x + Math.cos(t) * radius, z + Math.sin(t) * radius, radius * rnd(0.2, 0.45), a, 0.8); }
    this.field.foam(x, z, radius * 1.5, 1, 1);
    const i = this.nextBlast++ % 2;
    blasts.at.value[i]!.set(x, 3 + this.lift_, z); blasts.light.value[i]!.copy(b).lerp(this.white, 0.3).multiplyScalar(this.calm ? 0 : 240 * k);
    this.trauma = Math.min(1, this.trauma + 0.45 * k);
  }
  /** A soft cloud of spray. */
  foam(x: number, y: number, z: number, size: number): void { this.bit(2, [x, y, z], [rnd(-0.6, 0.6), rnd(0.5, 2.2), rnd(-0.8, 0.2)], this.white, rnd(0.6, 1.1), size * 1.7, 2.5, 0.6); }
  bubble(x: number, y: number, z: number, size: number, delay = 0): void { this.bit(3, [x, y, z], [rnd(-0.5, 0.5), rnd(0.9, 2.2), rnd(-0.5, 0.5)], this.white, rnd(1, 2.6), size, 0.4, -0.3, delay); }
  /** One grime popping: goo blobs and a couple of bubbles. */
  splat(x: number, y: number, z: number, color: Color, size = 1): void {
    this.puffs.add([x, y, z], [0, 1.4, 0], color, 0.32, 0.5 * size, 3, 0);
    for (let i = 0; i < 6 * this.density; i++) { const t = rnd(0, 6.28); this.bit(0, [x, y, z], [Math.cos(t) * rnd(1.5, 4.5), rnd(2, 6.5), Math.sin(t) * rnd(1.5, 4.5)], color, rnd(0.35, 0.6), rnd(0.14, 0.32) * size, 0.8, 16); }
    if (Math.random() < 0.12) this.bubble(x, y + 0.3, z, rnd(0.18, 0.4) * size);
    this.field.foam(x, z, 0.6 * size, 0.6);
  }
  /** Droplets torn off the crest of a wave. */
  spray(x: number, y: number, z: number, vz: number): void {
    this.bit(0, [x, y, z], [rnd(-2, 2), rnd(2, 7), vz * rnd(0.5, 1.1)], Math.random() < 0.7 ? this.white : this.water, rnd(0.3, 0.6), rnd(0.12, 0.34), 1.2, 18);
  }
  sparkle(x: number, y: number, z: number, c: Color): void { for (let i = 0; i < 5; i++) { const t = rnd(0, 6.28); this.bit(1, [x, y, z], [Math.cos(t) * 5, rnd(1, 6), Math.sin(t) * 5], c, 0.28, 0.2, 2, 5); } }
  update(dt: number): void { this.trauma = Math.max(0, this.trauma - dt * 1.5); for (const c of blasts.light.value) c.multiplyScalar(Math.exp(-dt * 9)); this.puffs.flush(); this.bits.flush(); }
}
