/** Small vocabulary to keep level files short and readable. */
import type { JacuzziItem, BlockItem, ForkItem, GateItem, GrimeKind, HordeItem, Item, LeapItem, Op, Prize, PearlItem, RoleId, Sign, UpgradeId, WeaponId } from '../sim/types';

/** Lane centres: a pair of gates fills the channel. */
export const L = -2.35, R = 2.35, HALF_GATE = 4.5;

export const add = (v: number): Op => ({ k: 'add', v });
export const mul = (v: number): Op => ({ k: 'mul', v });
export const div = (v: number): Op => ({ k: 'div', v });
export const up = (u: UpgradeId): Op => ({ k: 'upgrade', up: u });
export const arm = (weapon: WeaponId): Op => ({ k: 'weapon', weapon });
export const role = (r: RoleId): Op => ({ k: 'role', role: r });

export const gate = (s: number, x: number, op: Op, extra: Partial<GateItem> = {}): GateItem => ({ t: 'gate', s, x, w: HALF_GATE, op, ...extra });

let pairId = 0;
export const gatePair = (s: number, left: Op, right: Op): Item[] => {
  const pair = ++pairId;
  return [gate(s, L, left, { pair }), gate(s, R, right, { pair })];
};
export const gateRow = (s: number, count: number, gap: number, x: number, op: Op, w = 4.2): Item[] =>
  Array.from({ length: count }, (_, i) => gate(s + i * gap, x, op, { w }));

export const horde = (s: number, x: number, w: number, n: number, kind: GrimeKind = 'gunk', extra: Partial<HordeItem> = {}): HordeItem =>
  ({ t: 'horde', s, x, w, n, kind, ...extra });
export const brute = (s: number, x: number, hp: number): Item => ({ t: 'brute', s, x, hp });
export const bomb = (s: number, x: number, hp = 6): BlockItem => ({ t: 'bomb', s, x, hp });
export const soap = (s: number, x: number, hp = 25): BlockItem => ({ t: 'soap', s, x, hp });
export const box = (s: number, x: number, hp: number, prize: Prize): BlockItem => ({ t: 'box', s, x, hp, prize });
export const drain = (s: number, x: number): Item => ({ t: 'drain', s, x });
export const brush = (s: number, x: number): Item => ({ t: 'brush', s, x });
export const pearls = (s: number, x: number, n: number, path: PearlItem['path'] = 'line'): PearlItem => ({ t: 'pearls', s, x, n, path });
export const waterfall = (s: number, extra: Partial<LeapItem> = {}): LeapItem => ({ t: 'leap', s, kind: 'waterfall', pearls: 10, dy: -7, ...extra });
/** A gate that starts in the red and climbs by one for every `per` droplets it soaks up, to `max` at most. */
export const chargeGate = (s: number, x: number, from: number, max: number, per = 4, extra: Partial<GateItem> = {}): GateItem =>
  gate(s, x, add(from), { charge: { per, max }, ...extra });
/** Las Tuberías: in by a whirlpool, out by another mouth further down. */
export const pipes = (s: number, extra: Partial<LeapItem> = {}): LeapItem => ({ t: 'leap', s, kind: 'pipes', pearls: 12, dy: -4, ...extra });
export const catapult = (s: number, extra: Partial<LeapItem> = {}): LeapItem => ({ t: 'leap', s, kind: 'catapult', pearls: 10, dy: -2, ...extra });
/** A pool in the half of the channel on the side of `x`. */
export const jacuzzi = (s: number, x: number, length = 12, w = 4.6): JacuzziItem => ({ t: 'jacuzzi', s, x, w, length });
export const sign = (tone: Sign['tone'], ...icons: Sign['icons']): Sign => ({ tone, icons });
export const fork = (s: number, length: number, a: [Sign, Item[]], b: [Sign, Item[]]): ForkItem =>
  ({ t: 'fork', s, length, signs: [a[0], b[0]], paths: [a[1], b[1]] });
/** Three ways, left to right: two islets and, in one of the mouths, the purple question mark. */
export const fork3 = (s: number, length: number, ...ways: [Sign, Item[]][]): ForkItem =>
  ({ t: 'fork', s, length, signs: ways.map((w) => w[0]), paths: ways.map((w) => w[1]) });
