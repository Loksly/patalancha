/** Where a number of feathers stands on the journey. Never stored: feathers are the only truth. */
export const RANKS = ['egg', 'duckling', 'bronze', 'silver', 'gold', 'crystal', 'champion', 'legend'] as const;
export type RankId = (typeof RANKS)[number];

export const TILES_PER_RANK = 10;
export const FEATHERS_PER_TILE: Record<RankId, number> = {
  egg: 30, duckling: 50, bronze: 75, silver: 100, gold: 130, crystal: 165, champion: 200, legend: 250,
};
export const LAST_RANK = RANKS.length - 1;
/** Absolute index of the first tile of the last rank, whose tiles never run out. */
export const LEGEND_START = LAST_RANK * TILES_PER_RANK;

export interface Place {
  /** Absolute tile, counted from 0 and across ranks. */
  index: number;
  /** Index into RANKS. */
  rank: number;
  /** The number on the tile: from 1 inside its rank. */
  tile: number;
  /** Feathers gathered on this tile, and how many it takes to leave it. */
  into: number;
  need: number;
}

export const rankOfTile = (index: number): number => Math.min(LAST_RANK, Math.floor(index / TILES_PER_RANK));
export const tileNumber = (index: number): number => index - rankOfTile(index) * TILES_PER_RANK + 1;

export function place(feathers: number): Place {
  let left = Math.max(0, Math.floor(Number.isFinite(feathers) ? feathers : 0)), rank = 0;
  while (rank < LAST_RANK) {
    const whole = FEATHERS_PER_TILE[RANKS[rank]!] * TILES_PER_RANK;
    if (left < whole) break;
    left -= whole;
    rank++;
  }
  const need = FEATHERS_PER_TILE[RANKS[rank]!], on = Math.floor(left / need);
  const index = rank * TILES_PER_RANK + on;
  return { index, rank, tile: on + 1, into: left - on * need, need };
}
