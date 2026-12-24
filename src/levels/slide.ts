/**
 * The slide of a (rank, n): generated, so never the same twice, and always playable by construction
 * (no ring is further from the last than the flock can swim). Deterministic: once published, a change of
 * content needs a new version next to it, not an edit.
 */
import { Rng } from '../sim/rng';
import type { Ring, SlideDef } from '../sim/slide';

type Part = 'snake' | 'split' | 'jets' | 'tube';

export function slideFor(rank: number, n: number): SlideDef {
  const seed = (Math.max(0, Math.floor(rank) || 0) * 1009 + Math.max(0, Math.floor(n) || 0)) >>> 0;
  const rng = new Rng(Math.imul(seed, 2654435761) ^ 0x511de);
  const def: SlideDef = { seed, length: 0, lip: 0, rings: [], splits: [], jets: [], tubes: [] };
  const side = (): -1 | 1 => (rng.next() < 0.5 ? -1 : 1);
  let s = 16;
  const ring = (at: number, x: number, gold = false, where: Ring['side'] = 0) => def.rings.push({ s: at, x: Math.max(-3.6, Math.min(3.6, x)), gold, side: where });

  // A way in: three rings straight ahead.
  for (let i = 0; i < 3; i++) ring(s + i * 6, 0);
  s += 20;
  const rest: Part[] = rng.next() < 0.5 ? ['tube', 'jets'] : ['jets', 'tube'];
  const plan: Part[] = ['snake', 'split', rest[0]!, 'split', rest[1]!, ...(n % 3 === 2 ? ['split' as const] : [])];
  for (const part of plan) {
    if (part === 'snake') {
      const amp = rng.range(2.2, 3.2) * side();
      for (let i = 0; i < 7; i++) ring(s + 4 + i * 6, amp * Math.sin((i + 1) * 0.85));
      s += 44;
    } else if (part === 'split') {
      const gold = side();
      def.splits.push({ s: s + 6, length: 34, gold });
      // Few golden rings that weave; many easy ones along a gentle line.
      const weave = rng.range(1, 1.3), lane = rng.range(1.6, 2.6);
      for (let i = 0; i < 5; i++) ring(s + 12 + i * 6.5, gold * (2.3 + (i % 2 ? -weave : weave)), true, gold);
      for (let i = 0; i < 9; i++) ring(s + 10 + i * 3.6, -gold * (lane + 0.5 * Math.sin(i * 0.6)), false, gold < 0 ? 1 : -1);
      s += 46;
    } else if (part === 'jets') {
      let push = side();
      for (let i = 0; i < 3; i++, push = -push as -1 | 1) {
        def.jets.push({ s: s + i * 14, length: 9, push });
        ring(s + i * 14 + 7, -push * rng.range(0.6, 2.4));
        ring(s + i * 14 + 12, push * rng.range(0, 1.2));
      }
      s += 44;
    } else {
      def.tubes.push({ s, length: 46 });
      const phase = rng.range(0, 6);
      for (let i = 0; i < 6; i++) ring(s + 6 + i * 7, 2.8 * Math.sin(phase + i * 0.8));
      s += 48;
    }
  }
  s += 6;
  def.lip = s;
  def.length = s + 26;
  def.rings.sort((a, b) => a.s - b.s);
  return def;
}
