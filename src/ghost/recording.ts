/**
 * A ghost is what was seen of a run, not what was pressed: every two units of channel, where the flock
 * was across it, how many ducks it had and in which formation. Replaying presses would not survive
 * another browser's arithmetic or a change to the game; this does.
 *
 * Pure, and the only code that trusts nothing about a stored recording.
 */
import { EDGE, MAX_DUCKS } from '../sim/constants';
import { isTacticBits } from '../sim/tactics';
import type { Difficulty, Formation, Level } from '../sim/types';

export const SPACING = 2;
/** 1200 units of channel, far longer than any level. */
export const MAX_SAMPLES = 600;
/** Courses are not replayed for ever: only the last few are remembered. */
export const MAX_COURSES = 10;

export interface Recording {
  /** Print of the level it was made on. */
  h: string;
  d: Difficulty;
  /** The tactics it was made with, as `tacticBits` packs them. Missing when there were none. */
  t?: number;
  /** Ducks and score at the finish. */
  n: number;
  s: number;
  /** The path taken at each fork. */
  c: string;
  /** Three bytes a sample, in base64. */
  k: string;
}

export interface Sample { x: number; n: number; formation: Formation }

export const DIFFICULTIES: readonly Difficulty[] = ['splash', 'normal', 'storm'];

/** FNV-1a of the level as it is written: a recording of any other version of it is told apart. */
export function levelPrint(level: Level): string {
  const text = JSON.stringify(level);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

const X_STEP = 0.05, X_ZERO = 100;

export function encode(samples: readonly Sample[]): string {
  let bytes = '';
  for (const { x, n, formation } of samples) {
    const column = Math.max(0, Math.min(2 * X_ZERO, Math.round(x / X_STEP) + X_ZERO));
    const word = (formation << 14) | Math.max(0, Math.min(MAX_DUCKS, Math.round(n)));
    bytes += String.fromCharCode(column, word >> 8, word & 255);
  }
  return btoa(bytes);
}

/** Whatever the bytes say, the samples that come out are ones the game could have made. */
export function decode(k: string): Sample[] {
  let bytes: string;
  try { bytes = atob(k); } catch { return []; }
  const out: Sample[] = [];
  for (let i = 0; i + 2 < bytes.length && out.length < MAX_SAMPLES; i += 3) {
    const word = (bytes.charCodeAt(i + 1) << 8) | bytes.charCodeAt(i + 2);
    const x = (bytes.charCodeAt(i) - X_ZERO) * X_STEP;
    out.push({ x: Math.max(-EDGE, Math.min(EDGE, x)), n: Math.min(MAX_DUCKS, word & 0x3fff), formation: Math.min(2, word >> 14) as Formation });
  }
  return out;
}

/** Where the ghost is at distance `s`: between two samples, and still at the last one past the end. */
export function sampleAt(samples: readonly Sample[], s: number): Sample {
  const at = Math.max(0, Math.min(samples.length - 1, s / SPACING)), i = Math.floor(at);
  const a = samples[i]!, b = samples[Math.min(samples.length - 1, i + 1)]!;
  return { x: a.x + (b.x - a.x) * (at - i), n: a.n, formation: a.formation };
}

/** The route taken, as the track wants it. */
export const routeOf = (r: Recording): number[] => [...r.c].map(Number);

/** What the recorder reads of the game after each step. */
export interface Recorded {
  flock: { s: number; x: number; n: number; formation: number };
  choices: readonly number[];
}

export class Recorder {
  private readonly samples: Sample[] = [];

  watch({ flock }: Recorded): void {
    const due = Math.min(MAX_SAMPLES, Math.floor(flock.s / SPACING) + 1);
    while (this.samples.length < due) this.samples.push({ x: flock.x, n: flock.n, formation: flock.formation as Formation });
  }

  finish(level: Level, difficulty: Difficulty, game: Recorded, score: number, tactics = 0): Recording {
    return {
      h: levelPrint(level), d: difficulty, ...(tactics ? { t: tactics } : {}), n: Math.min(MAX_DUCKS, game.flock.n), s: Math.max(0, Math.round(score)),
      c: Array.from(game.choices, (path) => path ?? 0).join(''), k: encode(this.samples),
    };
  }
}

/** More ducks wins; level on ducks, more points. */
export const beats = (a: { n: number; s: number }, b: { n: number; s: number }): boolean => a.n > b.n || (a.n === b.n && a.s > b.s);

const COURSE = /^c:[0-9a-f]{8}$/;
export const ghostKey = (level: Level, listed: boolean): string => (listed ? String(level.id) : `c:${levelPrint(level)}`);

/** Keeps a won run if it is the best one of this level as it is today. */
export function keepBest(ghosts: Record<string, Recording>, key: string, run: Recording): boolean {
  const had = ghosts[key];
  if (had && had.h === run.h && !beats(run, had)) return false;
  // Re-inserted, so the oldest courses are the first ones listed.
  delete ghosts[key];
  ghosts[key] = run;
  const courses = Object.keys(ghosts).filter((k) => COURSE.test(k));
  for (const old of courses.slice(0, Math.max(0, courses.length - MAX_COURSES))) delete ghosts[old];
  return true;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;

/** A clean copy of a recording, or null. Nothing is repaired: a damaged ghost is no ghost. */
export function cleanRecording(v: unknown): Recording | null {
  if (!isObject(v)) return null;
  const { h, d, t = 0, n, s, c, k } = v;
  if (typeof h !== 'string' || !/^[0-9a-f]{8}$/.test(h)) return null;
  if (!DIFFICULTIES.includes(d as Difficulty)) return null;
  if (!isTacticBits(t)) return null;
  if (!count(n, MAX_DUCKS) || !count(s, 1e9)) return null;
  if (typeof c !== 'string' || !/^[0-2]{0,8}$/.test(c)) return null;
  if (typeof k !== 'string' || !k.length || k.length > MAX_SAMPLES * 4 || k.length % 4 || !/^[A-Za-z0-9+/]+$/.test(k)) return null;
  return { h, d: d as Difficulty, ...(t ? { t } : {}), n, s, c, k };
}

/** The recordings of a save, keeping only real levels and the last courses. */
export function cleanGhosts(v: unknown, slots: number): Record<string, Recording> {
  const out: Record<string, Recording> = {};
  if (!isObject(v)) return out;
  const courses = Object.keys(v).filter((key) => COURSE.test(key)).slice(-MAX_COURSES);
  for (const key of [...Array.from({ length: slots }, (_, i) => String(i + 1)), ...courses]) {
    const run = Object.hasOwn(v, key) ? cleanRecording(v[key]) : null;
    if (run) out[key] = run;
  }
  return out;
}
