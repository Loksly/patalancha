/** Generative bathtub band: marimba and ukulele, then bass, then percussion as things heat up. */
import type { Rig } from './engine';
import { midi, noise, PENTATONIC, tone } from './synth';

/** 0 menus, 1 playing, 2 the thick of it. */
export type Intensity = 0 | 1 | 2;

interface World { root: number; bpm: number; chords: readonly (readonly [number, number, number])[] }
/** Chords as semitones over the root, one per bar. */
const WORLDS: readonly World[] = [
  { root: 60, bpm: 100, chords: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]] },
  { root: 65, bpm: 108, chords: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0]] },
  { root: 62, bpm: 112, chords: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -2, 2]] },
  { root: 57, bpm: 120, chords: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]] },
];

/** Eighth notes of the island strum. */
const STRUM = [2, 3, 5, 6];
const BASS: Record<number, number> = { 0: 0, 3: 2, 4: 0, 6: 1 };

export class Music {
  private world = WORLDS[0]!;
  private intensity: Intensity = 0;
  private index = 0;
  private next = 0;
  private seed = 7;
  private melody: (number | null)[] = [];
  private readonly lead: GainNode;
  private readonly uke: BiquadFilterNode;
  private readonly bass: GainNode;
  private readonly drums: GainNode;

  constructor(private readonly rig: Rig, out: AudioNode = rig.music) {
    const layer = (gain: number) => { const g = rig.ctx.createGain(); g.gain.value = gain; g.connect(out); return g; };
    this.lead = layer(1);
    this.bass = layer(0);
    this.drums = layer(0);
    this.uke = rig.ctx.createBiquadFilter();
    this.uke.type = 'lowpass';
    this.uke.frequency.value = 2200;
    this.uke.connect(layer(1));
  }

  /** `world` counts from 1. Layers fade, they never cut. */
  set(world: number, intensity: Intensity): void {
    const next = WORLDS[(world - 1) % WORLDS.length]!;
    if (next !== this.world) { this.world = next; this.melody = []; }
    if (intensity === this.intensity) return;
    this.intensity = intensity;
    const now = this.rig.ctx.currentTime;
    this.bass.gain.setTargetAtTime(intensity ? 1 : 0, now, 0.4);
    this.drums.gain.setTargetAtTime([0, 0.55, 1][intensity]!, now, 0.4);
  }

  private random(): number {
    this.seed = (this.seed * 48271) % 2147483647;
    return this.seed / 2147483647;
  }

  /** A two bar phrase over the pentatonic scale, mostly steps, with rests. */
  private phrase(): void {
    let at = 2 + Math.floor(this.random() * 4);
    this.melody = Array.from({ length: 16 }, (_, i) => {
      if (this.random() < (i % 4 === 0 ? 0.15 : 0.55)) return null;
      at = Math.max(0, Math.min(PENTATONIC.length - 2, at + Math.floor(this.random() * 5) - 2));
      return PENTATONIC[at]!;
    });
  }

  /** Queue every note up to `until`, on the context's clock. */
  schedule(until: number): void {
    // Coming back from a long silence: do not replay what was missed.
    if (this.next < this.rig.ctx.currentTime - 0.1) this.next = this.rig.ctx.currentTime + 0.05;
    while (this.next < until) {
      this.eighth(this.index++, this.next);
      this.next += 30 / this.world.bpm;
    }
  }

  private eighth(index: number, at: number): void {
    const { rig, world } = this, step = index % 8, bar = Math.floor(index / 8);
    const chord = world.chords[bar % world.chords.length]!;
    if (index % 64 === 0 || !this.melody.length) this.phrase();
    const note = this.melody[index % 16];
    if (note !== null && note !== undefined) {
      const f = midi(world.root + 12 + note);
      tone(rig, this.lead, { at, from: f, peak: 0.13, attack: 0.006, decay: 0.42 });
      tone(rig, this.lead, { at, from: f * 3.9, peak: 0.012, attack: 0.003, decay: 0.05 });
    }
    if (STRUM.includes(step)) {
      chord.forEach((n, i) => tone(rig, this.uke, { type: 'triangle', at: at + i * 0.014, from: midi(world.root + n), peak: 0.05, attack: 0.008, decay: 0.24 }));
    }
    const low = BASS[step];
    if (low !== undefined) {
      // Root, or the fifth or third of the chord, two octaves down.
      const f = midi(world.root - 24 + chord[low === 2 ? 2 : low]!);
      tone(rig, this.bass, { type: 'triangle', at, from: f, peak: 0.26, attack: 0.012, decay: 0.3 });
    }
    if (step === 0 || step === 4) tone(rig, this.drums, { at, from: 120, to: 48, peak: 0.34, attack: 0.003, decay: 0.16 });
    if (step === 2 || step === 6) tone(rig, this.drums, { at, from: 820, to: 700, peak: 0.07, attack: 0.002, decay: 0.05 });
    noise(rig, this.drums, { at, filter: 'bandpass', from: 5200, q: 1.4, peak: step % 2 ? 0.045 : 0.025, attack: 0.008, decay: 0.045 });
  }
}
