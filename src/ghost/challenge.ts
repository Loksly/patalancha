/**
 * A run inside a link: everything rides after the `#`, which a browser sends to nobody. What arrives is
 * a stranger's text, so it is capped before it is decoded, read byte by byte and checked by the same
 * gate as a stored recording. Pure.
 *
 * Bytes, in order: version; target (0 and a level, or 1, a rank and the seed of a course); difficulty;
 * tactics; print of the level; ducks; score; forks; nickname; how far position and count were thinned;
 * samples.
 */
import { MAX_DUCKS } from '../sim/constants';
import { courseOf, isApproved } from '../levels/courses';
import type { Level } from '../sim/types';
import { cleanRecording, decode, DIFFICULTIES, encode, MAX_SAMPLES, type Recording, type Sample } from './recording';

export const VERSION = 1;
/** The whole link, address included: what chats and browsers carry without cutting. */
export const MAX_LINK = 2000;
export const NICK_LENGTH = 16;
const MARK = '#r=';
const NICK_BYTES = NICK_LENGTH * 4;

export type Target = { kind: 'level'; id: number } | { kind: 'course'; rank: number; seed: number };
export interface Challenge { target: Target; run: Recording; nick: string }

export const targetOf = (level: Level): Target => (level.course ? { kind: 'course', ...level.course } : { kind: 'level', id: level.id });
/** Undefined for what this version does not have: a later one made the link. */
export const levelOf = (target: Target, levels: readonly Level[]): Level | undefined =>
  target.kind === 'level' ? levels.find((l) => l.id === target.id)
    : isApproved(target.rank, target.seed) ? courseOf(target.rank, target.seed) : undefined;

/** No control, format or direction characters, no pile of accents, sixteen letters at most. */
export function cleanNick(v: unknown): string {
  if (typeof v !== 'string') return '';
  const plain = v.slice(0, 200).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').trim();
  return [...plain].slice(0, NICK_LENGTH).join('').trim();
}

/** How thinly position, and only if that is not enough the count, are sent: every how many samples. */
const THINNING = [[1, 1], [2, 1], [4, 1], [8, 1], [16, 1], [16, 2], [16, 4]] as const;
const COLUMN = 0.05, MIDDLE = 100;

/** The samples whose position travels: one in `stride`, and always the last. */
const knots = (count: number, stride: number): number[] => {
  const at: number[] = [];
  for (let i = 0; i < count - 1; i += stride) at.push(i);
  at.push(count - 1);
  return at;
};

function pack({ target, run, nick }: Challenge, xStride: number, nStride: number): string {
  const out: number[] = [];
  const put = (value: number, bytes: number) => { for (let i = bytes - 1; i >= 0; i--) out.push(Math.floor(value / 256 ** i) % 256); };
  put(VERSION, 1);
  if (target.kind === 'level') { put(0, 1); put(target.id, 1); }
  else { put(1, 1); put(target.rank, 1); put(target.seed, 4); }
  put(DIFFICULTIES.indexOf(run.d), 1);
  // Room for eight more than there are.
  put(run.t ?? 0, 2);
  put(parseInt(run.h, 16), 4);
  put(run.n, 2);
  put(run.s, 4);
  put(run.c.length, 1);
  for (const path of run.c) put(Number(path), 1);
  const name = new TextEncoder().encode(cleanNick(nick));
  put(name.length, 1);
  out.push(...name);
  const samples = decode(run.k);
  put(xStride, 1);
  put(nStride, 1);
  put(samples.length, 2);
  // Ducks change little from one sample to the next: the difference, with the formation, fits a byte.
  let had = 0;
  for (let i = 0; i < samples.length; i += nStride) {
    const { n, formation } = samples[i]!, step = n - had;
    let v = (step < 0 ? -2 * step - 1 : 2 * step) * 3 + formation;
    had = n;
    for (; v > 127; v >>= 7) out.push((v & 127) | 128);
    out.push(v);
  }
  for (const i of knots(samples.length, xStride)) put(Math.round(samples[i]!.x / COLUMN) + MIDDLE, 1);
  return btoa(String.fromCharCode(...out)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The link to send. A long run loses detail of where it swam, never the limit. Null if nothing fits. */
export function challengeLink(base: string, challenge: Challenge): string | null {
  for (const [x, n] of THINNING) {
    const link = `${base}${MARK}${pack(challenge, x, n)}`;
    if (link.length <= MAX_LINK) return link;
  }
  return null;
}

/** `null`: not a challenge at all. `newer`: made by a later version of the game. */
export function readChallenge(hash: string): Challenge | 'broken' | 'newer' | null {
  if (!hash.startsWith(MARK)) return null;
  if (hash.length > MAX_LINK) return 'broken';
  const text = hash.slice(MARK.length);
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return 'broken';
  try {
    return unpack(atob(text.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return 'broken';
  }
}

function unpack(bytes: string): Challenge | 'broken' | 'newer' {
  let at = 0;
  const fail = (): never => { throw new Error('broken link'); };
  const byte = () => (at < bytes.length ? bytes.charCodeAt(at++) : fail());
  const get = (size: number) => { let v = 0; for (let i = 0; i < size; i++) v = v * 256 + byte(); return v; };
  const upTo = (size: number, max: number) => { const v = get(size); return v <= max ? v : fail(); };

  const version = byte();
  if (version > VERSION) return 'newer';
  if (version !== VERSION) return 'broken';
  const kind = upTo(1, 1);
  const target: Target = kind === 0 ? { kind: 'level', id: byte() } : { kind: 'course', rank: byte(), seed: get(4) };
  const d = DIFFICULTIES[byte()] ?? fail();
  const t = get(2);
  const h = get(4).toString(16).padStart(8, '0');
  const n = upTo(2, MAX_DUCKS), s = get(4);
  const c = Array.from({ length: upTo(1, 8) }, () => upTo(1, 2)).join('');
  const name = Uint8Array.from({ length: upTo(1, NICK_BYTES) }, byte);
  const nick = cleanNick(new TextDecoder('utf-8', { fatal: true }).decode(name));

  const xStride = byte(), nStride = byte();
  if (!THINNING.some(([x, y]) => x === xStride && y === nStride)) return 'broken';
  const count = upTo(2, MAX_SAMPLES);
  if (!count) return 'broken';
  const counts: Sample[] = [];
  let had = 0;
  for (let i = 0; i < count; i += nStride) {
    let v = 0, shift = 0, b: number;
    do {
      if (shift > 14) fail();
      b = byte();
      v |= (b & 127) << shift;
      shift += 7;
    } while (b & 128);
    const formation = (v % 3) as Sample['formation'], zig = Math.floor(v / 3);
    had += zig % 2 ? -(zig + 1) / 2 : zig / 2;
    if (had < 0 || had > MAX_DUCKS) fail();
    counts.push({ x: 0, n: had, formation });
  }
  const where = knots(count, xStride), xs = where.map(() => (upTo(1, 2 * MIDDLE) - MIDDLE) * COLUMN);
  if (at !== bytes.length) return 'broken';
  let next = 0;
  const samples: Sample[] = Array.from({ length: count }, (_, i) => {
    while (where[next]! < i) next++;
    const to = where[next]!, from = where[Math.max(0, next - 1)]!;
    const x = to === i ? xs[next]! : xs[next - 1]! + (xs[next]! - xs[next - 1]!) * ((i - from) / (to - from));
    return { ...counts[Math.floor(i / nStride)]!, x };
  });
  const run = cleanRecording({ h, d, t, n, s, c, k: encode(samples) });
  return run ? { target, run, nick } : 'broken';
}
