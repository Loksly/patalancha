/** The big ones. Same toolkit as the small fry, looking towards +Z (the player). Authored about 5 units wide. */
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { blend, capsule, carve, ellipsoid, flatBottom, fuse, join, sculpt, sphere, tinted, type Sdf } from './sculpt';
import { place } from './models';

export type BossId = 'plug' | 'grease' | 'hairkraken' | 'clog';
const CELL = 0.14;

const orb = (r: number, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) =>
  tinted(new SphereGeometry(r, 22, 16), color, place(x, y, z, 0, 0, 0, sx, sy, sz));
const ramp = (low: number, mid: number, top: number, h: number) => {
  const a = new Color(low), b = new Color(mid), c = new Color(top);
  return (_x: number, y: number, _z: number, out: Color) => {
    const t = Math.max(0, Math.min(1, y / h));
    out.copy(a).lerp(b, Math.min(1, t * 2)).lerp(c, Math.max(0, t * 2 - 1));
  };
};
/** Rotates around Z about a point. */
const swing = (x: number, y: number, z: number, a: number) => place(x, y, z, 0, 0, a).multiply(place(-x, -y, -z));
/** Eyes, angry brows and a toothy grin, shared by the whole family. */
const pupil = (y: number, z: number, s: number, k: number): BufferGeometry[] => [
  orb(0.2 * s, 0x1a1020, k * 0.42 * s, y - 0.04 * s, z + 0.25 * s, 1, 1.15, 0.45),
  orb(0.065 * s, 0xffffff, k * 0.42 * s + 0.08 * s, y + 0.07 * s, z + 0.34 * s),
];
const eyebrow = (y: number, z: number, s: number, k: number, color: number): BufferGeometry =>
  sculpt(capsule([k * 0.12 * s, y + 0.34 * s, z + 0.24 * s], [k * 0.98 * s, y + 0.68 * s, z + 0.08 * s], 0.15 * s, 0.09 * s), {
    bounds: [k < 0 ? -1.3 * s : -0.1 * s, y, z - 0.3 * s, k < 0 ? 0.1 * s : 1.3 * s, y + 1 * s, z + 0.6 * s], cell: 0.09 * s, color, ao: 0.2 });
/** `still` leaves out what a living model moves by itself. */
function face(y: number, z: number, s: number, brow: number, mouth = true, still = true): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (const k of [-1, 1]) {
    out.push(orb(0.46 * s, 0xffffff, k * 0.52 * s, y, z, 1, 1.12, 0.6));
    if (still) out.push(...pupil(y, z, s, k), eyebrow(y, z, s, k, brow));
  }
  if (mouth) {
    out.push(orb(0.62 * s, 0x2a0d2e, 0, y - 0.95 * s, z + 0.02 * s, 1.35, 0.6, 0.5));
    out.push(orb(0.34 * s, 0xff5a7d, 0.05 * s, y - 1.14 * s, z + 0.16 * s, 1.3, 0.5, 0.5));
    for (const k of [-0.5, -0.17, 0.17, 0.5]) out.push(tinted(new ConeGeometry(0.12 * s, 0.26 * s, 5), 0xfff6d8, place(k * s, y - 0.72 * s, z + 0.27 * s, Math.PI)));
  }
  return out;
}

/** Where Don Tapon's face is, and the ring on his head that is his weak point. */
export const PLUG = { eyeY: 1.95, eyeZ: 1.7, eyeScale: 0.85, ringY: 3.85 };
export type PlugPiece = 'body' | 'stacheLeft' | 'stacheRight' | 'browLeft' | 'browRight';

/** The pieces that take a while to sculpt, each a mesh of its own so it can move. */
export function plugPiece(piece: PlugPiece): BufferGeometry {
  const { eyeY, eyeZ, eyeScale } = PLUG;
  if (piece === 'body') {
    // A rubber bath plug: wide lip, tapered body, ring on top.
    const disc = (y: number, r: number, h: number, round: number): Sdf => (x, py, z) => {
      const dx = Math.hypot(x, z) - r + round, dy = Math.abs(py - y) - h + round;
      return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - round;
    };
    const body = blend(0.35, disc(1.3, 1.75, 1.3, 0.4), disc(2.75, 2.35, 0.34, 0.3), disc(3.2, 0.8, 0.35, 0.25));
    return fuse(
      sculpt(body, { bounds: [-2.6, -0.3, -2.6, 2.6, 3.9, 2.6], cell: CELL, color: ramp(0x7a1230, 0xe8304a, 0xff6b5f, 3.4), ao: 0.6, aoDistance: 0.5 }),
      ...face(eyeY, eyeZ, eyeScale, 0x3d0a1c, false, false),
    );
  }
  if (piece === 'browLeft' || piece === 'browRight') return eyebrow(eyeY, eyeZ, eyeScale, piece === 'browLeft' ? -1 : 1, 0x3d0a1c);
  const k = piece === 'stacheLeft' ? -1 : 1;
  return sculpt(blend(0.14, capsule([k * 0.08, 1.18, 1.86], [k * 0.75, 1.02, 1.8], 0.23, 0.2), capsule([k * 0.75, 1.02, 1.8], [k * 1.35, 1.42, 1.5], 0.2, 0.05)),
    { bounds: [k < 0 ? -1.8 : -0.3, 0.6, 1, k < 0 ? 0.3 : 1.8, 1.8, 2.4], cell: 0.09, color: 0x2a1830, ao: 0.4 });
}

export const plugPupils = (): BufferGeometry => fuse(...[-1, 1].flatMap((k) => pupil(PLUG.eyeY, PLUG.eyeZ, PLUG.eyeScale, k)));
export const plugRing = (): BufferGeometry => tinted(new TorusGeometry(0.46, 0.13, 10, 24), 0xe8eef8);
export const chainLink = (): BufferGeometry => tinted(new TorusGeometry(0.19, 0.062, 7, 14), 0xdfe8f5, place(0, 0, 0, 0, 0, 0, 1.45, 1, 1));
/** The weight at the end of the chain: a little plug of its own. */
export const chainWeight = (): BufferGeometry => fuse(
  tinted(new CylinderGeometry(0.55, 0.42, 0.55, 18), 0xe8304a),
  tinted(new CylinderGeometry(0.72, 0.72, 0.2, 20), 0xff6b5f, place(0, 0.32, 0)),
  tinted(new TorusGeometry(0.18, 0.06, 7, 14), 0xdfe8f5, place(0, 0.55, 0)),
);
/** Links in the chain, and where each hangs at rest: from the ring, over the lip and round the side. */
export const LINKS = 13;
export const chainRest = (t: number): [number, number, number] => [0.3 + t * 3.1, 4.05 + Math.sin(t * 2.6) * 0.75 - t * t * 2.7, 0.15 + t * 1.5];

/** The boss as one still piece, for the look development page. */
export function bossGeometry(id: BossId): BufferGeometry {
  if (id === 'plug') {
    const chain = [...Array(LINKS)].map((_, i) => {
      const [x, y, z] = chainRest(i / (LINKS - 1)), [x2, y2] = chainRest(i / (LINKS - 1) + 0.02);
      return chainLink().applyMatrix4(place(x, y, z, i % 2 ? Math.PI / 2 : 0, 0, 0).premultiply(swing(x, y, z, Math.atan2(y2 - y, x2 - x))));
    });
    return fuse(
      ...(['body', 'browLeft', 'browRight', 'stacheLeft', 'stacheRight'] as const).map(plugPiece),
      plugPupils(), ...chain, plugRing().applyMatrix4(place(0, PLUG.ringY, 0)),
    );
  }
  if (id === 'grease') {
    const drips = [...Array(8)].map((_, i) => {
      const a = Math.PI * 0.5 + 0.95 + i * 0.63, l = 0.5 + ((i * 37) % 10) / 12;
      return capsule([Math.cos(a) * 2, 1.5, Math.sin(a) * 1.7], [Math.cos(a) * 2.15, 1.5 - l, Math.sin(a) * 1.85], 0.3, 0.22);
    });
    const body = flatBottom(blend(0.4, ellipsoid(0, 1.75, 0, 2.1, 1.75, 1.8), ellipsoid(0, 0.15, 0, 2.7, 0.3, 2.3),
      capsule([1.7, 1.7, 0.4], [2.6, 1.6, 1.3], 0.45, 0.36), capsule([-1.7, 1.7, 0.2], [-2.5, 2.5, 0.8], 0.45, 0.36), ...drips), 0, 0.1);
    const hat = blend(0.25, sphere(0, 4.35, 0, 0.75), sphere(0.65, 4.2, 0, 0.6), sphere(-0.65, 4.2, 0, 0.6), sphere(0, 4.2, 0.6, 0.6), sphere(0, 4.2, -0.6, 0.6));
    return fuse(
      sculpt(body, { bounds: [-3.4, -0.2, -2.8, 3.4, 3.8, 2.8], cell: CELL, color: ramp(0xa3560f, 0xf0a51c, 0xffe07a, 3.4), ao: 0.7, aoDistance: 0.5 }),
      sculpt(hat, { bounds: [-1.6, 3.4, -1.5, 1.6, 5.4, 1.5], cell: 0.13, color: 0xffffff, ao: 0.6, aoDistance: 0.3 }),
      tinted(new CylinderGeometry(0.92, 0.86, 0.75, 26), 0xffffff, place(0, 3.62, 0)),
      tinted(new CylinderGeometry(0.95, 0.95, 0.16, 26), 0xe5304a, place(0, 3.36, 0)),
      ...face(2.25, 1.5, 0.95, 0x6b3208),
      // Pot lid shield.
      sculpt(ellipsoid(2.65, 1.65, 1.75, 1.3, 1.3, 0.35), { bounds: [1.2, 0.2, 1.2, 4.1, 3.1, 2.3], cell: 0.13, color: 0xc4d0de, ao: 0.2 }),
      tinted(new TorusGeometry(1.28, 0.1, 8, 32), 0x8fa0b5, place(2.65, 1.65, 1.72)), orb(0.24, 0x33394a, 2.65, 1.65, 2.18),
      // Fork.
      tinted(new CylinderGeometry(0.08, 0.1, 2.6, 8), 0xdfe6f2, place(-2.6, 3.1, 0.95, 0, 0, 0.12)),
      tinted(new BoxGeometry(0.72, 0.14, 0.12), 0xdfe6f2, place(-2.76, 4.4, 0.95, 0, 0, 0.12)),
      ...[-0.29, 0, 0.29].map((d) => tinted(new ConeGeometry(0.075, 0.75, 6), 0xdfe6f2, place(-2.8 + d, 4.78 + d * 0.12, 0.95, 0, 0, 0.12))),
    );
  }
  if (id === 'hairkraken') {
    const arms: Sdf[] = [];
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1, n = i % 3, a = s * (0.55 + n * 0.62);
      let p: [number, number, number] = [Math.sin(a) * 1.2, 0.7, Math.cos(a) * 1.2];
      for (let k = 1; k <= 5; k++) {
        const t = k / 5, r = 1.2 + t * (2 - n * 0.12);
        const q: [number, number, number] = [Math.sin(a + t * 0.35 * s) * r, 0.55 + Math.sin(t * 2.5) * (0.6 + n * 0.85), Math.cos(a + t * 0.35 * s) * r];
        arms.push(capsule(p, q, 0.44 - t * 0.27 + 0.05, 0.44 - t * 0.27)); p = q;
      }
    }
    const strands = (x: number, y: number, z: number) => Math.sin(Math.atan2(x, z) * 17 + y * 2.6 + Math.sin(y * 2.2) * 2) * 0.05;
    const raw = blend(0.3, ellipsoid(0, 2.3, 0, 1.65, 1.95, 1.5), ellipsoid(0, 0.5, 0, 1.7, 0.6, 1.5), ...arms);
    const c0 = new Color(0x2b1a3d), c1 = new Color(0x6d4a8f), c2 = new Color(0xc08ae0);
    return fuse(
      sculpt((x, y, z) => raw(x, y, z) - strands(x, y, z), { bounds: [-3.9, -0.4, -2.6, 3.9, 4.7, 3.9], cell: 0.13, ao: 0.75, aoDistance: 0.4,
        color: (x, y, z, out) => out.copy(c0).lerp(c1, 0.5 + 10 * strands(x, y, z)).lerp(c2, Math.max(0, (y - 2.6) / 4)) }),
      ...face(2.55, 1.28, 0.9, 0x1a0d28),
      // Lost hairpin and rubber band.
      tinted(new BoxGeometry(0.95, 0.17, 0.12), 0xff4fa0, place(0.75, 3.85, 0.85, -0.7, 0.3, -0.5)), orb(0.22, 0xffe45c, 0.42, 4.05, 0.85),
      tinted(new TorusGeometry(0.42, 0.09, 8, 20), 0x35f0c0, place(-0.95, 3.75, 0.5, 0.9, 0.5, 0)),
    );
  }
  // clog: everything that ever went down the drain.
  const lumps = [...Array(14)].map((_, i) => {
    const a = i * 2.4, h = (i / 14) * 3.6;
    return sphere(Math.cos(a) * (2.5 - h * 0.5), 0.5 + h, Math.sin(a) * (1.9 - h * 0.4), 0.75 - h * 0.06);
  });
  const heap = flatBottom(blend(0.4, ellipsoid(0, 1.6, 0, 2.7, 1.9, 2.1), ellipsoid(0, 3.4, 0, 1.75, 1.6, 1.45), ellipsoid(0, 0.15, 0, 3.5, 0.35, 2.9), ...lumps,
    capsule([2.1, 2.3, 0.6], [3.3, 2.9, 1.5], 0.6, 0.5), capsule([-2.1, 2.3, 0.6], [-3.3, 1.7, 1.7], 0.6, 0.52)), 0, 0.1);
  const sock = join(capsule([-1.35, 5.4, 0.1], [-1.2, 4.3, 0.35], 0.42, 0.42), capsule([-1.2, 4.3, 0.35], [-1.75, 3.95, 0.95], 0.42, 0.36), 0.2);
  const red = new Color(0xe5304a), white = new Color(0xffffff);
  return fuse(
    sculpt(carve(heap, ellipsoid(0, 2.15, 2.6, 1.35, 0.6, 1), 0.2), { bounds: [-4.1, -0.2, -3.2, 4.1, 5.4, 3.2], cell: 0.16, color: ramp(0x1d4a3e, 0x4f9c3f, 0xc4e85a, 5), ao: 0.8, aoDistance: 0.5 }),
    ...face(3.5, 1.32, 1.05, 0x12302a, false),
    orb(1, 0x20082a, 0, 2.15, 1.55, 1.3, 0.6, 0.5), orb(0.5, 0xff5a7d, 0.1, 1.9, 1.85, 1.35, 0.5, 0.6),
    ...[-0.95, -0.5, 0, 0.5, 0.95].map((x, i) => tinted(new ConeGeometry(0.16, 0.45, 6), i === 1 ? 0xffd23c : 0xfff6d8, place(x, 2.52 - Math.abs(x) * 0.12, 1.98, Math.PI))),
    sculpt(sock, { bounds: [-2.5, 3.4, -0.6, -0.5, 6.1, 1.6], cell: 0.075, ao: 0.4, color: (_x, y, _z, out) => out.copy(red).lerp(white, Math.max(0, Math.min(1, 0.5 - Math.sin(y * 9) * 4))) }),
    // Toothbrush.
    tinted(new CylinderGeometry(0.13, 0.17, 3, 10), 0x2fd3ff, place(1.75, 4.9, -0.1, 0, 0, -0.5)),
    tinted(new BoxGeometry(0.34, 1, 0.3), 0x2fd3ff, place(2.62, 6.5, -0.1, 0, 0, -0.5)),
    tinted(new BoxGeometry(0.42, 0.85, 0.27), 0xffffff, place(2.3, 6.68, -0.1, 0, 0, -0.5)),
    // Tin can crown.
    tinted(new CylinderGeometry(0.62, 0.62, 1.05, 24), 0xd3dbe6, place(0.1, 5.25, 0, 0.1, 0, 0.12)),
    tinted(new CylinderGeometry(0.64, 0.64, 0.6, 24), 0xff7a1a, place(0.1, 5.25, 0, 0.1, 0, 0.12)),
  );
}
