import { describe, expect, it } from 'vitest';
import {
  avalancheNeed, createBot, createGame, Ev, FILE, hashState, step, type Game, type Input, type Item, type Level, type Op,
} from '../src/sim';
import { countTier, addDucks, damageBody, merge, removeDucks, roleCount, split } from '../src/sim/flock';
import { Cause } from '../src/sim/events';
import { K_BRUTE, K_FLUFF, K_GUNK, K_MOLD } from '../src/sim/pools';
import { explode, moveBullets } from '../src/sim/combat';
import { fireRate, shoot } from '../src/sim/shooting';

const level = (items: Item[] = [], start = 10, length = 400): Level => ({ id: 99, world: 1, start, length, seed: 5, stars: [1, 2], items });
const still = (x = 0): Input => ({ x, formation: -1, avalanche: false });
const run = (g: Game, seconds: number, input: Input = still()) => { for (let i = 0; i < seconds * 60; i++) step(g, input); };
const total = (g: Game) => { let n = 0; for (let i = 0; i < g.bodies.count; i++) n += g.bodies.hp[i]!; return n; };

describe('flock', () => {
  const bigs = (g: Game) => countTier(g, 1);

  it('keeps 50 to 149 ducklings and melts each further hundred into a patosaurio', () => {
    for (const [n, big] of [[149, 0], [150, 1], [230, 1], [249, 1], [250, 2], [460, 4]] as const) {
      const g = createGame(level([], n));
      expect([g.flock.n, bigs(g), countTier(g, 0)]).toEqual([n, big, n - big * 100]);
      expect(total(g)).toBe(n);
    }
  });
  it('hatches patosaurios from a big gate and keeps the count', () => {
    const g = createGame(level([], 121));
    addDucks(g, 5000);
    expect(total(g)).toBe(5121);
    expect(countTier(g, 0)).toBeGreaterThanOrEqual(50);
    expect(countTier(g, 0)).toBeLessThan(150);
  });
  it('caps at 9999', () => {
    const g = createGame(level([], 9000));
    addDucks(g, 5000);
    expect(g.flock.n).toBe(9999);
    expect(total(g)).toBe(9999);
  });
  it('tops up a wounded patosaurio before making another', () => {
    const g = createGame(level([], 150));
    g.flock.invuln = 0;
    const big = [...g.bodies.tier.slice(0, g.bodies.count)].indexOf(1);
    damageBody(g, big, 30, Cause.Blast);
    addDucks(g, 100);
    expect([g.flock.n, bigs(g), countTier(g, 0)]).toEqual([220, 1, 120]);
  });
  it('does not flicker when losses and gains cross 150 back and forth', () => {
    const g = createGame(level([], 149));
    let merges = 0, splits = 0;
    for (let i = 0; i < 40; i++) {
      addDucks(g, 2);
      removeDucks(g, 2);
      g.flock.invuln = 0;
      merge(g);
      split(g);
      for (let k = 0; k < g.events.length; k++) {
        if (g.events.list[k]!.type === Ev.Merge) merges++;
        if (g.events.list[k]!.type === Ev.Split) splits++;
      }
      g.events.clear();
    }
    expect([merges, splits, bigs(g), g.flock.n]).toEqual([1, 0, 1, 149]);
  });
  it('lets loose knocks fall on ducklings while there are any', () => {
    const g = createGame(level([], 150));
    g.flock.invuln = 0;
    const big = [...g.bodies.tier.slice(0, g.bodies.count)].indexOf(1);
    damageBody(g, big, 5, Cause.Contact);
    expect([g.flock.n, countTier(g, 0)]).toEqual([145, 45]);
    expect(total(g)).toBe(145);
  });
  it('splits a wounded patosaurio once no duckling is left', () => {
    const g = createGame(level([], 0));
    g.bodies.add(1, 60, 0, 0, 0, 0, 0, 0);
    g.flock.n = 60;
    damageBody(g, 0, 9, Cause.Contact);
    split(g);
    expect(g.bodies.count).toBe(1);
    damageBody(g, 0, 1, Cause.Contact);
    split(g);
    merge(g);
    expect(g.bodies.count).toBe(50);
    expect(g.flock.n).toBe(50);
  });
  it('nobody is lost while a hundred are melting together', () => {
    const g = createGame(level([], 149));
    addDucks(g, 1);
    expect(damageBody(g, 0, 1, Cause.Contact)).toBe(0);
    expect(g.flock.n).toBe(150);
  });
});

describe('firepower', () => {
  /** Damage sent out over `seconds` by a flock of `n` that never moves. */
  const sent = (n: number, seconds: number) => {
    const g = createGame(level([], n));
    let damage = 0;
    for (let i = 0; i < seconds * 60; i++) {
      g.ticks++;
      shoot(g);
      for (let j = 0; j < g.bullets.alive.length; j++) {
        if (!g.bullets.alive[j]) continue;
        damage += g.bullets.damage[j]! * (g.bullets.hits[j] ? g.bullets.hits[j]! / (g.bullets.pierce[j]! + 1) : 1);
        g.bullets.alive[j] = 0;
      }
    }
    return damage;
  };
  it('does the same damage with patosaurios as it would with ducklings alone', () => {
    for (const n of [150, 460, 2000]) expect(sent(n, 20) / (fireRate(n) * 20)).toBeCloseTo(1, 1);
  });
  it('gives a patosaurio its share by life, as balls of water', () => {
    const g = createGame(level([], 250));
    let balls = 0, drops = 0;
    for (let i = 0; i < 600; i++) {
      g.ticks++;
      shoot(g);
      for (let j = 0; j < g.bullets.alive.length; j++) {
        if (!g.bullets.alive[j]) continue;
        if (g.bullets.hits[j]) balls += g.bullets.hits[j]!; else drops++;
        g.bullets.alive[j] = 0;
      }
    }
    expect(balls / (balls + drops)).toBeCloseTo(0.8, 1);
  });
  it('a ball carries on through the grime until its droplets are spent', () => {
    const g = createGame(level([], 1));
    for (let i = 0; i < 4; i++) g.enemies.spawn(K_GUNK, (i - 1.5) * 0.1, 6 + i * 0.6, 1, 0, -1);
    g.bullets.spawn(0, 4, 10, 1, 0, 3);
    g.grid.clear();
    for (let i = 0; i < g.enemies.high; i++) g.grid.insert(i, g.enemies.x[i]!, g.enemies.s[i]!);
    for (let i = 0; i < 20; i++) moveBullets(g);
    expect(g.enemies.count).toBe(1);
  });
});

describe('gates', () => {
  const after = (op: Op, start: number) => {
    const g = createGame(level([{ t: 'gate', s: 3, x: 0, w: 4, op }], start));
    run(g, 1);
    return g;
  };
  it('adds, subtracts, multiplies and divides', () => {
    expect(after({ k: 'add', v: 12 }, 10).flock.n).toBe(22);
    expect(after({ k: 'add', v: -4 }, 10).flock.n).toBe(6);
    expect(after({ k: 'mul', v: 3 }, 10).flock.n).toBe(30);
    expect(after({ k: 'div', v: 2 }, 11).flock.n).toBe(6);
  });
  it('upgrades and roles', () => {
    expect(after({ k: 'upgrade', up: 'damage' }, 5).flock.damage).toBe(1);
    expect(after({ k: 'upgrade', up: 'pierce' }, 5).flock.pierce).toBe(1);
    expect(after({ k: 'upgrade', up: 'rate' }, 5).flock.rate).toBeCloseTo(1.2);
    expect(after({ k: 'upgrade', up: 'range' }, 5).flock.range).toBeCloseTo(1.2);
    const g = after({ k: 'role', role: 'umbrella' }, 5);
    expect(roleCount(g, 2)).toBe(1);
    expect(g.flock.n).toBe(6);
    damageBody(g, 0, 1, Cause.Contact);
    expect(g.flock.n).toBe(6);
  });
  it('only counts one of a pair', () => {
    const gate = (x: number, v: number): Item => ({ t: 'gate', s: 3, x, w: 8, op: { k: 'add', v }, pair: 1 });
    const g = createGame(level([gate(-1, 5), gate(1, 7)]));
    run(g, 1);
    expect(g.flock.n).toBe(15);
  });
  it('charges by being shot and moves', () => {
    const g = createGame(level([
      { t: 'gate', s: 16, x: 0, w: 5, op: { k: 'add', v: -5 }, charge: { per: 1, max: 9 } },
      { t: 'gate', s: 200, x: 0, w: 2, op: { k: 'mul', v: 2 }, move: { amp: 2, period: 4 } },
    ], 20));
    run(g, 1);
    expect(g.gates[0]!.value).toBeGreaterThan(0);
    expect(g.gates[1]!.x).not.toBe(0);
  });
});

describe('the Grime', () => {
  const spawnAt = (g: Game, kind: number, x: number, s: number, hp: number) => {
    const i = g.enemies.spawn(kind, x, s, hp, 0, -1);
    g.enemies.awake[i] = 1;
    return i;
  };
  it('needs three gunk to knock one duck over', () => {
    const g = createGame(level([], 20));
    g.flock.range = 0.001;
    for (let k = 0; k < 60; k++) spawnAt(g, K_GUNK, ((k % 6) - 3) * 0.3, 4 + Math.floor(k / 6) * 0.5, 1);
    run(g, 2.5);
    expect(g.enemies.count).toBe(0);
    // 60 touches are worth 20 ducks, minus the thirds still soaked into the survivors.
    let soaked = 0;
    for (let i = 0; i < g.bodies.count; i++) soaked += g.bodies.grime[i]!;
    expect(g.flock.lost * 3 + soaked).toBeLessThanOrEqual(60);
    expect(g.flock.lost).toBeGreaterThan(8);
  });
  it('trades one life for one life with the rest', () => {
    const g = createGame(level([], 20));
    g.flock.range = 0.001;
    for (let k = 0; k < 6; k++) spawnAt(g, K_FLUFF, (k - 3) * 0.3, 4, 1);
    run(g, 1.5);
    expect(g.enemies.count).toBe(0);
    expect(g.flock.n).toBe(14);
  });
  it('mold releases three gunk', () => {
    const g = createGame(level([], 5));
    const i = spawnAt(g, K_MOLD, 0, 20, 6);
    explode(g, g.enemies.x[i]!, 20, 1, 40, 0);
    expect(g.enemies.count).toBe(3);
  });
  it('a brute stops the flock and bites', () => {
    const g = createGame(level([], 30));
    g.flock.range = 0.001;
    const i = spawnAt(g, K_BRUTE, 0, 8, 500);
    g.brutes.push(i);
    run(g, 0.8);
    expect(g.flock.n).toBeLessThan(30);
    expect(g.enemies.hp[i]!).toBeCloseTo(500 - g.flock.lost, 0);
    expect(g.flock.blocked).toBe(true);
  });
});

describe('bath bombs and avalanche', () => {
  it('chain and blow some ducks away', () => {
    const g = createGame(level([{ t: 'bomb', s: 6, x: 0, hp: 1 }, { t: 'bomb', s: 9, x: 0, hp: 500 }], 80));
    let blasts = 0;
    for (let i = 0; i < 90; i++) { step(g, still()); for (let k = 0; k < g.events.length; k++) if (g.events.list[k]!.type === Ev.Blast) blasts++; }
    expect(blasts).toBe(2);
    expect(g.flock.n).toBeLessThan(80);
    expect(g.flock.n).toBeGreaterThan(30);
  });
  it('avalanche needs a full meter, sweeps and shields', () => {
    const g = createGame(level([{ t: 'horde', s: 20, x: 0, w: 6, n: 40, kind: 'gunk' }], 5));
    g.flock.range = 0.001;
    step(g, { x: 0, formation: -1, avalanche: true });
    expect(g.uses).toBe(0);
    g.charge = avalancheNeed(g);
    step(g, { x: 0, formation: -1, avalanche: true });
    expect(g.uses).toBe(1);
    expect(g.flock.invuln).toBeGreaterThan(1);
    run(g, 1.2);
    expect(g.enemies.count).toBe(0);
    expect(avalancheNeed(g)).toBe(115);
  });
});

describe('formations and difficulty', () => {
  it('file is narrow and deep, with a cooldown', () => {
    const g = createGame(level([], 60));
    run(g, 1);
    const wide = g.flock.halfW;
    step(g, { x: 0, formation: FILE, avalanche: false });
    step(g, { x: 0, formation: 0, avalanche: false });
    expect(g.flock.formation).toBe(FILE);
    run(g, 0.5);
    expect(g.flock.halfW).toBeLessThan(wide * 0.6);
  });
  it('splash difficulty never loses the last duck', () => {
    const g = createGame(level([{ t: 'horde', s: 12, x: 0, w: 4, n: 200, kind: 'gunk' }], 3), { difficulty: 'splash' });
    run(g, 4);
    expect(g.flock.n).toBeGreaterThanOrEqual(1);
    expect(g.phase).toBe('play');
  });
});

describe('determinism', () => {
  it('same seed and inputs give the same state', async () => {
    const { LEVELS } = await import('../src/levels');
    const play = () => {
      const g = createGame(LEVELS[4]!), bot = createBot('expert');
      for (let i = 0; i < 1800; i++) step(g, bot(g));
      return hashState(g);
    };
    expect(play()).toBe(play());
  });
});
