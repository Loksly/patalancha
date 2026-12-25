/** What every boss shares: changing mood, and sending in the gates and the gunk that rebuild the flock. */
import { spawnGrime } from '../grime';
import { K_GUNK } from '../pools';
import { materialise, type Game } from '../state';
import type { Op } from '../types';
import { hordeLayout } from '../world';
import type { Boss, Mood } from './state';

const GIFT_SPEED = 4;

export function enter(b: Boss, mood: Mood): void {
  b.mood = mood;
  b.time = 0;
}

/** `help` sweetens both gates, for a boss that takes pity on a small flock. */
export function sendGifts(g: Game, b: Boss, help = 0): void {
  const flip = g.rng.next() < 0.5 ? -1 : 1, pair = 10_000 + b.sent++;
  const s = b.s - 3.5;
  // A sure thing on one side; on the other more, for whoever spends droplets on it instead of on the boss.
  const offers: { x: number; op: Op; charge?: { per: number; max: number } }[] = [
    { x: -2.35 * flip, op: { k: 'add', v: (b.phase === 1 ? 25 : 31) + help } },
    { x: 2.35 * flip, op: { k: 'add', v: help - 10 }, charge: { per: 5, max: 45 } },
  ];
  for (const offer of offers) {
    materialise(g, { t: 'gate', s, x: offer.x, w: 4.5, op: offer.op, charge: offer.charge, pair });
    g.gates[g.gates.length - 1]!.drift = GIFT_SPEED;
  }
  const n = b.phase === 1 ? 100 : 150;
  hordeLayout({ t: 'horde', s: b.s - 2, x: 0, w: 7.5, n, kind: 'gunk' }, 1, g.rng, (_kind, x, at, phase) => {
    const i = spawnGrime(g, K_GUNK, x, at, phase, -1);
    if (i >= 0) g.enemies.awake[i] = 1;
  });
}
