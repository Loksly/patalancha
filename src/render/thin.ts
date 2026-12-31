/**
 * A crowd far off is drawn as fewer, bigger bodies that cover the same ground. Only the drawing: every
 * one of them is still there, and all are drawn at their own size well before they are within reach.
 */

/** Nearer than `THIN_FROM` everyone is drawn; past `THIN_TO` only the `THIN_KEEP` share. */
export const THIN_FROM = 36, THIN_TO = 44, THIN_KEEP = 0.6;

const smooth = (t: number): number => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };

/** How far gone over to the smaller crowd something `ahead` is, 0..1. */
export const thinning = (ahead: number): number => smooth((ahead - THIN_FROM) / (THIN_TO - THIN_FROM));

/** A number of its own in 0..1 for each body, from the one the sim gave it. */
export const pickOf = (phase: number): number => { const v = phase * 7.137; return v - Math.floor(v); };

/**
 * What to multiply the size of one body by, 0 for not at all. `t` is 0 with all drawn and 1 with only
 * the `keep` share of them, grown `big` times; by default as much as covers the same area.
 */
export function thinned(t: number, pick: number, keep = THIN_KEEP, big = 1 / Math.sqrt(keep)): number {
  return Math.sqrt(pick < keep ? 1 + (big * big - 1) * t : 1 - t);
}

/** Only a crowd is thinned: of a handful, each one that is missing would be missed. Follows how many are `afar`, never in one step. */
const FEW = 40, MANY = 100;
export const crush = (was: number, afar: number, dt: number): number => {
  const wanted = smooth((afar - FEW) / (MANY - FEW));
  return was + Math.max(-dt * 2, Math.min(dt * 2, wanted - was));
};
