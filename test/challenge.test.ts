import { describe, expect, it } from 'vitest';
import { challengeLink, cleanNick, levelOf, MAX_LINK, readChallenge, targetOf, VERSION, type Challenge } from '../src/ghost/challenge';
import { decode, encode, levelPrint, MAX_SAMPLES, Recorder, type Recording, type Sample } from '../src/ghost/recording';
import { LEVELS } from '../src/levels';
import { courseFor } from '../src/levels/courses';
import { book } from '../src/progress';
import { createBot, createGame, finalScore, step } from '../src/sim';
import { Rng } from '../src/sim/rng';
import { tacticBits, tacticsOf } from '../src/sim/tactics';
import { newProfile } from '../src/store';

const BASE = 'https://loksly.github.io/patalancha/';
const hashOf = (link: string) => link.slice(link.indexOf('#'));

function swim(id: number): Recording {
  const level = LEVELS.find((l) => l.id === id)!, game = createGame(level), recorder = new Recorder(), bot = createBot('expert');
  while (game.phase === 'play' && game.ticks < 60 * 200) { step(game, bot(game)); recorder.watch(game); }
  return recorder.finish(level, 'normal', game, finalScore(game));
}

/** The longest thing the format can be asked to carry, with counts that never settle. */
const longest = (jump: number): Recording => ({
  h: 'ffffffff', d: 'storm', t: 0b11000000, n: 9999, s: 1e9, c: '22222222',
  k: encode(Array.from({ length: MAX_SAMPLES }, (_, i): Sample => ({ x: Math.sin(i) * 3, n: (i % 2) * jump, formation: (i % 3) as Sample['formation'] }))),
});

const link = (run: Recording, nick = '', target: Challenge['target'] = { kind: 'level', id: 2 }) => challengeLink(BASE, { target, run, nick })!;

const bytesOf = (l: string) => [...atob(hashOf(l).slice(3).replace(/-/g, '+').replace(/_/g, '/'))].map((c) => c.charCodeAt(0));
const hashFrom = (bytes: number[]) => `#r=${btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;

describe('challenge link', () => {
  const run = swim(2), good = link(run, 'Plumas');

  it('carries a whole run there and back', () => {
    expect(good.length).toBeLessThan(MAX_LINK);
    expect(readChallenge(hashOf(good))).toEqual({ target: { kind: 'level', id: 2 }, run, nick: 'Plumas' });
    expect((readChallenge(hashOf(good)) as Challenge).run.h).toBe(levelPrint(LEVELS[1]!));
  });

  it('carries the tactics it was played with', () => {
    const t = tacticBits(['magnet', 'early']), got = readChallenge(hashOf(link({ ...run, t }))) as Challenge;
    expect(tacticsOf(got.run.t!)).toEqual(['early', 'magnet']);
    expect((readChallenge(hashOf(good)) as Challenge).run.t).toBeUndefined();
  });

  it('leads back to the very same level or course, or to nothing if it is unknown', () => {
    for (const level of [LEVELS[3]!, courseFor(0, 0), courseFor(7, 20)]) {
      const got = readChallenge(hashOf(link({ ...run, h: levelPrint(level) }, '', targetOf(level)))) as Challenge, there = levelOf(got.target, LEVELS)!;
      expect(there).toEqual(level);
      expect(levelPrint(there)).toBe(got.run.h);
    }
    expect(levelOf({ kind: 'level', id: 99 }, LEVELS)).toBeUndefined();
    expect(levelOf({ kind: 'course', rank: 3, seed: 1 }, LEVELS)).toBeUndefined();
    expect(levelOf({ kind: 'course', rank: 200, seed: 21 }, LEVELS)).toBeUndefined();
  });

  it('has room for any seed', () => {
    const target = { kind: 'course', rank: 7, seed: 4_000_000_000 } as const;
    expect((readChallenge(hashOf(link(run, '', target))) as Challenge).target).toEqual(target);
  });

  it('fits the longest run by thinning where it swam, not by growing', () => {
    for (const jump of [1, 9999]) {
      const worst = longest(jump), l = link(worst, '𝔸'.repeat(16));
      expect(l.length).toBeLessThanOrEqual(MAX_LINK);
      const got = readChallenge(hashOf(l)) as Challenge;
      expect(got.run).toMatchObject({ n: 9999, s: 1e9, c: '22222222', d: 'storm' });
      expect(decode(got.run.k)).toHaveLength(MAX_SAMPLES);
    }
    // With ordinary counts, every one of them arrives.
    const got = readChallenge(hashOf(link(longest(1)))) as Challenge;
    expect(decode(got.run.k).map((s) => [s.n, s.formation])).toEqual(decode(longest(1).k).map((s) => [s.n, s.formation]));
  });

  it('is nothing when the address holds something else', () => {
    for (const hash of ['', '#', '#top', '#reto', '#R=abc']) expect(readChallenge(hash)).toBeNull();
  });

  it('refuses a link cut anywhere', () => {
    const hash = hashOf(good);
    for (let end = 3; end < hash.length - 1; end++) expect(readChallenge(hash.slice(0, end))).toBe('broken');
  });

  it('refuses the huge, the foreign and the padded', () => {
    expect(readChallenge(`#r=${'A'.repeat(5_000_000)}`)).toBe('broken');
    expect(readChallenge(`#r=${'A'.repeat(MAX_LINK)}`)).toBe('broken');
    expect(readChallenge(`${hashOf(good)}AAAA`)).toBe('broken');
    expect(readChallenge(`${hashOf(good)}%20`)).toBe('broken');
    expect(readChallenge('#r=<script>')).toBe('broken');
  });

  it('refuses absurd numbers', () => {
    const bytes = bytesOf(link(run));
    const withByte = (at: number, v: number) => hashFrom(bytes.map((b, i) => (i === at ? v : b)));
    // version, kind, id, difficulty, tactics (2), print (4), ducks (2), score (4), forks, …
    expect(readChallenge(withByte(0, 0))).toBe('broken');
    expect(readChallenge(withByte(1, 9))).toBe('broken');
    expect(readChallenge(withByte(3, 200))).toBe('broken');
    expect(readChallenge(withByte(10, 255))).toBe('broken');
    expect(readChallenge(withByte(12, 255))).toBe('broken');
    expect(readChallenge(withByte(16, 200))).toBe('broken');
    // A tactic nobody has, and three at once.
    expect(readChallenge(withByte(4, 1))).toBe('broken');
    expect(readChallenge(withByte(5, 0b111))).toBe('broken');
    // A count that goes below nothing, and one that never ends.
    const head = bytes.slice(0, 16).concat(run.c.length ? [run.c.length, ...[...run.c].map(Number)] : [0], 0, 1, 1, 0, 1);
    expect(readChallenge(hashFrom([...head, 3, 100]))).toBe('broken');
    expect(readChallenge(hashFrom([...head, 255, 255, 255, 255, 100]))).toBe('broken');
  });

  it('says so when it comes from a later version', () => {
    const bytes = bytesOf(good);
    bytes[0] = VERSION + 1;
    expect(readChallenge(hashFrom(bytes))).toBe('newer');
  });

  it('takes a nickname as plain short text, whatever it is', () => {
    expect(cleanNick('<img src=x onerror=alert(1)>')).toBe('<img src=x onerr');
    expect(cleanNick('a\u202Eb\u2066c\u200Fd\u0000e\nf\u2028g')).toBe('abcdefg');
    expect(cleanNick(`z${'\u0301'.repeat(40)}`)).toBe('z\u0301\u0301');
    expect(cleanNick('   ')).toBe('');
    expect(cleanNick(12)).toBe('');
    expect([...cleanNick('🦆'.repeat(30))]).toHaveLength(16);
    // What the sender did not clean, the reader does.
    const bytes = bytesOf(link(run, 'abc'));
    const at = bytes.join(',').indexOf('3,97,98,99');
    const before = bytes.join(',').slice(0, at).split(',').filter(Boolean).length;
    const evil = [...new TextEncoder().encode('\u202Eevil')];
    bytes.splice(before, 4, evil.length, ...evil);
    expect((readChallenge(hashFrom(bytes)) as Challenge).nick).toBe('evil');
  });

  it('never throws, whatever arrives', () => {
    const rng = new Rng(2026), hash = hashOf(good), letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    for (let round = 0; round < 3000; round++) {
      let text: string;
      if (round % 3 === 0) text = `#r=${Array.from({ length: rng.int(300) }, () => letters[rng.int(64)]).join('')}`;
      else if (round % 3 === 1) text = hashFrom([VERSION, ...Array.from({ length: rng.int(300) }, () => rng.int(256))]);
      else {
        const chars = [...hash];
        for (let i = 0; i <= rng.int(4); i++) chars[3 + rng.int(chars.length - 3)] = letters[rng.int(64)]!;
        text = chars.join('');
      }
      const got = readChallenge(text);
      if (got && typeof got === 'object') expect(decode(got.run.k).length).toBeGreaterThan(0);
    }
  });
});

describe('a challenge and the journey', () => {
  it('pays a level not yet open as a run, without opening or marking it', () => {
    const p = newProfile('a');
    book(p, { level: 6, won: true, stars: 3, score: 500, pearls: 2, closed: true, difficulty: 'storm', paths: 1, choices: [0] }, LEVELS);
    expect(p).toMatchObject({ unlocked: 1, stars: {}, best: {}, paths: {}, brave: {}, storm: {}, pearls: 2 });
    expect(p.feathers).toBeGreaterThan(0);
    expect(p.feathers).toBeLessThan(150);
  });

  it('counts the difficulty it was played on, not the profile\'s', () => {
    const p = newProfile('a');
    book(p, { level: 1, won: true, stars: 1, score: 1, pearls: 0, difficulty: 'storm' }, LEVELS);
    expect(p.storm).toEqual({ '1': 1 });
  });
});
