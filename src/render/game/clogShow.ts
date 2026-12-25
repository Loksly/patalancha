/**
 * El Gran Atasco on stage. It reads the fight from the sim and stands the puppet for it: what he plucks
 * off and throws, what comes back to his mouth, the charge down the channel, the last grip on the pipe,
 * and the way he goes, out like a cork and into a paper boat. With less motion nothing shakes, and one
 * pose melts into the next.
 */
import { BoxGeometry, BufferAttribute, InstancedBufferAttribute, InstancedMesh, Color, Vector3, type BufferGeometry, type Material, type Mesh } from 'three';
import { CHARGE_TELL, junkSeconds } from '../../sim/boss/clog';
import { DURATIONS, type Boss, type Junk, type JunkKind } from '../../sim/boss/state';
import { Ev, type GameEvent } from '../../sim/events';
import type { Game } from '../../sim/state';
import type { Forge } from '../forge';
import type { Fx } from '../fx';
import { toyMaterial } from '../materials';
import { CALM_LOOK, GIRTH, Puppet, STRAYS, WORN, type Floating, type Look, type Stray } from './clog';
import { smooth, type Offset } from './track';
import type { BossStage } from './worlds';

/** The sim's cycle of things to throw. */
const KINDS: readonly JunkKind[] = ['can', 'sock', 'brush'];
/** Seconds in the air: thrown, shot back into his mouth, or taken back. */
const THROWN = 0.35, BACK = 0.35, TAKEN = 0.45;
/** Seconds he is beside himself at having one of his things in the mouth. */
const AGHAST = 1;
/** Seconds from the end of the fight to the splash of his landing in the boat. */
export const LANDING = 1.1;
/** How see-through the big ducks get while they stand between the player and a thing. */
const THINNEST = 0.45, FADE = 0.2, HOLD = 0.35;
/** The blended share of a `Look`: everything that is a number. */
const BLENDED = ['lift', 'frown', 'puff', 'x', 'up', 'out', 'tilt', 'lean', 'size', 'squash', 'geyser', 'clear'] as const;

interface Flight { kind: JunkKind; t: number; time: number; arc: number; from: Vector3; to: Vector3; toss: boolean; land: () => void }
interface Seen { of: Junk; kind: JunkKind; x: number; s: number; hp: number; hurt: number }
interface Lost extends Stray { vx: number; vy: number; vz: number; down: boolean }

const clamp = (v: number): number => Math.max(0, Math.min(1, v));

export class ClogShow implements BossStage {
  readonly group;
  /** Where the hits count: the mouth. */
  readonly target = new Vector3();
  /** The camera steps back and up for this fight, so what floats can be seen past the flock. */
  readonly frame = { zoom: 0.13, up: 2.4 };
  private readonly puppet: Puppet;
  private readonly solid: { material?: Material } = {};
  private readonly ghost = toyMaterial();
  private readonly look: Look = { ...CALM_LOOK };
  private slots = [true, true, true, true, true];
  private seen: Seen[] = [];
  private flights: Flight[] = [];
  private lost: Lost[] = [];
  private launched = 0;
  private phase = 1;
  private thrown = 0;
  private throwing = 0;
  private aghast = 0;
  /** Seconds since what he wore started falling off him. */
  private shedding = 9;
  /** Seconds since the fight ended, or negative while it goes on. */
  private gone = -1;
  private readonly from: Look = { ...CALM_LOOK };
  private fresh = true;
  private thin = 0;
  private held = 0;
  private readonly at = new Vector3();

  constructor(forge: Forge) {
    // Asked for in the background: only the level he is in waits for him.
    this.puppet = new Puppet((name, use) => forge.order(['clog', name], use, false), (use) => forge.order(['duck', 'classic', 'mid'], use, false));
    this.group = this.puppet.group;
    this.ghost.transparent = true;
    // A stand-in wearing the ghost, so its shader is built with all the others and not in mid-fight.
    const box = new BoxGeometry(0.01, 0.01, 0.01);
    box.setAttribute('color', new BufferAttribute(new Float32Array(box.getAttribute('position').count * 3), 3));
    box.setAttribute('aFlash', new InstancedBufferAttribute(new Float32Array(1), 1));
    const standIn = new InstancedMesh(box as BufferGeometry, this.ghost, 1);
    standIn.setColorAt(0, new Color(1, 1, 1));
    standIn.receiveShadow = true;
    standIn.count = 0;
    this.group.add(standIn);
    this.group.visible = false;
  }

  load(_game: Game): void {
    this.slots = [true, true, true, true, true];
    this.seen = [];
    this.flights = [];
    this.lost = [];
    this.launched = this.thrown = this.throwing = this.aghast = this.thin = this.held = 0;
    this.phase = 1;
    this.shedding = 9;
    this.gone = -1;
    this.fresh = true;
    this.group.visible = false;
  }

  depart(): void {
    this.gone = 0;
    Object.assign(this.from, this.look);
  }

  /** A thing shot back, or sunk and taken back: it flies home from where it floated. */
  event(e: GameEvent): void {
    if (e.type !== Ev.Junk && e.type !== Ev.JunkBack) return;
    const i = this.seen.findIndex((s) => s.x === e.x && Math.abs(s.s - e.s) < 0.6);
    const found = this.seen[i];
    if (!found) return;
    this.seen.splice(i, 1);
    const from = new Vector3(found.x, 0.8, -found.s), shot = e.type === Ev.Junk;
    this.flights.push({
      kind: found.kind, t: 0, time: shot ? BACK : TAKEN, arc: shot ? 2 : 4, from, to: new Vector3(),
      toss: false,
      land: shot ? () => { this.aghast = AGHAST; } : () => this.restore(found.kind),
    });
  }

  update(game: Game, at: Offset, dt: number, time: number, fx: Fx, calm: boolean): void {
    const boss = game.boss;
    if (!boss || boss.id !== 'clog' || boss.mood === 'waiting' || (boss.mood === 'beaten' && this.gone < 0)) { this.group.visible = false; return; }
    this.group.visible = true;
    this.at.set(boss.x + at.x, at.y, -boss.s);
    this.puppet.place(this.at.x, this.at.y, this.at.z);
    this.throwing = Math.max(0, this.throwing - dt);
    this.aghast = Math.max(0, this.aghast - dt);
    this.shedding += dt;
    if (boss.phase === 2 && this.phase === 1) this.shedding = 0;
    this.phase = boss.phase;
    if (this.gone >= 0) this.gone += dt;

    const goal = this.pose(game, boss, calm ? 0 : time, calm);
    this.blend(goal, boss, dt, calm);
    this.target.set(this.at.x + this.look.x * GIRTH, at.y + (this.look.up + 2.2 * this.look.size) * GIRTH, this.at.z + (this.look.out + 2.8 * this.look.size) * GIRTH);
    if (boss.mood === 'cling' && !calm && Math.random() < dt * 14) {
      // The water behind him finding its way round the sides.
      const k = Math.random() < 0.5 ? -1 : 1;
      fx.lift = at.y;
      fx.spray(this.at.x + k * (4.6 + Math.random()), 1 + Math.random() * 4, this.at.z, 4);
    }
    this.boat(game, boss, at, time, fx, calm);
    this.puppet.set(this.look, calm ? 0 : time);
    this.things(game, boss, at, dt, time, calm);
    this.strays(boss, at, dt, time, fx, calm);
  }

  /** How he would stand this very instant. */
  private pose(game: Game, boss: Boss, time: number, calm: boolean): Look {
    const t = boss.mood === 'beaten' ? 0 : boss.time, cross = boss.phase === 2;
    const worn = this.shedding < 1 ? this.slots : cross ? [false, false, false, false, false] : this.slots;
    const look: Look = {
      ...CALM_LOOK, worn, drop: this.shedding < 1 ? this.shedding : 0, rage: cross,
      ...(cross ? { eyes: 'open', mouth: 'grunt', frown: 0.75 } : {}),
    };
    if (boss.mood === 'entering') {
      // Up out of the water to fill his pipe.
      const risen = smooth(t / 1.5);
      Object.assign(look, { up: -6 * (1 - risen), eyes: t < 1.5 ? 'shut' : 'proud', lift: t < 1.5 ? 0 : 0.2 });
    } else if (boss.mood === 'tell') {
      if (boss.move === 'junk') Object.assign(look, { hands: 'pluck', mouth: 'grunt', eyes: 'proud', frown: 0.35, lean: 0.05 });
      else if (boss.move === 'flood') Object.assign(look, { mouth: 'puff', eyes: 'shut', puff: clamp(t / 0.7), frown: 0.6, squash: 1.07 });
    } else if (boss.mood === 'open' && boss.move === 'flood') {
      Object.assign(look, { eyes: 'happy', mouth: 'wide', lift: 0.2, tilt: 0.1, out: 0.3 });
    } else if (boss.mood === 'open') {
      Object.assign(look, { eyes: 'dizzy', mouth: 'wide', lift: 0.25, frown: -0.3, lean: -0.1, stars: true });
    } else if (boss.mood === 'rage') {
      Object.assign(look, { eyes: 'open', mouth: 'roar', hands: 'up', frown: 1, lift: -0.15, squash: 1.05 });
    } else if (boss.mood === 'cling') {
      Object.assign(look, { eyes: 'wide', mouth: 'wobble', hands: 'cling', lift: 0.3, frown: -1, out: 2.6, tilt: -0.16, squash: 0.92, geyser: 0.2, clear: 0.2, lean: calm ? 0 : Math.sin(time * 30) * 0.012 });
    } else if (boss.mood === 'dying' || boss.mood === 'beaten') {
      this.cork(look, boss.mood === 'dying' ? t : DURATIONS.dying);
    } else {
      if (this.throwing > 0) Object.assign(look, { hands: 'throw', mouth: 'grunt', frown: 0.35, lean: 0.07, out: 0.3 });
    }
    if (boss.move === 'charge') this.charge(game, boss, look);
    if (this.aghast > 0 && boss.mood !== 'dying' && boss.mood !== 'beaten') Object.assign(look, { eyes: 'wide', mouth: 'wide', hands: 'up', lift: 0.45, frown: -0.5, tilt: -0.12, squash: 1.04, stars: false });
    if (!calm && boss.mood !== 'dying') look.squash *= 1 + Math.sin(time * 2.1) * 0.015 - boss.flash * 0.05;
    return look;
  }

  /** Down the channel like a train: round the one side, or over the middle on stiff arms. */
  private charge(game: Game, boss: Boss, look: Look): void {
    const mood = boss.mood, t = boss.time;
    if (mood !== 'tell' && mood !== 'strike' && !(mood === 'open' && t < 0.6)) return;
    const gap = boss.marks[0]!, far = (boss.s - game.flock.s) / GIRTH;
    const run = mood === 'tell' ? (t < 0.75 ? -0.7 * smooth(t / 0.75) : far * clamp((t - 0.75) / (CHARGE_TELL - 0.75)) ** 2)
      : mood === 'strike' ? far + 3 * clamp(t / DURATIONS.strike)
        : (far + 3) * (1 - smooth(t / 0.6));
    if (mood === 'open') { look.out = run; return; }
    Object.assign(look, { eyes: 'open', mouth: 'roar', frown: 1, out: run, tilt: 0.14 });
    if (gap) Object.assign(look, { hands: 'charge', size: 0.6, x: (-Math.sign(gap) * 1.6) / GIRTH });
    else Object.assign(look, { hands: 'stilts', size: 0.58, up: 5.6, tilt: 0.3 });
  }

  /** Shoved out by the water, the pipe giving way behind him. */
  private cork(look: Look, t: number): void {
    look.rage = t < 0.5;
    look.worn = [false, false, false, false, false];
    if (t < 0.5) {
      Object.assign(look, { eyes: 'wide', mouth: 'wobble', hands: 'cling', out: 2.6, squash: 0.9, frown: -1, geyser: 0.2 + 0.2 * (t / 0.5) });
      return;
    }
    const u = clamp((t - 0.5) / (DURATIONS.dying - 0.5));
    Object.assign(look, {
      eyes: 'wide', mouth: 'wide', hands: 'up', lift: 0.5, frown: -0.6,
      up: 6 * Math.sin(Math.min(1, u * 1.3) * (Math.PI / 2)), out: 2.6 + 2.6 * u, tilt: -0.4 * smooth(u * 1.5), size: 1 - 0.3 * smooth(u * 1.5),
      geyser: 0.4 + 0.55 * smooth(u * 2), clear: smooth((u - 0.35) / 0.65),
    });
  }

  /** Numbers melt towards where they are wanted; what has to be on time goes straight there. */
  private blend(goal: Look, boss: Boss, dt: number, calm: boolean): void {
    const look = this.look, ease = this.fresh ? 1 : 1 - Math.exp(-dt * (calm ? 6 : 14));
    this.fresh = false;
    const prompt = boss.mood === 'dying' || (boss.move === 'charge' && (boss.mood === 'tell' || boss.mood === 'strike' || (boss.mood === 'open' && boss.time < 0.6)));
    const before = { ...look };
    Object.assign(look, goal);
    for (const key of BLENDED) {
      if (prompt && key === 'out') continue;
      look[key] = before[key] + (goal[key] - before[key]) * ease;
    }
  }

  /** The end of it: out of the air and into a paper boat, which keeps a little way ahead of the flock. */
  private boat(game: Game, boss: Boss, at: Offset, time: number, fx: Fx, calm: boolean): void {
    if (this.gone < 0) { this.puppet.sail(undefined); return; }
    const side = game.flock.x > 0 ? -1 : 1, x = at.x + side * 2.6;
    const s = Math.max(boss.s - 6, game.flock.s + game.flock.halfD + 7);
    const bob = calm ? 0 : Math.sin(time * 2.4) * 0.08;
    this.puppet.sail({ x, y: at.y - 0.05 + bob, z: -s, lean: calm ? 0 : Math.sin(time * 1.7) * 0.04 });
    const u = clamp(this.gone / LANDING), from = this.from, look = this.look;
    const to = { x: (x - this.at.x) / GIRTH, up: 0.45 + bob / GIRTH, out: (boss.s - s) / GIRTH, size: 0.36, tilt: 0 };
    for (const key of ['x', 'up', 'out', 'size', 'tilt'] as const) look[key] = from[key] + (to[key] - from[key]) * u;
    look.up += calm ? 0 : Math.sin(Math.PI * u) * 3;
    look.geyser = from.geyser * (1 - clamp(this.gone / 1.5));
    look.clear = 1;
    // The pipe gives way behind him, and the channel is open.
    look.sunk = clamp((this.gone - 0.2) / 1.1);
    look.lean = 0;
    look.squash = 1;
    look.lift = look.frown = 0;
    Object.assign(look, { rage: false, worn: [false, false, false, false, false], drop: 0, stars: false });
    if (u < 1) Object.assign(look, { eyes: 'wide', mouth: 'wide', hands: 'up' });
    else Object.assign(look, { eyes: 'happy', mouth: 'smile', hands: 'hug' });
    if (u >= 1 && from.tilt) {
      // The splash of his landing, once.
      from.tilt = 0;
      from.up = look.up;
      from.out = look.out;
      from.x = look.x;
      from.size = look.size;
      fx.lift = at.y;
      for (let k = 0; k < 10; k++) fx.spray(x + Math.cos(k) * 2.4, 0.3, -s + Math.sin(k) * 1.6, 4);
    }
  }

  /** What he has pulled off: in his hand, in the air, or floating with its time running out. */
  private things(game: Game, boss: Boss, at: Offset, dt: number, time: number, calm: boolean): void {
    const life = junkSeconds(game), out: Floating[] = [], look = this.look;
    const hand = () => new Vector3(this.at.x + (look.x - 4.6 * look.size) * GIRTH, at.y + (look.up + 5.6 * look.size) * GIRTH, this.at.z + (look.out + 3.2 * look.size) * GIRTH);
    // A new one in the water is one just thrown.
    for (const j of boss.junk) {
      if (this.seen.some((s) => s.of === j)) continue;
      const seen = { of: j, kind: j.kind, x: j.x, s: j.s, hp: j.hp, hurt: 0 };
      this.seen.push(seen);
      this.take(j.kind);
      this.throwing = THROWN;
      this.flights.push({ kind: j.kind, t: 0, time: THROWN, arc: 3, from: hand(), to: new Vector3(j.x + at.x, at.y + 0.6, -j.s), toss: true, land: () => {} });
    }
    this.seen = this.seen.filter((s) => boss.junk.includes(s.of));
    this.thrown = boss.thrown;
    for (const seen of this.seen) {
      const j = seen.of;
      seen.x = j.x;
      seen.s = j.s;
      if (j.hp < seen.hp) seen.hurt = 0.12;
      seen.hp = j.hp;
      seen.hurt = Math.max(0, seen.hurt - dt);
      if (this.flights.some((f) => f.toss && f.kind === j.kind)) continue;
      const bob = calm ? 0 : Math.sin(time * 3 + j.x) * 0.08, sunk = Math.max(0, j.age - life + 0.8) * 0.9;
      out.push({
        kind: j.kind, x: j.x + at.x, y: at.y + 0.65 + bob - sunk, z: -j.s, size: seen.hurt ? 1.12 : 1, left: 1 - j.age / life, water: at.y,
        turn: j.kind === 'brush' ? j.age * (calm ? 1.5 : 6) : 0, tilt: j.kind === 'can' ? j.s * 0.9 : 0,
      });
    }
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i]!;
      f.t += dt;
      const u = clamp(f.t / f.time);
      // Home is wherever his mouth, or the place it came off, is by now.
      if (!f.toss) f.to.copy(this.target);
      out.push({
        kind: f.kind, size: f.toss ? 0.72 + 0.28 * u : 1 - 0.3 * u, turn: u * 5, tilt: u * 4,
        x: f.from.x + (f.to.x - f.from.x) * u, y: f.from.y + (f.to.y - f.from.y) * u + Math.sin(Math.PI * u) * f.arc, z: f.from.z + (f.to.z - f.from.z) * u,
      });
      if (u >= 1) { this.flights.splice(i, 1); f.land(); }
    }
    if (boss.mood === 'tell' && boss.move === 'junk') {
      const kind = KINDS[this.thrown % KINDS.length]!, p = hand();
      out.push({ kind, x: p.x, y: p.y, z: p.z, turn: 0.6, tilt: 0.3, size: 0.8 });
    }
    this.reckon(boss);
    this.puppet.float(out);
  }

  /** The first of that kind he still wears comes off; failing that, any. */
  private take(kind: JunkKind): void {
    let i = this.slots.findIndex((on, k) => on && WORN[k]!.kind === kind);
    if (i < 0) i = this.slots.indexOf(true);
    if (i >= 0) this.slots[i] = false;
  }

  private restore(kind: JunkKind): void {
    const i = this.slots.findIndex((on, k) => !on && WORN[k]!.kind === kind);
    if (i >= 0) this.slots[i] = true;
  }

  /** The sim counts what he wears: should the two ever differ, its number wins. */
  private reckon(boss: Boss): void {
    if (boss.phase !== 1 || this.flights.length) return;
    let n = this.slots.filter(Boolean).length;
    for (; n > boss.worn; n--) this.slots[this.slots.lastIndexOf(true)] = false;
    for (; n < Math.min(boss.worn, this.slots.length); n++) this.slots[this.slots.indexOf(false)] = true;
  }

  /** The lost ducklings: up with the water, down all round, and left there bobbing. */
  private strays(boss: Boss, at: Offset, dt: number, time: number, fx: Fx, calm: boolean): void {
    if (boss.mood === 'dying') {
      while (this.launched < STRAYS && boss.time > 0.55 + this.launched * 0.07) {
        const i = this.launched++, a = i * 2.4;
        this.lost.push({
          x: this.at.x + Math.sin(a) * 1.5, y: at.y + 2, z: this.at.z, yaw: Math.PI + Math.sin(a) * 0.7, roll: 0, size: 1.05 + (i % 3) * 0.12,
          vx: Math.sin(a) * (2.2 + (i % 3) * 1.4), vy: 13 + (i % 4) * 1.6, vz: 0.6 + (i % 5) * 1.1, down: false,
        });
      }
    }
    for (const [i, d] of this.lost.entries()) {
      if (d.down) {
        d.y = at.y + (calm ? 0 : Math.sin(time * 2.6 + i) * 0.12);
        continue;
      }
      d.vy -= 14 * dt;
      d.x = Math.max(at.x - 3.9, Math.min(at.x + 3.9, d.x + d.vx * dt));
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      d.roll = calm ? 0 : Math.sin(time * 7 + i) * 0.35;
      if (d.vy < 0 && d.y <= at.y) {
        d.down = true;
        d.roll = 0;
        fx.sparkle(d.x, at.y + 0.6, d.z, WHITE);
      }
    }
    this.puppet.strays(this.lost);
  }

  /**
   * A big duck standing between the player and a thing turns half seen through, and back when it no
   * longer does, a moment later so that it never flickers.
   */
  bigs(mesh: Mesh, game: Game, dt: number): void {
    this.solid.material ??= mesh.material as Material;
    const b = game.bodies, junk = game.boss?.junk ?? [];
    let covered = false;
    for (let i = 0; i < b.count && !covered; i++) {
      if (b.tier[i] !== 1) continue;
      covered = junk.some((j) => j.s - b.s[i]! > -1.5 && j.s - b.s[i]! < 10 && Math.abs(j.x - b.x[i]!) < (j.kind === 'sock' ? 3.2 : 2.4));
    }
    this.held = covered ? HOLD : Math.max(0, this.held - dt);
    this.thin = clamp(this.thin + (this.held > 0 ? dt : -dt) / FADE);
    this.ghost.opacity = 1 - (1 - THINNEST) * this.thin;
    mesh.material = this.thin > 0 ? this.ghost : this.solid.material;
  }
}

const WHITE = new Color(1, 1, 1);
