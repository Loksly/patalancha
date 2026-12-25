/**
 * Pelukraken on stage. He comes in with the lights out, preens between blows, throws his braids down the
 * channel and his yarn at the flock, gets more dishevelled the longer it goes on, and ends as the cleanest
 * pompom in the pool. It only reads the fight from the sim. With less motion nothing shakes or flashes.
 */
import { Group, InstancedMesh, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Vector3, type BufferGeometry } from 'three';
import { BRAID_AHEAD, mess } from '../../sim/boss/hair';
import { DURATIONS, type Boss, type Braid } from '../../sim/boss/state';
import type { Game } from '../../sim/state';
import type { Forge } from '../forge';
import type { Fx } from '../fx';
import { EYE, LIE, type KrakenPiece } from '../krakenModels';
import { TUB } from '../tub';
import { FLOOR } from './cascade';
import type { WaterField } from '../water';
import { Puppet, stand, type Arm, type Look } from './kraken';
import { smooth, type Offset } from './track';

const BASE: Look = { eyes: 'half', mouth: 'smug', left: 'rest', right: 'rest', lift: 0, frown: 0, mess: 0, cap: 'head' };
/** Preening, more desperate with every step. */
const PREEN: Partial<Look>[] = [
  { eyes: 'shut', mouth: 'pout', right: 'comb', left: 'mirror', lift: 0.2, frown: -0.3 },
  { eyes: 'half', mouth: 'pout', right: 'comb', lift: 0.3 },
  { eyes: 'open', mouth: 'grit', right: 'comb', left: 'mirror', frown: -0.45, lift: 0.3 },
  { eyes: 'wide', mouth: 'wail', right: 'comb', left: 'mirror', frown: -0.85, lift: 0.3 },
];
const AGHAST: Partial<Look> = { eyes: 'wide', mouth: 'scream', lift: 0.5, frown: -0.75 };
/** The entrance: dark, eyes in it, and at `LIGHTS` the lights come back on him. */
const LIGHTS = 1.3, GREETING = 3.4;
/** Seconds the pompom stays on after the fight. */
const LEAVING = 9;
const FLYING = 24, CURLS = 8, LOOPS = 5;

interface Flier { x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; life: number }
/** A braid lying down the channel, and the one it stands for. */
interface Lying { mesh: Mesh; of: Braid | null; side: number; hp: number; hurt: number; gone: number }

const side = (x: number): -1 | 1 => (x < 0 ? -1 : 1);
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

export class KrakenShow {
  readonly group = new Group();
  /** Where the hits count: the middle of his face. */
  readonly target = new Vector3();
  private readonly puppet: Puppet;
  private readonly body = new Group();
  private readonly pompom: Mesh;
  private readonly foam: InstancedMesh;
  private readonly splash: InstancedMesh;
  private readonly lying: Lying[];
  private readonly yarn: Mesh;
  private readonly loops: InstancedMesh;
  private readonly hat: Mesh;
  private readonly pins: InstancedMesh;
  private readonly curls: InstancedMesh;
  private readonly flying: Flier[] = [];
  private readonly loose: Flier[] = [];
  private readonly night = { value: 0 };
  private readonly dark: Mesh;
  private readonly peek: InstancedMesh[];
  private readonly peekSkin: MeshBasicMaterial;
  private cut = 0;
  private mussed = 0;
  /** Seconds left of his face at what has just happened, and on which side it happened. */
  private aghast = 0;
  private hit = 1;
  private greeting = 0;
  private leaving = 0;
  /** Seconds since the level was won, which is how long the camera has been on its way to the tub. */
  private won = 0;
  /** In the river the channel goes on, and there is no tub to wait by. */
  private endless = false;
  private pop = 0;
  private held = 0;
  private freed = 0;
  private arms = '';
  private bounce = 0;
  private readonly seat = new Vector3();

  constructor(forge: Forge, private readonly water: WaterField) {
    // All of him is ordered at once, but in the background: only the level he is in waits for him.
    const order = (name: KrakenPiece, use: (g: BufferGeometry) => void) => forge.order(['kraken', name], use, false);
    this.puppet = new Puppet(order);
    const { plain, skin } = this.puppet;
    const mesh = (name: KrakenPiece, material = plain, parent: Group = this.group): Mesh => {
      const m = new Mesh(undefined, material);
      order(name, (g) => { m.geometry = g; });
      parent.add(m);
      return m;
    };
    const crowd = (name: KrakenPiece, count: number, material: typeof plain | MeshBasicMaterial = plain): InstancedMesh => {
      const m = new InstancedMesh(undefined, material, count);
      m.frustumCulled = false;
      m.count = count;
      order(name, (g) => { m.geometry = g; });
      this.group.add(m);
      return m;
    };
    this.body.add(this.puppet.group);
    this.group.add(this.body);
    this.pompom = mesh('pompom');
    this.foam = crowd('foam', 3);
    this.splash = crowd('splash', 2);
    this.lying = [-1, 1].map((k) => {
      const m = mesh(`plait:lie:${k as -1 | 1}`, skin);
      return { mesh: m, of: null, side: k, hp: 0, hurt: 0, gone: 0 };
    });
    this.yarn = mesh('yarn', skin);
    this.loops = crowd('loop', LOOPS);
    this.hat = mesh('cap');
    this.pins = crowd('pin', FLYING);
    this.curls = crowd('curl', CURLS, skin);

    this.dark = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { uAmount: this.night },
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform float uAmount;
        void main(){
          gl_FragColor = vec4(.012, .008, .07, uAmount * .93);
          #include <colorspace_fragment>
        }`,
    }));
    this.dark.frustumCulled = false;
    this.dark.renderOrder = 10;
    // Two eyes over the dark, before there is anything else to see.
    this.peekSkin = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false });
    this.peek = (['white', 'pupil'] as const).map((name, i) => {
      const m = crowd(name, 2, this.peekSkin);
      m.renderOrder = 11 + i;
      return m;
    });
    this.group.add(this.dark);
    this.group.visible = false;
  }

  load(): void {
    this.won = this.cut = this.mussed = this.aghast = this.greeting = this.leaving = this.pop = this.held = this.freed = this.bounce = 0;
    this.arms = '';
    this.flying.length = this.loose.length = 0;
    for (const l of this.lying) Object.assign(l, { of: null, hurt: 0, gone: 0 });
    this.group.visible = false;
  }

  depart(): void { this.leaving = LEAVING; }

  update(game: Game, at: Offset, dt: number, time: number, fx: Fx, calm: boolean, endless = false): void {
    this.endless = endless;
    const boss = game.boss;
    if (!boss || boss.id !== 'hairkraken' || boss.mood === 'waiting' || (boss.mood === 'beaten' && this.leaving <= 0)) { this.group.visible = false; return; }
    this.group.visible = true;
    // Once in the tub the party has no end, and he stays for it.
    const home = boss.mood === 'beaten' && !endless && game.phase === 'won';
    if (home) this.won += dt;
    else if (boss.mood === 'beaten') this.leaving -= dt;
    const x = boss.x + at.x, y = at.y, z = -boss.s, still = calm ? 0 : time;
    this.body.position.set(x, y, z);
    this.target.set(x, y + 3, z + 0.5);
    this.notice(game, boss, at, dt);
    this.stage(boss, x, y, z, still, time, calm, dt, fx);
    this.braids(game, boss, at, dt, calm, fx);
    this.tangle(game, boss, at, still, dt);
    this.fly(x, y, z, dt, boss, calm);
    this.entrance(boss, x, y, z, calm, fx, dt);
    this.ending(game, boss, x, y, z, still, calm, fx, dt);
  }

  /** What has happened since the last frame. */
  private notice(game: Game, boss: Boss, at: Offset, dt: number): void {
    this.aghast = Math.max(0, this.aghast - dt);
    if (boss.cut > this.cut) {
      const l = this.lying.find((l) => l.of && !boss.braids.includes(l.of));
      if (l) {
        this.hit = l.side;
        const x = at.x + l.of!.x, z = -(game.flock.s + BRAID_AHEAD);
        for (let k = 0; k < CURLS; k++) this.loose.push({ x, y: at.y + 0.8, z: z - k * 0.8, vx: (Math.random() - 0.5) * 9, vy: 4 + Math.random() * 5, vz: (Math.random() - 0.5) * 6, spin: Math.random() * 6, life: 1.4 });
        l.of = null;
      }
      this.aghast = 1.6;
    }
    this.cut = boss.cut;
    const now = mess(boss);
    if (now > this.mussed) {
      this.shed(boss, at, 7);
      this.aghast = Math.max(this.aghast, 0.9);
    }
    this.mussed = now;
  }

  private shed(boss: Boss, at: Offset, n: number): void {
    for (let k = 0; k < n && this.flying.length < FLYING; k++) {
      const way = k % 2 ? 1 : -1;
      this.flying.push({ x: boss.x + at.x + way * (1 + Math.random() * 2), y: at.y + 4 + Math.random(), z: -boss.s + 2.4, vx: way * (2 + Math.random() * 5), vy: 4 + Math.random() * 6, vz: Math.random() * 3, spin: Math.random() * 6, life: 1.6 });
    }
  }

  private look(boss: Boss, calm: boolean): Look {
    const t = boss.time, wild = boss.phase === 2, step = mess(boss);
    const base: Look = { ...BASE, mess: step, wild, cap: wild ? 'none' : 'head' };
    const toward = side(boss.marks[0] ?? 0);
    let look: Look;
    switch (boss.mood) {
      case 'entering': return { ...base, eyes: 'shut', mouth: 'grin', right: 'cap', cap: 'braid', lift: 0.15, frown: -0.2 };
      case 'tell': {
        const arm = (k: number): Arm => (boss.move === 'both' || toward === k ? 'raise' : 'rest');
        look = boss.move === 'tangle' ? { ...base, eyes: 'open', mouth: 'smug', frown: 0.45, left: arm(-1), right: arm(1) }
          : { ...base, eyes: 'open', mouth: 'grit', frown: 0.75, lift: -0.15, left: arm(-1), right: arm(1) };
        break;
      }
      case 'strike':
      case 'open': look = { ...base, eyes: 'wide', mouth: 'grit', frown: -0.35, lift: 0.2 }; break;
      case 'rest': look = { ...base, eyes: 'shut', mouth: 'grin', lift: 0.2 }; break;
      case 'rage': {
        const up = t > 0.5;
        return { ...base, wild: t > 0.25, cap: t > 0.25 ? 'none' : 'head', eyes: 'open', mouth: 'grit', frown: 0.95, lift: -0.2, left: up ? 'raise' : 'rest', right: up ? 'raise' : 'rest' };
      }
      case 'dying':
      case 'beaten': return { ...base, ...AGHAST, mess: 3, left: 'undone', right: 'undone' };
      default:
        look = this.greeting > 0 && !calm ? { ...base, eyes: 'shut', mouth: 'grin', right: 'cap', cap: wild ? 'none' : 'braid' } : { ...base, ...PREEN[step] };
    }
    // A braid on the water is not on his head.
    for (const l of this.lying) if (l.of) { if (l.side < 0) look.left = 'gone'; else look.right = 'gone'; }
    if (this.aghast > 0) {
      Object.assign(look, AGHAST);
      if (this.hit < 0) { look.left = 'undone'; look.right = 'cheek'; } else { look.right = 'undone'; look.left = 'cheek'; }
    }
    return look;
  }

  private stage(boss: Boss, x: number, y: number, z: number, still: number, time: number, calm: boolean, dt: number, fx: Fx): void {
    const mood = boss.mood, t = boss.time;
    this.greeting = mood === 'entering' ? GREETING - t : Math.max(0, this.greeting - dt);
    const look = this.look(boss, calm);
    this.puppet.set(look, still);
    // A change of braids comes with a little bounce, which hides the swap.
    const arms = `${look.left}${look.right}`;
    if (arms !== this.arms) { this.arms = arms; this.bounce = 0.22; }
    this.bounce = Math.max(0, this.bounce - dt);
    const bounce = calm ? 0 : Math.sin((this.bounce / 0.22) * Math.PI) * 0.06;
    const breathe = calm ? 0 : Math.sin(time * 2.1) * 0.015;
    const flinch = calm ? 0 : boss.flash * 0.022;
    const rage = mood === 'rage' && !calm ? Math.sin(t * 40) * 0.07 : 0;
    const dying = mood === 'dying' ? smooth((t - 0.6) / 1.4) : 0;
    const shrink = 1 - dying * 0.6;
    this.body.scale.set((1 - breathe + bounce + flinch) * shrink, (1 + breathe - bounce - flinch) * shrink, (1 - breathe) * shrink);
    this.body.rotation.set(0, calm || mood !== 'dying' ? 0 : dying * dying * 14, rage + (calm ? 0 : Math.sin(time * 1.3) * 0.012));
    this.body.visible = (mood !== 'entering' || t >= LIGHTS) && mood !== 'beaten' && !(mood === 'dying' && t > 2);
    // The cap leaves in a hurry when he loses his temper.
    const off = mood === 'rage' ? t - 0.25 : -1;
    this.hat.visible = off > 0;
    if (off > 0) {
      this.hat.position.set(x - 0.9 - off * 6, y + 5.7 + off * 9 - off * off * 7, z + 1.6);
      this.hat.rotation.set(0.1, 0, 0.3 + (calm ? 0 : off * 9));
      if (t < 0.6 && Math.random() < dt * 15) { fx.lift = y; fx.bubble(x + (Math.random() - 0.5) * 7, 2 + Math.random() * 4, z + 2.5, 0.4 + Math.random() * 0.5); }
    }
    if (mood !== 'dying' && mood !== 'beaten') {
      // Loose ends stirring the water round him.
      const a = still * 2.6;
      for (const turn of [0, 2.1, 4.2]) this.water.foam(x + Math.cos(a + turn) * 4.6, z + Math.sin(a + turn) * 2.6, 1, 0.4);
    }
  }

  /** The braids he has thrown down the channel: they slam down, shudder when hit and are drawn back. */
  private braids(game: Game, boss: Boss, at: Offset, dt: number, calm: boolean, fx: Fx): void {
    for (const p of boss.braids) {
      if (this.lying.some((l) => l.of === p)) continue;
      const free = this.lying.filter((l) => !l.of);
      const l = free.find((l) => l.side === side(p.x)) ?? free[0];
      if (l) Object.assign(l, { of: p, hp: p.hp, hurt: 0, gone: 0 });
    }
    this.lying.forEach((l, i) => {
      const p = l.of;
      if (p && !boss.braids.includes(p)) { l.of = null; if (boss.mood !== 'dying') l.gone = 0.25; }
      const live = l.of;
      l.gone = Math.max(0, l.gone - dt);
      l.mesh.visible = !!live || l.gone > 0;
      if (!live) {
        // Whipped back up, shortening as it goes.
        l.mesh.scale.z *= Math.exp(-dt * 14);
        stand(this.splash, i, 0, 0, 0, 0, 0, 0, 0);
        return;
      }
      if (live.hp < l.hp) { l.hp = live.hp; l.hurt = 0.12; }
      l.hurt = Math.max(0, l.hurt - dt);
      const rx = boss.x + at.x + l.side * 2.7, rz = -boss.s + 0.6;
      const tx = at.x + live.x, tz = -(game.flock.s + BRAID_AHEAD);
      const slam = calm ? 1 : clamp(live.age / 0.12);
      l.mesh.position.set(rx, at.y + 3, rz);
      l.mesh.rotation.set((1 - slam) * -0.8, Math.atan2(tx - rx, tz - rz), 0);
      const thin = 0.45 + 0.55 * (live.hp / live.max), shudder = calm || !l.hurt ? 0 : Math.sin(l.hurt * 160) * 0.12;
      l.mesh.scale.set(thin + 0.15 + shudder, thin + 0.15 - shudder, (Math.hypot(tx - rx, tz - rz) / LIE) * (0.5 + 0.5 * slam));
      stand(this.splash, i, tx, at.y + 0.05, tz, 0, 0, 0, 1.25);
      this.water.foam(tx, tz, 2, 0.5);
      if (live.age < 0.15 && !calm) { fx.lift = at.y; fx.spray(tx + (Math.random() - 0.5) * 3, 0.4, tz + Math.random() * 3, 5); }
    });
  }

  /** The yarn in the air, and then round the flock until it is shaken off. */
  private tangle(game: Game, boss: Boss, at: Offset, still: number, dt: number): void {
    const throwing = boss.mood === 'tell' && boss.move === 'tangle';
    this.yarn.visible = throwing;
    if (throwing) {
      const u = clamp(boss.time / DURATIONS.tell), mark = boss.marks[0]!, k = side(mark);
      const x0 = boss.x + at.x + k * 2.2, z0 = -boss.s + 2;
      this.yarn.position.set(x0 + (at.x + mark - x0) * u, at.y + 6.5 * (1 - u) + 0.9 * u + Math.sin(Math.PI * u) * 4, z0 + (-game.flock.s - z0) * u);
      this.yarn.rotation.set(u * 14, u * 5, 0);
      this.yarn.scale.setScalar(1.15);
    }
    const held = boss.tangled > 0;
    if (held) this.freed = 0.4;
    else this.freed = Math.max(0, this.freed - dt);
    this.held = held ? Math.min(1, this.held + dt * 6) : 0;
    const on = held || this.freed > 0;
    this.loops.visible = on;
    if (!on) return;
    const f = game.flock, burst = held ? 0 : 1 - this.freed / 0.4;
    for (let i = 0; i < LOOPS; i++) {
      const wide = (f.halfW + 0.55) * (1 + burst * 1.4), deep = (Math.min(5, f.halfD) + 0.5) * (0.45 + ((i * 2) % LOOPS) * 0.14) * (1 + burst * 1.4);
      const s = held ? this.held : 1 - burst;
      stand(this.loops, i, at.x + f.x, at.y + 0.55 + i * 0.17 + burst * 3, -f.s + (i - 2) * 0.55, Math.sin(i * 2.1) * 0.18, still * (i % 2 ? 0.8 : -0.6) + i, Math.cos(i * 1.7) * 0.16, wide * s, s, deep * s);
    }
  }

  /** Hairpins that jump out of place, and the curls of a braid come undone. */
  private fly(x: number, y: number, z: number, dt: number, boss: Boss, calm: boolean): void {
    // In the second half they keep popping off.
    this.pop -= dt;
    if (boss.phase === 2 && boss.mood !== 'dying' && boss.mood !== 'beaten' && this.pop <= 0 && this.flying.length < FLYING) {
      this.pop = calm ? 2.6 : 1.1;
      const way = Math.random() < 0.5 ? -1 : 1;
      this.flying.push({ x: x + way * 2.5, y: y + 4.2, z: z + 2.4, vx: way * (3 + Math.random() * 4), vy: 6 + Math.random() * 3, vz: Math.random() * 3, spin: 0, life: 1.6 });
    }
    const move = (list: Flier[], mesh: InstancedMesh, most: number, big: number) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i]!;
        p.life -= dt;
        if (p.life <= 0) { list.splice(i, 1); continue; }
        p.vy -= 14 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (!calm) p.spin += dt * 9;
      }
      mesh.visible = list.length > 0;
      for (let i = 0; i < most; i++) {
        const p = list[i];
        stand(mesh, i, p?.x ?? 0, p?.y ?? 0, p?.z ?? 0, 0, 0, p?.spin ?? 0, p ? big * Math.min(1, p.life * 3) : 0);
      }
    };
    move(this.flying, this.pins, FLYING, 0.9);
    move(this.loose, this.curls, CURLS, 1);
  }

  /** The lights trip, two eyes open in the dark, and when they come back there he is, waving. */
  private entrance(boss: Boss, x: number, y: number, z: number, calm: boolean, fx: Fx, dt: number): void {
    const t = boss.mood === 'entering' ? boss.time : 99;
    let amount = 0;
    if (calm) amount = 0.65 * (t < LIGHTS ? smooth(t / 0.8) : 1 - smooth((t - LIGHTS) / 1));
    else if (t < LIGHTS) amount = clamp(t / 0.1);
    // They come back with a stutter, as old lamps do.
    else if (t < LIGHTS + 0.25) amount = t > LIGHTS + 0.08 && t < LIGHTS + 0.14 ? 0.55 : clamp(1 - (t - LIGHTS) / 0.06);
    this.night.value = amount;
    this.dark.visible = amount > 0.001;
    const eyes = t < LIGHTS && t > 0.3;
    for (const m of this.peek) m.visible = eyes;
    if (!eyes) return;
    const up = calm ? 1 : smooth((t - 0.3) / 0.7), blink = !calm && t > 1 && t < 1.12 ? 0.1 : 1;
    this.peekSkin.opacity = clamp((t - 0.3) / 0.25);
    [-1, 1].forEach((k, i) => {
      const ey = y + 0.4 + (EYE.y - 0.4) * up;
      stand(this.peek[0]!, i, x + k * EYE.x, ey, z + EYE.z, 0, 0, 0, 1, blink, 1);
      stand(this.peek[1]!, i, x + k * (EYE.x - 0.08), ey, z + EYE.z + 0.55, 0, 0, 0, 1, blink, 1);
    });
    if (Math.random() < dt * 30) { fx.lift = y; fx.bubble(x + (Math.random() - 0.5) * 5, 0.2 + Math.random() * 1.2, z + 2.5, 0.2 + Math.random() * 0.4); }
  }

  /** Round and round, into a cloud of shampoo and hairpins, and out floats a pompom. */
  private ending(game: Game, boss: Boss, x: number, y: number, z: number, still: number, calm: boolean, fx: Fx, dt: number): void {
    const t = boss.mood === 'dying' ? boss.time : boss.mood === 'beaten' ? DURATIONS.dying + (LEAVING - this.leaving) : -1;
    const clouded = t > 0.7;
    this.foam.visible = clouded && t < 5;
    if (this.foam.visible) {
      const grow = smooth((t - 0.7) / 1.3), fade = 1 - smooth((t - 2.6) / 2.2);
      // Three rings of it, piled up and then spreading out flat.
      for (let i = 0; i < 3; i++) {
        const wide = (4.6 - i * 1.1) * grow * (1 + (1 - fade) * 0.5);
        stand(this.foam, i, x, y + 0.2 + i * 1.6 * grow * fade, z + 0.5, 0, i * 2 + (calm ? 0 : still * (i % 2 ? 1.5 : -1.5)), 0, wide, 6 * grow * fade, wide);
      }
    }
    if (boss.mood === 'dying' && t > 0.7 && t < 2.3) {
      if (Math.random() < dt * 30) this.shed(boss, { x: x - boss.x, y }, 1);
      if (Math.random() < dt * 40) { fx.lift = y; fx.bubble(x + (Math.random() - 0.5) * 8, 0.5 + Math.random() * 5, z + (Math.random() - 0.5) * 4, 0.4 + Math.random() * 0.7); }
    }
    this.pompom.visible = t > 2;
    if (!this.pompom.visible) return;
    const u = clamp((t - 2) / 0.8), back = 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;
    // Up out of the foam and then ahead of the flock, high enough to be seen over it.
    const rise = smooth((t - 2.8) / 1.2) * 3;
    const bob = calm ? 0 : Math.sin(still * 2) * 0.15;
    // Near the finish he floats up over the banner, or it would cut his face; once the ducks fall he goes
    // to the side of the tub, out of their way, and turns round with the camera to watch them.
    const high = this.endless ? 0 : smooth((game.flock.s - (game.level.length - 34)) / 14);
    const turn = smooth(this.won / 1.5);
    const along = Math.max(-z - 1, game.flock.s + 14);
    this.pompom.position.set(x, y - 2.5 + 2.5 * back + rise + bob + 3.2 * high, -(this.endless ? along : Math.min(along, game.level.length)))
      .lerp(this.seat.set(x - TUB.width / 2 - 0.3, y + FLOOR + TUB.height + bob, -(game.level.length + 7)), turn);
    this.pompom.rotation.set(0, Math.PI * turn, calm ? 0 : Math.sin(still * 1.4) * 0.08);
    this.pompom.scale.setScalar(1 - 0.35 * turn);
  }
}
