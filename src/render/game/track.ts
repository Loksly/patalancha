/**
 * Where each stretch of channel lies. The sim runs down a straight lane; this bends and drops it into
 * the world: an offset (x, y) for every distance `s`, plus the pieces of channel to draw.
 */
import { LEAP_SPAN } from '../../sim/spans';
import type { ForkItem, LeapItem, LeapKind, Level } from '../../sim/types';

/** How far each branch of a fork ends from the trunk, and over what distance it gets there. */
export const BRANCH = 6.6, BEND = 18;
/** The next stretch starts a little past the lip, under where the flock is still falling. */
const RESUME = 0.6;
/** A tube reaches all the way down. */
const resume = (kind: LeapKind): number => (kind === 'tube' ? 0.96 : RESUME);
/** Channel drawn behind the start, and past the end of a level. */
const BEHIND = -40, PAST = 2.5;
const NEVER = 1e7;

export interface Offset { x: number; y: number }
export interface Piece {
  x: number; y: number; from: number; to: number;
  /** Sideways bend of a branch: it leaves the trunk at `s0` and, unless `s1` is far away, is back by it. */
  bend: number; s0: number; s1: number;
  /** Bend of the other branch, so neither draws its rim across the other's water. 0 for none. */
  sibling: number;
}
export interface Lip { s: number; x: number; y: number; span: number; kind: LeapKind }

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
export const smooth = (v: number): number => { const u = clamp(v); return u * u * (3 - 2 * u); };
/** Height during a leap, from 0 to `dy`: a little hop off the lip, then gravity. */
export const arc = (u: number, dy: number, hop = 2.6): number => dy * u * u + hop * Math.sin(Math.PI * u) * (1 - u);
/** A spoon throws far higher than an edge does. */
const HOP: Partial<Record<LeapKind, number>> = { catapult: 9 };
/** How far to each side El Tubo snakes, and how far with less motion. */
const SWAY = 3.2, CALM_SWAY = 1.1;
/** Sideways bends of a tube at `u` of the way down: out one way, back and out the other. */
const snake = (u: number, calm: boolean): number => (calm ? CALM_SWAY : SWAY) * Math.sin(u * Math.PI * 2) * smooth(u / 0.18) * smooth((1 - u) / 0.18);
export const bendAt = (s: number, bend: number, s0: number, s1: number): number => bend * smooth((s - s0) / BEND) * (1 - smooth((s - (s1 - BEND)) / BEND));

const byS = <T extends { s: number }>(a: T, b: T): number => a.s - b.s;
const side = (path: number): number => (path ? BRANCH : -BRANCH);
const leapOf = (items: readonly unknown[]): LeapItem | undefined => (items as LeapItem[]).find((i) => i.t === 'leap');

type Stop = { s: number; fork?: ForkItem; leap?: LeapItem; index: number };

export class Track {
  readonly forks: ForkItem[];
  private readonly stops: Stop[];
  private readonly end: number;

  constructor(level: Level, private readonly calm = false) {
    this.end = level.length;
    const sorted = [...level.items].sort(byS);
    this.forks = sorted.filter((i): i is ForkItem => i.t === 'fork');
    let index = 0;
    this.stops = sorted.flatMap((i): Stop[] => (i.t === 'fork' ? [{ s: i.s, fork: i, index: index++ }] : i.t === 'leap' ? [{ s: i.s, leap: i, index: -1 }] : []));
  }

  /** `route` lists the path taken at each fork; forks not reached yet count as the first path. */
  offset(s: number, route: readonly number[], out: Offset = { x: 0, y: 0 }): Offset {
    let x = 0, y = 0;
    for (const stop of this.stops) {
      if (s <= stop.s) break;
      let leap = stop.leap;
      if (stop.fork) {
        const path = route[stop.index] ?? 0, length = stop.fork.length;
        leap = leapOf(stop.fork.paths[path]!);
        x += bendAt(s, side(path), stop.s, leap ? NEVER : stop.s + length);
      }
      if (!leap) continue;
      const u = clamp((s - leap.s) / LEAP_SPAN[leap.kind]);
      x += (leap.dx ?? 0) * smooth(u);
      // A tube is ridden, not jumped: it eases into its drop and out of it.
      if (leap.kind === 'tube') {
        x += snake(u, this.calm);
        y += (leap.dy ?? 0) * smooth(u);
      } else y += arc(u, leap.dy ?? 0, HOP[leap.kind]);
    }
    out.x = x;
    out.y = y;
    return out;
  }

  /** How far a tube has the lane bent away at `s`: the camera only follows part of it. */
  sway(s: number, route: readonly number[]): number {
    const flying = this.flight(s, route);
    return flying?.leap.kind === 'tube' ? snake(flying.u, this.calm) : 0;
  }

  /** The leap whose gap contains `s`, if any, and how far across it. */
  flight(s: number, route: readonly number[]): { leap: LeapItem; u: number; index: number } | null {
    for (const stop of this.stops) {
      const leap = stop.leap ?? leapOf(stop.fork!.paths[route[stop.index] ?? 0]!);
      if (!leap) continue;
      const span = LEAP_SPAN[leap.kind], u = (s - leap.s) / span;
      if (u > 0 && u < 1) return { leap, u, index: stop.index };
    }
    return null;
  }

  /** Every stretch of channel and every lip, as things stand after `route`. */
  layout(route: readonly number[]): { pieces: Piece[]; lips: Lip[] } {
    const pieces: Piece[] = [], lips: Lip[] = [];
    let x = 0, y = 0, from = BEHIND;
    const add = (p: Partial<Piece> & { from: number; to: number }) => pieces.push({ x, y, bend: 0, s0: 0, s1: NEVER, sibling: 0, ...p });
    for (const stop of this.stops) {
      add({ from, to: stop.s });
      if (stop.fork) {
        const fork = stop.fork, taken = route[stop.index], end = fork.s + fork.length;
        const leaps = fork.paths.map(leapOf);
        leaps.forEach((leap, path) => {
          const s1 = leap ? NEVER : end, to = leap ? leap.s : end;
          add({ from: fork.s, to, bend: side(path), s0: fork.s, s1, sibling: side(1 - path) });
          if (!leap) return;
          const span = LEAP_SPAN[leap.kind];
          lips.push({ s: leap.s, x: x + side(path), y, span, kind: leap.kind });
          // The way not taken keeps a stretch of its own landing, drifting off behind its waterfall.
          if (taken !== path) pieces.push({ x: x + side(path) + (leap.dx ?? 0), y: y + (leap.dy ?? 0), from: leap.s + span * resume(leap.kind), to: leap.s + span + 45, bend: 0, s0: 0, s1: NEVER, sibling: 0 });
        });
        const path = taken ?? 0, leap = leaps[path];
        if (leap) {
          x += side(path) + (leap.dx ?? 0);
          y += leap.dy ?? 0;
          from = leap.s + LEAP_SPAN[leap.kind] * resume(leap.kind);
        } else from = end;
      } else {
        const leap = stop.leap!;
        lips.push({ s: leap.s, x, y, span: LEAP_SPAN[leap.kind], kind: leap.kind });
        x += leap.dx ?? 0;
        y += leap.dy ?? 0;
        from = leap.s + LEAP_SPAN[leap.kind] * resume(leap.kind);
      }
    }
    add({ from, to: this.end + PAST });
    return { pieces, lips };
  }
}
