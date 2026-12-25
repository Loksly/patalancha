/** What a boss is, apart from what it does. */
import { BOSS_AHEAD, BOSS_RUNOUT } from '../constants';
import type { BossId, Level } from '../types';

/** What a boss does in turn. `gifts` sends in the gates and the gunk that rebuild the flock. */
export type Move = 'chain' | 'drain' | 'drains' | 'gifts' | 'fork' | 'oil' | 'swap' | 'braid' | 'tangle' | 'seq' | 'both' | 'junk' | 'flood' | 'charge';
export type Mood = 'waiting' | 'entering' | 'idle' | 'tell' | 'strike' | 'open' | 'cling' | 'rest' | 'rage' | 'dying' | 'beaten';

/** Seconds each mood lasts. Every attack is drawn on the water for `tell` seconds before it lands. */
export const DURATIONS = { entering: 2.4, idle: 0.5, tell: 0.9, strike: 0.45, open: 2, rest: 3.2, rage: 1.5, dying: 2.8 } as const;

const CLOG_AHEAD = 15;

export const BOSS_RADIUS: Record<BossId, number> = { plug: 3, grease: 2.6, hairkraken: 2.6, clog: 2.8 };

/** A plait stuck in the water at lane `x`: what is left of it, and seconds since it fell. */
export interface Braid { x: number; hp: number; max: number; age: number }

export type JunkKind = 'can' | 'sock' | 'brush';
/** Something El Gran Atasco threw: what is left before it bounces back, seconds afloat, and its own countdown. */
export interface Junk { kind: JunkKind; x: number; s: number; hp: number; max: number; age: number; wait: number }

export interface Boss {
  id: BossId;
  hp: number; max: number;
  x: number; s: number;
  /** Where the flock stops to fight. */
  stop: number;
  phase: 1 | 2;
  mood: Mood;
  /** Seconds in this mood. */
  time: number;
  /** Position in the cycle of moves. */
  step: number;
  move: Move;
  /** Half of the channel a sweep comes down on: -1 or 1. */
  side: number;
  /** Where whatever is being announced will land. */
  marks: number[];
  flash: number;
  /** The avalanche that already hit, so each hits once. */
  waveSeen: number;
  /** Bursts of the death show already set off. */
  bursts: number;
  /** Gate pairs sent in so far. */
  sent: number;
  /** Chef Grasa only: the side his lid covers, -1 or 1. Once split, the side of the half that is crouched. */
  lid: number;
  /** How bent the lid is, 0 to 1, and seconds left without it once it has flown off. */
  dent: number; bare: number;
  /** Seconds until the two halves change places. */
  swap: number;
  puddles: { x: number; s: number; time: number }[];
  /** Sideways course of an oiled flock, per tick. */
  skid: number;
  /** Pelukraken only: its stuck plaits, and seconds left of the yarn round the flock. */
  braids: Braid[];
  tangled: number;
  /** Pelukraken only: seconds of fighting and plaits undone, which between them mess up its hair. */
  fought: number;
  cut: number;
  /** El Gran Atasco only: what it still wears, what it has thrown, and what floats. */
  worn: number;
  thrown: number;
  junk: Junk[];
  /** Whether it has got to holding on, and whether the full meter has been announced. */
  clung: boolean;
  told: boolean;
  /** Pringues of its stream still to come out, in fractions. */
  owed: number;
}

export function createBoss(level: Level, toughness: number): Boss {
  const hp = Math.round((level.bossHp ?? 3000) * toughness), stop = level.length - BOSS_RUNOUT;
  return {
    id: level.boss!, hp, max: hp, // El Gran Atasco sits further back: there has to be water between it and the flock for its things.
    x: 0, s: stop + (level.boss === 'clog' ? CLOG_AHEAD : BOSS_AHEAD), stop, phase: 1, mood: 'waiting', time: 0, step: 0,
    move: 'gifts', side: 1, marks: [], flash: 0, waveSeen: 0, bursts: 0, sent: 0,
    lid: 0, dent: 0, bare: 0, swap: 0, puddles: [], skid: 0, braids: [], tangled: 0, fought: 0, cut: 0,
    worn: level.boss === 'clog' ? 5 : 0, thrown: 0, junk: [], clung: false, told: false, owed: 0,
  };
}

/** Whether droplets and blasts do anything right now. */
export const vulnerable = (b: Boss): boolean => b.mood !== 'waiting' && b.mood !== 'entering' && b.mood !== 'rage' && b.mood !== 'dying' && b.mood !== 'beaten';
export const present = (b: Boss): boolean => b.mood !== 'waiting' && b.mood !== 'beaten';
