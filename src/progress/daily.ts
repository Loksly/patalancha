/**
 * The wave of the day (design §4.2): everybody who plays on the same date gets the same course with the
 * same two tactics. It is all worked out from the date, so what is published here never changes for a
 * day: a test pins some. Pure.
 */
import { APPROVED } from '../levels/courses/approved';
import type { TacticId } from '../sim/tactics';

/** Only the first courses of each rank: the list grows at its end. */
export const WAVE_COURSES = 21;
/** The level at which tactics, and the wave with them, open. */
export const WAVE_OPENS = 3;
export const WAVE_PRIZE = { pearls: 60, feathers: 40 } as const;
/** Days beaten that are remembered: more than a year of calendar. */
export const MAX_DAYS = 400;

/**
 * Every pair of tactics but aim+lazy, fizz+lazy and grip+lazy, under which the expert cannot win some
 * course (`npm run waves -- --pairs`). Written out: a tactic added later must not move any day.
 */
const PAIRS: readonly (readonly [TacticId, TacticId])[] = [
  ['early', 'aim'], ['early', 'fizz'], ['early', 'interest'], ['early', 'kamikaze'], ['early', 'grip'], ['early', 'lazy'], ['early', 'magnet'],
  ['aim', 'fizz'], ['aim', 'interest'], ['aim', 'kamikaze'], ['aim', 'grip'], ['aim', 'magnet'],
  ['fizz', 'interest'], ['fizz', 'kamikaze'], ['fizz', 'grip'], ['fizz', 'magnet'],
  ['interest', 'kamikaze'], ['interest', 'grip'], ['interest', 'lazy'], ['interest', 'magnet'],
  ['kamikaze', 'grip'], ['kamikaze', 'lazy'], ['kamikaze', 'magnet'],
  ['grip', 'magnet'],
  ['lazy', 'magnet'],
];

export interface Wave {
  date: string;
  /** 1 on Monday, the duckling's, to 7 on Sunday, the hardest. */
  rank: number;
  seed: number;
  tactics: readonly [TacticId, TacticId];
}

const two = (n: number): string => String(n).padStart(2, '0');
/** The date on this device, which is the only clock the game asks. */
export const dayKey = (now: Date): string => `${String(now.getFullYear()).padStart(4, '0')}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

/** Days since 1970 of a date written as `dayKey` writes it. Time zones have no say. */
const dayNumber = (date: string): number => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / 86_400_000;

export const isDay = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && new Date(dayNumber(v) * 86_400_000).toISOString().slice(0, 10) === v;

/** Never negative: a device that lost its clock may wake up on the last day of 1969. */
const around = (n: number, size: number): number => ((n % size) + size) % size;

/** 0 on Monday. 1 January 1970 was a Thursday. */
export const weekday = (date: string): number => around(dayNumber(date) + 3, 7);

export function waveOf(date: string): Wave {
  const day = dayNumber(date), rank = weekday(date) + 1;
  // One place along the list each day, and one more each week, or a weekday would see only three courses.
  const at = around(day + Math.floor((day + 3) / 7), WAVE_COURSES);
  return { date, rank, seed: APPROVED[rank]![at]![0], tactics: PAIRS[around(day * 7, PAIRS.length)]! };
}

/** A day is paid once. With the memory full, one older than all of it counts as paid. */
export const unpaid = (days: readonly string[], date: string): boolean =>
  !days.includes(date) && !(days.length >= MAX_DAYS && date < days[0]!);

/** The days beaten with one more, oldest first. */
export const withDay = (days: readonly string[], date: string): string[] => [...new Set([...days, date])].sort().slice(-MAX_DAYS);

/** What a month of calendar needs: the blank cells before the first, Monday first, and every date in it. */
export function monthOf(date: string): { blank: number; days: string[] } {
  const head = date.slice(0, 8), last = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7), 0)).getUTCDate();
  return { blank: weekday(`${head}01`), days: Array.from({ length: last }, (_, i) => head + two(i + 1)) };
}
