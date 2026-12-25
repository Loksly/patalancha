import type { Level } from '../sim/types';
import { KITCHEN_BOSS } from './kitchenBoss';
import { KITCHEN_CREW } from './kitchenCrew';
import { WORLD1 } from './world1';
import { WORLD2 } from './world2';
import { WORLD3 } from './world3';
import { WORLD4 } from './world4';

// World by world, in this order: gate pairs are numbered as the files are read, and ghosts depend on it.
export const LEVELS: Level[] = [...WORLD1, ...WORLD2, ...KITCHEN_CREW, KITCHEN_BOSS, ...WORLD3, ...WORLD4];
export const levelById = (id: number): Level | undefined => LEVELS.find((l) => l.id === id);
