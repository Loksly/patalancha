/**
 * What a world brings on stage beyond what every level needs: its own surroundings and its boss. Each
 * world's share is a part of its own (see `parts/`), put on stage before its first level is played.
 */
import type { Group, MeshStandardMaterial, Vector3 } from 'three';
import type { Game } from '../../sim/state';
import type { Forge } from '../forge';
import type { Fx } from '../fx';
import type { WaterField } from '../water';
import type { Cascade } from './cascade';
import type { Lip, Offset } from './track';

export interface BossStage {
  readonly group: Group;
  /** Where the weak point is in the world, for the sign over it. */
  readonly target: Vector3;
  load(game: Game): void;
  update(game: Game, at: Offset, dt: number, time: number, fx: Fx, calm: boolean): void;
  /** The show goes on for a moment after the fight is over. */
  depart(): void;
}

export interface WorldScenery {
  readonly groups: Group[];
  show(on: boolean): void;
  lips(lips: readonly Lip[]): void;
  /** `endless`: the channel goes on past the finish, and the surroundings with it. */
  update(game: Game, time: number, seaY: number, at: (s: number) => Offset, arriving: boolean, fx: Fx, endless: boolean): void;
}

export interface WorldPart {
  boss?: (forge: Forge, water: WaterField) => BossStage;
  scenery?: (rubber: MeshStandardMaterial, forge: Forge, cascade: Cascade) => WorldScenery;
}
