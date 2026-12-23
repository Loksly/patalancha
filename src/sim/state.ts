import { AVALANCHE_BASE, BODY_CAP } from './constants';
import { EventQueue } from './events';
import { Grid } from './grid';
import { addDucks, layout } from './flock';
import { noModifiers, type Modifiers } from './modifiers';
import { Bodies, Bullets, Enemies } from './pools';
import { Rng } from './rng';
import { ENEMY_CAP } from './constants';
import type { BlockItem, Difficulty, Formation, GateItem, HazardItem, HordeItem, Item, Level } from './types';

export interface Gate { item: GateItem; x: number; value: number; hits: number; used: boolean; passed: boolean }
export interface Block { item: BlockItem; type: BlockItem['t']; x: number; s: number; hp: number; max: number; alive: boolean; fuse: number }
export interface Hazard { item: HazardItem; type: HazardItem['t']; x: number; s: number; r: number; wait: number }
export interface Pearl { x: number; s: number; taken: boolean }
export interface Horde { item: HordeItem; spawned: boolean; open: boolean }

export interface Flock {
  x: number; s: number; px: number; ps: number; vx: number;
  formation: Formation; formationCd: number; halfW: number; halfD: number;
  /** Total ducks: the sum of body hp. */
  n: number; lost: number; invuln: number; blocked: boolean;
  fireAcc: number; shooter: number; biteAcc: number;
  rate: number; range: number; damage: number; pierce: number;
  shields: number[]; shieldWait: number; firemen: number[];
}

export interface Options { difficulty?: Difficulty; modifiers?: Modifiers }

export const DIFFICULTY: Record<Difficulty, { grime: number; score: number }> = {
  splash: { grime: 0.7, score: 0.7 }, normal: { grime: 1, score: 1 }, storm: { grime: 1.4, score: 1.5 },
};

export interface Game {
  level: Level; difficulty: Difficulty; mods: Modifiers; rng: Rng;
  time: number; ticks: number; phase: 'play' | 'won' | 'lost';
  flock: Flock; bodies: Bodies; enemies: Enemies; bullets: Bullets; grid: Grid; events: EventQueue;
  gates: Gate[]; blocks: Block[]; hazards: Hazard[]; pearls: Pearl[]; hordes: Horde[];
  /** Items not yet materialised (hordes and brutes), sorted by s. */
  pending: Item[]; cursor: number;
  brutes: number[];
  /** Where kamikaze ducks fell this step, as x, s pairs: they blow up once everything has been hurt. */
  pops: number[];
  score: number; combo: number; comboTime: number; chain: number; chainTime: number;
  charge: number; uses: number; wave: number; waveFrom: number;
  /** Enemies already swept by the current wave. */
  swept: Uint8Array;
  kills: number; pearlCount: number; stars: number;
  scratch: Int32Array; targets: Int16Array; bodyScratch: Float32Array;
}

export function createGame(level: Level, o: Options = {}): Game {
  const difficulty = o.difficulty ?? 'normal';
  const mods = o.modifiers ?? noModifiers();
  const g: Game = {
    level, difficulty, mods, rng: new Rng(level.seed), time: 0, ticks: 0, phase: 'play',
    flock: {
      x: 0, s: 0, px: 0, ps: 0, vx: 0, formation: 0, formationCd: 0, halfW: 0.5, halfD: 0.5,
      n: 0, lost: 0, invuln: 0, blocked: false, fireAcc: 0, shooter: 0, biteAcc: 0,
      rate: 1, range: 1, damage: 0, pierce: 0, shields: [], shieldWait: 0, firemen: [],
    },
    bodies: new Bodies(), enemies: new Enemies(), bullets: new Bullets(), grid: new Grid(ENEMY_CAP), events: new EventQueue(),
    gates: [], blocks: [], hazards: [], pearls: [], hordes: [], pending: [], cursor: 0, brutes: [], pops: [],
    score: 0, combo: 1, comboTime: 0, chain: 0, chainTime: 0,
    charge: 0, uses: 0, wave: 0, waveFrom: 0, swept: new Uint8Array(ENEMY_CAP),
    kills: 0, pearlCount: 0, stars: 0, scratch: new Int32Array(512), targets: new Int16Array(ENEMY_CAP), bodyScratch: new Float32Array(BODY_CAP * 2),
  };
  const sorted = [...level.items].sort((a, b) => a.s - b.s);
  for (const item of sorted) {
    switch (item.t) {
      case 'gate':
        g.gates.push({ item, x: item.x, value: 'v' in item.op ? item.op.v : 0, hits: 0, used: false, passed: false });
        break;
      case 'bomb': case 'soap': case 'box': {
        const hp = Math.max(1, Math.round(item.hp));
        g.blocks.push({ item, type: item.t, x: item.x, s: item.s, hp, max: hp, alive: true, fuse: 0 });
        break;
      }
      case 'drain': case 'brush':
        g.hazards.push({ item, type: item.t, x: item.x, s: item.s, r: item.r ?? (item.t === 'drain' ? 3 : 1.15), wait: 0 });
        break;
      case 'pearls':
        for (let i = 0; i < item.n; i++) {
          const u = item.n > 1 ? i / (item.n - 1) : 0.5;
          const dx = item.path === 'wave' ? Math.sin(u * Math.PI * 2) * 1.6 : item.path === 'arc' ? Math.sin(u * Math.PI) * 1.8 : 0;
          g.pearls.push({ x: item.x + dx, s: item.s + i * 1.1, taken: false });
        }
        break;
      case 'horde':
      case 'brute':
        g.pending.push(item);
        break;
    }
  }
  addDucks(g, level.start + mods.startBonus);
  layout(g, true);
  g.events.clear();
  return g;
}

export const avalancheNeed = (g: Game): number => Math.round((AVALANCHE_BASE + 15 * g.uses) * g.mods.avalancheCost);
