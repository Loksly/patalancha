export const DT = 1 / 60;
/** Gunk touches needed to knock one duck over. */
export const GUNK_PER_DUCK = 3;
/** Flock cruising speed, u/s. */
export const SPEED = 7;
/** Half width of the channel, and how far bodies may go. */
export const HALF = 4.7, EDGE = 4.35;
export const ENEMY_CAP = 1500, BULLET_CAP = 600, BODY_CAP = 420, MAX_DUCKS = 9999;
export const LATERAL = 13;
export const WAKE_AT = 34, HOMING_AT = 10, SPAWN_AHEAD = 75;
export const BULLET_SPEED = 27, BULLET_RANGE = 20, FIRE_RATE = 2, DAMAGE = 1;
export const BOMB_RADIUS = 4, BOMB_DAMAGE = 40;
export const AVALANCHE_BASE = 100, AVALANCHE_STEP = 15, AVALANCHE_REACH = 30, AVALANCHE_DAMAGE = 30, AVALANCHE_SPEED = 34;
export const FORMATION_COOLDOWN = 0.6;
/** Visual and physical radius of a duck body per tier (1, 10 and 100 ducks). */
export const BODY_RADIUS = [0.28, 0.5, 0.85] as const;
export const TIER_HP = [1, 10, 100] as const;
/** The flock stops this far short of the end of a boss level, and the boss waits this far beyond it. */
export const BOSS_RUNOUT = 18, BOSS_AHEAD = 13;
