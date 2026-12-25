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

/** A wooden spoon taking the strain: short dry groans, each tighter than the last. */
const creak: Effect = (rig, out, p) => {
  for (let i = 0; i < 6; i++) {
    const at = p.at + i * 0.19 - i * i * 0.006, k = 1 + i * 0.17;
    tone(rig, out, { type: 'sawtooth', at, from: 95 * k, to: 150 * k, peak: 0.16 * p.level, attack: 0.02, decay: 0.09 });
    noise(rig, out, { at, filter: 'bandpass', from: 700 * k, to: 1100 * k, q: 6, peak: 0.12 * p.level, attack: 0.01, decay: 0.08 });
  }
};

/** And letting go. */
const boing: Effect = (rig, out, p) => {
  for (let i = 0; i < 5; i++) tone(rig, out, { type: 'triangle', at: p.at + i * 0.075, from: 160 + i * 55, to: 420 + i * 40, glide: 0.07, peak: 0.34 * p.level * (1 - i * 0.16), attack: 0.004, decay: 0.09 });
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 400, to: 2600, q: 0.8, peak: 0.25 * p.level, attack: 0.02, decay: 0.45 });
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

/** The patosaurio: one huge, slow quack from deep in the chest, with a thump under it. */
const bigquack: Effect = (rig, out, p) => {
  for (const [from, to, gain] of [[520, 330, 1], [1150, 800, 0.3]] as const) {
    const band = rig.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 4;
    band.frequency.setValueAtTime(from, p.at);
    band.frequency.exponentialRampToValueAtTime(to, p.at + 0.45);
    band.connect(out);
    tone(rig, band, { type: 'sawtooth', at: p.at, from: 165, to: 105, peak: 1.5 * gain * p.level, attack: 0.03, decay: 0.5 });
  }
  tone(rig, out, { at: p.at, from: 90, to: 40, peak: 0.35 * p.level, attack: 0.004, decay: 0.3 });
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

/** Something very big waking up: a low brass growl that bends upwards. */
const roar: Effect = (rig, out, p) => {
  for (const [from, to, peak] of [[58, 92, 0.5], [87, 139, 0.28], [117, 180, 0.16]] as const) {
    const low = rig.ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(260, p.at);
    low.frequency.exponentialRampToValueAtTime(1400, p.at + 0.5);
    low.connect(out);
    tone(rig, low, { type: 'sawtooth', at: p.at, from, to, peak: peak * p.level, attack: 0.12, decay: 0.9 });
  }
  noise(rig, out, { at: p.at, filter: 'lowpass', from: 300, to: 900, peak: 0.25 * p.level, attack: 0.3, decay: 0.7 });
};

/** Get out of the way: two sharp rising blips. */
const warn: Effect = (rig, out, p) => {
  for (const at of [p.at, p.at + 0.2]) tone(rig, out, { at, type: 'square', from: 660, to: 990, glide: 0.1, peak: 0.12 * p.level, attack: 0.005, decay: 0.12 });
};

/** A pot lid sent flying: a struck gong, with partials that do not agree with each other. */
const gong: Effect = (rig, out, p) => {
  for (const [f, peak, decay] of [[146, 0.42, 1.5], [233, 0.22, 1.1], [397, 0.14, 0.8], [619, 0.08, 0.5]] as const)
    tone(rig, out, { at: p.at, from: f * 1.03, to: f, glide: 0.08, peak: peak * p.level, attack: 0.004, decay });
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 2600, to: 900, q: 1.2, peak: 0.22 * p.level, attack: 0.002, decay: 0.12 });
};

/** The hose: a short breath of running water. Breaths overlap into one quiet stream. */
const hose: Effect = (rig, out, p) => noise(rig, out, { at: p.at, filter: 'bandpass', from: 1900, to: 1500, q: 0.6, peak: 0.075 * p.level, attack: 0.12, decay: 0.3 });

/** The hair dryer: a low, soft whirr. */
const blow: Effect = (rig, out, p) => {
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 650, to: 750, q: 0.8, peak: 0.08 * p.level, attack: 0.12, decay: 0.3 });
  tone(rig, out, { at: p.at, type: 'triangle', from: 196, to: 208, peak: 0.022 * p.level, attack: 0.1, decay: 0.28 });
};

/** The fireduck throwing: two notes of a little siren and the whistle of the bomb going up. */
const siren: Effect = (rig, out, p) => {
  tone(rig, out, { at: p.at, type: 'square', from: 740, to: 740, peak: 0.07 * p.level, attack: 0.005, decay: 0.09 });
  tone(rig, out, { at: p.at + 0.11, type: 'square', from: 988, to: 988, peak: 0.07 * p.level, attack: 0.005, decay: 0.12 });
  tone(rig, out, { at: p.at + 0.06, from: 330, to: 1250, glide: 0.55, peak: 0.11 * p.level, attack: 0.08, decay: 0.55 });
};

/** The lifeguard's whistle: two short soft pips with a rattle in them. */
const tweet: Effect = (rig, out, p) => {
  for (const [at, long] of [[0, 0.07], [0.11, 0.14]] as const) {
    tone(rig, out, { at: p.at + at, from: 2350, to: 2420, peak: 0.055 * p.level, attack: 0.012, decay: long });
    tone(rig, out, { at: p.at + at, from: 2510, to: 2560, peak: 0.028 * p.level, attack: 0.012, decay: long });
  }
};

/** A water balloon leaving: a rubbery boing. */
const toss: Effect = (rig, out, p) => tone(rig, out, { at: p.at, from: 180 * wobble(p, 0.1), to: 420, glide: 0.09, peak: 0.2 * p.level, attack: 0.008, decay: 0.12 });

/** ...and bursting: a wet slap. */
const soak: Effect = (rig, out, p) => {
  noise(rig, out, { at: p.at, filter: 'lowpass', from: 3200, to: 500, peak: 0.3 * p.level, attack: 0.004, decay: 0.22 });
  tone(rig, out, { at: p.at, from: 160, to: 70, peak: 0.2 * p.level, attack: 0.003, decay: 0.12 });
};

/** Soap on tiles. */
const squeak: Effect = (rig, out, p) => tone(rig, out, { at: p.at, type: 'triangle', from: 900 * wobble(p, 0.12), to: 1500, glide: 0.08, peak: 0.11 * p.level, attack: 0.01, decay: 0.09 });

/** A bubble blown. */
const bloop: Effect = (rig, out, p) => tone(rig, out, { at: p.at, from: 320 * wobble(p, 0.2), to: 880, glide: 0.11, peak: 0.13 * p.level, attack: 0.01, decay: 0.12 });

/** A torpedo duck being wound: three ratchet clicks and it is off. */
const windup: Effect = (rig, out, p) => {
  for (let i = 0; i < 3; i++) tone(rig, out, { at: p.at + i * 0.035, type: 'square', from: 700 + i * 160, to: 600 + i * 160, peak: 0.055 * p.level, attack: 0.002, decay: 0.025 });
};

/** One more duck out of the jacuzzi: a little bell, climbing as they add up. */
const plin: Effect = (rig, out, p) => {
  const f = 784 * Math.pow(2, p.step / 24);
  tone(rig, out, { at: p.at, from: f, peak: 0.13 * p.level, attack: 0.003, decay: 0.16 });
  tone(rig, out, { at: p.at, from: f * 2.76, peak: 0.02 * p.level, attack: 0.002, decay: 0.06 });
};

/** Pelukraken's entrance: the breaker trips, something breathes under the water, and ta-daa. */
const showtime: Effect = (rig, out, p) => {
  crack(rig, out, p);
  for (let i = 0; i < 6; i++) tone(rig, out, { at: p.at + 0.35 + i * 0.14 + (i % 2) * 0.03, from: 180 + i * 40, to: 620 + i * 60, glide: 0.1, peak: 0.12 * p.level, attack: 0.01, decay: 0.1 });
  [67, 72, 76].forEach((n, i) => marimba(rig, out, p.at + 1.3 + i * 0.09, midi(n), 0.2 * p.level));
  for (const n of [79, 84]) tone(rig, out, { type: 'triangle', at: p.at + 1.62, from: midi(n), peak: 0.13 * p.level, attack: 0.02, decay: 0.7 });
};

/** A braid slung down the channel: a swish and a wet slap. */
const whip: Effect = (rig, out, p) => {
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 500, to: 3600, q: 1.6, peak: 0.3 * p.level, attack: 0.07, decay: 0.06 });
  noise(rig, out, { at: p.at + 0.1, filter: 'lowpass', from: 3000, to: 400, peak: 0.55 * p.level, attack: 0.004, decay: 0.26 });
  tone(rig, out, { at: p.at + 0.1, from: 140, to: 55, peak: 0.45 * p.level, attack: 0.004, decay: 0.22 });
};

/** A braid coming undone: springs letting go, one after another, each lower than the last. */
const unravel: Effect = (rig, out, p) => {
  for (let i = 0; i < 6; i++) tone(rig, out, { type: 'triangle', at: p.at + i * 0.07, from: 1100 - i * 130, to: 380 - i * 35, glide: 0.09, peak: 0.22 * p.level * (1 - i * 0.1), attack: 0.004, decay: 0.1 });
};

/** Yarn winding round and round the flock. */
const yarn: Effect = (rig, out, p) => {
  for (let i = 0; i < 7; i++) noise(rig, out, { at: p.at + i * 0.055, filter: 'bandpass', from: 700 + i * 230, to: 1100 + i * 260, q: 5, peak: 0.26 * p.level, attack: 0.012, decay: 0.04 });
};

/** My hair! A short operatic shriek with plenty of vibrato. */
const shriek: Effect = (rig, out, p) => {
  for (let i = 0; i < 7; i++) {
    const f = (i % 2 ? 1180 : 1050) + i * 45;
    tone(rig, out, { type: 'triangle', at: p.at + i * 0.05, from: f, to: f * 1.12, peak: 0.13 * p.level, attack: 0.01, decay: 0.07 });
  }
};

/** Hair on end, like the front row of a concert: two power chords. */
const concert: Effect = (rig, out, p) => {
  for (const [at, root, long] of [[0, 40, 0.18], [0.22, 43, 0.7]] as const) {
    const amp = rig.ctx.createBiquadFilter();
    amp.type = 'lowpass';
    amp.frequency.setValueAtTime(3200, p.at + at);
    amp.frequency.exponentialRampToValueAtTime(700, p.at + at + long);
    amp.connect(out);
    for (const n of [root, root + 7, root + 12, root + 19]) tone(rig, amp, { type: 'sawtooth', at: p.at + at, from: midi(n), to: midi(n) * 1.006, peak: 0.16 * p.level, attack: 0.008, decay: long });
  }
};

/** A great lather: fizzing that swells and dies, full of little pops. */
const lather: Effect = (rig, out, p) => {
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 2500, to: 5200, q: 0.8, peak: 0.28 * p.level, attack: 0.9, decay: 1.2 });
  for (let i = 0; i < 16; i++) tone(rig, out, { at: p.at + 0.2 + i * 0.11 + (i % 3) * 0.02, from: 500 + ((i * 431) % 900), to: 1500, glide: 0.05, peak: 0.08 * p.level, attack: 0.003, decay: 0.05 });
};

/** The pompom, delighted. */
const giggle: Effect = (rig, out, p) => {
  [84, 88, 86, 91, 89, 93].forEach((n, i) => tone(rig, out, { at: p.at + 0.15 + i * 0.085, from: midi(n - 2), to: midi(n), glide: 0.04, peak: 0.14 * p.level, attack: 0.008, decay: 0.07 }));
};

/** Something of his flung: a grunt and the air it takes with it. */
const heave: Effect = (rig, out, p) => {
  tone(rig, out, { at: p.at, type: 'triangle', from: 150 * wobble(p, 0.08), to: 90, peak: 0.26 * p.level, attack: 0.01, decay: 0.14 });
  noise(rig, out, { at: p.at + 0.05, filter: 'bandpass', from: 600, to: 2000, q: 1.2, peak: 0.24 * p.level, attack: 0.08, decay: 0.2 });
};

/** And straight back into his mouth: a knock, then a swallow that goes down. */
const gulp: Effect = (rig, out, p) => {
  noise(rig, out, { at: p.at + 0.3, filter: 'lowpass', from: 2400, to: 500, peak: 0.22 * p.level, attack: 0.002, decay: 0.07 });
  tone(rig, out, { at: p.at + 0.32, from: 520, to: 110, glide: 0.18, peak: 0.34 * p.level, attack: 0.006, decay: 0.2 });
};

/** Fished out of the water and stuck back on. */
const pickup: Effect = (rig, out, p) => {
  tone(rig, out, { at: p.at, from: 260, to: 700, glide: 0.12, peak: 0.2 * p.level, attack: 0.008, decay: 0.14 });
  tone(rig, out, { at: p.at + 0.16, type: 'triangle', from: 880, to: 860, peak: 0.1 * p.level, attack: 0.002, decay: 0.12 });
};

/** Cheeks filling: rubber stretching higher and higher. */
const cheeks: Effect = (rig, out, p) => {
  tone(rig, out, { at: p.at, type: 'triangle', from: 170, to: 520, glide: 0.65, peak: 0.19 * p.level, attack: 0.1, decay: 0.65 });
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 500, to: 1800, q: 4, peak: 0.14 * p.level, attack: 0.45, decay: 0.3 });
};

/** A lot of water on its way. */
const flood: Effect = (rig, out, p) => {
  noise(rig, out, { at: p.at, filter: 'lowpass', from: 700, to: 2600, peak: 0.4 * p.level, attack: 0.25, decay: 1.2 });
  noise(rig, out, { at: p.at, filter: 'bandpass', from: 350, to: 220, q: 1.5, peak: 0.28 * p.level, attack: 0.15, decay: 1 });
};

/** Him coming down the channel: a rumble that grows. */
const rush: Effect = (rig, out, p) => {
  tone(rig, out, { at: p.at, from: 48, to: 82, peak: 0.4 * p.level, attack: 0.15, decay: 0.7 });
  noise(rig, out, { at: p.at, filter: 'lowpass', from: 350, to: 2000, peak: 0.34 * p.level, attack: 0.2, decay: 0.6 });
};

/** Round and round: a whistle that cannot hold its note. */
const dizzy: Effect = (rig, out, p) => {
  for (let i = 0; i < 6; i++) tone(rig, out, { type: 'triangle', at: p.at + i * 0.12, from: i % 2 ? 620 : 880, to: i % 2 ? 860 : 600, glide: 0.11, peak: 0.12 * p.level * (1 - i * 0.1), attack: 0.01, decay: 0.11 });
};

/** A cork leaving its bottle. */
const cork: Effect = (rig, out, p) => {
  tone(rig, out, { at: p.at, from: 190, to: 760, glide: 0.05, peak: 0.55 * p.level, attack: 0.002, decay: 0.09 });
  noise(rig, out, { at: p.at, filter: 'lowpass', from: 3600, to: 600, peak: 0.34 * p.level, attack: 0.002, decay: 0.14 });
};

export const EFFECTS = {
  heave, gulp, pickup, cheeks, flood, rush, dizzy, cork,
  showtime, whip, unravel, yarn, shriek, concert, lather, giggle,
  plin, gong,
  hose, blow, toss, soak, squeak, bloop, windup, siren, tweet,
  quack, bigquack, plop, bomb, pop, merge, pearl, avalanche, crack, tick, munch, tap,
  gateUp: arpeggio([72, 76, 79, 84], 0.055, 0.17),
  gateDown: arpeggio([67, 63, 60, 55], 0.07, 0.19),
  flourish: arpeggio([76, 79, 84, 88], 0.045, 0.1),
  win: arpeggio([67, 72, 76, 79, 76, 79, 84], 0.12, 0.2),
  lose: arpeggio([64, 63, 62, 55], 0.22, 0.18), fall, splash, roar, warn, creak, boing,
} satisfies Record<string, Effect>;
export type EffectName = keyof typeof EFFECTS;
