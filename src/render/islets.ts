/** The islets at the mouth of a fork: its point faces whoever arrives, at the origin, and each runs some 10 units on. */
import { type BufferGeometry, CylinderGeometry, ExtrudeGeometry, Matrix4, Shape, SphereGeometry, TorusGeometry } from 'three';
import { ISLETS3 } from '../sim/leap';
import { place } from './models';
import { fuse, tinted } from './sculpt';
import { stoneIslet } from './sewerDecor';

export type IsletKind = 'sand' | 'board' | 'stone';
/** With three ways, how much narrower each. */
const ISLE3 = 0.5;

const drop = (w: number, from: number, to: number) => {
  const shape = new Shape(), mid = from + (to - from) * 0.62;
  shape.moveTo(0, from);
  shape.bezierCurveTo(w * 0.5, from + 1.2, w, mid - 2.4, w, mid);
  shape.bezierCurveTo(w, to - 1, w * 0.55, to, 0, to);
  shape.bezierCurveTo(-w * 0.55, to, -w, to - 1, -w, mid);
  shape.bezierCurveTo(-w, mid - 2.4, -w * 0.5, from + 1.2, 0, from);
  return shape;
};
// Drawn in (x, forward) and laid flat: forward becomes -z.
const slab = (w: number, from: number, to: number, depth: number, bevel: number) =>
  new ExtrudeGeometry(drop(w, from, to), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 4, curveSegments: 20 }).rotateX(-Math.PI / 2);

/** A round-backed islet of sand and grass, its point facing whoever arrives, with a palm and a float. */
function sandIslet(): BufferGeometry {
  const parts = [
    tinted(slab(1.55, 0, 10.5, 0.3, 0.3), 0xffd98a, place(0, -0.15, 0)),
    tinted(slab(1, 2.6, 9.8, 0.4, 0.35), 0x5fd15a, place(0, 0.25, 0)),
    tinted(new TorusGeometry(0.62, 0.26, 12, 24), 0xff4f6e, place(0.15, 0.85, -3.2, Math.PI / 2.3)),
    tinted(new SphereGeometry(0.6, 18, 14), 0x47c94f, place(-0.35, 1, -8.6)),
    tinted(new CylinderGeometry(0.13, 0.2, 2.8, 10), 0xc98a3f, place(0.1, 2.2, -6.4, 0, 0, -0.14)),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push(tinted(new SphereGeometry(0.65, 12, 8), i % 2 ? 0x2fbf71 : 0x47d98a, place(0.3 + Math.cos(a) * 0.95, 3.6, -6.4 + Math.sin(a) * 0.95, 0.5 * Math.sin(a), 0, -0.5 * Math.cos(a), 1.45, 0.22, 0.65)));
  }
  return fuse(...parts);
}

/** The same islet in La Cocina: a chopping board, half a lemon on it and mint standing where the palm was. */
function cuttingBoard(): BufferGeometry {
  const parts = [
    tinted(slab(1.55, 0, 10.5, 0.35, 0.18), 0xb8763a, place(0, -0.1, 0)),
    tinted(slab(1.2, 1.2, 9.9, 0.1, 0.06), 0xe0a860, place(0, 0.38, 0)),
    tinted(new TorusGeometry(0.34, 0.11, 8, 20), 0x6e3d18, place(0, 0.55, -9.3, Math.PI / 2)),
  ];
  // Half a lemon, cut face up and tipped towards whoever arrives.
  const lemon = place(0, 1, -3.4, 0.35);
  const piece = (g: Parameters<typeof tinted>[0], color: number, y = 0) => parts.push(tinted(g, color, lemon.clone().multiply(place(0, y, 0))));
  piece(new SphereGeometry(1.15, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0xffd21a);
  piece(new CylinderGeometry(1.15, 1.15, 0.1, 32), 0xffd21a);
  piece(new CylinderGeometry(0.99, 0.99, 0.12, 32), 0xfffbe8, 0.02);
  for (let i = 0; i < 8; i++) piece(new CylinderGeometry(0.87, 0.87, 0.14, 6, 1, false, i * (Math.PI / 4) + 0.07, Math.PI / 4 - 0.14), 0xffe866, 0.04);
  parts.push(tinted(new CylinderGeometry(0.09, 0.15, 3.6, 8), 0x3c9a4e, place(0, 2.2, -6.6, 0, 0, -0.08)));
  // Pairs of leaves, each pair turned across the one below and smaller, and a bud of three on top.
  const leaf = (x: number, y: number, turn: number, lift: number, size: number, color: number) => {
    const out = place(x, y, -6.6, 0, turn).multiply(place(0, 0, 0, 0, 0, lift)).multiply(place(size * 0.75, 0, 0));
    parts.push(tinted(new SphereGeometry(1, 14, 10), color, out.multiply(new Matrix4().makeScale(size * 0.8, size * 0.14, size * 0.5))));
  };
  [[1.4, 1.25], [2.4, 1.05], [3.3, 0.85]].forEach(([y, size], i) => {
    for (const side of [0, Math.PI]) leaf(y! * 0.04 - 0.1, y!, side + 0.5 + i * 1.57, 0.35, size!, i % 2 ? 0x4cc56a : 0x37ab58);
  });
  for (let i = 0; i < 3; i++) leaf(0.15, 3.95, i * 2.1, 0.9, 0.55, 0x6fdc84);
  return fuse(...parts);
}

/** With three ways there are `two`, as one shape. */
export function isletGeometry(kind: IsletKind, two = false): BufferGeometry {
  const one = kind === 'sand' ? sandIslet() : kind === 'board' ? cuttingBoard() : stoneIslet();
  if (!two) return one;
  const pair = fuse(...[-ISLETS3, ISLETS3].map((x) => one.clone().applyMatrix4(new Matrix4().makeScale(ISLE3, 0.8, 0.85).setPosition(x, 0, 0))));
  one.dispose();
  return pair;
}
