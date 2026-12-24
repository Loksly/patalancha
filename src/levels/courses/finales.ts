/**
 * The last ten seconds, one picture per theme, so that a single screenshot tells them apart. Each takes
 * the track where the body of the course left it and leaves the cursor where the tub may follow.
 */
import { bomb, brute, horde, jacuzzi, pearls } from '../helpers';
import { depth, type Track } from './kit';

const WIDE = 8.4, HALF = 4.4;

/** Bath bombs sown through the last horde, close enough for one to set off the next. */
export function bombField(c: Track): void {
  c.clear();
  const at = c.s + 6, n = c.k.finale, long = depth(n, WIDE);
  c.put(horde(at, 0, WIDE, n));
  const first = c.side();
  for (let s = at + 1.5, i = 0; s < at + long; s += 3, i++) c.put(bomb(s, (i % 2 ? -1.2 : 1.2) * first, 8));
  // Something left to swim for when the chain has taken everything.
  c.put(pearls(at + long - 4, 0, 10, 'wave'));
  c.go(6 + long + 8);
}

/** Three brutes abreast, the big one in the middle, with a little Grime at their feet. */
export function brutePack(c: Track): void {
  c.clear();
  const at = c.s + 12, flank = Math.max(220, c.near(c.k.brute * 1.3)), chief = Math.max(500, c.near(c.k.brute * 2.6));
  c.put(horde(at - 6, 0, WIDE, Math.round(c.k.finale * 0.3), 'gunk'));
  c.put(brute(at, -2.9, flank), brute(at + 2, 0, chief), brute(at, 2.9, flank));
  c.go(30);
}

/** The last horde in pieces, from one side to the other, with a brush to get round between them. */
export function slalomTide(c: Track): void {
  c.clear();
  // Short pieces close together: the screen still holds a tide.
  const n = Math.round(Math.max(120, c.k.finale / 4));
  let at = c.s + 6, x = c.side() * 2.3;
  for (let i = 0; i < 4; i++, x = -x) {
    c.put(horde(at, x, HALF, n));
    at += depth(n, HALF) + 1;
    if (i < 3) c.put({ t: 'brush', s: at, x: x * 0.3, r: 0.6 + 0.55 * c.k.t });
    at += 1.5;
  }
  c.s = at;
}

/** Two choices of toy back to back, and a little of everything to use them on. */
export function toyChest(c: Track): void {
  c.clear();
  c.weapons('balloons', 'torpedo');
  c.weapons('soap', 'hose');
  const at = c.s + 8, n = Math.round(c.k.finale * 0.85), long = depth(n, WIDE), side = c.side();
  c.put(horde(at, 0, WIDE, n), brute(at + 4, side * 1.7, Math.max(90, c.near(c.k.brute * 1.2))));
  for (let i = 0; i < 3; i++) c.put(bomb(at + 3 + i * 4, -side * (1 + (i % 2) * 1.4), 8 + Math.round(c.k.t * 4)));
  c.go(8 + long + 6);
}

/** A long pool along one side while the tide comes down the other, and then the rest of it, wall to wall. */
export function poolEnd(c: Track): void {
  c.clear();
  const x = c.side() * 2.35, at = c.s + 6, n = Math.round(c.k.finale * 0.45), long = Math.max(30, Math.ceil(depth(n, HALF)) + 12);
  c.put(jacuzzi(at, x, long), horde(at + 8, -x, HALF, n));
  const rest = c.k.finale - n;
  const wall = at + long - 4;
  c.put(horde(wall, 0, WIDE, rest));
  c.s = wall + depth(rest, WIDE) + 4;
  c.put(pearls(c.s - 8, 0, 8, 'wave'));
}

/** How much Grime may wait under a leap, and how far beyond the lip the rest stays out of sight. */
const SHORE = 220, UNSEEN = 76;

/** The last leap comes down at the feet of the last horde: far enough back to see it before the flock is on it. */
export function shoreTide(c: Track): void {
  const lip = c.s;
  c.leap({ pearls: 16, dy: -12 });
  const rest = c.k.finale - SHORE;
  c.put(horde(lip + 28, 0, WIDE, SHORE), horde(lip + UNSEEN, 0, WIDE, rest));
  c.put(pearls(lip + 40, c.side() * 1.6, 12, 'wave'));
  c.s = lip + UNSEEN + depth(rest, WIDE) + 4;
}
