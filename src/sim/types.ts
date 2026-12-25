/** Level format and shared vocabulary. `s` is the distance travelled; the 3D world uses z = -s. */
import type { WeaponId } from './weapons/state';
export type { WeaponId };
export type GrimeKind = 'gunk' | 'fluff' | 'crust' | 'mold';
export type UpgradeId = 'rate' | 'range' | 'damage' | 'pierce';
export type RoleId = 'fireman' | 'umbrella' | 'whistle';

export type Op =
  | { k: 'add'; v: number }
  | { k: 'mul'; v: number }
  | { k: 'div'; v: number }
  | { k: 'upgrade'; up: UpgradeId }
  | { k: 'role'; role: RoleId }
  | { k: 'weapon'; weapon: WeaponId };

export type Prize = { t: 'weapon'; weapon: WeaponId } | { t: 'ducks'; n: number } | { t: 'pearls'; n: number } | { t: 'upgrade'; up: UpgradeId };

export interface GateItem {
  t: 'gate'; s: number; x: number; w: number; op: Op; pair?: number;
  charge?: { per: number; max: number }; move?: { amp: number; period: number };
}
export interface HordeItem {
  t: 'horde'; s: number; x: number; w: number; n: number; kind: GrimeKind;
  mix?: Partial<Record<GrimeKind, number>>; door?: { openAt: number };
}
export interface BruteItem { t: 'brute'; s: number; x: number; hp: number; /** Keeps to its own side instead of going for the flock. */ hold?: boolean }
/** The channel closes to `half` across on each side from `s`, for `length`. */
export interface NarrowItem { t: 'narrow'; s: number; length: number; half: number }
export interface BlockItem { t: 'bomb' | 'soap' | 'box'; s: number; x: number; hp: number; prize?: Prize }
export interface HazardItem { t: 'drain' | 'brush'; s: number; x: number; r?: number; /** Which way an eddy drags whoever skims its rim. */ spin?: -1 | 1 }
/** A pool from `s` on for `length`, `w` across, centred on `x`. */
export interface JacuzziItem { t: 'jacuzzi'; s: number; x: number; w: number; length: number }
export interface PearlItem { t: 'pearls'; s: number; x: number; n: number; path: 'line' | 'wave' | 'arc' }
export type LeapKind = 'waterfall' | 'catapult' | 'tube' | 'pipes';
/** The channel ends at `s` and the flock flies to the next stretch. `dx` and `dy` only tell the view where that one lies. */
export interface LeapItem { t: 'leap'; s: number; kind: LeapKind; pearls?: number; dx?: number; dy?: number }
export type SignIcon = 'gunk' | 'big' | 'gate' | 'pearls' | 'brush' | 'mystery';
/** A picture board at the mouth of a path: the shape and colour follow the tone. */
export interface Sign { icons: SignIcon[]; tone: 'good' | 'brave' | 'secret' }
/**
 * An islet at `s` splits the channel for `length` units. Items of a path use the same absolute `s` as
 * everything else, and only those of the path taken ever exist.
 */
export interface ForkItem { t: 'fork'; s: number; length: number; paths: Item[][]; signs: Sign[] }
export type Item = GateItem | HordeItem | BruteItem | BlockItem | HazardItem | PearlItem | LeapItem | ForkItem | JacuzziItem | NarrowItem;

export type BossId = 'plug' | 'grease' | 'hairkraken' | 'clog';
export interface Level {
  id: number; world: 1 | 2 | 3 | 4; start: number; length: number; stars: [number, number]; seed: number;
  items: Item[]; dark?: boolean;
  /** The lights go out at the first distance and come back at the second. */
  blackout?: [number, number];
  /** A boss waits near the end: the flock stops before it and swims on once it is beaten. */
  boss?: BossId; bossHp?: number;
  /** Set on generated courses: what it takes to build this one again. */
  course?: { rank: number; seed: number };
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
