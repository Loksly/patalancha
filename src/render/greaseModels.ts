/**
 * Chef Grasa in pieces, each moving by itself: a great drop of frying oil with a chef's hat and a moustache
 * of foam, a frying pan that floats after him, the lid of a pot and a fork taller than he is.
 */
import { BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { place } from './models';
import { blend, capsule, fuse, sculpt, sphere, tinted, type Sdf } from './sculpt';

export type GreasePiece = 'body' | 'stacheLeft' | 'stacheRight' | 'hat';

const WHITE = 0xffffff, STEEL = 0xcdd8e6, RIM = 0x7d8da6, DARK = 0x2b2f3d;
const ball = (r: number, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) =>
  tinted(new SphereGeometry(r, 20, 14), color, place(x, y, z, 0, 0, 0, sx, sy, sz));

/** Where his face is, and the top of the drop, on which the hat sits. */
export const GREASE = { eyeY: 3.05, eyeZ: 2.02, tipY: 5.1 };

export function greasePiece(piece: GreasePiece, color: (x: number, y: number, z: number, out: import('three').Color) => void): BufferGeometry {
  if (piece === 'body') {
    // A drop: a round belly drawn up to a point that curls a little.
    const drop = blend(1.1, sphere(0, 2.1, 0, 2.3), sphere(0, 3.9, 0, 1.15), capsule([0, 4.2, 0], [0.25, 5.5, 0], 0.55, 0.12));
    return sculpt(drop, { bounds: [-2.8, -0.4, -2.8, 2.8, 6, 2.8], cell: 0.21, color, ao: 0.5, aoDistance: 0.5 });
  }
  if (piece === 'hat') {
    const puffs = blend(0.22, sphere(0, 1.25, 0, 0.68), sphere(0.62, 1.1, 0, 0.52), sphere(-0.62, 1.1, 0, 0.52), sphere(0, 1.12, 0.52, 0.52), sphere(0, 1.12, -0.52, 0.52));
    return fuse(
      sculpt(puffs, { bounds: [-1.4, 0.3, -1.3, 1.4, 2.2, 1.3], cell: 0.16, color: WHITE, ao: 0.6, aoDistance: 0.3 }),
      tinted(new CylinderGeometry(0.82, 0.72, 0.8, 24), WHITE, place(0, 0.45, 0)),
      tinted(new CylinderGeometry(0.76, 0.76, 0.17, 24), 0xe5304a, place(0, 0.16, 0)),
    );
  }
  const k = piece === 'stacheLeft' ? -1 : 1;
  // Foam: a string of bubbles that thins out and curls up at the end.
  const path: [number, number, number, number][] = [
    [0.22, 2.02, 2.38, 0.36], [0.62, 1.86, 2.34, 0.38], [1.05, 1.82, 2.2, 0.33], [1.47, 1.96, 1.98, 0.27], [1.75, 2.26, 1.76, 0.21], [1.78, 2.6, 1.66, 0.16], [1.57, 2.76, 1.7, 0.12],
  ];
  const lumps: Sdf[] = path.map(([x, y, z, r]) => sphere(k * x, y, z, r));
  return fuse(
    sculpt(blend(0.07, ...lumps), { bounds: [k < 0 ? -2.4 : -0.3, 1.2, 1.2, k < 0 ? 0.3 : 2.4, 3.1, 3], cell: 0.11, color: 0xfffdf2, ao: 0.45, aoDistance: 0.2 }),
    ball(0.15, WHITE, k * 0.5, 1.56, 2.55), ball(0.11, WHITE, k * 1.3, 1.62, 2.3), ball(0.09, WHITE, k * 1.98, 2.1, 1.85),
  );
}

/** The pot lid, standing and facing the player, as wide as half the channel. Centred on its middle. */
export const LID_RADIUS = 2.3;
export function greaseLid(): BufferGeometry {
  return fuse(
    ball(LID_RADIUS * 0.97, STEEL, 0, 0, 0, 1, 1, 0.22),
    tinted(new TorusGeometry(LID_RADIUS, 0.17, 10, 48), RIM),
    tinted(new TorusGeometry(LID_RADIUS * 0.62, 0.07, 8, 40), RIM, place(0, 0, 0.42)),
    ball(0.5, DARK, 0, 0, 0.62, 1, 1, 0.8),
    tinted(new CylinderGeometry(0.16, 0.16, 0.35, 12), RIM, place(0, 0, 0.44, Math.PI / 2)),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ball(0.09, DARK, Math.cos(i * 0.785) * 2.02, Math.sin(i * 0.785) * 2.02, 0.2)),
    // A shine across it, so it reads as metal from afar.
    tinted(new TorusGeometry(LID_RADIUS * 0.8, 0.075, 6, 24, 1.1), WHITE, place(0, 0, 0.34, 0, 0, 1.75)),
  );
}

/** Where the lid takes its knocks, as (x, y, reach, depth): the first two at one blow's worth, the rest at the next. */
const DENTS: [number, number, number, number][] = [[-0.95, 0.85, 1.05, 0.6], [1.1, -0.45, 0.95, 0.55], [0.55, 1.35, 1, 0.65], [-0.8, -1.2, 1.15, 0.65], [1.65, 0.8, 0.8, 0.5]];

const BITES: [number, number, number][] = [[2.3, 0.55, 0.3], [-0.5, 0.5, 0.28], [0.95, 0.4, 0.22]];

/** The same lid, bent: 0 as new, 1 knocked about, 2 about to go. Dents are pushed in and left dull. */
export function dentedLid(stage: 0 | 1 | 2): BufferGeometry {
  const geo = greaseLid();
  const at = geo.getAttribute('position') as BufferAttribute, color = geo.getAttribute('color') as BufferAttribute;
  for (const [x, y, reach, depth] of DENTS.slice(0, [0, 2, 5][stage])) {
    for (let i = 0; i < at.count; i++) {
      const near = 1 - Math.hypot(at.getX(i) - x, at.getY(i) - y) / reach;
      if (near <= 0 || at.getZ(i) < 0) continue;
      at.setZ(i, at.getZ(i) - depth * Math.min(1, near * 1.8));
      const dull = 1 - 0.68 * Math.min(1, near * 2);
      color.setXYZ(i, color.getX(i) * dull, color.getY(i) * dull, color.getZ(i) * dull);
    }
  }
  // Bites out of the rim, which is what shows from across the channel: (angle, half width, depth).
  for (const [angle, width, depth] of BITES.slice(0, [0, 2, 3][stage])) {
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i), y = at.getY(i), r = Math.hypot(x, y);
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(y, x) - angle), Math.cos(Math.atan2(y, x) - angle)));
      if (off >= width || r < LID_RADIUS * 0.55) continue;
      const k = 1 - depth * (1 - (off / width) ** 2) * ((r - LID_RADIUS * 0.55) / (LID_RADIUS * 0.45));
      at.setXY(i, x * k, y * k);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** The pan he stands in, at water level: a dark floor, a steel rim and a handle out to one side and back. */
export const PAN_RADIUS = 4;
export function greaseBase(): BufferGeometry {
  const handle = (radius: number, length: number, from: number, color: number) =>
    tinted(new CylinderGeometry(radius, radius, length, 10), color, place(Math.cos(0.55) * (from + length / 2), 0.42, -Math.sin(0.55) * (from + length / 2), 0, 0.55, Math.PI / 2));
  return fuse(
    tinted(new CylinderGeometry(PAN_RADIUS, PAN_RADIUS * 0.9, 0.4, 48), DARK, place(0, 0.02, 0)),
    tinted(new TorusGeometry(PAN_RADIUS, 0.24, 10, 56), 0x454c60, place(0, 0.3, 0, Math.PI / 2)),
    tinted(new TorusGeometry(PAN_RADIUS + 0.04, 0.08, 6, 56), STEEL, place(0, 0.52, 0, Math.PI / 2)),
    handle(0.22, 0.9, PAN_RADIUS, RIM),
    handle(0.34, 2.2, PAN_RADIUS + 0.8, 0x8a4a22),
    ball(0.4, RIM, Math.cos(0.55) * (PAN_RADIUS + 3.1), 0.42, -Math.sin(0.55) * (PAN_RADIUS + 3.1)),
  );
}

/** A fork as wide as the column it comes down on, tines down, their points at the origin. */
export function greaseFork(): BufferGeometry {
  return fuse(
    ...[-0.93, -0.31, 0.31, 0.93].flatMap((x) => [
      tinted(new ConeGeometry(0.19, 0.95, 10), STEEL, place(x, 0.47, 0, Math.PI)),
      tinted(new CylinderGeometry(0.19, 0.19, 1.05, 10), STEEL, place(x, 1.45, 0)),
    ]),
    tinted(new CylinderGeometry(0.3, 0.3, 2.2, 12), STEEL, place(0, 2.05, 0, 0, 0, Math.PI / 2)),
    ball(0.3, STEEL, -1.1, 2.05, 0), ball(0.3, STEEL, 1.1, 2.05, 0),
    tinted(new CylinderGeometry(0.2, 0.32, 2, 12), STEEL, place(0, 3.1, 0)),
    tinted(new CylinderGeometry(0.3, 0.3, 1.5, 14), 0x8a4a22, place(0, 4.75, 0)),
    ball(0.34, RIM, 0, 5.55, 0),
  );
}
