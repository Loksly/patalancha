/** The sixteen badges: what each one counts and where its bronze, silver and gold are. */
import type { Profile } from '../store/data';
import type { Level } from '../sim/types';

export const BADGES = [
  'traveller', 'constellation', 'explorer', 'brave', 'bosses', 'dry', 'close', 'patosaur',
  'domino', 'surfer', 'broom', 'unstoppable', 'shifter', 'pearler', 'stylist', 'storm',
] as const;
export type BadgeId = (typeof BADGES)[number];
/** 0 is not yet earned; 1, 2 and 3 are bronze, silver and gold. */
export type Tier = 0 | 1 | 2 | 3;

export const bits = (mask: number): number => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
export const sum = (record: Record<string, number>, of: (v: number) => number = (v) => v): number =>
  Object.values(record).reduce((a, v) => a + of(v), 0);

/** Paths that exist in the list of levels, and how many of them are brave: counted as saves do, one bit per side and level. */
export function pathCounts(levels: readonly Level[]): { all: number; brave: number } {
  let all = 0, brave = 0;
  for (const level of levels) {
    let ways = 0, bold = 0;
    for (const item of level.items) {
      if (item.t !== 'fork') continue;
      item.paths.forEach((_, path) => { ways |= 1 << path; });
      item.signs.forEach((s, path) => { if (s.tone === 'brave') bold |= 1 << path; });
    }
    all += bits(ways);
    brave += bits(bold);
  }
  return { all, brave };
}

const FIXED: Record<BadgeId, readonly [number, number, number | 'all']> = {
  traveller: [1, 25, 150], constellation: [6, 30, 72], explorer: [4, 16, 'all'], brave: [2, 8, 'all'], bosses: [1, 2, 4],
  dry: [10, 3, 0], close: [10, 3, 1], patosaur: [150, 300, 600], domino: [3, 5, 8], surfer: [100, 200, 350],
  broom: [1000, 10_000, 100_000], unstoppable: [5, 15, 30], shifter: [1, 10, 30], pearler: [200, 1500, 6000],
  stylist: [2, 6, 12], storm: [1, 6, 24],
};
/** Badges where the smaller number is the feat. */
export const LESS_IS_MORE: ReadonlySet<BadgeId> = new Set<BadgeId>(['dry', 'close']);

export function thresholds(id: BadgeId, levels: readonly Level[]): [number, number, number] {
  const [a, b, c] = FIXED[id];
  if (c !== 'all') return [a, b, c];
  // "All of them" is what the game holds today, but never an easier gold than silver:
  // with few worlds built it stays out of reach until more of them exist.
  const counts = pathCounts(levels);
  return [a, b, Math.max(b + 1, id === 'brave' ? counts.brave : counts.all)];
}

/** How far the profile has got. For the badges where less is more, -1 means never. */
export function badgeValue(id: BadgeId, p: Profile, levels: readonly Level[]): number {
  const s = p.stats;
  switch (id) {
    case 'traveller': return s.wins;
    case 'constellation': return sum(p.stars);
    case 'explorer': return sum(p.paths, bits);
    case 'brave': return sum(p.brave, bits);
    case 'bosses': return levels.filter((l) => l.boss && p.stars[String(l.id)]).length;
    case 'dry': return s.dry;
    case 'close': return s.close;
    case 'patosaur': return s.ducks;
    case 'domino': return s.chain;
    case 'surfer': return s.surf;
    case 'broom': return s.kills;
    case 'unstoppable': return Math.floor(s.unbeatable);
    case 'shifter': return s.shifter;
    case 'pearler': return s.pearls;
    case 'stylist': return p.skins.length;
    case 'storm': return Object.keys(p.storm).length;
  }
}

export function tierFor(id: BadgeId, value: number, levels: readonly Level[]): Tier {
  const at = thresholds(id, levels), less = LESS_IS_MORE.has(id);
  if (less && value < 0) return 0;
  let tier: Tier = 0;
  for (let i = 0; i < 3; i++) if (less ? value <= at[i]! : value >= at[i]!) tier = (i + 1) as Tier;
  return tier;
}

export interface Medal { id: BadgeId; tier: 1 | 2 | 3 }
