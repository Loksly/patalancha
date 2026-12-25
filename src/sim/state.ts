import type { Bath } from './jacuzzi';
import { createBoss, type Boss } from './boss/state';
import { AVALANCHE_BASE, BODY_CAP } from './constants';
import { EventQueue } from './events';
import { Grid } from './grid';
import { addDucks, layout } from './flock';
import { noModifiers, type Modifiers } from './modifiers';
import { Bodies, Bullets, Enemies } from './pools';
import { Rng } from './rng';
import { ENEMY_CAP } from './constants';
import { noArm, Toys, type Arm } from './weapons/state';
import { LEAP_SPAN } from './spans';
import type { BlockItem, Difficulty, ForkItem, Formation, GateItem, HazardItem, HordeItem, Item, LeapItem, Level, NarrowItem } from './types';

/** `s` and `drift`: the gates a boss fight sends in swim towards the flock. */
export interface Gate { item: GateItem; x: number; s: number; drift: number; value: number; hits: number; used: boolean; passed: boolean }
export interface Block { item: BlockItem; type: BlockItem['t']; x: number; s: number; hp: number; max: number; alive: boolean; fuse: number }
export interface Hazard { item: HazardItem; type: HazardItem['t']; x: number; s: number; r: number; wait: number }
export interface Pearl { x: number; s: number; taken: boolean }
export interface Horde { item: HordeItem; spawned: boolean; open: boolean }
export interface Leap { item: LeapItem; from: number; to: number }
/** What a list of items turns into. The game holds one; the view builds others to show paths not taken. */
export interface Stock { gates: Gate[]; blocks: Block[]; hazards: Hazard[]; pearls: Pearl[]; pending: Item[]; leaps: Leap[]; forks: ForkItem[]; baths: Bath[] }

/** A fireduck's bath bomb on its way: thrown at `x0, s0`, lands at `x, s` once `t` reaches the flight. */
export interface Lob { x0: number; s0: number; x: number; s: number; t: number }

export interface Flock {
  x: number; s: number; px: number; ps: number; vx: number;
  formation: Formation; formationCd: number; halfW: number; halfD: number;
  /** Total ducks: the sum of body hp. */
  n: number; lost: number;
  /** Share of the flock, by life, relaxing in a jacuzzi. */
  soak: number; invuln: number; blocked: boolean; /** Seconds until the whistle can blow again. */ blast: number; /** Sideways drag an eddy has on the steering. */ sweep: number;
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
  boss: Boss | null;
  weapon: Arm; toys: Toys; lobs: Lob[];
  flock: Flock; bodies: Bodies; enemies: Enemies; bullets: Bullets; grid: Grid; events: EventQueue;
  gates: Gate[]; blocks: Block[]; hazards: Hazard[]; pearls: Pearl[]; hordes: Horde[];
  /** Items not yet materialised (hordes and brutes), sorted by s. */
  pending: Item[]; cursor: number;
  forks: ForkItem[]; leaps: Leap[]; baths: Bath[]; narrows: NarrowItem[];
  /** The path taken at each fork passed so far. */
  choices: number[];
  /** The leap being flown, and how many are behind. */
  air: Leap | null; landed: number;
  /** Seconds left before the leap under way actually takes the flock off. */
  load: number;
  /** Items of a fork path carry their own seed, so the view can show them exactly before they exist. */
  seeds: Map<Item, number>;
  brutes: number[];
  /** Where kamikaze ducks fell this step, as x, s pairs: they blow up once everything has been hurt. */
  pops: number[];
  score: number; combo: number; comboTime: number; chain: number; chainTime: number;
  charge: number; uses: number; wave: number; waveFrom: number;
  /** Enemies already swept by the current wave. */
  swept: Uint8Array;
  kills: number; pearlCount: number; stars: number;
  /** The fraction of a point of life not yet handed to a newcomer, and newcomers that found no room. */
  lifeOwed: number; dropped: number;
  scratch: Int32Array; targets: Int16Array; bodyScratch: Float32Array;
}

export function createGame(level: Level, o: Options = {}): Game {
  const difficulty = o.difficulty ?? 'normal';
  const mods = o.modifiers ?? noModifiers();
  const g: Game = {
    level, difficulty, mods, rng: new Rng(level.seed), time: 0, ticks: 0, phase: 'play',
    flock: {
      x: 0, s: 0, px: 0, ps: 0, vx: 0, formation: 0, formationCd: 0, halfW: 0.5, halfD: 0.5,
      n: 0, lost: 0, soak: 0, invuln: 0, blocked: false, sweep: 0, blast: 0, fireAcc: 0, shooter: 0, biteAcc: 0,
      rate: 1, range: 1, damage: 0, pierce: 0, shields: [], shieldWait: 0, firemen: [],
    },
    weapon: noArm(), toys: new Toys(), lobs: [], bodies: new Bodies(), enemies: new Enemies(), bullets: new Bullets(), grid: new Grid(ENEMY_CAP), events: new EventQueue(),
    gates: [], blocks: [], hazards: [], pearls: [], hordes: [], pending: [], cursor: 0, brutes: [], pops: [], boss: null,
    forks: [], leaps: [], baths: [], choices: [], narrows: level.items.filter((i) => i.t === 'narrow'), air: null, landed: 0, load: 0, seeds: new Map(),
    score: 0, combo: 1, comboTime: 0, chain: 0, chainTime: 0,
    charge: 0, uses: 0, wave: 0, waveFrom: 0, swept: new Uint8Array(ENEMY_CAP),
    kills: 0, pearlCount: 0, stars: 0, lifeOwed: 0, dropped: 0, scratch: new Int32Array(512), targets: new Int16Array(ENEMY_CAP), bodyScratch: new Float32Array(BODY_CAP * 2),
  };
  for (const item of [...level.items].sort((a, b) => a.s - b.s)) materialise(g, item);
  if (level.boss) g.boss = createBoss(level, DIFFICULTY[difficulty].grime * mods.grimeHp * mods.bigLife);
  addDucks(g, level.start + mods.startBonus);
  layout(g, true);
  g.events.clear();
  return g;
}

export function materialise(to: Stock, item: Item): void {
  switch (item.t) {
    case 'gate':
      to.gates.push({ item, x: item.x, s: item.s, drift: 0, value: 'v' in item.op ? item.op.v : 0, hits: 0, used: false, passed: false });
      break;
    case 'bomb': case 'soap': case 'box': {
      const hp = Math.max(1, Math.round(item.hp));
      to.blocks.push({ item, type: item.t, x: item.x, s: item.s, hp, max: hp, alive: true, fuse: 0 });
      break;
    }
    case 'drain': case 'brush':
      to.hazards.push({ item, type: item.t, x: item.x, s: item.s, r: item.r ?? (item.t === 'drain' ? 3 : 1.15), wait: 0 });
      break;
    case 'pearls':
      for (let i = 0; i < item.n; i++) {
        const u = item.n > 1 ? i / (item.n - 1) : 0.5;
        const dx = item.path === 'wave' ? Math.sin(u * Math.PI * 2) * 1.6 : item.path === 'arc' ? Math.sin(u * Math.PI) * 1.8 : 0;
        to.pearls.push({ x: item.x + dx, s: item.s + i * 1.1, taken: false });
      }
      break;
    case 'horde':
    case 'brute':
      to.pending.push(item);
      break;
    case 'leap': {
      const span = LEAP_SPAN[item.kind], n = item.pearls ?? 0;
      to.leaps.push({ item, from: item.s, to: item.s + span });
      // Floating in the air, weaving so they are worth steering for.
      for (let i = 0; i < n; i++) {
        const u = n > 1 ? i / (n - 1) : 0.5;
        to.pearls.push({ x: Math.sin(u * Math.PI * 2) * 2.4, s: item.s + span * (0.18 + u * 0.66), taken: false });
      }
      break;
    }
    case 'jacuzzi':
      to.baths.push({ item, x: item.x, s: item.s, gained: 0, acc: 0 });
      break;
    case 'fork':
      to.forks.push(item);
      break;
  }
}

/** A seed for each item of a path, from the level and the place of the item alone. */
export function pathSeeds(levelSeed: number, fork: number, path: number, items: readonly Item[]): [Item, number][] {
  return items.map((item, i) => [item, (levelSeed * 7919 + (fork + 1) * 1009 + (path + 1) * 131 + i) >>> 0]);
}

export const avalancheNeed = (g: Game): number => Math.round((AVALANCHE_BASE + 15 * g.uses) * g.mods.avalancheCost);
