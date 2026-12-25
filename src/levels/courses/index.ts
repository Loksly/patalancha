/** Generated courses: the road never runs out. A course is named by its rank and its seed. */
import type { Level } from '../../sim/types';
import { APPROVED, type Entry } from './approved';
import { buildCourse, courseId, RANK_COUNT, themeOf as classicTheme } from './build';
import { EXTRA_FROM, extraOf, EXTRAS } from './extras';

export { buildCourse, courseId, RANK_COUNT } from './build';
export { EXTRA_FROM, EXTRAS, extraOf } from './extras';
export { THEMES, type Theme } from './themes';

export const themeOf = (seed: number): string => {
  const extra = extraOf(seed);
  return extra ? extra.themes[(seed - EXTRA_FROM) % extra.themes.length]! : classicTheme(seed);
};

const rankOf = (rank: number): number => Math.max(0, Math.min(RANK_COUNT - 1, Math.floor(rank) || 0));
const find = (rank: number, seed: number): Entry | undefined => (extraOf(seed)?.approved ?? APPROVED)[rankOf(rank)]!.find((e) => e[0] === seed);
/** Only approved seeds are offered or accepted from a link; `buildCourse` builds any. */
export const isApproved = (rank: number, seed: number): boolean => rank === rankOf(rank) && !!find(rank, seed);

export function courseOf(rank: number, seed: number): Level {
  const e = find(rank, seed), extra = extraOf(seed), stars = e && [e[1], e[2]] as const;
  if (!extra) return buildCourse(rankOf(rank), seed, stars);
  return extra.build?.(rankOf(rank), seed, stars) ?? unbuilt(extra.world, rankOf(rank), seed);
}

/** A course whose builder has not arrived: its world and its name, and nothing to swim. */
const unbuilt = (world: 3, rank: number, seed: number): Level =>
  ({ id: courseId(rank, seed), world, start: 1, length: 0, seed, stars: [1, 2], items: [], course: { rank, seed } });
/** Whether `courseOf` could build it: if not, its world's part is needed first. */
export const built = (level: Level): boolean => level.length > 0;

/** From this rank on, every other course comes from a later world. */
export const EXTRA_RANK = 5;

/**
 * The n-th course of a rank. From `EXTRA_RANK` on, and from the win `from` on, a later world's courses
 * take turns with the classic ones; before it, the order is the one first published, so that whoever
 * was offered a course keeps it. Two in a row never share a theme, also across a change of rank.
 */
export function courseFor(rank: number, n: number, from = 0): Level {
  const r = rankOf(rank), at = Math.max(0, Math.floor(n) || 0), since = at - from;
  const extra = EXTRAS[0]!.approved[r]!;
  if (r >= EXTRA_RANK && since >= 0 && since % 2 === 0 && extra.length) return courseOf(r, extra[(since / 2) % extra.length]![0]);
  const list = APPROVED[r]!;
  return courseOf(r, list[at % list.length]![0]);
}
