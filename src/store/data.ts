/** The shape of the save and the only code allowed to trust outside data. */
import { SKINS, TRAILS, type SkinId, type TrailId } from './catalog';
import { TACTICS, type TacticId } from '../sim/tactics';
import type { Difficulty } from '../sim/types';

export const VERSION = 2;
export const MAX_PROFILES = 6;
export const NAME_LENGTH = 12;
export const LEVEL_SLOTS = 24;
const MAX_NUMBER = 1e9;

export interface Settings {
  music: number;
  sound: number;
  vibration: boolean;
  quality: 'auto' | 'low' | 'medium' | 'high';
  lang: 'auto' | 'es' | 'en';
  motion: 'auto' | 'reduced' | 'full';
}

export interface Profile {
  id: string;
  /** Empty until the player names it. */
  name: string;
  skin: SkinId;
  trail: TrailId;
  difficulty: Difficulty;
  /** Highest level open. */
  unlocked: number;
  stars: Record<string, number>;
  best: Record<string, number>;
  /** Paths travelled at the fork of each level, one bit per path. */
  paths: Record<string, number>;
  pearls: number;
  skins: SkinId[];
  trails: TrailId[];
  tactics: TacticId[];
  settings: Settings;
}

export interface SaveData { v: number; active: string; profiles: Profile[] }

export const defaultSettings = (): Settings => ({ music: 0.6, sound: 0.8, vibration: true, quality: 'auto', lang: 'auto', motion: 'auto' });

export const newProfile = (id: string, name = ''): Profile => ({
  id, name, skin: 'classic', trail: 'water', difficulty: 'normal', unlocked: 1, stars: {}, best: {}, paths: {},
  pearls: 0, skins: ['classic'], trails: ['water'], tactics: [], settings: defaultSettings(),
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
const fraction = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;
const listOf = <T extends string>(v: unknown, allowed: readonly T[]): T[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is T => allowed.includes(x as T)))] : [];

/** Level number to value, keeping only real levels. */
function perLevel(v: unknown, max: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isObject(v)) return out;
  for (let id = 1; id <= LEVEL_SLOTS; id++) {
    const value = int(v[String(id)], 0, max, 0);
    if (value) out[String(id)] = value;
  }
  return out;
}

export const cleanName = (v: unknown): string =>
  typeof v === 'string' ? [...v.replace(/[\p{C}<>]/gu, '').trim()].slice(0, NAME_LENGTH).join('') : '';

function settings(v: unknown): Settings {
  const d = defaultSettings(), o = isObject(v) ? v : {};
  return {
    music: fraction(o.music, d.music),
    sound: fraction(o.sound, d.sound),
    vibration: typeof o.vibration === 'boolean' ? o.vibration : d.vibration,
    quality: oneOf(o.quality, ['auto', 'low', 'medium', 'high'], d.quality),
    lang: oneOf(o.lang, ['auto', 'es', 'en'], d.lang),
    motion: oneOf(o.motion, ['auto', 'reduced', 'full'], d.motion),
  };
}

/** Rebuilds a profile field by field: unknown keys vanish and bad values fall back. */
function profile(v: unknown): Profile | null {
  if (!isObject(v) || typeof v.id !== 'string' || !/^[\w-]{1,40}$/.test(v.id)) return null;
  const d = newProfile(v.id);
  const skins = listOf(v.skins, SKINS), trails = listOf(v.trails, TRAILS);
  if (!skins.includes('classic')) skins.unshift('classic');
  if (!trails.includes('water')) trails.unshift('water');
  return {
    id: v.id,
    name: cleanName(v.name),
    skin: oneOf(v.skin, skins, d.skin),
    trail: oneOf(v.trail, trails, d.trail),
    difficulty: oneOf(v.difficulty, ['splash', 'normal', 'storm'], d.difficulty),
    unlocked: int(v.unlocked, 1, LEVEL_SLOTS, 1),
    stars: perLevel(v.stars, 3),
    best: perLevel(v.best, MAX_NUMBER),
    paths: perLevel(v.paths, 7),
    pearls: int(v.pearls, 0, MAX_NUMBER, 0),
    skins, trails,
    tactics: listOf(v.tactics, TACTICS).slice(0, 2),
    settings: settings(v.settings),
  };
}

/** A clean save, or null when the data is not one of ours. */
export function validate(v: unknown): SaveData | null {
  if (!isObject(v) || v.v !== VERSION || !Array.isArray(v.profiles)) return null;
  const profiles: Profile[] = [];
  for (const raw of v.profiles) {
    const p = profile(raw);
    if (p && profiles.length < MAX_PROFILES && !profiles.some((q) => q.id === p.id)) profiles.push(p);
  }
  if (!profiles.length) return null;
  const active = profiles.some((p) => p.id === v.active) ? (v.active as string) : profiles[0]!.id;
  return { v: VERSION, active, profiles };
}

/** `MIGRATIONS[n]` turns a version n save into version n + 1. */
export type Migrations = Record<number, (old: Record<string, unknown>) => Record<string, unknown>>;
export const MIGRATIONS: Migrations = {
  // Version 2 remembers which way the flock went at each fork.
  1: (old) => ({
    ...old,
    profiles: Array.isArray(old.profiles) ? old.profiles.map((p) => (isObject(p) ? { ...p, paths: {} } : p)) : old.profiles,
  }),
};

export function migrate(v: unknown, migrations: Migrations = MIGRATIONS, target = VERSION): unknown {
  if (!isObject(v) || typeof v.v !== 'number') return null;
  let data = v;
  while ((data.v as number) < target) {
    const step = migrations[data.v as number];
    if (!step) return null;
    data = { ...step(data), v: (data.v as number) + 1 };
  }
  // A save from a newer version of the game is not ours to rewrite.
  return data.v === target ? data : null;
}
