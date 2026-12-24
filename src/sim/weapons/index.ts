/**
 * Weapons take the place of droplets for a while. They fire on their own with what the droplets would have
 * done, each in its own shape: the ducklings' share from the front of the flock, the patosaurios' share as a
 * giant version of the same toy.
 */
import { BODY_RADIUS, DT } from '../constants';
import { Ev } from '../events';
import type { Game } from '../state';
import { balloons, flyBalloon } from './balloons';
import { bubbles, floatBubble } from './bubbles';
import { dryer } from './dryer';
import { hose } from './hose';
import type { Mount } from './mount';
import { slideSoap, soap } from './soap';
import { LEVEL2_DAMAGE, LEVEL2_SIZE, TOY_CAP, WEAPON_SECONDS, WEAPONS, type WeaponId } from './state';
import { swimTorpedo, torpedo } from './torpedo';

export * from './state';
export type { Mount } from './mount';

/** Jets and gusts act every step; everything else is thrown, and says how long until the next. */
const STREAM: Partial<Record<WeaponId, (g: Game, m: Mount) => void>> = { hose, dryer };
const THROW: Partial<Record<WeaponId, (g: Game, m: Mount) => number>> = { balloons, soap, bubbles, torpedo };
const FLY: Partial<Record<WeaponId, (g: Game, i: number) => void>> = { balloons: flyBalloon, soap: slideSoap, bubbles: floatBubble, torpedo: swimTorpedo };

export function pickWeapon(g: Game, id: WeaponId): void {
  const arm = g.weapon;
  arm.level = arm.id === id ? 2 : 1;
  arm.id = id;
  arm.time = WEAPON_SECONDS;
  arm.cool = [0, 0];
  g.events.push(Ev.Weapon, g.flock.x, g.flock.s, WEAPONS.indexOf(id), arm.level);
}

/** The ducklings' mount and, if there are any patosaurios, theirs. `power` is that of the whole flock. */
export function mounts(g: Game, power: number): Mount[] {
  const f = g.flock, b = g.bodies, size = g.weapon.level === 2 ? LEVEL2_SIZE : 1;
  // Only the dry ones fire: those in a jacuzzi have their toys put away.
  let bigs = 0, life = 0, x = 0, front = -Infinity, dry = 0, small = 0, smallX = 0;
  for (let i = 0; i < b.count; i++) {
    if (b.bath[i]) continue;
    dry += b.hp[i]!;
    if (!b.tier[i]) { small++; smallX += b.x[i]!; continue; }
    bigs++; life += b.hp[i]!; x += b.x[i]!; front = Math.max(front, b.s[i]!);
  }
  const share = dry ? life / dry : 0, strength = power * (g.weapon.level === 2 ? LEVEL2_DAMAGE : 1);
  const out: Mount[] = [];
  if (share < 1 && dry) out.push({ x: f.soak && small ? smallX / small : f.x, s: f.s + f.halfD, power: strength * (1 - share), big: false, size });
  if (bigs) out.push({ x: x / bigs, s: front + BODY_RADIUS[1], power: strength * share, big: true, size: size * 1.45 });
  return out;
}

/** One step of the weapon carried: it fires and its time runs down. */
export function wield(g: Game, power: number): void {
  const arm = g.weapon, id = arm.id!;
  for (const m of mounts(g, power)) {
    STREAM[id]?.(g, m);
    // For the ear: a jet or a gust is heard in breaths, not in every step.
    if (STREAM[id] && !m.big && g.ticks % 18 === 0) g.events.push(Ev.Throw, m.x, m.s, WEAPONS.indexOf(id));
    const hurl = THROW[id];
    const k = m.big ? 1 : 0;
    if (!hurl || (arm.cool[k] -= DT) > 0) continue;
    arm.cool[k] += hurl(g, m);
    g.events.push(Ev.Throw, m.x, m.s, WEAPONS.indexOf(id), m.big ? 1 : 0);
  }
  // The clock runs only for those still in the fight: a flock soaked through keeps all of its time.
  if ((arm.time -= DT * (1 - g.flock.soak)) > 0) return;
  g.events.push(Ev.WeaponEnd, g.flock.x, g.flock.s, WEAPONS.indexOf(id));
  arm.id = null;
  arm.level = 1;
  arm.time = 0;
}

/** What has been thrown flies on, whether or not the weapon is still carried. */
export function moveToys(g: Game): void {
  const t = g.toys;
  for (let i = 0; i < TOY_CAP; i++) {
    if (!t.alive[i]) continue;
    t.px[i] = t.x[i]!;
    t.ps[i] = t.s[i]!;
    t.t[i]! += DT;
    FLY[WEAPONS[t.kind[i]!]!]!(g, i);
  }
}
