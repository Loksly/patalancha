/** Hurting a boss. */
import { Cause, Ev } from '../events';
import { gainCharge } from '../combat';
import { fireRate } from '../shooting';
import { armoured, clogFloor, flooding, FLOOD_HALF, gaping, hurtJunk, junkAt } from './clog';
import type { Game } from '../state';
import { covered, dentLid } from './grease';
import { BRAID_AHEAD, braidAt, headShare, hurtBraid } from './hair';
import { BOSS_RADIUS, vulnerable, type Boss } from './state';

/** A droplet at (x, s) has reached the boss. It stops there even when it does no good. */
export const bossInWay = (b: Boss, x: number, s: number): boolean =>
  b.mood !== 'waiting' && b.mood !== 'dying' && b.mood !== 'beaten' && (Math.hypot(x - b.x, s - b.s) < BOSS_RADIUS[b.id]
    // A stuck plait stands well in front of the head.
    || (b.braids.length > 0 && s >= b.stop + BRAID_AHEAD && s < b.s && !!braidAt(b, x))
    // So does anything thrown.
    || (b.junk.length > 0 && s < b.s && s >= (junkAt(b, x)?.s ?? Infinity) - 0.5));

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
  const hair = b.id === 'hairkraken', clog = b.id === 'clog';
  // Splash cannot be lost, so it cannot drag on either: a handful of ducks hits like a proper flock.
  const mercy = g.difficulty === 'splash' && cause === Cause.Shot ? Math.max(1, fireRate(SPLASH_FLOCK) / Math.max(1, fireRate(g.flock.n))) : 1;
  if (hair) {
    // The avalanche washes over every plait and still reaches the head.
    if (cause === Cause.Avalanche) for (const p of [...b.braids]) hurtBraid(g, b, p, damage, cause);
    else {
      const p = braidAt(b, x);
      if (p) return hurtBraid(g, b, p, damage * mercy, cause);
    }
  }
  // Once it can only hold on, the wave flushes it out.
  if (clog && cause === Cause.Avalanche && b.clung) damage = b.hp;
  if (clog && cause === Cause.Shot) {
    const j = junkAt(b, x);
    if (j) return hurtJunk(g, b, j, damage * mercy, cause);
    // Its own stream stops whatever comes at it head on.
    const lane = flooding(b);
    if (lane !== undefined && Math.abs(x - lane) < FLOOD_HALF && g.difficulty !== 'splash') return void g.events.push(Ev.BossBlock, x, b.s, damage, 0, cause);
  }
  // With the fork stuck the lid is down and the whole of him is soft.
  const weak = !hair && (clog ? gaping(b) : b.mood === 'open' && (b.id === 'grease' || Math.abs(x - b.x) < WEAK_REACH));
  // All that hair cushions the head, less and less as it comes undone, and not at all in splash.
  const soft = lid ? 0.5 : hair && g.difficulty !== 'splash' ? headShare(b) : clog && armoured(g, b) ? 0.55 : 1;
  const d = damage * soft * (weak ? WEAK_BONUS : 1) * mercy;
  const removed = Math.max(0, Math.min(d, b.hp - (clog ? clogFloor(g, b) : 0)));
  b.hp -= removed;
  b.flash = 1;
  g.score += removed * 4 * g.combo;
  gainCharge(g, removed * 0.15);
  g.events.push(Ev.BossHit, x, b.s, removed, weak ? 1 : 0, cause);
}
