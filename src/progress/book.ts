/** Writes a finished run into a profile and says what it was worth. */
import type { Difficulty, Level } from '../sim/types';
import { LEVEL_SLOTS } from '../store/catalog';
import type { Profile } from '../store/data';
import { unpaid, WAVE_PRIZE, withDay } from './daily';
import { badgeValue, BADGES, bits, tierFor, type Medal, type Tier } from './badges';
import { BADGE_FEATHERS, FEATHERS, runFeathers } from './feathers';
import type { RunKind } from './next';
import { slidesDue } from './slides';
import type { RunStats } from './tracker';

export interface Outcome {
  kind?: RunKind;
  rings?: number;
  level: number;
  /** Play handed this run out, instead of the player picking it from the list: it pays in full. */
  offered?: boolean;
  /** On the easy setting one duck always survives, so ending with few is no feat. */
  splash?: boolean;
  /** The setting it was played on, when it is not the profile's own: a challenge brings its own. */
  difficulty?: Difficulty;
  /** A level not yet open, reached by a challenge: it pays as a run but opens and marks nothing. */
  closed?: boolean;
  won: boolean;
  stars: number;
  score: number;
  pearls: number;
  /** Mask of the paths travelled, and the choice at each fork in order. */
  paths?: number;
  choices?: readonly number[];
  pastHalf?: boolean;
  run?: RunStats;
  /** The run was the wave of this day. */
  day?: string;
}

export interface Gain {
  record: boolean;
  /** Feathers before and after; rank and tile follow from them. */
  from: number;
  to: number;
  /** Badges reached by this, best first. */
  medals: Medal[];
  /** The first win of a wave of the day, paid on top. */
  prize?: boolean;
}

const MAX = 1e9;
const add = (a: number, b: number): number => Math.min(MAX, a + b);

/** Awards whatever the profile now deserves, feathers included. A badge once earned is never taken back. */
export function award(p: Profile, levels: readonly Level[]): Medal[] {
  const medals: Medal[] = [];
  for (const id of BADGES) {
    const had: Tier = p.badges[id] ?? 0, now = tierFor(id, badgeValue(id, p, levels), levels);
    if (now <= had) continue;
    // Jumping straight to gold still pays for the bronze and the silver on the way.
    for (let t: number = had; t < now; t++) p.feathers = add(p.feathers, BADGE_FEATHERS[t]!);
    p.badges[id] = now as 1 | 2 | 3;
    medals.push({ id, tier: now as 1 | 2 | 3 });
  }
  return medals.sort((a, b) => b.tier - a.tier);
}

export function book(p: Profile, r: Outcome, levels: readonly Level[]): Gain {
  const from = p.feathers, key = String(r.level), level = levels.find((l) => l.id === r.level);
  // Only the levels of the list are remembered one by one; a generated course has nowhere to be replayed from.
  const listed = !r.closed && !!level && r.level >= 1 && r.level <= LEVEL_SLOTS;
  const again = listed && !!p.stars[key];
  const record = listed && r.won && r.score > (p.best[key] ?? 0);
  // Settled before this run's feathers are added: a tile reached by riding is a new reason to ride.
  if (r.kind === 'slide') {
    p.slid.push(...slidesDue(p, levels));
    p.rides = add(p.rides, 1);
  }
  // Pearls picked up count even when the level is lost.
  p.pearls = add(p.pearls, r.pearls);
  let feathers = runFeathers({ kind: r.kind, rings: r.rings, won: r.won, stars: r.stars, again: again && !r.offered, pastHalf: !!r.pastHalf });
  // A path travelled counts too, however the level ended.
  if (listed && r.paths) {
    const before = p.paths[key] ?? 0;
    p.paths[key] = before | r.paths;
    feathers += FEATHERS.path * bits(r.paths & ~before);
  }
  if (r.won && listed && level) {
    if (level.boss && !again) feathers += FEATHERS.boss;
    p.unlocked = Math.max(p.unlocked, Math.min(LEVEL_SLOTS, r.level + 1));
    p.stars[key] = Math.max(p.stars[key] ?? 0, r.stars);
    if (record) p.best[key] = r.score;
    if ((r.difficulty ?? p.difficulty) === 'storm') p.storm[key] = 1;
    const forks = level.items.filter((i) => i.t === 'fork');
    r.choices?.forEach((path, i) => {
      if (forks[i]?.signs[path]?.tone === 'brave') p.brave[key] = (p.brave[key] ?? 0) | (1 << path);
    });
  }
  const s = p.stats, run = r.run;
  if (r.won) s.wins = add(s.wins, 1);
  if (run) {
    s.ducks = Math.max(s.ducks, run.ducks);
    s.chain = Math.max(s.chain, run.chain);
    s.surf = Math.max(s.surf, run.surf);
    s.unbeatable = Math.max(s.unbeatable, Math.floor(run.unbeatable));
    s.kills = add(s.kills, run.kills);
    s.pearls = add(s.pearls, run.pearls);
    if (r.won) {
      s.dry = s.dry < 0 ? run.lost : Math.min(s.dry, run.lost);
      if (!r.splash) s.close = s.close < 0 ? run.left : Math.min(s.close, run.left);
      if (run.formations === 7) s.shifter = add(s.shifter, 1);
    }
  }
  const prize = !!r.day && r.won && unpaid(p.days, r.day);
  if (prize) {
    p.days = withDay(p.days, r.day!);
    p.pearls = add(p.pearls, WAVE_PRIZE.pearls);
    feathers += WAVE_PRIZE.feathers;
  }
  p.feathers = add(p.feathers, feathers);
  const medals = award(p, levels);
  return { record, from, to: p.feathers, medals, ...(prize ? { prize } : {}) };
}
