/**
 * The endless river (design §4.3): a chain of stretches, each an approved course or a beaten boss and each
 * a game of its own, with a lock between them that keeps what has been brought to safety. Pure: everything
 * about a stretch comes out of the run's seed and its number, so a run can be left and taken up again.
 * The courses are only read.
 */
import { SPAWN_AHEAD } from '../sim/constants';
import { addRole, layout } from '../sim/flock';
import { Rng } from '../sim/rng';
import { avalancheNeed, createGame, DIFFICULTY, type Game } from '../sim/state';
import { tacticModifiers, tacticsOf } from '../sim/tactics';
import type { Difficulty, Item, Level, RoleId, UpgradeId } from '../sim/types';
import { DOOR_MAX, DOORS, type Door, type RiverRun } from '../store/river';
import { APPROVED } from './courses/approved';
import { courseOf, RANK_COUNT, themeOf } from './courses';

/** Two stretches of each rank, from Egg to Legend. */
export const PER_RANK = 2;
export const BOSS_EVERY = 5;
/**
 * From which course on the Grime toughens; by how much each one's life grows with every course, and how
 * much of that a brute or a boss takes (one long life would turn into a wall); and how many more come
 * each time. The courses are made to be won: left as they are, the expert bot is still swimming after
 * thirty stretches, so the toughening starts almost at once and not only past the Legend. Open to the
 * measuring script.
 */
export const TUNING = { from: 2, ramp: 1.3, big: 0.8, more: 0.05, fewer: 0.7, first: 0.6 };
/** The volunteers who start a stretch: fewer of them the further down the river, never under twenty. */
const VOLUNTEERS = 30, FEWEST = 20;
/** The most that come, and what a phone can draw: Grime within sight and Grime in the channel. */
const MOST_MORE = 1.25, IN_SIGHT: Record<Difficulty, number> = { splash: 700, normal: 700, storm: 900 }, ALIVE = 1200;
/** How far ahead counts as in sight, how far ahead Grime is born and how far behind it is gone. */
const SIGHT = 45, BORN = SPAWN_AHEAD, GONE = 14;
/** In Splash the flock never runs out, so the river there ends, with a party. */
export const SPLASH_END = 10;
/** Only the first courses of each rank: the lists grow at their end, and a run left half way must not move. */
const COURSES = 21;

export interface Stretch {
  /** 1 for the first. */
  n: number;
  level: Level;
  boss: boolean;
  /** How much tougher than usual each small one is, and each brute or boss. */
  life: number; big: number;
  /** How many more of them there would be, if there is room. */
  more: number;
  volunteers: number;
}

/** The course of the `k`-th stretch that is not a boss, never of the theme of the one before. */
function courseAt(seed: number, k: number): Level {
  let theme = '', course = [0, 0];
  for (let i = 0; i <= k; i++) {
    const rank = Math.min(RANK_COUNT - 1, Math.floor(i / PER_RANK)), list = APPROVED[rank]!;
    let at = new Rng(Math.imul(seed ^ 0x51a1, 2654435761) + i).int(COURSES);
    while (themeOf(list[at]![0]) === theme) at = (at + 1) % COURSES;
    theme = themeOf(list[at]![0]);
    course = [rank, list[at]![0]];
  }
  return courseOf(course[0]!, course[1]!);
}

/** The `n`-th stretch. `bosses` are the levels of the bosses already beaten, in the order of the list. */
export function stretchOf(seed: number, n: number, bosses: readonly Level[]): Stretch {
  const fights = bosses.length ? Math.floor(n / BOSS_EVERY) : 0, boss = bosses.length > 0 && n % BOSS_EVERY === 0;
  const k = boss ? n - fights : n - fights - 1, steps = Math.max(0, k - TUNING.from + 1), life = TUNING.ramp ** steps;
  // The first boss takes less of it than the ones after: it comes early and would be a wall.
  const toll = boss && fights === 1 ? TUNING.first : 1;
  return { n, boss, life: life ** toll, big: life ** (TUNING.big * toll), volunteers: Math.max(FEWEST, VOLUNTEERS - Math.floor(TUNING.fewer * (n - 1))), more: Math.min(MOST_MORE, 1 + TUNING.more * steps), level: boss ? bosses[(fights - 1) % bosses.length]! : courseAt(seed, k) };
}

/** The most Grime a level can ever have within `reach` ahead of the flock, if not one of them were felled. */
export function crowdOf(level: Level, reach: number): number {
  const forks = level.items.filter((i) => i.t === 'fork'), trunk = level.items.filter((i) => i.t !== 'fork');
  // One path of each fork exists; they never overlap, so each may be taken at its worst.
  const hordes = (items: readonly Item[]) => items.filter((i) => i.t === 'horde');
  let most = 0;
  for (let s = 0; s <= level.length; s += 2) {
    const near = (items: readonly Item[]) => hordes(items).reduce((n, i) => n + (i.s >= s - GONE && i.s < s + reach ? i.n : 0), 0);
    most = Math.max(most, forks.reduce((n, f) => n + Math.max(...f.paths.map(near)), near(trunk)));
  }
  return most;
}

/** The factor on the number of Grime of a stretch: what it asks for, held to what fits. */
export function countOf(stretch: Stretch, difficulty: Difficulty): number {
  const d = DIFFICULTY[difficulty].grime, fits = (most: number, reach: number) => most / Math.max(1, crowdOf(stretch.level, reach) * d);
  return Math.min(stretch.more, fits(IN_SIGHT[difficulty], SIGHT), fits(ALIVE, BORN));
}

const left = (picks: readonly Door[], p: Door): boolean => picks.filter((q) => q === p).length < DOOR_MAX[p];

/** The two golden doors of the lock after stretch `n`: never the same, never one that cannot go higher. */
export function offer(run: Pick<RiverRun, 'seed' | 'stretch' | 'picks' | 'tactics'>): Door[] {
  const rng = new Rng(Math.imul(run.seed ^ 0x10c4, 2654435761) + run.stretch);
  // A tactic may do without umbrellas, which would make that door an empty one.
  const umbrellas = tacticModifiers(tacticsOf(run.tactics)).umbrellas;
  const pool = DOORS.filter((p) => left(run.picks, p) && (p !== 'umbrella' || umbrellas));
  const doors: Door[] = [];
  while (doors.length < 2 && pool.length) doors.push(pool.splice(rng.int(pool.length), 1)[0]!);
  return doors;
}

const isUpgrade = (p: Door): p is UpgradeId => p === 'rate' || p === 'range' || p === 'damage' || p === 'pierce';

/** Into the next stretch: new volunteers, with everything the locks have given. */
export function startStretch(run: RiverRun, bosses: readonly Level[]): Game {
  const stretch = stretchOf(run.seed, run.stretch + 1, bosses);
  const modifiers = tacticModifiers(tacticsOf(run.tactics));
  modifiers.grimeHp *= countOf(stretch, run.difficulty);
  modifiers.grimeLife *= stretch.life;
  modifiers.bigLife *= stretch.big;
  modifiers.startBonus += stretch.volunteers - stretch.level.start;
  const g = createGame(stretch.level, { difficulty: run.difficulty, modifiers });
  for (const pick of run.picks) {
    if (!isUpgrade(pick)) addRole(g, pick satisfies RoleId, 1);
    else if (pick === 'rate') g.flock.rate *= 1.2;
    else if (pick === 'range') g.flock.range *= 1.2;
    else if (pick === 'damage') g.flock.damage++;
    else g.flock.pierce++;
  }
  g.charge = Math.min(run.charge, avalancheNeed(g));
  layout(g, true);
  g.events.clear();
  return g;
}

export const newRun = (seed: number, difficulty: RiverRun['difficulty'], tactics: number, mark = 0): RiverRun =>
  ({ seed: seed >>> 0, stretch: 0, safe: 0, picks: [], choosing: false, charge: 0, pearls: 0, difficulty, tactics, mark });

/** A stretch swum: its ducks reach the bank, and a door waits. */
export function cross(run: RiverRun, g: Game): RiverRun {
  const next: RiverRun = {
    ...run, stretch: run.stretch + 1, safe: run.safe + Math.round(g.flock.n),
    charge: Math.round(g.charge), pearls: run.pearls + Math.round(g.pearlCount * g.mods.pearls),
  };
  next.choosing = offer(next).length > 0;
  return next;
}

export const choose = (run: RiverRun, pick: Door): RiverRun =>
  run.choosing && offer(run).includes(pick) ? { ...run, picks: [...run.picks, pick], choosing: false } : run;

/** Whether the river has nothing more to ask: only in Splash. */
export const arrived = (run: RiverRun): boolean => run.difficulty === 'splash' && run.stretch >= SPLASH_END;
