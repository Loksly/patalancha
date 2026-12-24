/** Giant kitchen things standing on the table under La Cocina, and the spoon that throws the flock. */
import { BoxGeometry, BufferGeometry, Color, CylinderGeometry, LatheGeometry, Matrix4, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { place } from './models';
import { blend, capsule, carve, ellipsoid, fuse, roundBox, sculpt, smax, sphere, tinted } from './sculpt';

export type KitchenKind = 'plates' | 'cup' | 'lemon' | 'slice' | 'ladle' | 'pot' | 'scourer' | 'cube' | 'spoon';

const lathe = (points: [number, number][], segments = 28): BufferGeometry => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), segments);
const WHITE = 0xfffaf0;
const WOOD = new Color(0x985322), GRAIN = new Color(0x7a3f18), HOLLOW = new Color(0x4f2409), EDGE = new Color(0xf0bb78);

export function kitchenGeometry(kind: KitchenKind, color = 0xffffff): BufferGeometry {
  if (kind === 'plates') {
    // A wobbly stack: every plate a little off its neighbour, each with a painted band.
    const parts: BufferGeometry[] = [];
    for (let i = 0; i < 10; i++) {
      const x = Math.sin(i * 2.3) * 0.22, z = Math.cos(i * 1.7) * 0.22, y = i * 0.62;
      parts.push(tinted(lathe([[0, 0], [2.1, 0], [3.2, 0.42], [3.05, 0.55], [2.1, 0.2], [0, 0.2]]), WHITE, place(x, y, z)));
      parts.push(tinted(new TorusGeometry(3.08, 0.11, 8, 32), color, place(x, y + 0.5, z, Math.PI / 2)));
    }
    return fuse(...parts);
  }
  if (kind === 'cup') return fuse(
    tinted(lathe([[0, 0], [4, 0], [4.4, 0.5], [3.9, 0.55], [0, 0.35]]), WHITE),
    tinted(lathe([[0, 0.5], [1.9, 0.5], [2.7, 3.9], [2.55, 4.15], [2.3, 3.95], [1.7, 0.9], [0, 0.9]]), color),
    tinted(new CylinderGeometry(2.3, 2.3, 0.1, 28), 0x6b3a1f, place(0, 3.55, 0)),
    tinted(new TorusGeometry(1.15, 0.34, 10, 20), color, place(2.75, 2.4, 0)),
    tinted(new TorusGeometry(2.62, 0.14, 8, 32), WHITE, place(0, 3.5, 0, Math.PI / 2)));
  if (kind === 'lemon') return fuse(
    sculpt(blend(0.5, ellipsoid(0, 1.9, 0, 2.7, 1.9, 1.9), sphere(2.7, 1.9, 0, 0.42), sphere(-2.7, 1.9, 0, 0.42)), { bounds: [-3.5, -0.2, -2.3, 3.5, 4.2, 2.3], cell: 0.24, color: 0xffd61f, ao: 0.3, aoDistance: 0.5 }),
    tinted(new SphereGeometry(1, 12, 8), 0x4cae4f, place(2.3, 3.5, 0.2, 0, 0, 0.5).multiply(new Matrix4().makeScale(1.3, 0.18, 0.7))));
  if (kind === 'slice') {
    const parts: BufferGeometry[] = [tinted(new CylinderGeometry(2.4, 2.4, 0.5, 32), 0xffd61f, place(0, 0.25, 0)), tinted(new CylinderGeometry(2.12, 2.12, 0.54, 32), WHITE, place(0, 0.26, 0))];
    for (let i = 0; i < 8; i++) parts.push(tinted(new CylinderGeometry(1.9, 1.9, 0.6, 6, 1, false, i * (Math.PI / 4) + 0.06, Math.PI / 4 - 0.12), 0xffe97a, place(0, 0.28, 0)));
    return fuse(...parts);
  }
  if (kind === 'ladle') return fuse(
    tinted(lathe([[0, 0], [1.6, 0.2], [2.5, 1], [2.75, 2], [2.55, 2.05], [2.3, 1.15], [1.45, 0.45], [0, 0.25]]), color),
    tinted(new CylinderGeometry(0.34, 0.42, 9, 14), color, place(-5.6, 4.3, 0, 0, 0, 1.12)),
    tinted(new TorusGeometry(0.55, 0.22, 8, 18), color, place(-9.9, 6.35, 0, 0, 0, 1.12)));
  if (kind === 'pot') return fuse(
    tinted(lathe([[0, 0], [3, 0], [3.35, 0.4], [3.35, 4], [3.6, 4.2], [0, 4.2]], 32), color),
    tinted(new TorusGeometry(3.45, 0.2, 8, 36), 0xf2b27a, place(0, 4.2, 0, Math.PI / 2)),
    tinted(lathe([[0, 5.1], [1.8, 4.9], [3.3, 4.3], [0, 4.3]], 32), color),
    tinted(new SphereGeometry(0.55, 14, 10), 0x4a2b1e, place(0, 5.45, 0)),
    tinted(new TorusGeometry(0.9, 0.24, 8, 18), 0x4a2b1e, place(3.6, 3, 0, Math.PI / 2)),
    tinted(new TorusGeometry(0.9, 0.24, 8, 18), 0x4a2b1e, place(-3.6, 3, 0, Math.PI / 2)));
  if (kind === 'scourer') return fuse(
    sculpt(roundBox(0, 0.85, 0, 2.9, 0.85, 1.9, 0.4), { bounds: [-3.3, -0.2, -2.3, 3.3, 2, 2.3], cell: 0.2, color: 0xffd23c, ao: 0.4, aoDistance: 0.4 }),
    sculpt(roundBox(0, 2, 0, 2.85, 0.42, 1.85, 0.2), { bounds: [-3.3, 1.3, -2.3, 3.3, 2.7, 2.3], cell: 0.16, color: 0x2f9e62, ao: 0.6, aoDistance: 0.3 }));
  if (kind === 'cube') return fuse(tinted(new BoxGeometry(1.3, 1.3, 1.3), WHITE, place(0, 0.65, 0)), tinted(new BoxGeometry(1.1, 1.1, 1.1), 0xf3ead8, place(1.5, 0.55, 0.5, 0, 0.7)));
  return spoon();
}

/**
 * The catapult: a wooden spoon lying across the lip, pivot at the origin, bowl behind it (+z) and
 * handle out over the gap.
 */
function spoon(): BufferGeometry {
  // Longer than wide, or from above it reads as a paddle.
  const hollow = carve(ellipsoid(0, 0, 4, 4.6, 1.25, 4.3), ellipsoid(0, 1.35, 4, 3.95, 1.25, 3.65), 0.1);
  const bowl = (x: number, y: number, z: number): number => smax(hollow(x, y, z), y - 0.48, 0.16);
  const handle = blend(0.6, capsule([0, 0, 0.4], [0, -0.05, -5], 0.55, 0.72), sphere(0, -0.05, -5.6, 1.05));
  return sculpt(blend(0.9, bowl, handle), {
    bounds: [-5.1, -1.6, -7.1, 5.1, 1.2, 8.8], cell: 0.19, ao: 0.45, aoDistance: 0.5,
    color: (x, y, z, out) => {
      // The inside is painted darker, deepest in the middle: the camera looks straight down into it.
      const inside = Math.max(0, 1 - Math.hypot(x / 4, (z - 4) / 3.7) ** 4) * (y < 0.4 ? 1 : 0);
      out.copy(WOOD).lerp(GRAIN, Math.max(0, Math.sin(x * 2.6 + Math.sin(z * 0.7) * 1.8)) ** 8 * 0.5).lerp(HOLLOW, inside * 0.75);
      if (y > 0.4) out.lerp(EDGE, 0.7);
    },
  });
}
