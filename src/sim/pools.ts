/** Struct-of-arrays pools. Slots are stable while alive, so the renderer can interpolate by index. */
import { BODY_CAP, BULLET_CAP, ENEMY_CAP } from './constants';

export const KINDS = ['gunk', 'fluff', 'crust', 'mold'] as const;
export const K_GUNK = 0, K_FLUFF = 1, K_CRUST = 2, K_MOLD = 3, K_BRUTE = 4;
export const KIND_HP = [1, 1, 12, 6, 0] as const;
export const KIND_SPEED = [2.2, 5, 1.4, 1.8, 1.2] as const;
export const KIND_RADIUS = [0.32, 0.3, 0.55, 0.45, 0.5] as const;

export class Enemies {
  readonly alive = new Uint8Array(ENEMY_CAP);
  readonly kind = new Uint8Array(ENEMY_CAP);
  readonly awake = new Uint8Array(ENEMY_CAP);
  /** Horde index behind a closed door, or -1. */
  readonly door = new Int16Array(ENEMY_CAP);
  readonly x = new Float32Array(ENEMY_CAP);
  readonly s = new Float32Array(ENEMY_CAP);
  readonly px = new Float32Array(ENEMY_CAP);
  readonly ps = new Float32Array(ENEMY_CAP);
  readonly hp = new Float32Array(ENEMY_CAP);
  readonly max = new Float32Array(ENEMY_CAP);
  readonly phase = new Float32Array(ENEMY_CAP);
  readonly kx = new Float32Array(ENEMY_CAP);
  readonly ks = new Float32Array(ENEMY_CAP);
  readonly flash = new Float32Array(ENEMY_CAP);
  /** Seconds it still wades at half pace, after bursting a bubble. */
  readonly slow = new Float32Array(ENEMY_CAP);
  /** Keeps to its side. */
  readonly hold = new Uint8Array(ENEMY_CAP);
  private readonly free = new Int16Array(ENEMY_CAP);
  private freeCount = ENEMY_CAP;
  /** One past the highest slot ever used, to bound loops. */
  high = 0;
  count = 0;
  constructor() { for (let i = 0; i < ENEMY_CAP; i++) this.free[i] = ENEMY_CAP - 1 - i; }
  spawn(kind: number, x: number, s: number, hp: number, phase: number, door: number): number {
    if (!this.freeCount) return -1;
    const i = this.free[--this.freeCount]!;
    this.alive[i] = 1; this.kind[i] = kind; this.awake[i] = 0; this.door[i] = door;
    this.x[i] = this.px[i] = x; this.s[i] = this.ps[i] = s; this.hp[i] = this.max[i] = hp;
    this.phase[i] = phase; this.kx[i] = this.ks[i] = this.flash[i] = this.slow[i] = this.hold[i] = 0;
    if (i >= this.high) this.high = i + 1;
    this.count++;
    return i;
  }
  remove(i: number): void {
    if (!this.alive[i]) return;
    this.alive[i] = 0; this.free[this.freeCount++] = i; this.count--;
  }
}

export class Bullets {
  readonly alive = new Uint8Array(BULLET_CAP);
  readonly x = new Float32Array(BULLET_CAP);
  readonly s = new Float32Array(BULLET_CAP);
  readonly ps = new Float32Array(BULLET_CAP);
  readonly left = new Float32Array(BULLET_CAP);
  readonly damage = new Float32Array(BULLET_CAP);
  readonly pierce = new Int8Array(BULLET_CAP);
  readonly last = new Int16Array(BULLET_CAP);
  /** Hits left in a ball of water, each of `damage`; 0 for a plain droplet. */
  readonly hits = new Uint16Array(BULLET_CAP);
  private head = 0;
  spawn(x: number, s: number, range: number, damage: number, pierce: number, hits = 0): void {
    for (let n = 0; n < BULLET_CAP; n++) {
      const i = this.head;
      this.head = (i + 1) % BULLET_CAP;
      if (this.alive[i]) continue;
      this.alive[i] = 1; this.x[i] = x; this.s[i] = this.ps[i] = s; this.left[i] = range;
      this.damage[i] = damage; this.pierce[i] = pierce; this.last[i] = -1; this.hits[i] = hits;
      return;
    }
  }
}

/** The ducks. Positions are absolute; `ox/os` is the offset from the flock centre they are easing towards. */
export class Bodies {
  readonly tier = new Uint8Array(BODY_CAP);
  readonly role = new Uint8Array(BODY_CAP);
  readonly hp = new Int16Array(BODY_CAP);
  readonly id = new Int32Array(BODY_CAP);
  readonly born = new Float32Array(BODY_CAP);
  readonly x = new Float32Array(BODY_CAP);
  readonly s = new Float32Array(BODY_CAP);
  readonly px = new Float32Array(BODY_CAP);
  readonly ps = new Float32Array(BODY_CAP);
  readonly ox = new Float32Array(BODY_CAP);
  readonly os = new Float32Array(BODY_CAP);
  /** Seconds until a brush may hurt this body again. */
  readonly guard = new Float32Array(BODY_CAP);
  /** Gunk touches soaked up since the last duck lost: it takes several to knock one over. */
  readonly grime = new Uint8Array(BODY_CAP);
  /** Droplets gathered towards the next ball of water. */
  readonly bank = new Uint8Array(BODY_CAP);
  /** In a jacuzzi this step. */
  readonly bath = new Uint8Array(BODY_CAP);
  count = 0;
  private nextId = 1;
  add(tier: number, hp: number, role: number, ox: number, os: number, x: number, s: number, time: number): number {
    if (this.count >= BODY_CAP) return -1;
    const i = this.count++;
    this.tier[i] = tier; this.hp[i] = hp; this.role[i] = role; this.id[i] = this.nextId++; this.born[i] = time;
    this.ox[i] = ox; this.os[i] = os; this.x[i] = this.px[i] = x; this.s[i] = this.ps[i] = s; this.guard[i] = 0; this.grime[i] = 0; this.bank[i] = 0; this.bath[i] = 0;
    return i;
  }
  remove(i: number): void {
    const j = --this.count;
    if (i === j) return;
    for (const a of [this.tier, this.role, this.hp, this.id, this.born, this.x, this.s, this.px, this.ps, this.ox, this.os, this.guard, this.grime, this.bank, this.bath]) a[i] = a[j]!;
  }
}
