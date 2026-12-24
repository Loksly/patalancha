import { describe, expect, it } from 'vitest';
import { CORRUPT_KEY, KEY, MAX_PROFILES, migrate, SKIN_PRICE, Store, validate, type StorageLike } from '../src/store';

const memory = (seed: Record<string, string> = {}): StorageLike & { map: Map<string, string> } => {
  const map = new Map(Object.entries(seed));
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};
const win = (store: Store, level: number, score = 100, stars = 2, pearls = 5) => store.finish({ level, won: true, stars, score, pearls });

describe('store', () => {
  it('starts with one silent default profile', () => {
    const s = new Store(memory());
    expect(s.data.profiles).toHaveLength(1);
    expect([s.profile.name, s.profile.unlocked, s.recovered]).toEqual(['', 1, false]);
  });

  it('keeps progress, records and pearls across loads', () => {
    const m = memory(), a = new Store(m);
    expect(win(a, 1, 500, 2).record).toBe(true);
    expect(win(a, 1, 300, 3).record).toBe(false);
    const p = new Store(m).profile;
    expect([p.unlocked, p.stars['1'], p.best['1'], p.pearls]).toEqual([2, 3, 500, 10]);
  });

  it('opens levels one by one and only when won', () => {
    const s = new Store(memory());
    s.finish({ level: 1, won: false, stars: 0, score: 50, pearls: 3 });
    expect([s.profile.unlocked, s.profile.best['1'], s.profile.pearls]).toEqual([1, undefined, 3]);
    win(s, 1);
    win(s, 2);
    win(s, 1);
    expect(s.profile.unlocked).toBe(3);
  });

  it('holds up to six profiles, each with its own progress', () => {
    const s = new Store(memory());
    win(s, 1);
    for (let i = 1; i < MAX_PROFILES; i++) expect(s.add(`P${i}`)).not.toBeNull();
    expect(s.add('one too many')).toBeNull();
    expect(s.profile.unlocked).toBe(1);
    for (const p of [...s.data.profiles]) s.remove(p.id);
    expect(s.data.profiles).toHaveLength(1);
  });

  it('sets a corrupt save aside and starts again', () => {
    for (const junk of ['{nope', '[]', '{"v":1,"profiles":[]}', '{"v":99,"profiles":[{"id":"a"}]}', 'null']) {
      const m = memory({ [KEY]: junk }), s = new Store(m);
      expect([junk, s.recovered, m.map.get(CORRUPT_KEY)]).toEqual([junk, true, junk]);
      expect(s.data.profiles).toHaveLength(1);
    }
  });

  it('survives a storage that throws', () => {
    const s = new Store({ getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('full'); } });
    expect(() => win(s, 1)).not.toThrow();
    expect(s.save()).toBe(false);
  });

  it('migrates old versions step by step and refuses newer ones', () => {
    const steps = { 1: (d: Record<string, unknown>) => ({ ...d, a: 1 }), 2: (d: Record<string, unknown>) => ({ ...d, b: 2 }) };
    expect(migrate({ v: 1 }, steps, 3)).toEqual({ v: 3, a: 1, b: 2 });
    expect(migrate({ v: 4 }, steps, 3)).toBeNull();
    expect(migrate({ v: 0 }, steps, 3)).toBeNull();
    expect(migrate({}, steps, 3)).toBeNull();
  });

  it('brings a version 1 save forward with no paths travelled', () => {
    const old = JSON.stringify({ v: 1, active: 'a', profiles: [{ id: 'a', name: 'Ana', stars: { 2: 3 }, unlocked: 3, pearls: 40 }] });
    const s = new Store(memory({ [KEY]: old }));
    expect(s.recovered).toBe(false);
    expect([s.data.v, s.profile.name, s.profile.pearls, s.profile.stars, s.profile.paths]).toEqual([3, 'Ana', 40, { 2: 3 }, {}]);
  });

  it('remembers every path travelled, won or not', () => {
    const s = new Store(memory());
    s.finish({ level: 2, won: false, stars: 0, score: 0, pearls: 0, paths: 1 });
    s.finish({ level: 2, won: true, stars: 1, score: 10, pearls: 0, paths: 2 });
    expect(s.profile.paths).toEqual({ 2: 3 });
  });

  it('validates every field on the way in', () => {
    const data = validate({
      v: 3, active: 'ghost',
      profiles: [
        {
          id: 'a', name: '  <b>Ana de los Patitos\u0007  ', skin: 'ninja', trail: 'plasma', difficulty: 'hard', unlocked: 400,
          stars: { 1: 9, 2: -3, 99: 3, __proto__: 1 }, best: { 1: 'lots', 2: 1e30 }, pearls: -5, skins: ['pirate', 'pirate', 'x'], trails: 7,
          tactics: ['early', 'nope', 'aim', 'kamikaze'], settings: { music: 7, sound: 'loud', quality: 'ultra' }, extra: true,
        },
        { id: 'a' }, { id: '<script>' }, 3,
      ],
    })!;
    expect(data.active).toBe('a');
    expect(data.profiles).toHaveLength(1);
    const p = data.profiles[0]!;
    expect(p.name).toBe('bAna de los ');
    expect([p.skin, p.trail, p.difficulty, p.unlocked, p.pearls]).toEqual(['classic', 'water', 'normal', 24, 0]);
    expect(p.stars).toEqual({ 1: 3 });
    expect(p.best).toEqual({ 2: 1e9 });
    expect([p.skins, p.trails, p.tactics]).toEqual([['classic', 'pirate'], ['water'], ['early', 'aim']]);
    expect([p.settings.music, p.settings.sound, p.settings.quality]).toEqual([1, 0.8, 'auto']);
    expect('extra' in p).toBe(false);
  });

  it('exports and imports, and ignores files that are not saves', () => {
    const a = new Store(memory());
    a.rename('Lola');
    win(a, 1, 900);
    const b = new Store(memory());
    for (const junk of ['', 'hello', '{"v":1}', 'x'.repeat(300_000)]) expect(b.import(junk)).toBe(false);
    expect(b.import(a.export())).toBe(true);
    expect(b.data).toEqual(a.data);
  });

  it('sells each thing once', () => {
    const s = new Store(memory());
    expect(s.wearSkin('pirate')).toBe(false);
    s.profile.pearls = SKIN_PRICE.pirate + 1;
    expect(s.wearSkin('pirate')).toBe(true);
    expect(s.wearSkin('classic')).toBe(true);
    expect(s.wearSkin('pirate')).toBe(true);
    expect(s.profile.pearls).toBe(1);
  });
});
