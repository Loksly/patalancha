/**
 * Which run comes next. The only place that decides: once every level of the list is beaten, generated
 * courses are offered from here, and the screens do not notice.
 */
import { courseFor } from '../levels/courses';
import type { Profile } from '../store/data';
import type { Level } from '../sim/types';
import { place } from './ranks';

/**
 * A level of the list; later also a generated course, or the water slide that ends a rank and cannot be lost.
 */
export type RunKind = 'level' | 'course' | 'slide';
export interface NextRun { kind: RunKind; level: Level }

export function nextRun(p: Profile, levels: readonly Level[]): NextRun {
  const stars = (l: Level) => p.stars[String(l.id)] ?? 0;
  // Wins move the list of courses on: a course that was lost comes back until it is beaten.
  if (levels.every((l) => stars(l))) return { kind: 'course', level: courseFor(place(p.feathers).rank, p.stats.wins) };
  const open = levels.filter((l) => l.id <= p.unlocked);
  const level = open.find((l) => !stars(l)) ?? levels.find((l) => !stars(l))!;
  return { kind: 'level', level };
}
