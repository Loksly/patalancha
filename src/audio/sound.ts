/** What the game talks to. Silent until the first touch, silent while hidden. */
import type { GameEvent } from '../sim/events';
import { Director, type Cue } from './director';
import { createRig, loudness, type Rig } from './engine';
import { Music, type Intensity } from './music';
import { EFFECTS, type EffectName } from './sfx';

const AHEAD = 0.25, BEAT_MS = 60;
/** Music sits under the effects. */
const MUSIC_TRIM = 1.4;

export class Sound {
  private rig?: Rig;
  private music?: Music;
  private timer = 0;
  private readonly director = new Director();
  private readonly cues: Cue[] = [];
  private levels = { music: 0.6, sound: 0.8, vibration: true };
  private world = 1;
  private intensity: Intensity = 0;
  private paused = false;
  private buzzAt = 0;
  private gust?: { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode };

  /** `context` is replaceable for tests. */
  constructor(private readonly context: () => AudioContext = () => new AudioContext()) {}

  /** Browsers only allow audio after a gesture: call this from the first ones. */
  unlock(): void {
    if (!this.rig) {
      try {
        this.rig = createRig(this.context());
      } catch { return; }
      this.music = new Music(this.rig);
      this.music.set(this.world, this.intensity);
      this.mix();
      this.timer = self.setInterval(() => this.beat(), BEAT_MS);
    }
    const ctx = this.rig.ctx as AudioContext;
    if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
  }

  hidden(hidden: boolean): void {
    const ctx = this.rig?.ctx as AudioContext | undefined;
    if (ctx) void (hidden ? ctx.suspend() : ctx.resume());
  }

  close(): void {
    clearInterval(this.timer);
    void (this.rig?.ctx as AudioContext | undefined)?.close();
    this.rig = this.music = this.gust = undefined;
  }

  settings(levels: { music: number; sound: number; vibration: boolean }): void {
    this.levels = { music: levels.music, sound: levels.sound, vibration: levels.vibration };
    this.mix();
  }

  private mix(): void {
    if (!this.rig) return;
    const now = this.rig.ctx.currentTime;
    this.rig.music.gain.setTargetAtTime(loudness(this.levels.music) * MUSIC_TRIM * (this.paused ? 0.35 : 1), now, 0.05);
    this.rig.sfx.gain.setTargetAtTime(this.paused ? 0 : loudness(this.levels.sound), now, 0.02);
  }

  scene(world: number, intensity: Intensity, paused: boolean): void {
    if (paused !== this.paused) { this.paused = paused; this.mix(); }
    if (world === this.world && intensity === this.intensity) return;
    this.world = world;
    this.intensity = intensity;
    this.music?.set(world, intensity);
  }

  private get audible(): boolean { return !!this.rig && (this.rig.ctx as AudioContext).state === 'running' && this.levels.sound > 0; }

  /** The events of one simulation step. */
  hear(events: readonly GameEvent[], length: number, combo: number): void {
    if (!this.audible) return;
    this.director.direct(this.cues, events, length, combo, this.rig!.ctx.currentTime);
    this.flush();
  }

  play(name: EffectName, step = 0, level = 1): void {
    if (!this.audible) return;
    this.director.cue(this.cues, name, this.rig!.ctx.currentTime, step, level);
    this.flush();
  }

  private flush(): void {
    const rig = this.rig!, at = rig.ctx.currentTime + 0.01;
    for (const c of this.cues) EFFECTS[c.name](rig, rig.sfx, { at, level: c.level, step: c.step });
    this.cues.length = 0;
  }

  private beat(): void {
    const ctx = this.rig?.ctx as AudioContext | undefined;
    if (ctx?.state === 'running' && this.levels.music > 0) this.music!.schedule(ctx.currentTime + AHEAD);
  }

  /** Air rushing past, 0 to 1: the one sound that lasts. Silence lets go of it. */
  wind(level: number): void {
    const rig = this.rig;
    if (!rig || (!level && !this.gust)) return;
    const ctx = rig.ctx, now = ctx.currentTime;
    if (!this.gust) {
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      source.buffer = rig.noise;
      source.loop = true;
      filter.type = 'bandpass';
      filter.Q.value = 0.8;
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(rig.sfx);
      source.start();
      this.gust = { source, filter, gain };
    }
    const { source, filter, gain } = this.gust;
    gain.gain.setTargetAtTime(0.32 * level, now, 0.2);
    filter.frequency.setTargetAtTime(250 + 1500 * level * level, now, 0.3);
    if (!level) {
      source.stop(now + 1);
      this.gust = undefined;
    }
  }

  /** A short buzz where the device can, never more than a few a second. */
  buzz(pattern: number | number[]): void {
    if (!this.levels.vibration || !('vibrate' in navigator) || performance.now() < this.buzzAt) return;
    this.buzzAt = performance.now() + 180;
    try { navigator.vibrate(pattern); } catch { /* blocked before the first touch */ }
  }
}
