/** The tactics of the design: each one bends the modifiers, for better and for worse. */
import { noModifiers, type Modifiers } from './modifiers';

/** Links and recordings name a tactic by its place here: new ones go at the end. */
export const TACTICS = ['early', 'aim', 'fizz', 'interest', 'kamikaze', 'grip', 'lazy', 'magnet'] as const;
export type TacticId = (typeof TACTICS)[number];

const APPLY: Record<TacticId, (m: Modifiers) => void> = {
  early: (m) => { m.startBonus += 10; m.fireRate *= 0.9; },
  aim: (m) => { m.range *= 1.3; m.fireRate *= 0.85; },
  // The wider blast takes ducks from further away too: that is the price.
  fizz: (m) => { m.bombRadius *= 1.4; },
  interest: (m) => { m.addBonusPer = 20; m.mulPenaltyPer = 10; },
  kamikaze: (m) => { m.kamikaze = true; m.umbrellas = false; },
  grip: (m) => { m.hazard *= 0.5; m.lateral *= 0.85; },
  lazy: (m) => { m.avalanchePower *= 2; m.avalancheCost *= 1.5; },
  magnet: (m) => { m.pearls *= 1.5; m.pearlRadius = Math.max(m.pearlRadius, 3); m.grimeHp *= 1.1; },
};

export function tacticModifiers(chosen: readonly TacticId[]): Modifiers {
  const m = noModifiers();
  for (const id of new Set(chosen)) APPLY[id](m);
  return m;
}

/** The most anybody can carry at once. */
export const MAX_TACTICS = 2;

/** A choice of tactics as one number, a bit each. */
export const tacticBits = (chosen: readonly TacticId[]): number => chosen.reduce((bits, id) => bits | (1 << TACTICS.indexOf(id)), 0);
export const tacticsOf = (bits: number): TacticId[] => TACTICS.filter((_, i) => bits & (1 << i));
/** Whether a number from outside is a choice the game allows. */
export const isTacticBits = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1 << TACTICS.length && tacticsOf(v).length <= MAX_TACTICS;

/** Open slots once the player has reached a given level. */
export const tacticSlots = (unlocked: number): number => (unlocked >= 9 ? MAX_TACTICS : unlocked >= 3 ? 1 : 0);
