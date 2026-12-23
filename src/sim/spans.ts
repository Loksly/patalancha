/** Distance flown, which at cruising speed is 1.5 to 3 seconds in the air. */
import type { LeapKind } from './types';

export const LEAP_SPAN: Record<LeapKind, number> = { waterfall: 17, catapult: 18, tube: 20, pipes: 18 };
