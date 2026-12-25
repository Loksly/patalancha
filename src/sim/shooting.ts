/**
 * Firing. The flock has a rate of droplets; each one is handed to a duck, in proportion to its life, and
 * that duck's launcher decides what comes out. Other weapons only need to be other launchers.
 */
import { BALL_DROPS, BODY_RADIUS, BULLET_RANGE, DAMAGE, DT, FIRE_RATE } from './constants';
import type { Game } from './state';
import { TANGLE_FIRE } from './boss/hair';
import { FILE } from './types';
import { wield } from './weapons';

/** One droplet's worth of fire, from one body. */
export interface Shot { body: number; damage: number; range: number; pierce: number }
export type Launcher = (g: Game, shot: Shot) => void;

/** Sublinear firepower: a huge flock shoots more, but never so much that hordes stop mattering. */
export const fireRate = (n: number): number => (n <= 30 ? n : 30 * Math.pow(n / 30, 0.55)) * FIRE_RATE;

export const droplet: Launcher = (g, { body, damage, range, pierce }) => {
  const b = g.bodies;
  g.bullets.spawn(b.x[body]!, b.s[body]! + BODY_RADIUS[b.tier[body]!]!, range, damage, pierce);
};

/** A patosaurio gathers its droplets into balls that carry on from enemy to enemy until spent. */
export const waterBall: Launcher = (g, { body, damage, range, pierce }) => {
  const b = g.bodies;
  if (++b.bank[body]! < BALL_DROPS) return;
  b.bank[body] = 0;
  // From a different spot of its chest each time, to cover some width of the channel.
  const across = Math.sin(g.ticks * 2.4 + b.id[body]!) * BODY_RADIUS[1] * 0.8;
  g.bullets.spawn(b.x[body]! + across, b.s[body]! + BODY_RADIUS[1], range, damage, pierce, BALL_DROPS * (pierce + 1));
};

export function shoot(g: Game): void {
  const f = g.flock, b = g.bodies;
  if (!b.count) return;
  // Whoever is soaking in a jacuzzi does not shoot.
  let dry = f.n;
  for (let i = 0; i < b.count && f.soak; i++) if (b.bath[i]) dry -= b.hp[i]!;
  if (dry <= 0) return;
  const wanted = fireRate(dry) * f.rate * g.mods.fireRate * (g.boss && g.boss.tangled > 0 ? TANGLE_FIRE : 1);
  // A weapon takes the place of the droplets, with the same punch behind it.
  if (g.weapon.id) return wield(g, wanted * (DAMAGE + f.damage));
  // Beyond what reads well on screen, droplets grow instead of multiplying.
  const rate = Math.min(wanted, 200), heavy = wanted / rate;
  f.fireAcc += rate * DT;
  const shot: Shot = {
    body: 0, damage: (DAMAGE + f.damage) * heavy, range: BULLET_RANGE * f.range * g.mods.range,
    pierce: f.pierce + (f.formation === FILE ? 1 : 0),
  };
  let total = 0;
  for (let i = 0; i < b.count; i++) if (!b.bath[i]) total += b.hp[i]!;
  while (f.fireAcc >= 1) {
    f.fireAcc--;
    f.shooter = (f.shooter + 0.6180339887) % 1;
    let left = f.shooter * total, i = 0;
    while (i < b.count - 1 && (b.bath[i] || (left -= b.hp[i]!) >= 0)) i++;
    if (b.bath[i]) continue;
    shot.body = i;
    (b.tier[i] ? waterBall : droplet)(g, shot);
  }
}
