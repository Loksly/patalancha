/** Level format and shared vocabulary. `s` is the distance travelled; the 3D world uses z = -s. */
export type GrimeKind = 'gunk' | 'fluff' | 'crust' | 'mold';
export type UpgradeId = 'rate' | 'range' | 'damage' | 'pierce';
export type RoleId = 'fireman' | 'umbrella' | 'whistle';

export type Op =
  | { k: 'add'; v: number }
  | { k: 'mul'; v: number }
  | { k: 'div'; v: number }
  | { k: 'upgrade'; up: UpgradeId }
  | { k: 'role'; role: RoleId };

export type Prize = { t: 'ducks'; n: number } | { t: 'pearls'; n: number } | { t: 'upgrade'; up: UpgradeId };

export interface GateItem {
  t: 'gate'; s: number; x: number; w: number; op: Op; pair?: number;
  charge?: { per: number; max: number }; move?: { amp: number; period: number };
}
export interface HordeItem {
  t: 'horde'; s: number; x: number; w: number; n: number; kind: GrimeKind;
  mix?: Partial<Record<GrimeKind, number>>; door?: { openAt: number };
}
export interface BruteItem { t: 'brute'; s: number; x: number; hp: number }
export interface BlockItem { t: 'bomb' | 'soap' | 'box'; s: number; x: number; hp: number; prize?: Prize }
export interface HazardItem { t: 'drain' | 'brush'; s: number; x: number; r?: number }
export interface PearlItem { t: 'pearls'; s: number; x: number; n: number; path: 'line' | 'wave' | 'arc' }
export type Item = GateItem | HordeItem | BruteItem | BlockItem | HazardItem | PearlItem;

export type BossId = 'plug' | 'grease' | 'hairkraken' | 'clog';
export interface Level {
  id: number; world: 1 | 2 | 3 | 4; start: number; length: number; stars: [number, number]; seed: number;
  items: Item[]; boss?: BossId; dark?: boolean;
  /** Tutorial signs: shown while the flock swims past `s`. The key is looked up in i18n. */
  tips?: { s: number; key: string }[];
}

export type Difficulty = 'splash' | 'normal' | 'storm';
export type Formation = 0 | 1 | 2;
export const WEDGE: Formation = 0, LINE: Formation = 1, FILE: Formation = 2;

export interface Input {
  /** Lateral position the player asks for. */
  x: number;
  /** Requested formation, or -1 to keep the current one. */
  formation: Formation | -1;
  avalanche: boolean;
}
