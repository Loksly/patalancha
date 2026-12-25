/** A member of the Grime comes into the world, as tough as this game makes them. */
import { KIND_HP } from './pools';
import type { Game } from './state';

/**
 * Life is counted in whole droplets, so a factor that falls between two is shared out: one in so many is
 * born with one more. A running remainder does it, and leaves the random numbers of the game alone.
 */
function lifeOf(g: Game, kind: number): number {
  const exact = KIND_HP[kind]! * g.mods.grimeLife;
  let life = Math.floor(exact);
  g.lifeOwed += exact - life;
  if (g.lifeOwed >= 1 - 1e-9) {
    g.lifeOwed -= 1;
    life++;
  }
  return life;
}

export function spawnGrime(g: Game, kind: number, x: number, s: number, phase: number, door: number): number {
  const i = g.enemies.spawn(kind, x, s, lifeOf(g, kind), phase, door);
  if (i < 0) g.dropped++;
  return i;
}
