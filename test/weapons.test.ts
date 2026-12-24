import { describe, expect, it } from 'vitest';
import { holdOff, throughput, worth, type Scene } from '../src/sim/weapons/bench';
import { pickWeapon } from '../src/sim/weapons';
import { createGame, hashState, step, WEAPON_SECONDS, WEAPONS, type WeaponId } from '../src/sim';
import { LEVELS } from '../src/levels';

/** Where each toy is meant to shine, and where it is meant not to. */
const NICHE: Record<WeaponId, { good: Scene[]; poor: Scene[] }> = {
  hose: { good: ['brute', 'boss'], poor: ['wide', 'pack'] },
  balloons: { good: ['pack'], poor: ['brute', 'boss', 'close'] },
  soap: { good: ['wide'], poor: ['brute', 'boss'] },
  bubbles: { good: ['crust'], poor: ['brute', 'boss'] },
  torpedo: { good: ['brute', 'boss'], poor: ['wide'] },
  dryer: { good: [], poor: ['brute', 'boss', 'wide'] },
};

describe('the testing tank', () => {
  for (const weapon of WEAPONS) {
    it(`${weapon} is strong in its niche and weak outside it`, () => {
      for (const scene of NICHE[weapon].good) {
        expect(worth(scene, weapon), scene).toBeGreaterThan(1.4);
        expect(worth(scene, weapon), scene).toBeLessThan(1.9);
      }
      for (const scene of NICHE[weapon].poor) {
        expect(worth(scene, weapon), scene).toBeGreaterThan(0.2);
        expect(worth(scene, weapon), scene).toBeLessThan(0.9);
      }
    });
  }

  it('gives the hose the edge on a file of Grime, and the dryer on holding a charge off', () => {
    expect(worth('file', 'hose')).toBeGreaterThan(1.4);
    expect(holdOff('dryer', { ducks: 30 }) / holdOff(null, { ducks: 30 })).toBeGreaterThan(1.5);
  });

  it('pays about half as much again at level 2', () => {
    for (const [weapon, scene] of [['hose', 'brute'], ['balloons', 'pack'], ['soap', 'wide'], ['bubbles', 'crust'], ['torpedo', 'brute'], ['dryer', 'wide']] as const) {
      expect(throughput(scene, weapon, { level: 2 }) / throughput(scene, weapon), weapon).toBeGreaterThan(1.3);
    }
  });
});

describe('weapons on offer', () => {
  it('never puts soap in front of a boss: it skids past almost anything that size', () => {
    for (const level of LEVELS.filter((l) => l.boss)) {
      const items = level.items.flatMap((i) => (i.t === 'fork' ? i.paths.flat() : [i]));
      for (const i of items) {
        if (i.t === 'gate' && i.op.k === 'weapon') expect(i.op.weapon, `level ${level.id}`).not.toBe('soap');
        if (i.t === 'box' && i.prize?.t === 'weapon') expect(i.prize.weapon, `level ${level.id}`).not.toBe('soap');
      }
    }
  });
});

describe('carrying a weapon', () => {
  const run = (g: ReturnType<typeof createGame>, seconds: number) => { for (let i = 0; i < seconds * 60; i++) step(g, { x: 0, formation: -1, avalanche: false }); };

  it('lasts its time, levels up when picked twice and is replaced by another', () => {
    const g = createGame(LEVELS[0]!);
    pickWeapon(g, 'hose');
    run(g, 2);
    pickWeapon(g, 'hose');
    expect(g.weapon).toMatchObject({ id: 'hose', level: 2, time: WEAPON_SECONDS });
    pickWeapon(g, 'soap');
    expect(g.weapon).toMatchObject({ id: 'soap', level: 1 });
    run(g, WEAPON_SECONDS + 0.1);
    expect(g.weapon.id).toBeNull();
  });

  it('plays the same twice, and the hash knows what is carried', () => {
    for (const weapon of WEAPONS) {
      const play = () => { const g = createGame(LEVELS[1]!); run(g, 3); pickWeapon(g, weapon); run(g, 6); return g; };
      const a = play(), b = play();
      expect(hashState(a), weapon).toBe(hashState(b));
      b.weapon.time -= 0.5;
      expect(hashState(a), weapon).not.toBe(hashState(b));
    }
  });
});
