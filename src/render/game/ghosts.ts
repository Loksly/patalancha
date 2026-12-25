/** What waits down each side of a fork, shown before it exists in the sim and left behind if not taken. */
import { DIFFICULTY, hordeLayout, materialise, pathSeeds, type Game, type Stock } from '../../sim';
import { Rng } from '../../sim/rng';
import type { ForkItem } from '../../sim/types';

export interface Ghost {
  fork: number; path: number;
  stock: Stock;
  /** Grime standing exactly where the sim will put it: kind, x, s, phase. */
  grime: { kind: number; x: number; s: number; phase: number }[];
  brutes: { x: number; s: number; hp: number }[];
  /** The route through the level that leads here, to place it in the world. */
  route: number[];
  /** With three ways only what says most is previewed: toys lying about would cost too many draw calls. */
  slim: boolean;
}

export function ghosts(game: Game, forks: readonly ForkItem[]): Ghost[] {
  const scale = DIFFICULTY[game.difficulty].grime * game.mods.grimeHp;
  return forks.flatMap((fork, f) => fork.paths.map((items, path): Ghost => {
    const stock: Stock = { gates: [], blocks: [], hazards: [], pearls: [], pending: [], leaps: [], forks: [], baths: [] };
    const seeds = new Map(pathSeeds(game.level.seed, f, path, items));
    const ghost: Ghost = { fork: f, path, stock, grime: [], brutes: [], route: [], slim: fork.paths.length === 3 };
    ghost.route[f] = path;
    for (const item of items) materialise(stock, item);
    for (const item of stock.pending) {
      if (item.t === 'brute') ghost.brutes.push({ x: item.x, s: item.s, hp: Math.round(item.hp * scale) });
      else if (item.t === 'horde') hordeLayout(item, scale, new Rng(seeds.get(item)!), (kind, x, s, phase) => ghost.grime.push({ kind, x, s, phase }));
    }
    return ghost;
  }));
}
