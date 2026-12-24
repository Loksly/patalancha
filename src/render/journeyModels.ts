/**
 * What stands beside the path of the journey and nowhere else: an eggshell for the first rank and a few
 * things from each world. Same clay as everything else, looking towards +Z, about two units across.
 */
import { BufferGeometry, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { place } from './models';
import { blend, capsule, carve, ellipsoid, flatBottom, fuse, join, roundBox, sculpt, sphere, tinted, type Sdf } from './sculpt';

export type JourneyModel = 'shell' | 'plinth' | 'lemon' | 'mug' | 'pot' | 'plates' | 'candle' | 'flamingo' | 'palm' | 'pipe' | 'mushroom' | 'cloud';

const CELL = 0.05;
const orb = (r: number, color: number, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx) =>
  tinted(new SphereGeometry(r, 20, 14), color, place(x, y, z, 0, 0, 0, sx, sy, sz));

export function journeyGeometry(kind: JourneyModel): BufferGeometry {
  switch (kind) {
    case 'shell': {
      // The bottom half of an egg, broken in a zigzag, big enough for a duck to sit in.
      const outer = ellipsoid(0, 0.55, 0, 0.82, 0.86, 0.9), inner = ellipsoid(0, 0.55, 0, 0.74, 0.78, 0.82);
      const cut: Sdf = (x, y, z) => {
        const a = (Math.atan2(x, z) / (Math.PI * 2)) * 9, tooth = Math.abs((a - Math.floor(a)) * 2 - 1);
        return (0.5 + tooth * 0.3 - y) * 0.6;
      };
      const half: Sdf = (x, y, z) => Math.max(outer(x, y, z), -inner(x, y, z), -cut(x, y, z));
      return fuse(sculpt(half, { bounds: [-0.95, -0.35, -1.05, 0.95, 1.0, 1.05], cell: 0.038, color: 0xfff1d8, ao: 0.45 }),
        orb(0.1, 0xf2cf96, 0.5, 0.25, 0.68, 1, 1, 0.3), orb(0.07, 0xf2cf96, -0.35, 0.05, 0.72, 1, 1, 0.3), orb(0.06, 0xf2cf96, -0.66, 0.4, 0.42, 0.4, 1, 1));
    }
    case 'plinth': return fuse(
      tinted(new CylinderGeometry(0.95, 1.08, 0.3, 40), 0xf4f7ff, place(0, -0.15, 0)),
      tinted(new CylinderGeometry(0.78, 0.82, 0.2, 40), 0xf4f7ff, place(0, 0.06, 0)),
      tinted(new TorusGeometry(1.02, 0.07, 10, 48), 0xf4f7ff, place(0, -0.3, 0, Math.PI / 2)));
    case 'lemon': return fuse(
      sculpt(blend(0.12, ellipsoid(0, 0.7, 0, 0.9, 0.68, 0.68), sphere(0.95, 0.7, 0, 0.12), sphere(-0.95, 0.7, 0, 0.12)), { bounds: [-1.2, -0.1, -0.8, 1.2, 1.5, 0.8], cell: CELL, color: 0xffd814, ao: 0.4 }),
      sculpt(ellipsoid(0.35, 1.45, 0.05, 0.4, 0.06, 0.2, 0, 0.35), { bounds: [-0.1, 1.2, -0.3, 0.85, 1.75, 0.35], cell: 0.03, color: 0x3fbf54, ao: 0 }),
      tinted(new CylinderGeometry(0.05, 0.07, 0.22, 8), 0x6a8f2a, place(0, 1.4, 0, 0, 0, 0.3)));
    case 'mug': return fuse(
      sculpt(carve(roundBox(0, 0.75, 0, 0.68, 0.75, 0.68, 0.45), ellipsoid(0, 1.55, 0, 0.55, 0.3, 0.55), 0.05), { bounds: [-0.9, -0.1, -0.9, 0.9, 1.65, 0.9], cell: CELL, color: 0xff6b5f, ao: 0.4 }),
      tinted(new TorusGeometry(0.4, 0.13, 12, 28), 0xff6b5f, place(0.74, 0.75, 0)),
      orb(0.52, 0x7a4322, 0, 1.27, 0, 1, 0.12, 1),
      ...[[-0.24, 0.4], [0.24, 0.4], [0, 0.95]].map(([x, y]) => orb(0.13, 0xffffff, x!, y!, 0.66, 1, 1, 0.3)));
    case 'pot': return fuse(
      sculpt(flatBottom(roundBox(0, 0.62, 0, 0.95, 0.62, 0.95, 0.5), 0, 0.05), { bounds: [-1.15, -0.1, -1.15, 1.15, 1.35, 1.15], cell: CELL, color: 0x3f9d8f, ao: 0.45 }),
      tinted(new TorusGeometry(0.9, 0.08, 10, 40), 0xd5e2e8, place(0, 1.22, 0, Math.PI / 2)),
      sculpt(ellipsoid(0, 1.24, 0, 0.82, 0.3, 0.82), { bounds: [-1, 0.9, -1, 1, 1.6, 1], cell: CELL, color: 0x55b8a8, ao: 0.2 }),
      orb(0.18, 0xffd23c, 0, 1.6, 0),
      ...[-1, 1].map((s) => tinted(new TorusGeometry(0.24, 0.09, 10, 20), 0xd5e2e8, place(s * 1.0, 0.85, 0, Math.PI / 2))));
    case 'plates': return fuse(...[0, 1, 2, 3, 4].flatMap((i) => [
      tinted(new CylinderGeometry(1.0, 0.72, 0.17, 40), i % 2 ? 0x59c9ff : 0xffffff, place(Math.sin(i * 2.4) * 0.09, 0.1 + i * 0.26, Math.cos(i * 2.4) * 0.06, Math.sin(i) * 0.04)),
      tinted(new TorusGeometry(0.99, 0.045, 8, 48), i % 2 ? 0xffffff : 0xff5d7e, place(Math.sin(i * 2.4) * 0.09, 0.19 + i * 0.26, Math.cos(i * 2.4) * 0.06, Math.PI / 2 + Math.sin(i) * 0.04)),
    ]));
    case 'candle': return fuse(
      sculpt(flatBottom(join(roundBox(0, 0.75, 0, 0.45, 0.75, 0.45, 0.4), blend(0.14, capsule([0.4, 1.4, 0.15], [0.45, 0.75, 0.2], 0.13), capsule([-0.3, 1.42, 0.3], [-0.32, 1.05, 0.36], 0.11)), 0.12), 0, 0.05),
        { bounds: [-0.7, -0.1, -0.7, 0.7, 1.7, 0.7], cell: CELL, color: 0xff9ec6, ao: 0.4 }),
      tinted(new CylinderGeometry(0.03, 0.03, 0.24, 6), 0x3b2a2a, place(0, 1.6, 0)),
      orb(0.2, 0xffa81f, 0, 1.9, 0, 0.85, 1.45, 0.85), orb(0.11, 0xfff2a8, 0, 1.86, 0.12, 0.85, 1.4, 0.85),
      tinted(new CylinderGeometry(0.75, 0.6, 0.16, 32), 0xffd23c, place(0, 0, 0)));
    case 'flamingo': return fuse(
      tinted(new TorusGeometry(0.85, 0.36, 18, 40), 0xff6fae, place(0, 0.36, 0, Math.PI / 2)),
      sculpt(blend(0.2, capsule([0, 0.5, -0.75], [0, 1.45, -1.0], 0.24, 0.17), capsule([0, 1.45, -1.0], [0, 2.05, -0.62], 0.17, 0.18), sphere(0, 2.07, -0.52, 0.29), ellipsoid(0, 0.75, -0.75, 0.42, 0.28, 0.42)),
        { bounds: [-0.6, 0.3, -1.4, 0.6, 2.5, 0], cell: CELL, color: 0xff6fae, ao: 0.4 }),
      tinted(new ConeGeometry(0.13, 0.48, 12), 0xffd23c, place(0, 1.96, -0.12, 1.9)),
      tinted(new ConeGeometry(0.08, 0.22, 10), 0x2a2440, place(0, 1.87, 0.14, 2.3)),
      ...[-1, 1].map((s) => orb(0.065, 0x15131f, s * 0.25, 2.14, -0.38)));
    case 'palm': return fuse(
      ...[0, 1, 2, 3, 4].map((i) => tinted(new CylinderGeometry(0.17 - i * 0.012, 0.22 - i * 0.012, 0.52, 10), i % 2 ? 0xc9863f : 0xb06f30, place(i * i * 0.035, 0.26 + i * 0.47, 0, 0, 0, -i * 0.08))),
      ...[0, 1, 2, 3, 4, 5].map((i) => {
        const a = i * 1.047 + 0.3, x = 0.62 + Math.cos(a) * 0.62, z = Math.sin(a) * 0.62;
        return sculpt(blend(0.1, ellipsoid(x, 2.58, z, Math.abs(Math.cos(a)) * 0.5 + 0.18, 0.09, Math.abs(Math.sin(a)) * 0.5 + 0.18), sphere(0.62 + Math.cos(a) * 1.05, 2.3, Math.sin(a) * 1.05, 0.09), sphere(0.62, 2.62, 0, 0.12)),
          { bounds: [-0.8, 2.0, -1.4, 2.0, 2.95, 1.4], cell: 0.07, color: i % 2 ? 0x2fbf5e : 0x55d96f, ao: 0.2 });
      }),
      orb(0.17, 0x8a5a24, 0.48, 2.38, 0.18), orb(0.17, 0x8a5a24, 0.76, 2.38, 0.12));
    case 'pipe': return fuse(
      tinted(new CylinderGeometry(0.42, 0.42, 1.5, 24), 0x8a6bd1, place(-0.35, 0.75, 0)),
      tinted(new TorusGeometry(0.42, 0.42, 16, 24, Math.PI / 2), 0x8a6bd1, place(0.07, 1.5, 0, 0, 0, Math.PI / 2)),
      tinted(new CylinderGeometry(0.42, 0.42, 0.5, 24), 0x8a6bd1, place(0.32, 1.92, 0, 0, 0, Math.PI / 2)),
      ...([[-0.35, 0.1, 0], [-0.35, 1.45, 0]] as const).map(([x, y, z]) => tinted(new CylinderGeometry(0.54, 0.54, 0.2, 24), 0x4a3290, place(x, y, z))),
      tinted(new CylinderGeometry(0.54, 0.54, 0.22, 24), 0x4a3290, place(0.62, 1.92, 0, 0, 0, Math.PI / 2)),
      sculpt(blend(0.18, capsule([0.76, 1.85, 0], [0.86, 0.9, 0.05], 0.22, 0.13), sphere(0.88, 0.55, 0.06, 0.17), ellipsoid(0.9, 0.05, 0.08, 0.6, 0.1, 0.5)),
        { bounds: [0.2, -0.15, -0.55, 1.6, 2.2, 0.7], cell: CELL, color: 0xa9f23a, ao: 0.2 }));
    case 'mushroom': return fuse(...([[0, 0, 0, 1], [0.95, 0, 0.3, 0.6], [-0.85, 0, 0.35, 0.45]] as const).flatMap(([x, , z, s]) => [
      sculpt(flatBottom(capsule([x, 0, z], [x, 0.95 * s, z], 0.24 * s, 0.17 * s), 0, 0.04), { bounds: [x - 0.4, -0.1, z - 0.4, x + 0.4, 1.3 * s, z + 0.4], cell: CELL, color: 0xfff1d6, ao: 0.4 }),
      sculpt(flatBottom(ellipsoid(x, 0.95 * s, z, 0.75 * s, 0.52 * s, 0.75 * s), 0.95 * s, 0.07), { bounds: [x - 0.85 * s, 0.75 * s, z - 0.85 * s, x + 0.85 * s, 1.6 * s, z + 0.85 * s], cell: CELL * Math.max(0.7, s), color: 0xff4fd0, ao: 0.25 }),
      ...[[0, 0.5, 0.05], [-0.45, 0.26, 0.4], [0.45, 0.24, 0.42], [0.05, 0.18, 0.68]].map(([dx, dy, dz]) => orb(0.12 * s, 0xc9fff2, x + dx! * s, 0.95 * s + dy! * s, z + dz! * s, 1, 0.6, 1)),
    ]));
    case 'cloud': return sculpt(flatBottom(blend(0.3, sphere(0, 0.55, 0, 0.75), sphere(0.85, 0.4, 0, 0.55), sphere(-0.85, 0.4, 0, 0.52), sphere(0.4, 0.95, 0, 0.45), sphere(-0.38, 0.9, 0.1, 0.4), ellipsoid(0, 0.3, 0, 1.4, 0.4, 0.7)), 0.1, 0.2),
      { bounds: [-1.7, -0.1, -1, 1.7, 1.6, 1], cell: 0.08, color: 0xffffff, ao: 0.28 });
  }
}
