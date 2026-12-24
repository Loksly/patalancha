/**
 * Chef Grasa on stage. Which half the lid covers is told by shape and shadow, not by colour: a great disc
 * of steel in front of him and a hatched shade on the water below it. Once split he is two, one up with
 * the fork and one crouched under the lid.
 */
import { Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, SphereGeometry, Euler, Vector3, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { PUDDLE_RADIUS } from '../../sim/boss/grease';
import { DURATIONS, type Boss } from '../../sim/boss/state';
import { HALF } from '../../sim/constants';
import type { Game } from '../../sim/state';
import { greaseBrow, greaseFace, greasePupils } from '../bosses';
import type { Forge } from '../forge';
import type { Fx } from '../fx';
import { GREASE, greaseBubbles, greaseFork, greaseLid, greasePan, type GreasePiece } from '../greaseModels';
import { clock, toyMaterial } from '../materials';
import { fuse } from '../sculpt';
import type { WaterField } from '../water';
import { smooth, type Offset } from './track';

const LEAVING = 1.6, CORN = 70, PUDDLES = 2;
/** How big each of him is, whole and halved, and how far apart the halves stand. */
const WHOLE = 1.3, HALVED = 0.98, APART = 2.45;
const LID_Z = 3.6, LID_Y = 2.1;

/** Flat on the water: a shade with a hard edge along the middle of the channel. */
function shade(): { mesh: Mesh; side: { value: number }; strength: { value: number }; size: { value: [number, number] } } {
  const side = { value: 1 }, strength = { value: 1 }, size = { value: [1, 1] as [number, number] };
  const mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: { uSide: side, uStrength: strength, uSize: size }, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uSide, uStrength; uniform vec2 uSize; varying vec2 vUv;
      void main(){
        vec2 p = vUv * uSize;
        float inner = uSide > 0. ? p.x : uSize.x - p.x;
        float hatch = step(.62, fract((p.x * uSide + p.y) * .62));
        float edge = 1. - smoothstep(.16, .24, inner);
        float fade = smoothstep(0., .12, vUv.y);
        vec3 c = mix(vec3(.02, .05, .16), vec3(.95, .98, 1.), edge);
        gl_FragColor = vec4(c, max(edge * .9, .26 + hatch * .24) * fade * uStrength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return { mesh, side, strength, size };
}

/** A puddle of oil: a golden blob with rings crawling on it. */
function puddle(): { mesh: Mesh; left: { value: number } } {
  const left = { value: 1 };
  const mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: { uTime: clock, uLeft: left }, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime, uLeft; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - .5) * 2.;
        float a = atan(p.y, p.x);
        float r = length(p) * (1. + .09 * sin(a * 5. + 1.7) + .05 * sin(a * 9. - uTime * 2.));
        if (r > .92) discard;
        float rim = smoothstep(.72, .8, r);
        float ring = smoothstep(.7, 1., sin(r * 16. - uTime * 3.));
        float glint = smoothstep(.3, .1, length(p - vec2(-.3, .25)));
        vec3 c = mix(vec3(.78, .48, .02), vec3(.3, .16, .0), rim);
        c = mix(c, vec3(1., .93, .6), max(ring * .45 * (1. - rim), glint * .85));
        gl_FragColor = vec4(c, .86 * min(1., uLeft * 2.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 1;
  mesh.scale.setScalar(PUDDLE_RADIUS * 2.3);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, left };
}

/** One drop with a face: the whole chef, or one of his halves. */
class Drop {
  readonly group = new Group();
  readonly pupils: Mesh;
  readonly brows: Mesh[];
  readonly stache: Record<'stacheLeft' | 'stacheRight', Group> = { stacheLeft: new Group(), stacheRight: new Group() };
  x = 0;
  /** 0 standing, 1 crouched under the lid. */
  low = 0;

  constructor(face: BufferGeometry, pupils: BufferGeometry, brows: BufferGeometry[], readonly skin: MeshStandardMaterial, bubbles: BufferGeometry, plain: MeshStandardMaterial) {
    this.pupils = new Mesh(pupils, plain);
    this.brows = brows.map((b) => new Mesh(b, plain));
    this.group.add(new Mesh(face, plain), this.pupils, ...this.brows, new Mesh(bubbles, plain), this.stache.stacheLeft, this.stache.stacheRight);
  }
}

export class GreaseShow {
  readonly group = new Group();
  private readonly skin = toyMaterial({ roughness: 0.1, rim: 1.1, bleed: 0.34 });
  private readonly plain = toyMaterial();
  private readonly metal = toyMaterial({ metalness: 0.45, roughness: 0.22, rim: 0.5 });
  private drops: Drop[] = [];
  private readonly lid = new Group();
  private readonly fork = new Group();
  private readonly pan = new Group();
  private readonly hat = new Group();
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
  /** Where the hits count double, for the sign that says so. */
  readonly target = new Vector3();

  constructor(private readonly forge: Forge, private readonly water: WaterField) {
    this.skin.transparent = true;
    this.skin.opacity = 0.86;
    this.skin.emissive.setHex(0x4a2400);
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
    this.group.add(this.shade.mesh, ...this.puddles.map((p) => p.mesh), this.lid, this.fork, this.pan, this.hat, this.corn);
    this.group.visible = false;
  }

  /** Sculpted the first time he is needed: no other level has to wait for him. */
  private build(): void {
    this.ordered = true;
    const face = fuse(...greaseFace(false)), pupils = greasePupils(), brows = [greaseBrow(-1), greaseBrow(1)], bubbles = greaseBubbles();
    this.drops = [0, 1].map(() => new Drop(face, pupils, brows, this.skin, bubbles, this.plain));
    for (const d of this.drops) this.group.add(d.group);
    const order = (piece: GreasePiece, use: (g: BufferGeometry) => void) => this.forge.order(['grease', piece], use, false);
    order('body', (g) => { for (const d of this.drops) { const m = new Mesh(g, this.skin); m.renderOrder = 1; m.castShadow = true; d.group.add(m); } });
    for (const piece of ['stacheLeft', 'stacheRight'] as const) order(piece, (g) => { for (const d of this.drops) d.stache[piece].add(new Mesh(g, this.plain)); });
    order('hat', (g) => { const m = new Mesh(g, this.plain); m.castShadow = true; this.hat.add(m); });
    for (const [holder, geometry] of [[this.lid, greaseLid()], [this.fork, greaseFork()], [this.pan, greasePan()]] as const) {
      const m = new Mesh(geometry, this.metal);
      m.castShadow = true;
      holder.add(m);
    }
  }

  load(game: Game): void {
    if (game.level.boss === 'grease' && !this.ordered) this.build();
    this.leaving = this.burst = this.dip = 0;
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
      const squash = 1 + breathe - d.low * 0.42 + (mood === 'rage' ? Math.sin(t * 20) * 0.09 : 0) - (open ? 0.07 : 0);
      d.group.position.set(d.x, rise - gone * 5, 0);
      d.group.scale.set(size / Math.sqrt(squash), size * squash * (1 - gone), size / Math.sqrt(squash));
      // Vain as they come: he turns to show one profile and then the other.
      let yaw = Math.sin(time * 0.8 + i) * 0.16, roll = Math.sin(time * 1.3 + i * 3) * 0.04, pitch = -0.16;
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
      const look = open ? Math.cos(time * 9) * 0.09 : Math.max(-1, Math.min(1, (game.flock.x - boss.x - d.x) / 3.5)) * 0.12;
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

    this.skin.color.setRGB(1, boss.phase === 2 ? 0.82 : 1, boss.phase === 2 ? 0.8 : 1);
    this.skin.emissiveIntensity = 1 + (calm ? 0 : boss.flash * Math.max(0, Math.sin(time * 40)) * 0.9) + (open ? 0.6 + Math.sin(time * 12) * 0.5 : 0);

    // The one standing wears the hat and holds the fork.
    const up = split > 0.5 ? this.drops[boss.lid > 0 ? 0 : 1]! : this.drops[0]!;
    const top = up.group.scale.y * (GREASE.tipY - 0.3);
    if (mood === 'dying' && t > 1) {
      const u = t - 1;
      this.hat.position.set(u * 2.4, up.group.position.y + top + u * 7 - u * u * 3.5, 0);
      this.hat.rotation.z = -0.14 - u * 7;
    } else if (mood !== 'beaten') {
      this.spot.set(up.x + 0.18, up.group.position.y + top, up.group.position.z - 0.5);
      this.hat.position.lerp(this.spot, mood === 'entering' || mood === 'idle' && t < 0.02 ? 1 : ease * 2);
      this.hat.rotation.z = -0.14 + Math.sin(time * 2.2) * 0.03;
    }
    this.hat.scale.setScalar(WHOLE + (HALVED - WHOLE) * split);
    this.hat.visible = gone < 0.6;

    this.drawLid(boss, rise, split, time, ease);
    this.drawFork(boss, rise, up.x, ahead, time, dt);
    this.drawPan(boss, rise, gone, time);
    this.drawWater(boss, ahead);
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
    const want = boss.lid * (2.6 - split * 0.15);
    this.lidX += (want - this.lidX) * (mood === 'entering' ? 1 : ease * 1.4);
    // Lowered while the fork is stuck: laid back on the water, out of the way.
    this.dip += ((mood === 'open' || mood === 'dying' ? 1 : 0) - this.dip) * ease;
    const jitter = warned ? Math.sin(time * 48) * 0.16 : 0, travel = Math.min(1, Math.abs(want - this.lidX) / 4);
    this.lid.position.set(this.lidX + jitter, rise + LID_Y * (1 - this.dip) + 0.15 + travel * 2.4 - (mood === 'dying' ? boss.time * 0.8 : 0), LID_Z + this.dip * 0.9);
    this.lid.rotation.set(-0.3 - this.dip * 1.2, -boss.lid * 0.12, jitter * 0.5);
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

  private drawPan(boss: Boss, rise: number, gone: number, time: number): void {
    const dying = boss.mood === 'dying' ? boss.time / DURATIONS.dying : 0;
    this.pan.position.set(-boss.lid * 3 + Math.sin(time * 1.1) * 0.3, rise + 7.8 + Math.sin(time * 2.3) * 0.35 + dying * 1.2, -1);
    // It flips over, shakes and bursts.
    this.pan.rotation.set(0.55 + dying * dying * 12 + Math.sin(time * 1.7) * 0.08, 0, Math.sin(time * 1.3) * 0.15 + Math.sin(time * 40) * dying * 0.2);
    this.pan.scale.setScalar(1 + dying * 0.35);
    this.pan.visible = boss.mood !== 'beaten' && gone === 0;
  }

  private drawWater(boss: Boss, ahead: number): void {
    const live = boss.mood !== 'dying' && boss.mood !== 'beaten';
    const length = ahead + 9, wide = HALF - 0.05;
    this.shade.mesh.visible = live;
    this.shade.side.value = boss.lid;
    this.shade.strength.value = boss.mood === 'open' ? 0.25 : 1;
    // It slides across the water ahead of the lid, to show where it is going.
    const moving = boss.mood === 'tell' && boss.move === 'swap' ? smooth(boss.time / DURATIONS.tell)
      : boss.phase === 2 && boss.swap <= DURATIONS.tell && boss.mood !== 'rage' ? smooth(1 - boss.swap / DURATIONS.tell) : 0;
    this.shade.size.value = [wide, length];
    this.shade.mesh.scale.set(wide, 1, length);
    this.shade.mesh.position.set(boss.lid * (wide / 2) * (1 - 2 * moving) - boss.x, 0.14, length / 2 - 3);
    this.puddles.forEach((p, i) => {
      const at = live ? boss.puddles[i] : undefined;
      p.mesh.visible = !!at;
      if (!at) return;
      p.left.value = at.time;
      p.mesh.position.set(at.x - boss.x, 0.17 + i * 0.01, boss.s - at.s);
    });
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
