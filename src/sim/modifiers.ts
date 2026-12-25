/** Hook for tactics (phase 2): every tunable a tactic may bend. The identity is "no tactic". */
export interface Modifiers {
  startBonus: number; fireRate: number; range: number; lateral: number;
  bombRadius: number; bombHurtScale: number; hazard: number;
  avalancheCost: number; avalanchePower: number;
  pearls: number; pearlRadius: number;
  /** How many Grime come, despite the name. */
  grimeHp: number;
  /** How much life each small one is born with, and each brute or boss. */
  grimeLife: number; bigLife: number;
  umbrellas: boolean; kamikaze: boolean;
  /** Extra ducks given by `+` gates for every this many ducks (0: none). */
  addBonusPer: number;
  /** Ducks withheld by `×` gates for every this many ducks (0: none). */
  mulPenaltyPer: number;
}

export const noModifiers = (): Modifiers => ({
  startBonus: 0, fireRate: 1, range: 1, lateral: 1, bombRadius: 1, bombHurtScale: 1, hazard: 1,
  avalancheCost: 1, avalanchePower: 1, pearls: 1, pearlRadius: 0, grimeHp: 1, grimeLife: 1, bigLife: 1,
  umbrellas: true, kamikaze: false, addBonusPer: 0, mulPenaltyPer: 0,
});
