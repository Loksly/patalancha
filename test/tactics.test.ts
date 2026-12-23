import { describe, expect, it } from 'vitest';
import { createGame, Ev, step, type Game, type Input, type Item, type Level, type Op } from '../src/sim';
import { explode } from '../src/sim/combat';
import { Cause } from '../src/sim/events';
import { damageBody, removeDucks } from '../src/sim/flock';
import { K_FLUFF } from '../src/sim/pools';
import { avalancheNeed } from '../src/sim/state';
import { earnedPearls } from '../src/sim/step';
import { TACTICS, tacticModifiers, tacticSlots, type TacticId } from '../src/sim/tactics';

const level = (items: Item[] = [], start = 10): Level => ({ id: 99, world: 1, start, length: 400, seed: 5, stars: [1, 2], items });
const game = (tactics: TacticId[], items: Item[] = [], start = 10) => createGame(level(items, start), { modifiers: tacticModifiers(tactics) });
const still: Input = { x: 0, formation: -1, avalanche: false };
const run = (g: Game, seconds: number, input = still) => { for (let i = 0; i < seconds * 60; i++) step(g, input); };
const gate = (op: Op): Item => ({ t: 'gate', s: 3, x: 0, w: 4, op });

describe('tactics', () => {
  it('open one slot at level 3 and two at level 9', () => {
    expect([1, 2, 3, 8, 9, 24].map(tacticSlots)).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it('cost something as well as give: none is the identity', () => {
    const plain = tacticModifiers([]);
    for (const id of TACTICS) expect(tacticModifiers([id])).not.toEqual(plain);
  });
  it('do not stack with themselves', () => {
    expect(tacticModifiers(['early', 'early'])).toEqual(tacticModifiers(['early']));
  });
  it('early birds: ten more ducks, slower fire', () => {
    expect(game(['early']).flock.n).toBe(20);
    expect(tacticModifiers(['early']).fireRate).toBeLessThan(1);
  });
  it('good aim: longer reach, slower fire', () => {
    const reach = (t: TacticId[]) => { const g = game(t); run(g, 0.5); return Math.max(...Array.from(g.bullets.left).filter((_, i) => g.bullets.alive[i])); };
    expect(reach(['aim'])).toBeGreaterThan(reach([]) * 1.2);
    expect(tacticModifiers(['aim']).fireRate).toBeLessThan(1);
  });
  it('extra fizz: the wider blast reaches ducks further away', () => {
    const lost = (t: TacticId[]) => {
      const g = game(t, [{ t: 'bomb', s: 4.2, x: 0, hp: 1 }], 40);
      const b = g.blocks[0]!;
      b.hp = 0;
      b.alive = false;
      explode(g, b.x, b.s, 3 * g.mods.bombRadius, 40, 1);
      return 40 - g.flock.n;
    };
    expect(lost(['fizz'])).toBeGreaterThan(lost([]));
  });
  it('compound interest: more from + gates, less from × gates', () => {
    const after = (t: TacticId[], op: Op) => { const g = game(t, [gate(op)], 100); run(g, 1); return g.flock.n; };
    expect(after(['interest'], { k: 'add', v: 10 })).toBe(115);
    expect(after([], { k: 'add', v: 10 })).toBe(110);
    expect(after(['interest'], { k: 'mul', v: 2 })).toBe(190);
  });
  it('kamikaze: a fallen duck takes the Grime around it', () => {
    const fallen = (t: TacticId[]) => {
      const g = game(t);
      const b = g.bodies;
      for (let i = 0; i < 5; i++) { const j = g.enemies.spawn(K_FLUFF, b.x[0]! + 0.1 * i, b.s[0]! + 0.3, 1, 0, -1); g.enemies.awake[j] = 1; }
      damageBody(g, 0, 1, Cause.Drain);
      step(g, still);
      return g;
    };
    const g = fallen(['kamikaze']);
    expect(g.kills).toBeGreaterThanOrEqual(5);
    expect(g.events.list.slice(0, g.events.length).some((e) => e.type === Ev.Blast && e.a === 1)).toBe(true);
    expect(g.pops).toEqual([]);
    expect(fallen([]).events.list.some((e) => e.type === Ev.Blast)).toBe(false);
  });
  it('kamikaze: gates do not set ducks off, and umbrellas stop working', () => {
    const g = game(['kamikaze']);
    removeDucks(g, 3);
    expect(g.pops).toEqual([]);
    g.flock.shields.push(15);
    damageBody(g, 0, 1, Cause.Contact);
    expect(g.flock.n).toBe(6);
  });
  it('grip: half the pull, slower sideways', () => {
    const moved = (t: TacticId[]) => { const g = game(t); run(g, 0.2, { ...still, x: 3 }); return g.flock.x; };
    expect(moved(['grip'])).toBeLessThan(moved([]));
    expect(tacticModifiers(['grip']).hazard).toBe(0.5);
  });
  it('lazy wave: hits twice as hard, takes longer to fill', () => {
    expect(avalancheNeed(game(['lazy']))).toBeGreaterThan(avalancheNeed(game([])));
    expect(tacticModifiers(['lazy']).avalanchePower).toBe(2);
  });
  it('magnet: more pearls, tougher Grime', () => {
    const g = game(['magnet']);
    g.pearlCount = 10;
    expect(earnedPearls(g)).toBeGreaterThan(earnedPearls(Object.assign(game([]), { pearlCount: 10 })));
    expect(g.mods.grimeHp).toBeGreaterThan(1);
  });
});
