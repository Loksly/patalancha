/**
 * What a world brings on stage beyond what every level needs: its own surroundings and its boss. Each
 * world's share is a part of its own (see `parts/`), put on stage before its first level is played.
 */
import type { Color, Group, IUniform, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type { Herd } from '../materials';
import type { WorldLook } from '../stage';
import type { GameEvent } from '../../sim/events';
import type { Game } from '../../sim/state';
import type { Forge } from '../forge';
import type { IsletKind } from '../islets';
import type { Fx } from '../fx';
import type { WaterField } from '../water';
import type { Cascade } from './cascade';
import type { Lip, Offset } from './track';

export interface BossStage {
  readonly group: Group;
  /** Where the weak point is in the world, for the sign over it. */
  readonly target: Vector3;
  /** Orders what no other level needs of it, before the first level where it shows up. */
  summon?(): void;
  load(game: Game): void;
  /** `endless`: the channel goes on past the finish, as in the river. */
  update(game: Game, at: Offset, dt: number, time: number, fx: Fx, calm: boolean, endless: boolean): void;
  /** The show goes on for a moment after the fight is over. */
  depart(): void;
  /** How much farther back (a share) and higher the camera stands facing this one. */
  readonly frame?: { zoom: number; up: number };
  /** For whoever has something of its own to do when something happens. */
  event?(e: GameEvent): void;
  /** The flock's big ducks, for one that would have them out of the way now and then. */
  bigs?(mesh: Mesh, game: Game, dt: number): void;
}

/** Where something `x` across the lane sits where the lane is not flat. */
export interface Wall { x: number; y: number; roll: number }

/** What a frame looks like from where it is drawn: the flock's interpolated distance, where the lane runs, the shape of the screen. */
export interface Eye { s: number; portrait: boolean; calm: boolean; /** The channel goes on past the finish, and the surroundings with it. */ endless: boolean }

export interface WorldScenery {
  readonly groups: Group[];
  show(on: boolean): void;
  lips(lips: readonly Lip[], at: (s: number) => Offset, calm: boolean): void;
  update(game: Game, time: number, seaY: number, at: (s: number) => Offset, arriving: boolean, fx: Fx, eye: Eye): void;
  /** A look of its own, which also puts away the surroundings every level has. */
  readonly look?: WorldLook;
  /** What the Grime is made of there, if not the usual rubber. */
  readonly grime?: MeshStandardMaterial;
  /** Kinds of Grime that look different there, by their number: models of its own and the colour they burst in. */
  readonly kinds?: Readonly<Partial<Record<number, { near: Herd; far: Herd; speck: Herd; splat: Color }>>>;
  /** The pool of this world, and how far off the water it holds the ducks in it. */
  readonly bath?: (w: number, length: number) => Group;
  readonly soakLift?: { readonly value: number };
  /** Its own islet at the mouth of a fork. */
  readonly islet?: IsletKind;
  /** Null where the lane is flat. The result is only good until the next call. */
  wall?: (s: number, x: number) => Wall | null;
}

export interface WorldPart {
  boss?: (forge: Forge, water: WaterField) => BossStage;
  scenery?: (rubber: MeshStandardMaterial, forge: Forge, cascade: Cascade, tone: IUniform<number>) => WorldScenery;
}
