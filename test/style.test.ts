import { describe, expect, it } from 'vitest';

const found = import.meta.glob<string>('../src/ui/*.css', { query: '?raw', import: 'default', eager: true });
const sheets = Object.keys(found);
const read = (path: string) => found[path]!.replace(/\/\*[\s\S]*?\*\//g, '');

describe('style sheets', () => {
  // A card once called `.gain` turned every "+1" of the game into a wide white bar.
  it('never style a word on its own that the numbers in play use as a second class', () => {
    const words = new Set([...read('../src/ui/style.css').matchAll(/\.(?:count|hp|float|mark|charge|pill|delta|weak)\.([a-z-]+)/g)].map((m) => m[1]!));
    expect(words).toContain('gain');
    const alone = sheets.flatMap((sheet) => [...read(sheet).matchAll(/(?:^|[},])\s*\.([a-z-]+)(?=\s*[,{:]|\s)/gm)].map((m) => m[1]!));
    expect(alone.length).toBeGreaterThan(100);
    expect(alone.filter((word) => words.has(word))).toEqual([]);
  });
});
