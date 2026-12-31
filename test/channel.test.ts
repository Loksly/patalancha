import { describe, expect, it } from 'vitest';
import { perStretch } from '../src/render/channel';

describe('the channel, all its stretches drawn at once', () => {
  // A shader that does not build says nothing outside development: what it draws is just missing.
  it.each(['a', 'v'])('knows every stand-in before it is used, from "%s"', (from) => {
    const glsl = perStretch(from);
    for (const name of ['uStart', 'uEnd', 'uBase', 'uSibling', 'uBend']) {
      const first = glsl.search(new RegExp(`\\b${name}\\b`)), defined = glsl.indexOf(`#define ${name} `);
      expect(defined, name).toBeGreaterThan(-1);
      expect(first, name).toBe(defined + '#define '.length);
    }
  });
});
