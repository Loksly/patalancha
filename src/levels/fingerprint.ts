/**
 * A short name for what a level plays like: a recording made on it is only worth replaying while this
 * stays the same. Stars, tips and the numbering of gate pairs do not change the run, so they are left out.
 */
import type { Item, Level } from '../sim/types';

export function fingerprint(level: Level): string {
  const pairs = new Map<number, number>();
  const plain = (items: readonly Item[]): unknown[] => items.map((item) => {
    if (item.t === 'fork') return { ...item, paths: item.paths.map(plain) };
    if (item.t !== 'gate' || item.pair === undefined) return item;
    if (!pairs.has(item.pair)) pairs.set(item.pair, pairs.size);
    return { ...item, pair: pairs.get(item.pair) };
  });
  const text = stable([level.start, level.length, level.seed, level.boss ?? '', level.bossHp ?? 0, plain(level.items)]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36).padStart(7, '0');
}

/** JSON with the keys in order, and numbers rounded past the last digit that may differ between engines. */
function stable(v: unknown): string {
  if (typeof v === 'number') return String(Math.round(v * 1000) / 1000);
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${k}:${stable(o[k])}`).join(',')}}`;
  }
  return String(v);
}
