import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { LEVEL_13 } from '../src/levels/world3';
import { ALL_PARTS, worldNeeded } from '../src/parts';
import { createLoader } from '../src/parts/loader';
import { AGAIN_MS, shouldReload } from '../src/pwa/recover';

const flaky = (failures: number) => {
  let calls = 0;
  const load = createLoader<{ a: string }>({ a: () => (++calls <= failures ? Promise.reject(new Error('gone')) : Promise.resolve('here')) }, 0);
  return { load, calls: () => calls };
};

describe('parts that come later', () => {
  it('fetches each once, and tries again after a blip', async () => {
    const { load, calls } = flaky(1);
    expect(load.get('a')).toBeUndefined();
    await expect(Promise.all([load.load('a'), load.load('a')])).resolves.toEqual(['here', 'here']);
    expect(load.get('a')).toBe('here');
    await load.load('a');
    expect(calls()).toBe(2);
  });

  it('does not remember a failure', async () => {
    const { load } = flaky(2);
    await expect(load.load('a')).rejects.toThrow('gone');
    await expect(load.load('a')).resolves.toBe('here');
  });

  it('reloads for a missing part only when it can help', () => {
    expect(shouldReload(true, 0, AGAIN_MS * 2)).toBe(true);
    expect(shouldReload(false, 0, AGAIN_MS * 2)).toBe(false);
    expect(shouldReload(true, AGAIN_MS * 2, AGAIN_MS * 2 + 1000)).toBe(false);
  });

  it('fetches ahead only the worlds that have levels in the list', () => {
    expect(ALL_PARTS).toEqual(['menus', 'slide', 'world1', 'world2', 'river']);
  });

  it('level 1 needs nothing beyond the first download', () => {
    expect(worldNeeded(LEVELS[0]!)).toBeUndefined();
    for (const level of LEVELS) expect(worldNeeded(level)).toBe(level.world === 2 ? 2 : level.boss ? 1 : undefined);
    expect(worldNeeded(LEVEL_13)).toBe(3);
  });
});
