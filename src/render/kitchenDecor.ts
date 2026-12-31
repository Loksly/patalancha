/** Giant kitchen things standing on the table under La Cocina, and the spoon that throws the flock. */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, LatheGeometry, Matrix4, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { bathBombGeometry, place } from './models';
import { blend, ellipsoid, fuse, roundBox, sculpt, sphere, tinted } from './sculpt';

export type KitchenKind = 'plates' | 'cup' | 'lemon' | 'slice' | 'ladle' | 'pot' | 'scourer' | 'cube' | 'spoon' | 'lob';

const lathe = (points: [number, number][], segments = 28): BufferGeometry => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), segments);
const WHITE = 0xfffaf0;
const WOOD = new Color(0x985322), GRAIN = new Color(0x7a3f18), HOLLOW = new Color(0x4f2409), EDGE = new Color(0xf0bb78);

export function kitchenGeometry(kind: KitchenKind, color = 0xffffff): BufferGeometry {
  // The fireduck's bath bomb: in its own red, not to be mistaken for the ones waiting in the channel.
  if (kind === 'lob') return bathBombGeometry(0xff2440, 0xfff4f4, 'far');
  if (kind === 'plates') {
    // A wobbly stack: every plate a little off its neighbour, each with a painted band.
    const parts: BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const x = Math.sin(i * 2.3) * 0.22, z = Math.cos(i * 1.7) * 0.22, y = i * 0.62;
      parts.push(tinted(lathe([[0, 0], [2.1, 0], [3.2, 0.42], [3.05, 0.55], [2.1, 0.2], [0, 0.2]], 16), WHITE, place(x, y, z)));
      parts.push(tinted(new TorusGeometry(3.08, 0.11, 3, 18), color, place(x, y + 0.5, z, Math.PI / 2)));
    }
    return fuse(...parts);
  }
  if (kind === 'cup') return fuse(
    tinted(lathe([[0, 0], [4, 0], [4.4, 0.5], [3.9, 0.55], [0, 0.35]], 18), WHITE),
    tinted(lathe([[0, 0.5], [1.9, 0.5], [2.7, 3.9], [2.55, 4.15], [2.3, 3.95], [1.7, 0.9], [0, 0.9]], 18), color),
    tinted(new CylinderGeometry(2.3, 2.3, 0.1, 18), 0x6b3a1f, place(0, 3.55, 0)),
    tinted(new TorusGeometry(1.15, 0.34, 6, 12), color, place(2.75, 2.4, 0)),
    tinted(new TorusGeometry(2.62, 0.14, 4, 20), WHITE, place(0, 3.5, 0, Math.PI / 2)));
  if (kind === 'lemon') return fuse(
    sculpt(blend(0.5, ellipsoid(0, 1.9, 0, 2.7, 1.9, 1.9), sphere(2.7, 1.9, 0, 0.42), sphere(-2.7, 1.9, 0, 0.42)), { bounds: [-3.5, -0.2, -2.3, 3.5, 4.2, 2.3], cell: 0.45, color: 0xffd61f, ao: 0.3, aoDistance: 0.5 }),
    tinted(new SphereGeometry(1, 8, 5), 0x4cae4f, place(2.3, 3.5, 0.2, 0, 0, 0.5).multiply(new Matrix4().makeScale(1.3, 0.18, 0.7))));
  if (kind === 'slice') {
    const parts: BufferGeometry[] = [tinted(new CylinderGeometry(2.4, 2.4, 0.5, 32), 0xffd61f, place(0, 0.25, 0)), tinted(new CylinderGeometry(2.12, 2.12, 0.54, 32), WHITE, place(0, 0.26, 0))];
    for (let i = 0; i < 8; i++) parts.push(tinted(new CylinderGeometry(1.9, 1.9, 0.6, 6, 1, false, i * (Math.PI / 4) + 0.06, Math.PI / 4 - 0.12), 0xffe97a, place(0, 0.28, 0)));
    return fuse(...parts);
  }
  if (kind === 'ladle') return fuse(
    tinted(lathe([[0, 0], [1.6, 0.2], [2.5, 1], [2.75, 2], [2.55, 2.05], [2.3, 1.15], [1.45, 0.45], [0, 0.25]], 18), color),
    tinted(new CylinderGeometry(0.34, 0.42, 9, 8), color, place(-5.6, 4.3, 0, 0, 0, 1.12)),
    tinted(new TorusGeometry(0.55, 0.22, 5, 10), color, place(-9.9, 6.35, 0, 0, 0, 1.12)));
  if (kind === 'pot') return fuse(
    tinted(lathe([[0, 0], [3, 0], [3.35, 0.4], [3.35, 4], [3.6, 4.2], [0, 4.2]], 20), color),
    tinted(new TorusGeometry(3.45, 0.2, 4, 22), 0xf2b27a, place(0, 4.2, 0, Math.PI / 2)),
    tinted(lathe([[0, 5.1], [1.8, 4.9], [3.3, 4.3], [0, 4.3]], 20), color),
    tinted(new SphereGeometry(0.55, 8, 6), 0x4a2b1e, place(0, 5.45, 0)),
    tinted(new TorusGeometry(0.9, 0.24, 5, 10), 0x4a2b1e, place(3.6, 3, 0, Math.PI / 2)),
    tinted(new TorusGeometry(0.9, 0.24, 5, 10), 0x4a2b1e, place(-3.6, 3, 0, Math.PI / 2)));
  if (kind === 'scourer') return fuse(
    sculpt(roundBox(0, 0.85, 0, 2.9, 0.85, 1.9, 0.4), { bounds: [-3.3, -0.2, -2.3, 3.3, 2, 2.3], cell: 0.42, color: 0xffd23c, ao: 0.4, aoDistance: 0.4 }),
    sculpt(roundBox(0, 2, 0, 2.85, 0.42, 1.85, 0.2), { bounds: [-3.3, 1.3, -2.3, 3.3, 2.7, 2.3], cell: 0.36, color: 0x2f9e62, ao: 0.6, aoDistance: 0.3 }));
  if (kind === 'cube') return fuse(tinted(new BoxGeometry(1.3, 1.3, 1.3), WHITE, place(0, 0.65, 0)), tinted(new BoxGeometry(1.1, 1.1, 1.1), 0xf3ead8, place(1.5, 0.55, 0.5, 0, 0.7)));
  return spoon();
}

/**
 * The catapult: a wooden spoon lying across the lip, pivot at the origin, bowl behind it (+z) and
 * handle out over the gap. Turned on a lathe and stretched, so its thin rim stays smooth.
 */
function spoon(): BufferGeometry {
  // Cross-section from the middle of the underside, over the rim, to the middle of the floor.
  const bowl = lathe([[0, -0.75], [0.55, -0.68], [0.86, -0.4], [0.98, 0.05], [1, 0.34], [0.975, 0.5], [0.93, 0.52], [0.89, 0.42], [0.83, 0.2], [0.68, 0.1], [0, 0.1]], 64);
  const p = bowl.getAttribute('position'), colors = new Float32Array(p.count * 3), c = new Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
    const grain = Math.max(0, Math.sin(x * 11 + Math.sin(z * 3) * 1.8)) ** 8 * 0.5;
    c.copy(WOOD).lerp(GRAIN, grain);
    // The inside is painted darker, deepest in the middle: the camera looks straight down into it.
    if (r < 0.87 && y < 0.3) c.lerp(HOLLOW, 0.75 * (1 - (r / 0.87) ** 4));
    else if (y > 0.3) c.lerp(EDGE, 0.7);
    c.toArray(colors, i * 3);
  }
  bowl.setAttribute('color', new BufferAttribute(colors, 3));
  bowl.deleteAttribute('uv');
  bowl.scale(3.6, 1, 5.4).translate(0, 0, 4.6);
  const wood = WOOD.getHex();
  return fuse(
    bowl,
    tinted(new CylinderGeometry(0.78, 0.55, 9.6, 24), wood, new Matrix4().makeScale(1, 0.72, 1).multiply(place(0, 0, -4.4, -Math.PI / 2))),
    tinted(new SphereGeometry(1.15, 28, 18), wood, place(0, 0, -9.4).multiply(new Matrix4().makeScale(1, 0.62, 1.15))));
}
