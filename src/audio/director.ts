/** Turns what happened in a step into the few sounds worth hearing. Hordes die by the hundred: they are heard as one. */
import { Ev, type GameEvent } from '../sim/events';
import type { EffectName } from './sfx';

export interface Limit { voices: number; gap: number; length: number }
export const LIMITS: Record<EffectName, Limit> = {
  quack: { voices: 6, gap: 0.09, length: 0.2 }, bigquack: { voices: 1, gap: 0.6, length: 0.55 }, plop: { voices: 5, gap: 0.06, length: 0.11 },
  bomb: { voices: 3, gap: 0.13, length: 0.6 }, pop: { voices: 3, gap: 0.08, length: 0.15 },
  merge: { voices: 2, gap: 0.2, length: 0.3 }, pearl: { voices: 4, gap: 0.07, length: 0.2 },
  avalanche: { voices: 1, gap: 1, length: 2 }, crack: { voices: 3, gap: 0.08, length: 0.15 },
  tick: { voices: 2, gap: 0.1, length: 0.07 }, munch: { voices: 2, gap: 0.18, length: 0.15 },
  tap: { voices: 2, gap: 0.05, length: 0.08 },
  gateUp: { voices: 2, gap: 0.2, length: 0.5 }, gateDown: { voices: 2, gap: 0.2, length: 0.55 },
  fall: { voices: 1, gap: 1, length: 1.6 }, splash: { voices: 1, gap: 0.5, length: 1 },
  creak: { voices: 1, gap: 1, length: 1.2 }, boing: { voices: 1, gap: 0.5, length: 0.6 },
  plin: { voices: 3, gap: 0.07, length: 0.17 },
  hose: { voices: 2, gap: 0.25, length: 0.45 }, blow: { voices: 2, gap: 0.25, length: 0.45 },
  toss: { voices: 2, gap: 0.18, length: 0.15 }, soak: { voices: 2, gap: 0.16, length: 0.25 },
  squeak: { voices: 2, gap: 0.14, length: 0.11 },
  siren: { voices: 2, gap: 0.3, length: 0.65 }, bloop: { voices: 2, gap: 0.16, length: 0.14 }, windup: { voices: 2, gap: 0.2, length: 0.12 },
  roar: { voices: 1, gap: 0.8, length: 1.2 }, tweet: { voices: 1, gap: 0.5, length: 0.3 },
  gong: { voices: 2, gap: 0.3, length: 1.6 }, warn: { voices: 1, gap: 0.4, length: 0.35 },
  showtime: { voices: 1, gap: 2, length: 2.4 }, whip: { voices: 2, gap: 0.2, length: 0.4 }, unravel: { voices: 2, gap: 0.2, length: 0.5 },
  yarn: { voices: 1, gap: 0.5, length: 0.45 }, shriek: { voices: 1, gap: 0.8, length: 0.45 }, concert: { voices: 1, gap: 1.5, length: 1 },
  lather: { voices: 1, gap: 2, length: 2.2 }, giggle: { voices: 1, gap: 1, length: 0.7 },
  heave: { voices: 1, gap: 0.5, length: 0.4 }, gulp: { voices: 2, gap: 0.2, length: 0.4 }, pickup: { voices: 1, gap: 0.3, length: 0.35 },
  cheeks: { voices: 1, gap: 1, length: 0.8 }, flood: { voices: 1, gap: 0.5, length: 1.6 }, rush: { voices: 1, gap: 1, length: 1 },
  dizzy: { voices: 1, gap: 1, length: 0.9 }, cork: { voices: 1, gap: 1, length: 0.5 },
  flourish: { voices: 1, gap: 0.5, length: 0.5 }, win: { voices: 1, gap: 2, length: 1.1 }, lose: { voices: 1, gap: 2, length: 1 },
};
/** Across all effects. */
export const MAX_VOICES = 18;

export class Voices {
  private readonly ends: { name: EffectName; end: number }[] = [];
  private readonly next = new Map<EffectName, number>();
  private readonly refused = new Map<EffectName, number>();

  get playing(): number { return this.ends.length; }

  /**
   * Asks to play `name` at `now`. Returns 0 if it must stay silent; otherwise how many
   * requests this one stands for, counting the ones refused since the last.
   */
  claim(name: EffectName, now: number): number {
    const limit = LIMITS[name];
    for (let i = this.ends.length - 1; i >= 0; i--) if (this.ends[i]!.end <= now) this.ends.splice(i, 1);
    let mine = 0;
    for (const v of this.ends) if (v.name === name) mine++;
    if (now < (this.next.get(name) ?? 0) || mine >= limit.voices || this.ends.length >= MAX_VOICES) {
      this.refused.set(name, (this.refused.get(name) ?? 0) + 1);
      return 0;
    }
    this.next.set(name, now + limit.gap);
    this.ends.push({ name, end: now + limit.length });
    const group = 1 + (this.refused.get(name) ?? 0);
    this.refused.delete(name);
    return group;
  }

  reset(): void { this.ends.length = 0; this.next.clear(); this.refused.clear(); }
}

export interface Cue { name: EffectName; step: number; level: number }

/** What each toy sounds like going off, in the order of `WEAPONS`. */
const TOY_SOUND: readonly EffectName[] = ['hose', 'toss', 'squeak', 'bloop', 'windup', 'blow'];

/** A crowd of the same thing sounds a little bigger, never much louder. */
const swell = (group: number): number => Math.min(1.3, 1 + Math.log2(group) * 0.08);

export class Director {
  readonly voices = new Voices();
  private pearlStep = 0;
  private lastClonk = -1;
  private lastPearl = -9;

  reset(): void { this.voices.reset(); this.pearlStep = 0; this.lastPearl = -9; }

  cue(out: Cue[], name: EffectName, now: number, step = 0, level = 1): void {
    const group = this.voices.claim(name, now);
    if (group) out.push({ name, step, level: level * swell(group) });
  }

  /** The sounds for one step's events, appended to `out`. */
  direct(out: Cue[], events: readonly GameEvent[], length: number, combo: number, now: number): void {
    for (let i = 0; i < length; i++) {
      const e = events[i]!;
      switch (e.type) {
        // The combo runs from 1 to 5: two scale steps each.
        case Ev.Kill: this.cue(out, 'plop', now, Math.round((combo - 1) * 2) + (i % 2)); break;
        case Ev.DuckLost: this.cue(out, 'quack', now, i % 5, 0.85); break;
        case Ev.DuckGain: this.cue(out, 'quack', now, 2, 0.9); this.cue(out, 'flourish', now); break;
        case Ev.Gate: this.cue(out, e.b ? 'gateUp' : 'gateDown', now); break;
        case Ev.Blast: this.cue(out, e.a < 1.5 ? 'pop' : 'bomb', now); break;
        // a: ducks given so far, which is how high the bell has got.
        case Ev.Soak: this.cue(out, 'plin', now, Math.min(48, e.a)); break;
        case Ev.Weapon: this.cue(out, 'flourish', now); break;
        case Ev.Throw: this.cue(out, TOY_SOUND[e.a]!, now, i % 3); break;
        // e.b: 0 a balloon, 3 a bubble, 4 a torpedo.
        case Ev.Burst: this.cue(out, e.b === 0 ? 'soak' : 'pop', now, 0, e.b === 3 ? 0.5 : 1); break;
        case Ev.Lob: this.cue(out, 'siren', now); break;
        case Ev.Whistle: this.cue(out, 'tweet', now); break;
        case Ev.Fork: this.cue(out, 'flourish', now); break;
        case Ev.Leap: this.cue(out, e.b ? 'creak' : 'fall', now); break;
        case Ev.Fling: this.cue(out, 'boing', now); this.cue(out, 'fall', now + 0.15); break;
        case Ev.Land: this.cue(out, 'splash', now); this.cue(out, 'quack', now, 3, 0.9); break;
        case Ev.Merge: this.cue(out, 'merge', now); this.cue(out, 'bigquack', now + 0); break;
        case Ev.Split: case Ev.Upgrade: case Ev.Role: this.cue(out, 'merge', now); break;
        case Ev.Pearl:
          // A string of pearls climbs; after a pause it starts again.
          this.pearlStep = now - this.lastPearl < 0.6 ? Math.min(9, this.pearlStep + 1) : 0;
          this.lastPearl = now;
          this.cue(out, 'pearl', now, this.pearlStep);
          break;
        case Ev.Avalanche: this.cue(out, 'avalanche', now); break;
        // a: 1 for Pelukraken and 2 for the Clog, who make noises of their own.
        case Ev.BossEnter: this.cue(out, e.a === 1 ? 'showtime' : 'roar', now); break;
        case Ev.BossRage: this.cue(out, e.a === 1 ? 'concert' : 'roar', now); break;
        case Ev.Junk: this.cue(out, 'gulp', now); break;
        case Ev.JunkBack: this.cue(out, 'pickup', now); break;
        case Ev.Braid: this.cue(out, 'unravel', now); this.cue(out, 'shriek', now + 0.25); break;
        case Ev.BraidBack: this.cue(out, 'toss', now); break;
        case Ev.Tangle: this.cue(out, 'yarn', now); break;
        case Ev.Shake: this.cue(out, 'pop', now); break;
        case Ev.Mess: this.cue(out, 'shriek', now); break;
        case Ev.BossTell: this.cue(out, 'warn', now); if (e.b === 8) this.cue(out, 'cheeks', now + 0.1); break;
        case Ev.BossStrike: this.cue(out, e.b === 0 || e.b === 2 ? 'bomb' : e.b === 4 ? 'boing' : e.b === 5 ? 'whip' : e.b === 7 ? 'heave' : e.b === 8 ? 'flood' : e.b === 9 ? 'rush' : 'splash', now); break;
        case Ev.BossBlock: if (now - this.lastClonk > 0.35) { this.lastClonk = now; this.cue(out, 'crack', now, 0, 0.5); } break;
        case Ev.BossBubble:
          // b: 1 for the Clog's last grip, the pipe groaning for as long as the meter takes to fill.
          if (e.b === 1) for (let k = 0; k < 3; k++) this.cue(out, 'creak', now + k * 1.2);
          else this.cue(out, 'soak', now);
          break;
        case Ev.BossGong: this.cue(out, 'gong', now); break;
        case Ev.BossLid: this.cue(out, 'crack', now); break;
        case Ev.BossTurn: this.cue(out, 'boing', now); break;
        case Ev.BossOpen: this.cue(out, e.a ? 'dizzy' : 'flourish', now); break;
        case Ev.BossHit: this.cue(out, 'tick', now, 0, e.a ? 1 : 0.6); break;
        case Ev.BossDie:
          // The Clog gives way like a cork, half a second in.
          if (e.a === 2) { this.cue(out, 'roar', now); this.cue(out, 'cork', now + 0.5); this.cue(out, 'flood', now + 0.55); break; }
          this.cue(out, e.a ? 'lather' : 'roar', now); if (e.a) this.cue(out, 'shriek', now);
          break;
        case Ev.BossGone:
          this.cue(out, 'splash', now); this.cue(out, 'win', now);
          if (e.a === 1) this.cue(out, 'giggle', now + 0.9);
          // His landing in the boat.
          if (e.a === 2) this.cue(out, 'splash', now + 1.1);
          break;
        // The breaker trips and the flock says so; later the party comes back all at once.
        case Ev.Blackout:
          if (e.a) { this.cue(out, 'flourish', now); this.cue(out, 'win', now + 0.1); this.cue(out, 'bigquack', now + 0.3); }
          else { this.cue(out, 'crack', now); this.cue(out, 'creak', now + 0.05); this.cue(out, 'quack', now + 0.6, 4, 0.9); this.cue(out, 'quack', now + 0.75, 1, 0.8); }
          break;
        case Ev.Break: case Ev.DoorOpen: this.cue(out, 'crack', now); break;
        case Ev.Shield: this.cue(out, 'tick', now); break;
        case Ev.Bite: this.cue(out, 'munch', now); break;
        case Ev.ChargeFlip: case Ev.Combo: this.cue(out, 'flourish', now); break;
        case Ev.Win: this.cue(out, 'win', now); break;
        case Ev.Lose: this.cue(out, 'lose', now); break;
      }
    }
  }
}
