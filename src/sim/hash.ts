/** FNV-1a over everything that matters, to check that a replay is bit-for-bit identical. */
import type { Game } from './state';
import { WEAPONS } from './weapons/state';

export function hashState(g: Game): string {
  let h = 0x811c9dc5;
  const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
  const add = (v: number) => { f32[0] = v; h = Math.imul(h ^ u32[0]!, 0x01000193) >>> 0; };
  const f = g.flock, e = g.enemies, b = g.bodies;
  for (const v of [g.ticks, g.rng.state, g.score, g.charge, g.kills, g.pearlCount, f.x, f.s, f.n, f.lost, f.formation, b.count, e.count, g.landed, g.air ? 1 : 0, g.load, ...g.choices]) add(v);
  if (g.boss) for (const v of [g.boss.hp, g.boss.time, g.boss.step, g.boss.phase]) add(v);
  if (g.boss?.id === 'hairkraken') for (const v of [g.boss.tangled, g.boss.fought, g.boss.cut, g.boss.braids.length, ...g.boss.braids.map((p) => p.hp)]) add(v);
  if (g.boss?.id === 'clog') for (const v of [g.boss.worn, g.boss.thrown, +g.boss.clung, g.boss.owed, g.boss.junk.length, ...g.boss.junk.flatMap((j) => [j.x, j.s, j.hp])]) add(v);
  if (g.boss?.id === 'grease') for (const v of [g.boss.lid, g.boss.dent, g.boss.bare, g.boss.swap, g.boss.skid, g.boss.puddles.length]) add(v);
  for (let i = 0; i < b.count; i++) { add(b.x[i]!); add(b.s[i]!); add(b.hp[i]!); }
  for (let i = 0; i < e.high; i++) if (e.alive[i]) { add(i); add(e.x[i]!); add(e.s[i]!); add(e.hp[i]!); }
  for (const v of [g.weapon.id ? WEAPONS.indexOf(g.weapon.id) + 1 : 0, g.weapon.level, g.weapon.time, ...g.weapon.cool]) add(v);
  const t = g.toys;
  for (let i = 0; i < t.alive.length; i++) if (t.alive[i]) { add(i); add(t.x[i]!); add(t.s[i]!); add(t.budget[i]!); add(t.hits[i]!); }
  for (const lob of g.lobs) { add(lob.x); add(lob.s); add(lob.t); }
  for (const bath of g.baths) { add(bath.gained); add(bath.acc); }
  for (const gate of g.gates) add(gate.value);
  for (const block of g.blocks) add(block.hp);
  return h.toString(16).padStart(8, '0');
}
