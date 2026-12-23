/** Every effect, synthesised. `step` picks a pitch and `level` how loud, 0 to about 1.3. */
import type { Rig } from './engine';
import { midi, noise, PENTATONIC, tone } from './synth';

export interface Play { at: number; level: number; step: number }
type Effect = (rig: Rig, out: AudioNode, p: Play) => void;

const scale = (step: number): number => PENTATONIC[Math.max(0, Math.min(PENTATONIC.length - 1, step))]!;
/** Repeats are never quite alike; `step` seeds the variation so renders repeat. */
const wobble = (p: Play, spread: number): number => 1 + spread * (((Math.abs(Math.sin(p.at * 91.7 + p.step)) * 43758) % 1) * 2 - 1);

/** A sawtooth through two falling formants. */
const quack: Effect = (rig, out, p) => {
  const k = wobble(p, 0.15);
  for (const [from, to, gain] of [[1050, 760, 1], [2200, 1650, 0.35]] as const) {
    const band = rig.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 5;
    band.frequency.setValueAtTime(from * k, p.at);
    band.frequency.exponentialRampToValueAtTime(to * k, p.at + 0.16);
    band.connect(out);
    tone(rig, band, { type: 'sawtooth', at: p.at, from: 390 * k, to: 290 * k, peak: 1.5 * gain * p.level, attack: 0.015, decay: 0.17 });
  }
};

/** Going over the edge: a choir of quacks sliding down, each a little later and lower than the last. */
const fall: Effect = (rig, out, p) => {
  for (let i = 0; i < 7; i++) {
    const at = p.at + i * 0.17 + (i % 3) * 0.03, k = 1.35 * Math.pow(0.86, i);
    const band = rig.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 4;
    band.frequency.setValueAtTime(1100 * k, at);
    band.frequency.exponentialRampToValueAtTime(500 * k, at + 0.28);
    band.connect(out);
    tone(rig, band, { type: 'sawtooth', at, from: 420 * k, to: 200 * k, peak: 1.3 * p.level * (1 - i * 0.07), attack: 0.02, decay: 0.28 });
  }
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 500, to: 1600, q: 0.7, peak: 0.2 * p.level, attack: 0.7, decay: 0.9 });
};

/** A whole flock landing at once. */
const splash: Effect = (rig, out, p) => {
  tone(rig, out, { at: p.at, from: 110, to: 38, peak: 0.6 * p.level, attack: 0.004, decay: 0.4 });
  noise(rig, out, { at: p.at, filter: 'lowpass', from: 4200, to: 300, peak: 0.65 * p.level, attack: 0.008, decay: 0.75 });
  for (let i = 0; i < 9; i++) tone(rig, out, { at: p.at + 0.18 + i * 0.07, from: 500 + ((i * 397) % 600), to: 1300, glide: 0.05, peak: 0.08 * p.level, attack: 0.003, decay: 0.06 });
};

/** Grime popping: a wet bubble, climbing the pentatonic scale with the combo. */
const plop: Effect = (rig, out, p) => {
  const f = midi(60 + scale(p.step));
  tone(rig, out, { at: p.at, from: f * 0.7, to: f * 1.7, glide: 0.07, peak: 0.36 * p.level, attack: 0.004, decay: 0.1 });
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 1400, to: 700, q: 1.5, peak: 0.07 * p.level, attack: 0.002, decay: 0.04 });
};

const marimba = (rig: Rig, out: AudioNode, at: number, f: number, peak: number): void => {
  tone(rig, out, { at, from: f, peak, attack: 0.005, decay: 0.3 });
  tone(rig, out, { at, from: f * 3.9, peak: peak * 0.12, attack: 0.003, decay: 0.06 });
};

const arpeggio = (notes: readonly number[], gap: number, peak: number): Effect => (rig, out, p) => {
  notes.forEach((n, i) => marimba(rig, out, p.at + i * gap, midi(n), peak * p.level));
};

const bomb: Effect = (rig, out, p) => {
  tone(rig, out, { at: p.at, from: 130, to: 42, peak: 0.75 * p.level, attack: 0.004, decay: 0.34 });
  noise(rig, out, { at: p.at, filter: 'lowpass', from: 1700, to: 180, peak: 0.5 * p.level, attack: 0.005, decay: 0.4 });
  // The fizz of the powder: tiny bubbles, quieter and lower as they go.
  for (let i = 0; i < 10; i++) {
    const at = p.at + 0.08 + i * 0.05 + (i % 3) * 0.012;
    noise(rig, out, { at, filter: 'bandpass', from: 4200 - i * 190 + (i % 2) * 700, q: 3, peak: 0.09 * p.level * (1 - i / 12), attack: 0.004, decay: 0.035 });
  }
};

/** A kamikaze duck: a bomb the size of a duck. */
const pop: Effect = (rig, out, p) => {
  tone(rig, out, { at: p.at, from: 220, to: 70, peak: 0.3 * p.level, attack: 0.003, decay: 0.12 });
  noise(rig, out, { at: p.at, filter: 'lowpass', from: 2200, to: 500, peak: 0.18 * p.level, attack: 0.003, decay: 0.1 });
};

const merge: Effect = (rig, out, p) => {
  tone(rig, out, { at: p.at, from: midi(60), to: midi(72), glide: 0.14, peak: 0.2 * p.level, attack: 0.02, decay: 0.24 });
  tone(rig, out, { at: p.at + 0.05, from: midi(67), to: midi(79), glide: 0.14, peak: 0.13 * p.level, attack: 0.02, decay: 0.24 });
};

const pearl: Effect = (rig, out, p) => {
  const f = midi(79 + scale(p.step));
  tone(rig, out, { at: p.at, from: f, peak: 0.2 * p.level, attack: 0.003, decay: 0.2 });
  tone(rig, out, { at: p.at, from: f * 2.01, peak: 0.025 * p.level, attack: 0.003, decay: 0.09 });
};

const avalanche: Effect = (rig, out, p) => {
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 220, to: 1500, q: 0.8, peak: 0.7 * p.level, attack: 0.5, decay: 0.7 });
  noise(rig, out, { at: p.at + 0.6, filter: 'lowpass', from: 2400, to: 250, peak: 0.45 * p.level, attack: 0.25, decay: 0.9 });
  tone(rig, out, { at: p.at, from: 55, to: 90, peak: 0.5 * p.level, attack: 0.35, decay: 1 });
};

const crack: Effect = (rig, out, p) => {
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 900, to: 350, q: 1.2, peak: 0.45 * p.level, attack: 0.002, decay: 0.12 });
  tone(rig, out, { at: p.at, type: 'triangle', from: 180, to: 90, peak: 0.3 * p.level, attack: 0.002, decay: 0.1 });
};

/** An umbrella taking the hit. */
const tick: Effect = (rig, out, p) => tone(rig, out, { at: p.at, type: 'triangle', from: 620, to: 500, peak: 0.1 * p.level, attack: 0.002, decay: 0.06 });

/** A brute chewing. */
const munch: Effect = (rig, out, p) => noise(rig, out, { at: p.at, filter: 'lowpass', from: 520, to: 160, q: 3, peak: 0.3 * p.level, attack: 0.02, decay: 0.12 });

const tap: Effect = (rig, out, p) => tone(rig, out, { at: p.at, from: 520, to: 700, peak: 0.09 * p.level, attack: 0.003, decay: 0.07 });

export const EFFECTS = {
  quack, plop, bomb, pop, merge, pearl, avalanche, crack, tick, munch, tap,
  gateUp: arpeggio([72, 76, 79, 84], 0.055, 0.17),
  gateDown: arpeggio([67, 63, 60, 55], 0.07, 0.19),
  flourish: arpeggio([76, 79, 84, 88], 0.045, 0.1),
  win: arpeggio([67, 72, 76, 79, 76, 79, 84], 0.12, 0.2),
  lose: arpeggio([64, 63, 62, 55], 0.22, 0.18), fall, splash,
} satisfies Record<string, Effect>;
export type EffectName = keyof typeof EFFECTS;
