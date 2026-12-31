/**
 * Chef Grasa on stage, standing in his frying pan. Which half the lid covers is told by shape and shadow,
 * not by colour: a great disc of steel in front of him and a hatched shade on the water below it. Once
 * split he is two in the one pan, one up with the fork and one crouched under the lid.
 */
import { Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Euler, Vector3, MeshStandardMaterial, type BufferGeometry } from 'three';
import { BARE_SECONDS, PUDDLE_HALF_L, PUDDLE_HALF_W } from '../../sim/boss/grease';
import { DURATIONS, type Boss } from '../../sim/boss/state';
import { HALF } from '../../sim/constants';
import type { Game } from '../../sim/state';
import { greaseBrow, greaseFace, greasePupils } from '../bosses';
import type { Forge } from '../forge';
import type { Fx } from '../fx';
import { dentedLid, GREASE, greaseBase, greaseFork, PAN_RADIUS, type GreasePiece } from '../greaseModels';
import { clock, flare, toyMaterial } from '../materials';
import { fuse } from '../sculpt';
import type { WaterField } from '../water';
import { smooth, type Offset } from './track';

const LEAVING = 1.6, CORN = 70, PUDDLES = 2, DROPS = 36;
/** How big each of him is, whole and halved, and how far apart the halves stand. */
const WHOLE = 1.48, HALVED = 1.06, APART = 2.35;
const LID_Z = 4.1, LID_Y = 2.15;
/** The pan floor, on which he stands. */
const FLOOR = 0.3;

/**
 * Frying oil: deep amber under, pale gold on top, a lit edge, a big hard glint and air rising through it.
 * All painted on an opaque skin, so it costs no more than any other toy.
 */
function oil(): { material: MeshStandardMaterial; glow: { value: number } } {
  const glow = { value: 0 };
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.14, metalness: 0.05 });
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = clock;
    s.uniforms.uGlow = glow;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOil;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOil = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uGlow; varying vec3 vOil;`)
      .replace('#include <opaque_fragment>', `
        vec3 n = normalize(normal);
        float facing = saturate(dot(n, normalize(vViewPosition)));
        outgoingLight *= .82 + .18 * facing;
        outgoingLight += diffuseColor.rgb * (.16 + uGlow) + vec3(1., .66, .08) * pow(1. - facing, 2.4) * 1.2;
        // Bubbles of air on their way up: one to a cell, in some cells only.
        vec2 q = vec2(vOil.x, vOil.y - uTime * .7) * 1.6;
        vec2 cell = floor(q);
        float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        if (h > .68 && vOil.z > 0.) {
          float d = length(fract(q) - .5 - (vec2(fract(h * 7.), fract(h * 13.)) - .5) * .4);
          float r = .1 + .2 * fract(h * 29.);
          float ring = smoothstep(r, r - .04, d) * (.25 + .75 * smoothstep(r * .45, r - .03, d));
          outgoingLight = mix(outgoingLight, vec3(1.25, 1.05, .55), ring * .7);
        }
        float big = dot(n, normalize(vec3(-.48, .6, .64))), small = dot(n, normalize(vec3(-.14, .5, .85)));
        outgoingLight = mix(outgoingLight, vec3(2.4), max(smoothstep(.956, .968, big), smoothstep(.99, .993, small)));
        #include <opaque_fragment>`);
    flare(s);
  };
  material.customProgramCacheKey = () => 'oil';
  return { material, glow };
}

const FLAT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
/** A plane lying on the water, under whatever floats on it. */
function onWater(uniforms: Record<string, { value: unknown }>, fragmentShader: string): Mesh {
  const mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms, vertexShader: FLAT, fragmentShader, transparent: true, depthWrite: false,
  }));
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

/** The shade of the lid, with a hard edge along the middle of the channel, deepest where no duck hides it. */
function shade(): { mesh: Mesh; side: { value: number }; strength: { value: number }; size: { value: [number, number] }; flock: { value: number } } {
  const side = { value: 1 }, strength = { value: 1 }, size = { value: [1, 1] as [number, number] }, flock = { value: 0.5 };
  const mesh = onWater({ uSide: side, uStrength: strength, uSize: size, uFlock: flock }, `uniform float uSide, uStrength, uFlock; uniform vec2 uSize; varying vec2 vUv;
    void main(){
      vec2 p = vUv * uSize;
      float inner = uSide > 0. ? p.x : uSize.x - p.x;
      float hatch = step(.6, fract((p.x * uSide + p.y) * .62));
      float edge = 1. - smoothstep(.18, .26, inner);
      // uv.y runs away from the player: heavier ahead of the flock and behind it.
      float ends = smoothstep(2.2, 4.5, abs(p.y - uFlock));
      vec3 c = mix(vec3(.01, .03, .13), vec3(.95, .98, 1.), edge);
      gl_FragColor = vec4(c, max(edge * .92, (.25 + hatch * .25) * (1. + ends * .55)) * smoothstep(0., .04, vUv.y) * uStrength);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`);
  return { mesh, side, strength, size, flock };
}

/**
 * A puddle of oil, long and ragged. While it is only falling, `land` grows from 0 and the shape fills up
 * with splashes; at 1 it lies there, shining.
 */
function puddle(): { mesh: Mesh; left: { value: number }; land: { value: number } } {
  const left = { value: 1 }, land = { value: 1 };
  const mesh = onWater({ uTime: clock, uLeft: left, uLand: land }, `uniform float uTime, uLeft, uLand; varying vec2 vUv;
    void main(){
      vec2 p = (vUv - .5) * 2.;
      float a = atan(p.y, p.x);
      float r = length(p) * (1. + .08 * sin(a * 3. + 1.7) + .06 * sin(a * 7. - 2.) + .035 * sin(a * 13. + uTime * 2.));
      if (r > .97) discard;
      float rim = smoothstep(.72, .83, r);
      vec2 g = vec2(p.x * 1.1, p.y * 3.5);
      float swirl = smoothstep(.55, 1., sin(g.x * 4. + sin(g.y * 1.7 + uTime * 1.6) * 2.) * sin(g.y * 2.3 - uTime));
      float glint = smoothstep(.22, .1, length((p - vec2(-.3, .3)) * vec2(1., 2.6))) + smoothstep(.14, .06, length((p - vec2(.25, -.45)) * vec2(1., 2.6)));
      vec3 c = mix(vec3(.9, .46, .0), vec3(.36, .15, .0), rim);
      c = mix(c, vec3(1., .86, .3), swirl * .65 * (1. - rim));
      c = mix(c, vec3(1.), min(1., glint) * .9);
      float alpha = .93 * min(1., uLeft * 1.6);
      if (uLand < 1.) {
        // Still on its way down: a bright outline, and blots where the first of it has landed.
        float blot = step(length(fract(g * .9 + .3 * sin(g.yx * 3.)) - .5), uLand * .62);
        alpha = max(smoothstep(.8, .88, r), blot * .9) * (.8 + .2 * sin(uTime * 18.));
        c = mix(c, vec3(1., .66, .02), smoothstep(.8, .88, r));
      }
      gl_FragColor = vec4(c, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`);
  mesh.scale.set(PUDDLE_HALF_W * 2.15, 1, PUDDLE_HALF_L * 2.1);
  return { mesh, left, land };
}

/** One drop with a face: the whole chef, or one of his halves. */
class Drop {
  readonly group = new Group();
  readonly pupils: Mesh;
  readonly brows: Mesh[];
  readonly stache: Record<'stacheLeft' | 'stacheRight', Group> = { stacheLeft: new Group(), stacheRight: new Group() };
  readonly hat = new Group();
  x = 0;
  /** 0 standing, 1 crouched under the lid. */
  low = 0;

  constructor(face: BufferGeometry, pupils: BufferGeometry, brows: BufferGeometry[], plain: MeshStandardMaterial) {
    this.pupils = new Mesh(pupils, plain);
    this.brows = brows.map((b) => new Mesh(b, plain));
    this.group.add(new Mesh(face, plain), this.pupils, ...this.brows, this.stache.stacheLeft, this.stache.stacheRight);
  }
}

export class GreaseShow {
  readonly group = new Group();
  private readonly skin = oil();
  private readonly plain = toyMaterial();
  private readonly metal = toyMaterial({ metalness: 0.45, roughness: 0.22, rim: 0.5 });
  private drops: Drop[] = [];
  private readonly lid = new Group();
  private readonly lids: Mesh[] = [];
  private readonly fork = new Group();
  private readonly pan = new Group();
  private readonly drips: InstancedMesh;
  private readonly shade = shade();
  private readonly puddles = Array.from({ length: PUDDLES }, puddle);
  private readonly corn: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly euler = new Euler();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private ordered = false;
  private leaving = 0;
  private burst = 0;
  private lidX = 0;
  private forkAt = new Vector3();
  private dip = 0;
  private shown = 0;
  /** Where the hits count double, for the sign that says so. */
  readonly target = new Vector3();

  constructor(private readonly forge: Forge, private readonly water: WaterField) {
    const amber = toyMaterial({ roughness: 0.12, rim: 1.2, bleed: 0.5 });
    amber.vertexColors = false;
    amber.color.setHex(0xf29200);
    this.drips = new InstancedMesh(new SphereGeometry(0.2, 10, 8), amber, DROPS);
    this.drips.frustumCulled = false;
    const lumps = [...Array(4)].map((_, i) => {
      const g = new SphereGeometry(0.17 - (i % 2) * 0.03, 8, 6);
      g.translate(Math.cos(i * 1.7) * 0.13, Math.sin(i * 2.3) * 0.1, Math.sin(i * 1.7) * 0.13);
      return g;
    });
    const popcorn = toyMaterial({ bleed: 0.4 });
    popcorn.vertexColors = false;
    popcorn.color.setHex(0xfff3c4);
    this.corn = new InstancedMesh(fuse(...lumps), popcorn, CORN);
    this.corn.frustumCulled = false;
    this.group.add(this.shade.mesh, ...this.puddles.map((p) => p.mesh), this.drips, this.lid, this.fork, this.pan, this.corn);
    this.group.visible = false;
  }

  /** Sculpted the first time he is needed: no other level has to wait for him. */
  summon(): void {
    if (this.ordered) return;
    this.ordered = true;
    const face = fuse(...greaseFace(false)), pupils = greasePupils(), brows = [greaseBrow(-1), greaseBrow(1)];
    this.drops = [0, 1].map(() => new Drop(face, pupils, brows, this.plain));
    for (const d of this.drops) this.group.add(d.group, d.hat);
    const order = (piece: GreasePiece, use: (g: BufferGeometry) => void) => this.forge.order(['grease', piece], use, false);
    order('body', (g) => { for (const d of this.drops) { const m = new Mesh(g, this.skin.material); m.castShadow = true; d.group.add(m); } });
    for (const piece of ['stacheLeft', 'stacheRight'] as const) order(piece, (g) => { for (const d of this.drops) d.stache[piece].add(new Mesh(g, this.plain)); });
    order('hat', (g) => { for (const d of this.drops) { const m = new Mesh(g, this.plain); m.castShadow = true; d.hat.add(m); } });
    for (const stage of [0, 1, 2] as const) {
      const m = new Mesh(dentedLid(stage), this.metal);
      m.castShadow = true;
      this.lids.push(m);
      this.lid.add(m);
    }
    for (const [holder, geometry] of [[this.fork, greaseFork()], [this.pan, greaseBase()]] as const) {
      const m = new Mesh(geometry, this.metal);
      m.castShadow = m.receiveShadow = true;
      holder.add(m);
    }
  }

  load(game: Game): void {
    if (game.level.boss === 'grease') this.summon();
    this.leaving = this.burst = this.dip = this.shown = 0;
    this.corn.count = 0;
    this.group.visible = false;
  }

  depart(): void { this.leaving = LEAVING; this.burst = 0.001; }

  update(game: Game, at: Offset, dt: number, time: number, fx: Fx, calm: boolean): void {
    const boss = game.boss;
    if (!this.ordered || !boss || boss.id !== 'grease' || boss.mood === 'waiting' || (boss.mood === 'beaten' && this.leaving <= 0)) { this.group.visible = false; return; }
    this.group.visible = true;
    this.group.position.set(boss.x + at.x, at.y, -boss.s);
    const t = boss.time, mood = boss.mood, ahead = boss.s - game.flock.s;
    const ease = 1 - Math.exp(-dt * 9);
    if (mood === 'beaten') this.leaving -= dt;
    const gone = mood === 'beaten' ? 1 - Math.max(0, this.leaving) / LEAVING : 0;

    // Up from the water with a bounce; down the drain at the end.
    let rise = 0;
    if (mood === 'entering') {
      const u = Math.min(1, t / 1.2), back = 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;
      rise = -7 * (1 - back);
    }
    const split = boss.phase !== 2 ? 0 : mood === 'rage' ? smooth((t - 0.4) / 0.9) : mood === 'dying' ? 1 - smooth(t / 0.9) : mood === 'beaten' ? 0 : 1;
    const open = mood === 'open', telling = mood === 'tell';
    const bubbling = boss.phase === 2 && boss.swap <= DURATIONS.tell && mood !== 'rage' && mood !== 'dying' && mood !== 'beaten';

    this.drops.forEach((d, i) => {
      const side = i ? 1 : -1;
      d.group.visible = i === 0 || split > 0.01;
      const under = split > 0.5 && side === boss.lid;
      d.low += ((under && !open ? 1 : 0) - d.low) * ease;
      d.x = side * APART * split;
      const size = WHOLE + (HALVED - WHOLE) * split, breathe = Math.sin(time * 2.2 + i * 2) * 0.025;
      const squash = 1 + breathe - d.low * 0.16 + (mood === 'rage' ? Math.sin(t * 20) * 0.09 : 0) - (open ? 0.07 : 0);
      const sway = Math.sin(time * 1.6) * 0.035;
      d.group.position.set(d.x, rise - gone * 5 + FLOOR + d.x * sway, 0);
      d.group.scale.set(size / Math.sqrt(squash), size * squash * (1 - gone), size / Math.sqrt(squash));
      // Vain as they come: he turns to show one profile and then the other.
      let yaw = Math.sin(time * 0.8 + i) * 0.16 * (1 - d.low), roll = Math.sin(time * 1.3 + i * 3) * 0.04 + sway, pitch = -0.16;
      if (telling && boss.move === 'fork' && !under) { roll = boss.side * -0.1; pitch = -0.3; }
      if (mood === 'strike' && boss.move === 'fork') pitch = 0.2;
      if (open) pitch = 0.3;
      if (mood === 'rage' && !calm) roll = Math.sin(t * 42) * 0.1;
      if (mood === 'dying') yaw = t * t * 2.2 * (1 - split);
      d.group.rotation.set(pitch, yaw, roll);
      const brow = open ? -0.3 : boss.phase === 2 || telling ? 0.24 : 0.02;
      for (const [k, b] of d.brows.entries()) {
        b.rotation.z = (k ? -1 : 1) * brow * 0.6;
        // Turned about its own middle, not about his feet.
        this.spot.set(k ? 0.45 : -0.45, GREASE.eyeY + 0.4, GREASE.eyeZ);
        b.position.copy(this.spot).sub(this.spot.applyEuler(b.rotation));
      }
      // Crouched, he peeps sideways at how the other one is doing.
      const look = d.low > 0.5 ? -side * 0.15 : open ? Math.cos(time * 9) * 0.09 : Math.max(-1, Math.min(1, (game.flock.x - boss.x - d.x) / 3.5)) * 0.12;
      d.pupils.position.set(look, open ? Math.sin(time * 9) * 0.09 : -0.02, 0);
      // Halved, each one keeps his half of the moustache.
      d.stache.stacheLeft.visible = split < 0.5 || i === 0;
      d.stache.stacheRight.visible = split < 0.5 || i === 1;
      const twitch = Math.sin(time * 3.1 + i) * 0.05 + (Math.sin(time * 1.3) > 0.9 ? Math.sin(time * 30) * 0.1 : 0);
      d.stache.stacheLeft.rotation.z = twitch * 0.4;
      d.stache.stacheRight.rotation.z = -twitch * 0.4;
      // The one about to come out says so with a boil.
      if (under && bubbling && Math.random() < dt * 40) { fx.lift = at.y; fx.bubble(boss.x + at.x + d.x + (Math.random() - 0.5) * 3, 0.5 + Math.random() * 2, -boss.s + 3.6, 0.3 + Math.random() * 0.5); }
    });

    this.skin.material.color.setRGB(1, boss.phase === 2 ? 0.8 : 1, boss.phase === 2 ? 0.82 : 1);
    this.skin.glow.value = (calm ? 0 : boss.flash * Math.max(0, Math.sin(time * 40)) * 0.16) + (open ? 0.14 + Math.sin(time * 12) * 0.12 : 0);

    // The one standing holds the fork.
    const up = split > 0.5 ? this.drops[boss.lid > 0 ? 0 : 1]! : this.drops[0]!;
    this.drops.forEach((d, i) => {
      const top = d.group.scale.y * (GREASE.tipY - 0.3 - d.low * 0.5);
      d.hat.visible = d.group.visible && mood !== 'beaten';
      if (mood === 'dying' && t > 1) {
        const u = t - 1;
        d.hat.position.set(d.x + u * (i ? -2.4 : 2.4), d.group.position.y + top + u * 7 - u * u * 3.5, 0);
        d.hat.rotation.z = -0.14 - u * 7;
      } else if (mood !== 'beaten') {
        d.hat.position.set(d.x + 0.18, d.group.position.y + top, -0.5 + d.low * 0.5);
        d.hat.rotation.z = -0.14 + Math.sin(time * 2.2 + i) * 0.03 + d.low * (i ? 0.3 : -0.3);
      }
      d.hat.scale.setScalar(WHOLE + (HALVED - WHOLE) * split);
    });

    this.drawLid(boss, rise, split, time, ease);
    this.drawFork(boss, rise, up.x, ahead, time, dt);
    this.drawPan(boss, rise, split, gone, time);
    this.drawWater(boss, ahead);
    this.drawSpill(boss, ahead, time);
    if (boss.mood !== 'dying' && boss.mood !== 'beaten') {
      // Foam where the rim of the pan meets the water.
      const a = time * 7, wide = PAN_RADIUS * (1 + split * 0.14);
      for (const turn of [0, 2.2, 4.4]) this.water.foam(boss.x + at.x + Math.cos(a + turn) * (wide + 0.3), -boss.s + Math.sin(a + turn) * (PAN_RADIUS + 0.3), 0.9, 0.5);
    }
    this.drawCorn(dt);

    this.target.set(boss.x + at.x + up.x, at.y + 3.6, -boss.s + 2.5);
    if (mood === 'entering') {
      const x = boss.x + at.x, z = -boss.s;
      this.water.foam(x, z, 5.5, 0.35);
      if (t < 1.2 && Math.random() < 0.7) { fx.lift = at.y; fx.spray(x + (Math.random() - 0.5) * 6, 0.4, z + (Math.random() - 0.5) * 3, 6); }
    }
  }

  private drawLid(boss: Boss, rise: number, split: number, time: number, ease: number): void {
    const mood = boss.mood;
    // It trembles before changing hands, or sides.
    const warned = (mood === 'tell' && boss.move === 'swap') || (boss.phase === 2 && boss.swap <= DURATIONS.tell && mood !== 'rage' && mood !== 'dying');
    const want = boss.lid * (2.6 - split * 0.3);
    this.lidX += (want - this.lidX) * (mood === 'entering' ? 1 : ease * 1.4);
    // Lowered while the fork is stuck: laid back on the water, out of the way.
    this.dip += ((mood === 'open' || mood === 'dying' ? 1 : 0) - this.dip) * ease;
    const jitter = warned ? Math.sin(time * 48) * 0.16 : 0, travel = Math.min(1, Math.abs(want - this.lidX) / 4);
    // Lower and smaller once split, so hat and eyes of the one behind it show over the rim.
    const y = LID_Y - split * 0.95;
    this.lid.position.set(this.lidX + jitter, rise + y * (1 - this.dip) + 0.15 + travel * 2.4 - (mood === 'dying' ? boss.time * 0.8 : 0), LID_Z + this.dip * 0.9);
    this.lid.rotation.set(-0.3 - this.dip * 1.2, -boss.lid * 0.12, jitter * 0.5);
    this.lid.scale.setScalar(1 - split * 0.18);
    let stage = Math.min(2, Math.floor(boss.dent * 3));
    if (boss.bare > 0) {
      // Off it goes, spinning, lands flat beside the pan and is fetched back.
      const u = 1 - boss.bare / BARE_SECONDS, out = smooth(u / 0.4), back = smooth((u - 0.7) / 0.3), away = out * (1 - back);
      this.lid.position.x += boss.lid * away * 1.6;
      this.lid.position.y += Math.sin(Math.PI * Math.min(1, u / 0.4)) * 4.5 + Math.sin(Math.PI * back) * 1.5 - away * (y - 0.3);
      this.lid.position.z += away * 2.2;
      this.lid.rotation.set(-0.3 - away * 1.25, away * 0.4, boss.lid * -out * Math.PI * 4);
      stage = 2;
    }
    this.lids.forEach((m, i) => { m.visible = i === stage; });
    // Each knock that bends it makes it ring on its handle.
    if (stage > this.shown) this.lid.rotation.z += 0.4;
    this.shown = stage;
    this.lid.visible = mood !== 'beaten';
  }

  private drawFork(boss: Boss, rise: number, holder: number, ahead: number, time: number, dt: number): void {
    const mood = boss.mood, t = boss.time, striking = boss.move === 'fork' && (mood === 'tell' || mood === 'strike' || mood === 'open');
    const free = -boss.lid;
    let x = holder + free * 3.7, y = 0.4 + Math.sin(time * 1.7) * 0.15, z = 1.2, roll = Math.PI - free * 0.14, size = 0.82, quick = 7;
    if (striking) {
      x = boss.marks[0]! - boss.x;
      z = ahead;
      size = 1.05;
      roll = 0;
      if (mood === 'tell') { y = 6.2 + Math.sin(time * 34) * 0.12; quick = 10; }
      else { y = -0.35; quick = mood === 'strike' ? 30 : 14; if (mood === 'open') roll = Math.sin(t * 24) * 0.09 * Math.exp(-t * 2.5); }
    }
    if (mood === 'dying' || mood === 'beaten') y -= 4 * t;
    const k = 1 - Math.exp(-dt * quick);
    this.forkAt.x += (x - this.forkAt.x) * k;
    this.forkAt.y += (y - this.forkAt.y) * k;
    this.forkAt.z += (z - this.forkAt.z) * k;
    const flipped = roll > 1.5 ? 4.6 : 0;
    this.fork.position.set(this.forkAt.x, this.forkAt.y + rise + flipped, this.forkAt.z);
    this.fork.rotation.z = roll;
    this.fork.scale.setScalar(size);
    this.fork.visible = mood !== 'beaten';
  }

  /** He rides it, rocking. At the end it flips over, shakes and bursts. */
  private drawPan(boss: Boss, rise: number, split: number, gone: number, time: number): void {
    const dying = boss.mood === 'dying' ? boss.time / DURATIONS.dying : 0;
    const flip = smooth((dying - 0.55) / 0.35);
    this.pan.position.set(Math.sin(time * 40) * dying * 0.2, rise + Math.sin(time * 2.3) * 0.06 + flip * 8, flip * 1.5);
    this.pan.rotation.set(flip * Math.PI * 1.15, 0, Math.sin(time * 1.6) * 0.035);
    this.pan.scale.set(1 + split * 0.14, 1, 1);
    this.pan.visible = boss.mood !== 'beaten' && gone === 0;
  }

  private drawWater(boss: Boss, ahead: number): void {
    const live = boss.mood !== 'dying' && boss.mood !== 'beaten';
    const length = ahead + 10, wide = HALF - 0.05;
    this.shade.mesh.visible = live;
    this.shade.side.value = boss.lid;
    this.shade.strength.value = boss.mood === 'open' || boss.bare > 0 ? 0.25 : 1;
    // It slides across the water ahead of the lid, to show where it is going.
    const moving = boss.mood === 'tell' && boss.move === 'swap' ? smooth(boss.time / DURATIONS.tell)
      : boss.phase === 2 && boss.swap <= DURATIONS.tell && boss.mood !== 'rage' ? smooth(1 - boss.swap / DURATIONS.tell) : 0;
    this.shade.size.value = [wide, length];
    // From 3 behind him towards the player; the flock is `ahead` from him.
    this.shade.flock.value = length - (ahead + 3);
    this.shade.mesh.scale.set(wide, 1, length);
    this.shade.mesh.position.set(boss.lid * (wide / 2) * (1 - 2 * moving) - boss.x, 0.1, length / 2 - 3);
  }

  /** Oil on its way down, and then lying there: the same shape the flock skids on. */
  private drawSpill(boss: Boss, ahead: number, time: number): void {
    const live = boss.mood !== 'dying' && boss.mood !== 'beaten';
    const falling = live && boss.mood === 'tell' && boss.move === 'oil';
    this.puddles.forEach((p, i) => {
      const lying = live ? boss.puddles[i] : undefined;
      const x = lying ? lying.x : falling ? boss.marks[i] : undefined;
      p.mesh.visible = x !== undefined;
      if (x === undefined) return;
      p.left.value = lying ? lying.time : 1;
      p.land.value = lying ? 1 : Math.min(0.99, boss.time / DURATIONS.tell);
      p.mesh.position.set(x - boss.x, 0.14 + i * 0.01, ahead);
    });
    this.drips.count = falling ? DROPS : 0;
    for (let i = 0; i < this.drips.count; i++) {
      // Spread along each puddle, falling one after another.
      const k = i % PUDDLES, along = ((i * 0.618) % 1) * 2 - 1, u = (time * 1.8 + i * 0.137) % 1;
      this.spot.set(boss.marks[k]! - boss.x + Math.sin(i * 7.3) * PUDDLE_HALF_W * 0.55 * (1 - Math.abs(along) * 0.6), 6.5 * (1 - u * u) + 0.2, ahead + along * PUDDLE_HALF_L * 0.85);
      this.turn.identity();
      this.size.set(0.65, 2 + u * 3, 0.65);
      this.drips.setMatrixAt(i, this.matrix.compose(this.spot, this.turn, this.size));
    }
    this.drips.instanceMatrix.needsUpdate = true;
  }

  /** The pan goes off like a pan of popcorn. */
  private drawCorn(dt: number): void {
    if (!this.burst) return;
    this.burst += dt;
    const u = this.burst - 0.001;
    this.corn.count = u < 2.6 ? CORN : 0;
    for (let i = 0; i < this.corn.count; i++) {
      const a = i * 2.4, out = 2 + (i % 7), lift = 6 + ((i * 13) % 11);
      this.spot.set(this.pan.position.x + Math.cos(a) * out * u, Math.max(0.2, this.pan.position.y + lift * u - 9 * u * u), this.pan.position.z + Math.sin(a) * out * u + u * 3);
      this.turn.setFromEuler(this.euler.set(u * 6 + i, i * 1.3, u * 4));
      this.size.setScalar((1.3 + (i % 3) * 0.3) * Math.max(0, 1 - Math.max(0, u - 2) / 0.6));
      this.corn.setMatrixAt(i, this.matrix.compose(this.spot, this.turn, this.size));
    }
    this.corn.instanceMatrix.needsUpdate = true;
  }
}
