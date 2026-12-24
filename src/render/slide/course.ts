/**
 * The shape of the slide as it is seen. The rules run down a straight lane; here it winds, banks and
 * drops, and everything is placed on the round inside of it.
 */
import { Vector3 } from 'three';
import { Rng } from '../../sim/rng';
import type { SlideDef } from '../../sim/slide';

/** Radius of the trough, how far round its walls go, and where the water ends and they begin. */
export const RADIUS = 4.6, WALL = 1.45, WATERLINE = 0.62;
/** How far below the lip the pool lies. */
export const DROP = 10;

export interface Frame { at: Vector3; ahead: Vector3; right: Vector3; up: Vector3 }
export const frame = (): Frame => ({ at: new Vector3(), ahead: new Vector3(), right: new Vector3(), up: new Vector3() });

const smooth = (v: number): number => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); };
const WORLD_UP = new Vector3(0, 1, 0);

export class Course {
  private readonly waves: { a: number; k: number; p: number }[];
  private readonly bank: number;

  /** `calm`: gentle bends and a floor that stays level. */
  constructor(private readonly def: SlideDef, calm: boolean) {
    const rng = new Rng(def.seed ^ 0xc0a57);
    const soft = calm ? 0.3 : 1;
    this.waves = [{ a: 8 * soft, k: 0.062, p: rng.range(0, 6) }, { a: 3.6 * soft, k: 0.117, p: rng.range(0, 6) }];
    this.bank = calm ? 0 : 1;
  }

  /** Straight at the gate and again before the jump, so both are seen for what they are. */
  private ease(s: number): number { return smooth((s - 6) / 30) * (1 - smooth((s - (this.def.lip - 30)) / 26)); }
  private wave(s: number): number { return this.waves.reduce((x, w) => x + w.a * Math.sin(w.k * s + w.p), 0) * this.ease(s); }
  /** Straight up to each split and through its gate, so both mouths can be seen at once. */
  private x(s: number): number {
    for (const p of this.def.splits) {
      const hold = smooth((s - (p.s - 52)) / 22) * (1 - smooth((s - (p.s + 8)) / 16));
      if (hold > 0) return this.wave(s) * (1 - hold) + this.wave(p.s - 6) * hold;
    }
    return this.wave(s);
  }
  private y(s: number): number { return -0.2 * s + 1.2 * Math.sin(s * 0.07) * this.ease(s); }

  /** Where the middle of the floor is at `s`, and which way is along, across and up. */
  frame(s: number, out: Frame): Frame {
    const at = Math.min(s, this.def.lip);
    out.at.set(this.x(at), this.y(at), -at);
    out.ahead.set(this.x(at + 0.5) - this.x(at - 0.5), this.y(at + 0.5) - this.y(at - 0.5), -1).normalize();
    out.right.crossVectors(out.ahead, WORLD_UP).normalize();
    out.up.crossVectors(out.right, out.ahead);
    // Leaning into the bend, as a sled would.
    const curve = (this.x(at + 3) - 2 * this.x(at) + this.x(at - 3)) / 9;
    const lean = Math.max(-0.5, Math.min(0.5, curve * 9)) * this.bank;
    if (lean) {
      out.right.applyAxisAngle(out.ahead, lean);
      out.up.applyAxisAngle(out.ahead, lean);
    }
    // Past the lip it flies straight on.
    if (s > at) out.at.addScaledVector(out.ahead, s - at);
    return out;
  }

  /** A point `h` above the surface, `angle` round the trough. */
  point(f: Frame, angle: number, h: number, out: Vector3): Vector3 {
    const r = RADIUS - h;
    return out.copy(f.at).addScaledVector(f.right, r * Math.sin(angle)).addScaledVector(f.up, RADIUS - r * Math.cos(angle));
  }
}
