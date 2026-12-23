/** What a trail does: the colour of the droplets and of the wake they leave in the water. */
import { Color } from 'three';
import type { TrailId } from '../store/catalog';

const c = new Color();
const CONFETTI = [0xff4f8b, 0xffd23c, 0x4fd0ff, 0x7dff6a, 0xb07bff];
const LAVA = [0xff3b00, 0xff8a00, 0xffc400];
const NEON = [0x00ffd5, 0xff2bd6];
const pick = (list: number[], i: number): Color => c.setHex(list[((i % list.length) + list.length) % list.length]!);

/** Tint for droplet `i`; white leaves the soapy water as it is. */
export function dropColor(trail: TrailId, i: number, time: number): Color {
  switch (trail) {
    case 'water': return c.setRGB(1, 1, 1);
    case 'rainbow': return c.setHSL((i * 0.07 + time * 0.5) % 1, 1, 0.6);
    case 'confetti': return pick(CONFETTI, i);
    case 'lava': return pick(LAVA, i);
    case 'neon': return pick(NEON, i >> 2);
  }
}

/** Dye for the wake, or null for the plain foam. */
export function wakeColor(trail: TrailId, i: number, time: number): Color | null {
  return trail === 'water' ? null : dropColor(trail, trail === 'rainbow' ? 0 : i, time);
}
