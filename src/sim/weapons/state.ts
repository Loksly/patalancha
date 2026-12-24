/** Which bath toy the flock is carrying, and the things it has thrown that are still on their way. */
export const WEAPONS = ['hose', 'balloons', 'soap', 'bubbles', 'torpedo', 'dryer'] as const;
export type WeaponId = (typeof WEAPONS)[number];

export const WEAPON_SECONDS = 12;
/** Picking up the one already carried: more damage, and everything it throws is bigger. */
export const LEVEL2_DAMAGE = 1.5, LEVEL2_SIZE = 1.25;

export interface Arm {
  id: WeaponId | null;
  level: 1 | 2;
  /** Seconds left. */
  time: number;
  /** Seconds until the ducklings, and the patosaurios, may throw again. */
  cool: [number, number];
}
export const noArm = (): Arm => ({ id: null, level: 1, time: 0, cool: [0, 0] });

export const TOY_CAP = 96;

/** Balloons, soap bars, bubbles and torpedo ducks in flight: a pool, stable while alive. */
export class Toys {
  readonly alive = new Uint8Array(TOY_CAP);
  readonly kind = new Uint8Array(TOY_CAP);
  readonly big = new Uint8Array(TOY_CAP);
  readonly x = new Float32Array(TOY_CAP);
  readonly s = new Float32Array(TOY_CAP);
  readonly px = new Float32Array(TOY_CAP);
  readonly ps = new Float32Array(TOY_CAP);
  readonly vx = new Float32Array(TOY_CAP);
  readonly vs = new Float32Array(TOY_CAP);
  /** Seconds since it left, and after how many it is over. */
  readonly t = new Float32Array(TOY_CAP);
  readonly life = new Float32Array(TOY_CAP);
  readonly radius = new Float32Array(TOY_CAP);
  /** Damage it still has to give out. */
  readonly budget = new Float32Array(TOY_CAP);
  /** Damage of one knock, and knocks left. */
  readonly knock = new Float32Array(TOY_CAP);
  readonly hits = new Uint16Array(TOY_CAP);
  /** The last enemy knocked, so one is not hit twice running; or the one being chased. */
  readonly target = new Int16Array(TOY_CAP);

  /** A free slot, cleared, or -1. */
  spawn(kind: WeaponId, x: number, s: number, big: boolean): number {
    for (let i = 0; i < TOY_CAP; i++) {
      if (this.alive[i]) continue;
      this.alive[i] = 1; this.kind[i] = WEAPONS.indexOf(kind); this.big[i] = big ? 1 : 0;
      this.x[i] = this.px[i] = x; this.s[i] = this.ps[i] = s;
      this.vx[i] = this.vs[i] = this.t[i] = this.budget[i] = this.knock[i] = this.hits[i] = 0;
      this.life[i] = 1; this.radius[i] = 0.5; this.target[i] = -1;
      return i;
    }
    return -1;
  }
}
