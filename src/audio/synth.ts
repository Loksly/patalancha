/** Two bricks every sound is built from: a pitched note and a burst of filtered noise. */
import type { Rig } from './engine';

export interface Shape { at: number; peak: number; attack: number; decay: number }
export interface Tone extends Shape { type?: OscillatorType; from: number; to?: number; glide?: number }
export interface Noise extends Shape { filter: BiquadFilterType; from: number; to?: number; q?: number }

function envelope(rig: Rig, out: AudioNode, s: Shape): GainNode {
  const g = rig.ctx.createGain();
  g.gain.setValueAtTime(0, s.at);
  g.gain.linearRampToValueAtTime(s.peak, s.at + s.attack);
  g.gain.exponentialRampToValueAtTime(s.peak * 0.001, s.at + s.attack + s.decay);
  g.connect(out);
  return g;
}

export function tone(rig: Rig, out: AudioNode, t: Tone): void {
  const o = rig.ctx.createOscillator(), end = t.at + t.attack + t.decay;
  o.type = t.type ?? 'sine';
  o.frequency.setValueAtTime(t.from, t.at);
  if (t.to) o.frequency.exponentialRampToValueAtTime(t.to, t.at + (t.glide ?? t.attack + t.decay));
  o.connect(envelope(rig, out, t));
  o.start(t.at);
  o.stop(end + 0.02);
}

export function noise(rig: Rig, out: AudioNode, n: Noise): void {
  const src = rig.ctx.createBufferSource(), filter = rig.ctx.createBiquadFilter(), length = n.attack + n.decay;
  src.buffer = rig.noise;
  src.loop = true;
  filter.type = n.filter;
  filter.Q.value = n.q ?? 0.7;
  filter.frequency.setValueAtTime(n.from, n.at);
  if (n.to) filter.frequency.exponentialRampToValueAtTime(n.to, n.at + length);
  src.connect(filter).connect(envelope(rig, out, n));
  // Start somewhere else each time, or repeated bursts sound like a machine.
  src.start(n.at, (n.at * 7.31) % 0.9);
  src.stop(n.at + length + 0.02);
}

export const midi = (note: number): number => 440 * 2 ** ((note - 69) / 12);
export const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21] as const;
