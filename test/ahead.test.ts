import { afterEach, describe, expect, it, vi } from 'vitest';
import { Ahead, PATIENCE } from '../src/render/ahead';

describe('work done ahead', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('is done once, and remembered', async () => {
    const ahead = new Ahead(), work = vi.fn(async () => {});
    const first = ahead.make('a', work);
    expect(ahead.make('a', work)).toBe(first);
    expect(ahead.is('a')).toBe(false);
    await first;
    await ahead.make('a', work);
    expect([ahead.is('a'), work.mock.calls.length]).toEqual([true, 1]);
  });

  it('that breaks lets whoever waits go on, and is not left behind', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ahead = new Ahead();
    await ahead.make('a', async () => { throw new Error('context lost'); });
    expect(ahead.is('a')).toBe(true);
    // Thrown before its first wait, too.
    await ahead.make('b', () => { throw new Error('no compile'); });
    expect([ahead.is('b'), warn.mock.calls.length]).toEqual([true, 2]);
  });

  it('that never ends is given up on, but only with somebody waiting', async () => {
    vi.useFakeTimers();
    const ahead = new Ahead();
    let urgent = () => false, gone = false;
    void ahead.make('a', (u) => { urgent = u; return new Promise<void>(() => {}); }).then(() => { gone = true; });
    await vi.advanceTimersByTimeAsync(PATIENCE * 10_000);
    expect([gone, urgent()]).toEqual([false, false]);
    ahead.hurry();
    expect(urgent()).toBe(true);
    await vi.advanceTimersByTimeAsync(PATIENCE * 1000);
    expect([gone, ahead.is('a')]).toEqual([true, true]);
  });
});
