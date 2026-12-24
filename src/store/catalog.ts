/** What pearls can buy. Prices are in pearls; the first of each list is free. */
export const SKINS = [
  'classic', 'pirate', 'ninja', 'chef', 'viking', 'astronaut', 'punk', 'wizard', 'flamenco', 'robot', 'unicorn', 'disco',
] as const;
export type SkinId = (typeof SKINS)[number];
export const TRAILS = ['water', 'rainbow', 'confetti', 'lava', 'neon'] as const;
export type TrailId = (typeof TRAILS)[number];

export const SKIN_PRICE: Record<SkinId, number> = {
  classic: 0, pirate: 60, ninja: 100, chef: 140, viking: 180, astronaut: 230, punk: 280,
  wizard: 330, flamenco: 390, robot: 450, unicorn: 520, disco: 600,
};
/** Levels of the finished game: six to a world. */
export const LEVEL_SLOTS = 24;
export const TRAIL_PRICE: Record<TrailId, number> = { water: 0, rainbow: 120, confetti: 200, lava: 300, neon: 420 };
