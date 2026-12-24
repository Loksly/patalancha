/**
 * The birth of a patosaurio, shown after the fact: the sim merges in one step, and for under a second the
 * view spirals ducklings into the spot, splashes and lets the big one jump out.
 */
export const HATCH_SECONDS = 0.85, PLOP_AT = 0.42;
export const SPIRAL_DUCKS = 30;

export interface Hatch {
  /** Share of its size, height above the water, and how white it flashes. */
  size: number; lift: number; flash: number;
}
const SHOWN: Hatch = { size: 1, lift: 0, flash: 0 };
const pose: Hatch = { size: 1, lift: 0, flash: 0 };

/** How a patosaurio born `age` seconds ago looks. `calm` is for reduced motion: it simply fades in. */
export function hatch(age: number, calm: boolean): Hatch {
  if (age >= HATCH_SECONDS) return SHOWN;
  if (calm) {
    const u = age / HATCH_SECONDS;
    pose.size = 0.8 + 0.2 * u;
    pose.lift = 0;
    pose.flash = (1 - u) * 0.8;
    return pose;
  }
  if (age < PLOP_AT) {
    pose.size = 0;
    pose.lift = 0;
    pose.flash = 0;
    return pose;
  }
  const u = (age - PLOP_AT) / (HATCH_SECONDS - PLOP_AT);
  pose.size = 1 + Math.sin(u * Math.PI) * 0.22 - (1 - u) ** 3 * 0.45;
  pose.lift = Math.sin(u * Math.PI) * 2.4;
  pose.flash = Math.max(0, 0.5 - u);
  return pose;
}

/** Where duckling `k` of the spiral is, relative to the spot, `age` seconds in. */
export function spiral(k: number, age: number, out: { x: number; z: number; y: number; yaw: number }): void {
  const u = Math.min(1, age / PLOP_AT), r = (1 - u * u) * (1.4 + (k % 5) * 0.45), a = k * 2.4 + u * u * 9;
  out.x = Math.cos(a) * r;
  out.z = Math.sin(a) * r;
  out.y = u * u * 1.6 * ((k % 3) / 2);
  out.yaw = -a;
}
