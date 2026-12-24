/** Whose recording runs beside the player: their own best unless they choose another profile's, or none. */
import type { Profile, SaveData } from '../store/data';
import type { Level } from '../sim/types';
import { ghostKey, levelPrint, type Recording } from './recording';

export interface Rival {
  /** The profile it belongs to. */
  id: string;
  own: boolean;
  run: Recording;
  /** The level changed since: only the number is left to beat. */
  stale: boolean;
}

/** Everybody on this device with a recording of this level, the player first. */
export function rivals(data: SaveData, level: Level, listed: boolean): Rival[] {
  const key = ghostKey(level, listed), print = levelPrint(level);
  const has = (p: Profile): Rival[] => {
    const run = p.ghosts[key];
    return run ? [{ id: p.id, own: p.id === data.active, run, stale: run.h !== print }] : [];
  };
  return data.profiles.flatMap(has).sort((a, b) => Number(b.own) - Number(a.own));
}

/** `pick` is a profile id, `'none'`, or nothing for the default. */
export function chosenRival(all: readonly Rival[], pick: string | undefined): Rival | undefined {
  if (pick === 'none') return undefined;
  // By default only one's own: somebody else's run takes asking.
  return all.find((r) => r.id === pick) ?? all.find((r) => r.own);
}
