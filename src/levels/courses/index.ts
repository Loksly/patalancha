/** Generated courses: the road never runs out. A course is named by its rank and its seed. */
import type { Level } from '../../sim/types';
import { APPROVED, type Entry } from './approved';
import { buildCourse, RANK_COUNT } from './build';

export { buildCourse, courseId, RANK_COUNT, themeOf } from './build';
export { THEMES, type Theme } from './themes';

const rankOf = (rank: number): number => Math.max(0, Math.min(RANK_COUNT - 1, Math.floor(rank) || 0));
const find = (rank: number, seed: number): Entry | undefined => APPROVED[rankOf(rank)]!.find((e) => e[0] === seed);
/** Only approved seeds are offered or accepted from a link; `buildCourse` builds any. */
export const isApproved = (rank: number, seed: number): boolean => rank === rankOf(rank) && !!find(rank, seed);

export function courseOf(rank: number, seed: number): Level {
  const e = find(rank, seed);
  return buildCourse(rankOf(rank), seed, e && [e[1], e[2]]);
}

/** The n-th course of a rank. Two in a row never share a theme, also across a change of rank. */
export function courseFor(rank: number, n: number): Level {
  const list = APPROVED[rankOf(rank)]!;
  return courseOf(rank, list[Math.max(0, Math.floor(n) || 0) % list.length]![0]);
}
