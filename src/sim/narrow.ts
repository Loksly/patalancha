/** Where the lane floats close in: how much room there is across the channel at any distance. */
import { EDGE, NARROW_TAPER } from './constants';
import type { NarrowItem } from './types';

const ramp = (v: number): number => Math.max(0, Math.min(1, v));

/** Half the width anything afloat may use at `s`. */
export function edgeAt(narrows: readonly NarrowItem[], s: number): number {
  let edge = EDGE;
  for (const n of narrows) edge = Math.min(edge, EDGE - (EDGE - n.half) * ramp((s - n.s) / NARROW_TAPER) * ramp((n.s + n.length - s) / NARROW_TAPER));
  return edge;
}
