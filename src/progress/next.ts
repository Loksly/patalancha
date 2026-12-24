/**
 * Which run comes next. The only place that decides: generated courses will be offered from here once
 * every level of the list is beaten, and the screens will not notice.
 */
import type { Profile } from '../store/data';
import type { Level } from '../sim/types';

/**
 * A level of the list; later also a generated course, or the water slide that ends a rank and cannot be lost.
 */
export type RunKind = 'level' | 'course' | 'slide';
export interface NextRun { kind: RunKind; level: Level }

export function nextRun(p: Profile, levels: readonly Level[]): NextRun {
  const stars = (l: Level) => p.stars[String(l.id)] ?? 0;
  const open = levels.filter((l) => l.id <= p.unlocked);
  const level = open.find((l) => !stars(l)) ?? open.reduce((low, l) => (stars(l) < stars(low) ? l : low), open[0] ?? levels[0]!);
  return { kind: 'level', level };
}
