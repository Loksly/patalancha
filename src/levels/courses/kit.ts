/** A course is laid out front to back: every piece is placed at a cursor and moves it on. */
import { LEAP_SPAN } from '../../sim/spans';
import { Rng } from '../../sim/rng';
import type { GrimeKind, HordeItem, Item, LeapItem, Op, Sign, WeaponId } from '../../sim/types';
import { L, R, add, arm, bomb, brute, div, fork, gate, horde, mul, pearls, waterfall } from '../helpers';

/** What a rank turns up: each knob climbs gently from rank 0 to rank 7. */
export interface Knobs {
  rank: number;
  /** 0 at rank 0, 1 at the last rank. */
  t: number;
  /** Ducks at the start. */
  start: number;
  /** Multiplies the hordes along the way. */
  grime: number;
  /** Ducks' worth of the final horde. */
  finale: number;
  /** Health of an ordinary brute. */
  brute: number;
  /** Chance that the worse gate of a pair takes ducks away. */
  trap: number;
  /** Extra hazards and bombs a section may sprinkle. */
  clutter: number;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
// Written out: powers may differ in the last digit from one engine to another, and a course must not.
/** t^0.7 and t^1.2 for the eight ranks. */
const EARLY = [0, 0.256, 0.416, 0.552, 0.676, 0.79, 0.898, 1];
const LATE = [0, 0.097, 0.222, 0.362, 0.511, 0.668, 0.831, 1];

export function knobs(rank: number): Knobs {
  const t = rank / 7;
  // The crowds thicken faster at the start of the road than at its end: the first ranks are easy to tell apart.
  const crowd = EARLY[rank]!;
  return {
    rank, t,
    start: Math.round(lerp(30, 20, t)),
    grime: lerp(0.68, 1.25, crowd),
    finale: Math.round(lerp(380, 640, crowd)),
    brute: Math.round(lerp(55, 265, LATE[rank]!)),
    trap: lerp(0, 0.9, t),
    clutter: Math.round(lerp(0, 3, t)),
  };
}

const HORDE_GAP = 0.57, HORDE_ROW = 0.55;
/** A leap may not take off with more Grime than this in sight, the far shore included: how far that is, and how much. */
const SIGHT = 82, SHORE_CROWD = 230;
/** How long a horde is, front to back. */
export const depth = (n: number, w: number): number => Math.ceil(n / Math.max(1, Math.round(w / HORDE_GAP))) * HORDE_ROW;

export class Track {
  readonly items: Item[] = [];
  s = 24;
  private pairs = 0;
  /** While a fork is being laid, pieces go to one of its paths. */
  private into: Item[] = this.items;
  /** The last lip, and how much more Grime may stand within sight of it. */
  private lip = -SIGHT;
  private room = 0;

  constructor(readonly k: Knobs, readonly rng: Rng) {}

  put(...items: Item[]): void { this.into.push(...items); }
  go(d: number): void { this.s += d; }
  /** -1 or 1. */
  side(): number { return this.rng.next() < 0.5 ? -1 : 1; }
  /** Around `v`, give or take a fifth, so that two courses never count alike. */
  near(v: number): number { return Math.round(v * this.rng.range(0.85, 1.15)); }

  /** A pair of gates, the better one on either side. */
  pair(good: Op, bad: Op): void {
    const pair = ++this.pairs, flip = this.side() < 0;
    this.put(gate(this.s, L, flip ? bad : good, { pair }), gate(this.s, R, flip ? good : bad, { pair }));
    this.go(14);
  }

  /** A pair of sums, or of a sum and a product, with a trap the higher the rank. */
  sums(size = 24): void {
    const good: Op = this.rng.next() < 0.3 ? mul(2) : add(this.near(size));
    const trapped = this.rng.next() < this.k.trap;
    const bad: Op = !trapped ? add(this.near(size * 0.45)) : this.rng.next() < 0.5 ? add(-this.near(size * 0.5)) : div(2);
    this.pair(good, bad);
  }

  weapons(a: WeaponId, b: WeaponId): void { this.pair(arm(a), arm(b)); }

  /** A horde of `n` before the rank has its say; the cursor moves past its tail. */
  swarm(n: number, x = 0, w = 8.4, extra: Partial<HordeItem> = {}, scaled = true, kind: GrimeKind = 'gunk'): void {
    let count = Math.round(scaled ? this.near(n * this.k.grime) : n);
    if (this.s + 6 < this.lip + SIGHT) {
      count = Math.max(40, Math.min(count, this.room));
      this.room -= count;
    }
    this.put(horde(this.s + 6, x, w, count, kind, extra));
    this.go(6 + depth(count, w) + 6);
  }

  /** A horde behind a door that opens a little before the flock gets there. */
  door(n: number, x = 0, w = 8.4, scaled = true): void {
    this.swarm(n, x, w, { door: { openAt: Math.round(this.s + 6 - 28) } }, scaled);
  }

  /** Room enough after the last leap for a horde of any size. */
  clear(): void {
    while (this.s + 6 < this.lip + SIGHT) this.sums(30);
  }

  big(hp = 1, x = 0): void {
    this.put(brute(this.s + 8, x, this.near(this.k.brute * hp)));
    this.go(18);
  }

  bombs(count: number, ahead = 8, spread = 2.4): void {
    for (let i = 0; i < count; i++) this.put(bomb(this.s + ahead + i * 3, (i % 2 ? 1 : -1) * this.rng.range(spread * 0.5, spread), 8 + Math.round(this.k.t * 4)));
  }

  pearls(path: 'line' | 'wave' | 'arc' = 'wave', n = 8, x = this.side() * 1.6): void {
    this.put(pearls(this.s, x, n, path));
  }

  /** A jump. Nothing else may stand between the lip and the far shore. */
  leap(extra: Partial<LeapItem> = {}): void {
    this.put(waterfall(this.s, { pearls: 10, dx: this.side() * this.rng.range(3, 6), dy: -this.rng.range(5, 8), ...extra }));
    this.lip = this.s;
    this.room = SHORE_CROWD;
    this.go(LEAP_SPAN.waterfall + 5);
  }

  /** An islet with a calm side and a brave one; the sides of the channel they are on are a toss. */
  fork(calm: [Sign, () => void], brave: [Sign, () => void]): void {
    const start = this.s + 2, calmFirst = this.side() > 0, pick = calmFirst ? [calm, brave] : [brave, calm];
    const paths = pick.map(([, lay]) => {
      const path: Item[] = [];
      this.into = path;
      this.s = start + 16;
      lay();
      this.into = this.items;
      return { path, end: this.s };
    });
    const end = Math.ceil(Math.max(paths[0]!.end, paths[1]!.end));
    this.items.push(fork(start, end - start, [pick[0]![0], paths[0]!.path], [pick[1]![0], paths[1]!.path]));
    this.s = end + 6;
  }
}
