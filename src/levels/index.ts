import type { Level } from '../sim/types';
import { WORLD1 } from './world1';

export const LEVELS: Level[] = WORLD1;
export const levelById = (id: number): Level | undefined => LEVELS.find((l) => l.id === id);
