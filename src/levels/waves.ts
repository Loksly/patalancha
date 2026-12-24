/** Whether a wave can be won at all: asked of the expert bot, on either side of a fork. */
import { tacticModifiers, type TacticId } from '../sim/tactics';
import { playLevel, routes } from './balance';
import { courseOf } from './courses';

export function expertWins(rank: number, seed: number, tactics: readonly TacticId[]): boolean {
  const level = courseOf(rank, seed), modifiers = tacticModifiers(tactics);
  return routes(level).some((route) => playLevel(level, 'expert', 1, modifiers, route).won);
}
