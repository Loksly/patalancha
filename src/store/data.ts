/** The shape of the save and the only code allowed to trust outside data. */
import { LEVEL_SLOTS, SKINS, TRAILS, type SkinId, type TrailId } from './catalog';
import { TACTICS, type TacticId } from '../sim/tactics';
import type { Difficulty } from '../sim/types';
import { BADGES, bits, type BadgeId } from '../progress/badges';
import { CHEST_IDS, type ChestId } from '../progress/chests';
import { FEATHERS } from '../progress/feathers';
import { award } from '../progress/book';
import { LEVELS } from '../levels';
import { cleanRiver, noRiver, type River } from './river';
import { cleanGhosts, cleanRecording, type Recording } from '../ghost/recording';
import { isDay, MAX_DAYS } from '../progress/daily';

export const VERSION = 3;
export const MAX_PROFILES = 6;
export const NAME_LENGTH = 12;
export { LEVEL_SLOTS };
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
  /** Everything the journey is measured in: rank and tile follow from it. */
  feathers: number;
  /** Feathers the journey has already shown the duck swimming to. */
  seen: number;
  stats: Stats;
  /** Brave paths won, one bit per path, and levels won in a storm. */
  brave: Record<string, number>;
  storm: Record<string, number>;
  badges: Partial<Record<BadgeId, 1 | 2 | 3>>;
  /** Badges the player wears by their name. */
  shown: BadgeId[];
  chests: ChestId[];
  /** An older save was just credited: the player is told once. */
  welcome: boolean;
  /** The best run of each level as it was seen, and of the last few courses. */
  ghosts: Record<string, Recording>;
  /** The reasons for a slide already ridden out (see progress/slides), and how many rides. */
  slid: string[];
  rides: number;
  /** The first win from which later worlds take turns in the courses (see levels/courses). */
  mixFrom: number;
  /** The best run of the last wave of the day that was won, to race against on that day. */
  wave: { date: string; run: Recording } | null;
  /** Days whose wave was beaten, oldest first. */
  days: string[];
  /** The endless river: the record and the run left half way. */
  river: River;
}

/** Running totals and best feats, for the badges. */
export interface Stats {
  wins: number;
  ducks: number;
  chain: number;
  surf: number;
  kills: number;
  unbeatable: number;
  shifter: number;
  pearls: number;
  /** Fewest ducks lost in a win, and fewest left at the end of one; -1 until there is a win. */
  dry: number;
  close: number;
}

export const newStats = (): Stats => ({ wins: 0, ducks: 0, chain: 0, surf: 0, kills: 0, unbeatable: 0, shifter: 0, pearls: 0, dry: -1, close: -1 });

export interface SaveData { v: number; active: string; profiles: Profile[] }

export const defaultSettings = (): Settings => ({ music: 0.6, sound: 0.8, vibration: true, quality: 'auto', lang: 'auto', motion: 'auto' });

export const newProfile = (id: string, name = ''): Profile => ({
  id, name, skin: 'classic', trail: 'water', difficulty: 'normal', unlocked: 1, stars: {}, best: {}, paths: {},
  pearls: 0, skins: ['classic'], trails: ['water'], tactics: [], settings: defaultSettings(),
  feathers: 0, seen: 0, stats: newStats(), brave: {}, storm: {}, badges: {}, shown: [], chests: [], welcome: false, ghosts: {}, slid: [], rides: 0, mixFrom: 0, wave: null, days: [], river: noRiver(),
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

function stats(v: unknown): Stats {
  const o = isObject(v) ? v : {}, total = (x: unknown) => int(x, 0, MAX_NUMBER, 0), fewest = (x: unknown) => int(x, -1, MAX_NUMBER, -1);
  return {
    wins: total(o.wins), ducks: total(o.ducks), chain: total(o.chain), surf: total(o.surf), kills: total(o.kills),
    unbeatable: total(o.unbeatable), shifter: total(o.shifter), pearls: total(o.pearls), dry: fewest(o.dry), close: fewest(o.close),
  };
}

function medals(v: unknown): Profile['badges'] {
  const out: Profile['badges'] = {};
  if (!isObject(v)) return out;
  for (const id of BADGES) {
    const tier = int(v[id], 0, 3, 0);
    if (tier) out[id] = tier as 1 | 2 | 3;
  }
  return out;
}

function waveBest(v: unknown): Profile['wave'] {
  if (!isObject(v) || !isDay(v.date)) return null;
  const run = cleanRecording(v.run);
  return run ? { date: v.date, run } : null;
}

/** Rebuilds a profile field by field: unknown keys vanish and bad values fall back. */
function profile(v: unknown): Profile | null {
  if (!isObject(v) || typeof v.id !== 'string' || !/^[\w-]{1,40}$/.test(v.id)) return null;
  const d = newProfile(v.id);
  const skins = listOf(v.skins, SKINS), trails = listOf(v.trails, TRAILS);
  if (!skins.includes('classic')) skins.unshift('classic');
  if (!trails.includes('water')) trails.unshift('water');
  const feathers = int(v.feathers, 0, MAX_NUMBER, 0), badges = medals(v.badges);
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
    feathers,
    seen: int(v.seen, 0, feathers, feathers),
    stats: stats(v.stats),
    brave: perLevel(v.brave, 7),
    storm: perLevel(v.storm, 1),
    badges,
    shown: listOf(v.shown, BADGES).filter((id) => badges[id]).slice(0, 3),
    chests: listOf(v.chests, CHEST_IDS),
    welcome: v.welcome === true,
    ghosts: cleanGhosts(v.ghosts, LEVEL_SLOTS),
    slid: Array.isArray(v.slid) ? [...new Set(v.slid.filter((x): x is string => typeof x === 'string' && /^(boss\d{1,3}|rank\d)$/.test(x)))] : [],
    rides: int(v.rides, 0, MAX_NUMBER, 0),
    // A save from before has a course on offer, the one of its wins: the turns start after it.
    mixFrom: int(v.mixFrom, 0, MAX_NUMBER, stats(v.stats).wins + 1),
    wave: waveBest(v.wave),
    days: Array.isArray(v.days) ? [...new Set(v.days.filter(isDay))].sort().slice(-MAX_DAYS) : [],
    river: cleanRiver(v.river),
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
  // Version 3 is the journey: what was already played is worth its feathers and badges.
  2: (old) => ({
    ...old,
    profiles: Array.isArray(old.profiles) ? old.profiles.map(credit) : old.profiles,
  }),
};

/** The feathers and badges a version 2 profile has earned already, from the parts of it that can be trusted. */
function credit(v: unknown): unknown {
  const old = profile(v);
  // Not a profile at all: left for `validate` to drop.
  if (!old || !isObject(v)) return v;
  let feathers = 0, wins = 0;
  for (const [key, stars] of Object.entries(old.stars)) {
    const boss = LEVELS.some((l) => String(l.id) === key && l.boss);
    wins++;
    feathers += FEATHERS.win + FEATHERS.star * stars + (boss ? FEATHERS.boss : 0);
  }
  for (const mask of Object.values(old.paths)) feathers += FEATHERS.path * bits(mask);
  const p: Profile = { ...old, feathers, stats: { ...newStats(), wins }, brave: {}, storm: {}, badges: {}, shown: [], chests: [] };
  award(p, LEVELS);
  const { stats: earned, badges } = p;
  return { ...v, feathers: p.feathers, seen: p.feathers, stats: earned, badges, brave: {}, storm: {}, shown: [], chests: [], welcome: p.feathers > 0 };
}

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
