/** Distance flown, which at cruising speed is 1.5 to 3 seconds in the air. */
import type { LeapKind } from './types';

export const LEAP_SPAN: Record<LeapKind, number> = { waterfall: 17, catapult: 18, tube: 20, pipes: 18 };

/** Seconds the flock sits at the lip before it goes: the spoon has to bend first. */
export const LEAP_LOAD: Record<LeapKind, number> = { waterfall: 0, catapult: 1.2, tube: 0, pipes: 0 };
