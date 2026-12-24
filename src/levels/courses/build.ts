/**
 * Builds the course of a (rank, seed). Deterministic, published and therefore frozen, together with the
 * other files of this folder: approved seeds point at what they lay out, so a change of content needs a
 * new version next to them, not an edit (a test pins every entry).
 */
import { Rng } from '../../sim/rng';
import type { Level } from '../../sim/types';
import { knobs, Track } from './kit';
import { OPENINGS } from './openings';
import { BODIES, THEMES, type Theme } from './themes';

export const RANK_COUNT = 8;
/** Room after the last horde: the tub. */
const RUNOUT = 14;

const uint = (v: number): number => (Number.isFinite(v) ? v >>> 0 : 0);
export const themeOf = (seed: number): Theme => THEMES[uint(seed) % THEMES.length]!;
export const openingOf = (seed: number): number => new Rng(uint(seed) ^ 0x5eed).int(OPENINGS.length);
/** Clear of the ids of the levels of the list, and different for every course. */
export const courseId = (rank: number, seed: number): number => 1000 + uint(seed) * RANK_COUNT + rank;

export function buildCourse(rank: number, seed: number, stars?: readonly [number, number]): Level {
  const r = Math.max(0, Math.min(RANK_COUNT - 1, Math.floor(rank) || 0)), id = uint(seed);
  const k = knobs(r), rng = new Rng(Math.imul(id, 2654435761) ^ (r + 1)), c = new Track(k, rng);
  const theme = themeOf(id);
  OPENINGS[openingOf(id)]!(c);
  BODIES[theme](c);
  // A seed from a link that was never approved still gets stars, if rough ones.
  const goals: [number, number] = stars ? [stars[0], stars[1]] : [k.start * 3, k.start * 8];
  return {
    id: courseId(r, id), world: 1, start: k.start, length: Math.ceil(c.s + RUNOUT), seed: id, stars: goals,
    items: c.items, tips: [{ s: 0, key: `course.${theme}` }], course: { rank: r, seed: id },
  };
}
