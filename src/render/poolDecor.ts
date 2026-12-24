/** The night party around La Piscina: floats, palms hung with bulbs, drinks and a diving board. */
import { BufferGeometry, CapsuleGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, LatheGeometry, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three';
import { place } from './models';
import { fuse, tinted } from './sculpt';

const FLAT = Math.PI / 2;
const lathe = (points: [number, number][], segments = 20): BufferGeometry => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), segments);
const tube = (points: [number, number, number][], radius: number, segments = 24, around = 8): BufferGeometry =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), segments, radius, around);
const ball = (r: number, color: number, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx): BufferGeometry =>
  tinted(new SphereGeometry(r, 14, 10), color, place(x, y, z, 0, 0, 0, sx, sy, sz));

export function flamingo(): BufferGeometry {
  const pink = 0xff4fa0, pale = 0xff8cc4;
  return fuse(
    tinted(new TorusGeometry(2.1, 0.85, 12, 30), pink, place(0, 0.75, 0, FLAT, 0, 0, 1, 1.15, 1)),
    tinted(tube([[0, 1, 2.2], [0, 2.6, 3], [0, 4.2, 2.4], [0, 5.1, 2.1], [0, 5.7, 2.8]], 0.5), pink),
    ball(0.85, pink, 0, 5.8, 3, 1, 1, 1.15),
    tinted(new ConeGeometry(0.42, 1.2, 10), 0xfff0e0, place(0, 5.55, 4.1, FLAT + 0.35)),
    tinted(new ConeGeometry(0.22, 0.6, 10), 0x22203a, place(0, 5.3, 4.65, FLAT + 0.8)),
    ball(0.16, 0x14122a, 0.72, 6, 3.35), ball(0.16, 0x14122a, -0.72, 6, 3.35),
    ball(1, pale, 2.15, 1.5, -0.4, 0.45, 0.8, 1.7), ball(1, pale, -2.15, 1.5, -0.4, 0.45, 0.8, 1.7),
    tinted(new ConeGeometry(0.9, 2.2, 12), pink, place(0, 1.9, -3, -0.9)));
}

export function donut(icing: number): BufferGeometry {
  const parts = [
    tinted(new TorusGeometry(2.3, 1.05, 12, 30), 0xf0b060, place(0, 0.8, 0, FLAT)),
    tinted(new TorusGeometry(2.3, 0.98, 12, 30), icing, place(0, 1.12, 0, FLAT, 0, 0, 1.01, 1.01, 0.82)),
  ];
  const sprinkle = [0xffffff, 0xffe14a, 0x40e8ff, 0x7cff8a];
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4, r = 2.3 + Math.sin(i * 4.7) * 0.45;
    parts.push(tinted(new CapsuleGeometry(0.09, 0.34, 2, 6), sprinkle[i % 4]!, place(Math.cos(a) * r, 1.9, Math.sin(a) * r, FLAT, 0, i * 1.9)));
  }
  return fuse(...parts);
}

export function mattress(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) parts.push(tinted(new CapsuleGeometry(0.55, 6.2, 4, 12), i % 2 ? 0xfff4fa : 0x20d8c8, place((i - 2) * 1, 0.45, 0, FLAT, 0, 0, 1, 1, 0.75)));
  parts.push(tinted(new CapsuleGeometry(0.75, 3.4, 4, 12), 0xffd23c, place(0, 0.95, -2.9, 0, 0, FLAT, 1, 1, 1.1)));
  return fuse(...parts);
}

/** Where the bulbs wound round a palm hang, so they can be drawn as lights. */
const trunk: [number, number, number][] = [[0, 0, 0], [0.5, 3.5, 0], [1.3, 7, 0], [2.4, 10.4, 0]];
const trunkCurve = () => new CatmullRomCurve3(trunk.map((p) => new Vector3(...p)));

export function palm(): BufferGeometry {
  const parts: BufferGeometry[] = [
    tinted(new CylinderGeometry(2.4, 2.8, 0.7, 20), 0x7a5cc0, place(0, 0.35, 0)),
    tinted(tube(trunk, 0.48, 20, 9), 0x8a5a48),
  ];
  const curve = trunkCurve();
  for (let i = 1; i < 12; i++) {
    const p = curve.getPointAt(i / 12);
    parts.push(tinted(new TorusGeometry(0.5, 0.09, 4, 12), 0x5a3830, place(p.x, p.y, p.z, FLAT)));
  }
  const top = curve.getPointAt(1);
  for (let i = 0; i < 7; i++) {
    const leaf = new SphereGeometry(1, 16, 8), p = leaf.getAttribute('position');
    // A long flat blade, drooping towards the tip and notched along both edges.
    for (let v = 0; v < p.count; v++) {
      const x = p.getX(v) + 1, t = x / 2;
      p.setXYZ(v, x * 2.6, p.getY(v) * 0.09 + Math.sin(t * Math.PI) * 1.3 - t * t * 2.2, p.getZ(v) * (0.85 + 0.2 * Math.abs(Math.sin(t * 22))));
    }
    leaf.computeVertexNormals();
    parts.push(tinted(leaf, i % 2 ? 0x2fc08a : 0x20a070, place(top.x, top.y, top.z, 0, (i / 7) * Math.PI * 2, 0.12)));
  }
  for (const [x, z] of [[0.45, 0.2], [-0.35, 0.3], [0.05, -0.45]] as const) parts.push(ball(0.48, 0xc08a40, top.x + x, top.y - 0.45, top.z + z));
  return fuse(...parts);
}

export function palmBulbs(): BufferGeometry {
  const curve = trunkCurve(), parts: BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const t = 0.06 + (i / 26) * 0.9, p = curve.getPointAt(t), a = i * 1.7;
    parts.push(tinted(new SphereGeometry(0.17, 6, 4), [0xffd860, 0xff58c8, 0x48e8ff][i % 3]!, place(p.x + Math.cos(a) * 0.62, p.y, p.z + Math.sin(a) * 0.62)));
  }
  return fuse(...parts);
}

export function drinks(): BufferGeometry {
  const parts: BufferGeometry[] = [tinted(lathe([[0, 0], [2.3, 0], [2.6, 0.4], [2.35, 0.5], [0, 0.35]], 24), 0x9a70e0)];
  for (const [x, z, juice, shade] of [[-0.9, 0.1, 0xff7a3d, 0xff4fa0], [1, -0.4, 0x7cff8a, 0x40d8ff]] as const) {
    parts.push(
      tinted(lathe([[0, 0.35], [0.55, 0.4], [0.12, 0.6], [0.12, 1.4], [0.85, 2.3], [0.78, 2.35], [0, 2.1]], 16), juice, place(x, 0, z)),
      tinted(new CylinderGeometry(0.06, 0.06, 2.6, 6), 0xffffff, place(x + 0.35, 2.7, z, 0, 0, -0.4)),
      tinted(new ConeGeometry(1, 0.55, 8, 1, true), shade, place(x - 0.45, 3.3, z, 0, 0, 0.35)),
      tinted(new CylinderGeometry(0.05, 0.05, 1.3, 6), 0xffe0b0, place(x - 0.28, 2.75, z, 0, 0, 0.35)));
  }
  return fuse(...parts);
}

export function divingBoard(): BufferGeometry {
  const steel = 0x8fa4e8, parts: BufferGeometry[] = [
    tinted(new CylinderGeometry(2.6, 3, 0.8, 20), 0x5a48a8, place(0, 0.4, 0)),
    tinted(new CapsuleGeometry(0.42, 7.6, 4, 10), 0x37e0ff, place(1.9, 8.2, 0, 0, 0, FLAT, 0.55, 1, 2.4)),
  ];
  for (const z of [-0.9, 0.9]) {
    parts.push(
      tinted(tube([[-1.2, 0, z], [-1.2, 8, z], [-1.3, 9.4, z], [-0.2, 9.9, z], [0.8, 9.6, z], [1, 8.3, z]], 0.16, 30, 7), steel),
      tinted(tube([[0.4, 0, z], [0.4, 8, z]], 0.22, 4, 7), steel));
  }
  for (let y = 1; y < 8; y += 1) parts.push(tinted(new CylinderGeometry(0.11, 0.11, 1.8, 6), steel, place(-1.2, y, 0, FLAT)));
  return fuse(...parts);
}

export function lounger(): BufferGeometry {
  const frame = 0x8fa4e8, parts: BufferGeometry[] = [tinted(new CylinderGeometry(3.2, 3.5, 0.6, 24), 0x7a5cc0, place(0, 0.3, 0))];
  for (const x of [-1, 1]) {
    parts.push(tinted(tube([[x, 0.6, 2.6], [x, 1.5, 2.3], [x, 1.5, -0.6], [x, 1.5, -1], [x, 3.1, -2.6]], 0.14, 30, 7), frame));
    for (const z of [1.8, -1]) parts.push(tinted(new CylinderGeometry(0.12, 0.12, 1, 8), frame, place(x, 1, z)));
  }
  for (let i = 0; i < 5; i++) parts.push(tinted(new CapsuleGeometry(0.3, 1.7, 3, 8), i % 2 ? 0xfff4fa : 0xff5cb8, place(0, 1.7, 2 - i * 0.66, 0, 0, FLAT)));
  for (let i = 0; i < 3; i++) parts.push(tinted(new CapsuleGeometry(0.3, 1.7, 3, 8), i % 2 ? 0xfff4fa : 0xff5cb8, place(0, 2.05 + i * 0.47, -1.45 - i * 0.47, 0, 0, FLAT)));
  parts.push(ball(1.1, 0x40d8ff, 2.3, 1.2, -1.2, 1, 0.55, 1), tinted(new CylinderGeometry(0.1, 0.1, 5.4, 8), 0xffe0b0, place(-2.4, 3.3, -1.2)),
    tinted(new ConeGeometry(2.6, 1.2, 10, 1, true), 0xff7a3d, place(-2.4, 6.1, -1.2)));
  return fuse(...parts);
}

/** A string of lights from one side of the channel to the other: poles at +-`SPAN`, origin on the water. */
export const SPAN = 12;
const sag = (x: number): number => 14.6 - 2.6 * (1 - (x / SPAN) ** 2);

export function garland(): BufferGeometry {
  const wire: [number, number, number][] = Array.from({ length: 9 }, (_, i) => {
    const x = -SPAN + (i * SPAN) / 4;
    return [x, sag(x), 0];
  });
  return fuse(
    tinted(tube(wire, 0.05, 40, 4), 0x1a2a80),
    // Long enough to stand in the pool however high the string is hung.
    ...[-SPAN, SPAN].map((x) => tinted(new CylinderGeometry(0.18, 0.26, 23, 10), 0x2c2a78, place(x, 3.5, 0))));
}

export function garlandBulbs(): BufferGeometry {
  return fuse(...Array.from({ length: 23 }, (_, i) => {
    const x = -SPAN + ((i + 1) * SPAN * 2) / 24;
    // No pink over the channel: there it reads as pearls.
    return tinted(new SphereGeometry(0.2, 7, 5), (Math.abs(x) > 7 ? [0xffb020, 0xff58c8, 0x20d8ff] : [0xffb020, 0x20d8ff])[i % (Math.abs(x) > 7 ? 3 : 2)]!, place(x, sag(x) - 0.24, 0, 0, 0, 0, 1, 1.25, 1));
  }));
}
