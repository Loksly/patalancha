import { describe, expect, it } from 'vitest';
import { BATH_CAP, createGame, hashState, step, type Game, type Level } from '../src/sim';
import { pickWeapon } from '../src/sim/weapons';
import { hitEnemy } from '../src/sim/combat';
import { Cause } from '../src/sim/events';
import { damageBody } from '../src/sim/flock';
import { jacuzzi } from '../src/levels/helpers';

/** A pool across the whole channel, so that where the flock swims does not matter. */
const level = (start: number, x = 0, w = 12): Level => ({ id: 80, world: 1, start, length: 200, seed: 5, stars: [1, 2], items: [jacuzzi(20, x, 14, w)] });
const swim = (g: Game, until: number, formation: -1 | 0 | 1 | 2 = -1) => {
  while (g.flock.s < until) step(g, { x: 0, formation, avalanche: false });
};

describe('the jacuzzi', () => {
  it('grows a flock that soaks through by a good gate, and no more than its cap', () => {
    const g = createGame(level(100));
    swim(g, 60);
    expect(g.flock.n).toBeGreaterThanOrEqual(115);
    expect(g.flock.n).toBeLessThanOrEqual(130);
    const crowd = createGame(level(900));
    swim(crowd, 60);
    expect(crowd.baths[0]!.gained).toBe(BATH_CAP);
  });

  it('gives half to half a flock and nothing to one that stays out', () => {
    const half = createGame(level(100, -3, 6)), out = createGame(level(100, -4, 1));
    swim(half, 60); swim(out, 60);
    expect(half.baths[0]!.gained).toBeGreaterThan(3);
    expect(half.baths[0]!.gained).toBeLessThan(20);
    expect(out.flock.n).toBe(100);
  });

  it('silences the guns and stops the clock of a weapon while everybody is in', () => {
    const g = createGame(level(60));
    swim(g, 25);
    expect(g.flock.soak).toBeGreaterThan(0.9);
    g.bullets.alive.fill(0);
    pickWeapon(g, 'soap');
    const time = g.weapon.time;
    for (let i = 0; i < 30; i++) step(g, { x: 0, formation: -1, avalanche: false });
    expect(g.weapon.time).toBeGreaterThan(time - 0.1);
    expect(g.bullets.alive.some(Boolean)).toBe(false);
  });

  it('gets a wounded patosaurio well again', () => {
    const g = createGame(level(200));
    const big = g.bodies.tier.indexOf(1);
    g.flock.invuln = 0;
    damageBody(g, big, 60, Cause.Gate);
    swim(g, 40);
    expect(g.bodies.hp[g.bodies.tier.indexOf(1)]).toBe(100);
  });

  it('softens the Grime in the water', () => {
    const g = createGame(level(30));
    const wet = g.enemies.spawn(2, 0, 27, 12, 0, -1), dry = g.enemies.spawn(2, 0, 80, 12, 0, -1);
    hitEnemy(g, wet, 4, Cause.Contact);
    hitEnemy(g, dry, 4, Cause.Contact);
    expect([g.enemies.hp[wet], g.enemies.hp[dry]]).toEqual([4, 8]);
  });

  it('plays the same twice', () => {
    const play = () => { const g = createGame(level(80)); swim(g, 70); return hashState(g); };
    expect(play()).toBe(play());
  });
});
