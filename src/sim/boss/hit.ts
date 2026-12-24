/** Hurting a boss. */
import { Cause, Ev } from '../events';
import { gainCharge } from '../combat';
import { fireRate } from '../shooting';
import type { Game } from '../state';
import { covered, dentLid } from './grease';
import { BOSS_RADIUS, vulnerable, type Boss } from './state';

/** A droplet at (x, s) has reached the boss. It stops there even when it does no good. */
export const bossInWay = (b: Boss, x: number, s: number): boolean =>
  b.mood !== 'waiting' && b.mood !== 'dying' && b.mood !== 'beaten' && Math.hypot(x - b.x, s - b.s) < BOSS_RADIUS[b.id];

/** While the weak point shows, hits close to the middle count double. */
export const WEAK_REACH = 1.5, WEAK_BONUS = 2;

const SPLASH_FLOCK = 65;

export function hitBoss(g: Game, damage: number, cause: Cause, x: number): void {
  const b = g.boss;
  if (!b || !vulnerable(b)) return;
  // Behind the lid nothing gets through, save for half of it in splash.
  const lid = b.id === 'grease' && covered(b, x);
  if (lid) {
    g.events.push(Ev.BossBlock, x, b.s, damage, 0, cause);
    dentLid(g, b);
    if (g.difficulty !== 'splash') return;
  }
  // With the fork stuck the lid is down and the whole of him is soft.
  const weak = b.mood === 'open' && (b.id === 'grease' || Math.abs(x - b.x) < WEAK_REACH);
  // Splash cannot be lost, so it cannot drag on either: a handful of ducks hits like a proper flock.
  const mercy = g.difficulty === 'splash' ? Math.max(1, fireRate(SPLASH_FLOCK) / Math.max(1, fireRate(g.flock.n))) : 1;
  const d = damage * (lid ? 0.5 : 1) * (weak ? WEAK_BONUS : 1) * (cause === Cause.Shot ? mercy : 1);
  const removed = Math.min(d, b.hp);
  b.hp -= removed;
  b.flash = 1;
  g.score += removed * 4 * g.combo;
  gainCharge(g, removed * 0.15);
  g.events.push(Ev.BossHit, x, b.s, removed, weak ? 1 : 0, cause);
}
