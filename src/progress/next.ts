/**
 * Which run comes next. The only place that decides: once every level of the list is beaten, generated
 * courses are offered from here, and the screens do not notice.
 */
import { courseFor } from '../levels/courses';
import type { Profile } from '../store/data';
import type { Level } from '../sim/types';
import { place } from './ranks';
import { slidesDue } from './slides';

/** A level of the list, a generated course, or the water slide, which cannot be lost. */
export type RunKind = 'level' | 'course' | 'slide';
export type NextRun = { kind: 'level' | 'course'; level: Level } | { kind: 'slide'; rank: number; n: number };

export function nextRun(p: Profile, levels: readonly Level[]): NextRun {
  // The prize comes before whatever was next.
  if (slidesDue(p, levels).length) return { kind: 'slide', rank: place(p.feathers).rank, n: p.rides };
  const stars = (l: Level) => p.stars[String(l.id)] ?? 0;
  // Wins move the list of courses on: a course that was lost comes back until it is beaten.
  if (levels.every((l) => stars(l))) return { kind: 'course', level: courseFor(place(p.feathers).rank, p.stats.wins, p.mixFrom) };
  const open = levels.filter((l) => l.id <= p.unlocked);
  const level = open.find((l) => !stars(l)) ?? levels.find((l) => !stars(l))!;
  return { kind: 'level', level };
}
