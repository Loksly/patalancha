export const DT = 1 / 60;
/** Gunk touches needed to knock one duck over. */
export const GUNK_PER_DUCK = 3;
/** Flock cruising speed, u/s. */
export const SPEED = 7;
/** Half width of the channel, and how far bodies may go. */
export const HALF = 4.7, EDGE = 4.35;
/** How far the whistle carries, the seconds between two blasts, and how hard each one shoves the Grime aside and back. */
export const WHISTLE_REACH = 8, WHISTLE_EVERY = 2, WHISTLE_SPLIT = 24, WHISTLE_PUSH = 36, WHISTLE_CROWD = 16;
/** Distance over which the lane floats close in, and open again. */
export const NARROW_TAPER = 10;
export const ENEMY_CAP = 1500, BULLET_CAP = 600, BODY_CAP = 420, MAX_DUCKS = 9999;
export const LATERAL = 13;
export const WAKE_AT = 34, HOMING_AT = 10, SPAWN_AHEAD = 75;
export const BULLET_SPEED = 27, BULLET_RANGE = 20, FIRE_RATE = 2, DAMAGE = 1;
export const BOMB_RADIUS = 4, BOMB_DAMAGE = 40;
export const AVALANCHE_BASE = 100, AVALANCHE_STEP = 15, AVALANCHE_REACH = 30, AVALANCHE_DAMAGE = 30, AVALANCHE_SPEED = 34;
export const FORMATION_COOLDOWN = 0.6;
/** Visual and physical radius of a body per tier: the duckling and the patosaurio, our own boss. */
export const BODY_RADIUS = [0.28, 1.25] as const;
export const TIER_HP = [1, 100] as const;
/** At this many ducklings, a hundred of them melt into a patosaurio: there are always 50 to 149 left. */
export const MERGE_AT = 150;
/** While they spiral together nobody can be hurt. */
export const MERGE_SECONDS = 0.8;
/** Droplets a patosaurio gathers into each ball of water. */
export const BALL_DROPS = 6;
/** The flock stops this far short of the end of a boss level, and the boss waits this far beyond it. */
export const BOSS_RUNOUT = 18, BOSS_AHEAD = 12;

/** The fireduck: a small bath bomb every few seconds, at the thickest clump within reach. */
export const FIRE_PERIOD = 3, FIRE_REACH = 18, LOB_FLIGHT = 0.7, LOB_RADIUS = 2, LOB_DAMAGE = 8;
