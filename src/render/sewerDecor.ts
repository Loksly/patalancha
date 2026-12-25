/**
 * La Alcantarilla: what stands on the lime lake under the brick vaults. A sweet shop with the lights
 * off: purple brick, copper pipes, mushrooms, paper boats and the ducks who were lost down a plughole.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, ExtrudeGeometry, LatheGeometry, RingGeometry, Shape, SphereGeometry, TorusGeometry, TubeGeometry,
  Vector2, Vector3,
} from 'three';
import { place } from './models';
import { fuse, tinted } from './sculpt';

const FLAT = Math.PI / 2;
const tube = (points: [number, number, number][], radius: number, segments = 24, around = 8): BufferGeometry =>
  new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), segments, radius, around);
const ball = (r: number, color: number, x: number, y: number, z: number, sx = 1, sy = sx, sz = sx): BufferGeometry =>
  tinted(new SphereGeometry(r, 12, 9), color, place(x, y, z, 0, 0, 0, sx, sy, sz));
const hash = (i: number, k: number): number => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

const BRICKS = [0x6a3390, 0x7c3ea4, 0x582a7c, 0x8a4aa8], MORTAR = 0x2a1248, COPPER = 0xc9763c, BRASS = 0xf0b060, DARK = 0x3a1c10;

/** A square pier of brick, course by course, with a stone cap. Its foot is at 0; its back is never seen. */
export function pier(height = 12): BufferGeometry {
  const parts: BufferGeometry[] = [tinted(new BoxGeometry(2.5, height, 2.5), MORTAR, place(0, height / 2, 0))];
  const course = 0.62;
  for (let row = 0; row < Math.floor(height / course); row++) {
    for (let i = 0; i < 2; i++) {
      const x = -0.66 + i * 1.32 + (row % 2 ? 0.32 : -0.32), w = 1.2;
      parts.push(tinted(new BoxGeometry(w, course - 0.1, 0.12), BRICKS[Math.floor(hash(row, i) * 4)]!, place(x, row * course + 0.32, 1.27)));
      for (const side of [-1.27, 1.27]) parts.push(tinted(new BoxGeometry(0.12, course - 0.1, w), BRICKS[Math.floor(hash(row + 40, i + side) * 4)]!, place(side, row * course + 0.32, x)));
    }
  }
  parts.push(tinted(new BoxGeometry(3.2, 0.7, 3.2), 0x5e3478, place(0, height + 0.2, 0)), tinted(new BoxGeometry(2.8, 0.35, 2.8), 0x341650, place(0, height - 0.3, 0)));
  return fuse(...parts);
}

/** Half a ring of brick from one side of the channel to the other; origin midway between its feet. */
export function arch(radius: number): BufferGeometry {
  const parts: BufferGeometry[] = [], count = 46;
  for (let i = 0; i <= count; i++) {
    const a = (i / count) * Math.PI;
    parts.push(tinted(new BoxGeometry(1.5, (radius * Math.PI) / count - 0.12, 1.6), BRICKS[i % 4]!, place(Math.cos(a) * radius, Math.sin(a) * radius, 0, 0, 0, a)));
  }
  return fuse(...parts);
}

/** A fat copper pipe that rises from the lake and turns its mouth towards whoever is coming. */
export function pipeElbow(): BufferGeometry {
  const parts: BufferGeometry[] = [
    tinted(tube([[0, 0, -2.6], [0, 6, -2.6], [0, 8.2, -2.1], [0, 9, -0.8], [0, 9, 0.6]], 1.35, 28, 14), COPPER),
    tinted(new TorusGeometry(1.45, 0.3, 8, 20), BRASS, place(0, 9, 0.7)),
    // The dark inside.
    tinted(new CircleGeometry(1.3, 20), 0x12061e, place(0, 9, 0.66)),
  ];
  for (const y of [2, 5]) parts.push(tinted(new TorusGeometry(1.4, 0.2, 6, 18), BRASS, place(0, y, -2.6, FLAT)));
  return fuse(...parts);
}

/** Two round eyes, side by side, to sit in the mouth of a pipe. Drawn as lamps. */
export function eyes(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const x of [-0.46, 0.46]) parts.push(ball(0.34, 0xfff6c0, x, 0, 0, 1, 1.15, 0.45), ball(0.14, 0x140a24, x * 0.9, -0.03, 0.16, 1, 1.2, 0.5));
  return fuse(...parts);
}

/** The jet a pipe spits: a lime arc from a mouth at the origin down into the lake, `drop` below. */
export function jet(drop = 9): BufferGeometry {
  const parts: BufferGeometry[] = [
    tinted(tube([[0, 0, 0], [0, -0.3, 1.4], [0, -2, 2.6], [0, -5, 3.3], [0, -drop, 3.6]], 0.34, 24, 8), 0x8ce018),
    tinted(tube([[0.35, 0.1, 0], [0.5, -0.5, 1.5], [0.35, -3, 3], [0.6, -drop, 3.9]], 0.14, 20, 5), 0xc8f860),
    tinted(tube([[-0.3, 0, 0], [-0.45, -0.9, 1.6], [-0.3, -3.6, 2.8], [-0.55, -drop, 3.2]], 0.12, 20, 5), 0xc8f860),
  ];
  // Drops torn off it.
  for (let i = 1; i < 8; i++) parts.push(ball(0.12 + hash(i, 4) * 0.14, 0xc8f860, (hash(i, 6) - 0.5) * 1.4, -((i / 8) ** 2) * drop - 0.3, 1 + (i / 8) * 2.8 + hash(i, 7) * 0.5, 1, 1.5, 1));
  for (let i = 0; i < 9; i++) parts.push(ball(0.5 + hash(i, 1) * 0.5, 0xd8ff70, (hash(i, 2) - 0.5) * 2.4, -drop + 0.1, 3.6 + (hash(i, 3) - 0.5) * 2.4, 1, 0.45, 1));
  return fuse(...parts);
}

/** The stems of a clump of mushrooms; `shrooms` are the caps that go on them, x, height, z and size. */
const CLUMP = [[0, 8.4, 0, 2.6], [2.6, 5.6, 1, 1.6], [-2.2, 4.4, 1.4, 1.25], [0.8, 3.2, 2.6, 0.9]] as const;
export function stems(): BufferGeometry {
  const parts: BufferGeometry[] = [tinted(new SphereGeometry(3.2, 16, 10, 0, Math.PI * 2, 0, FLAT), 0x3a1c60, place(0, -0.2, 0.6, 0, 0, 0, 1.25, 0.45, 1.1))];
  for (const [x, h, z, r] of CLUMP) {
    parts.push(tinted(tube([[x * 0.6, 0, z * 0.6], [x * 0.9, h * 0.5, z * 0.85], [x, h, z]], r * 0.24, 10, 8), 0xf4e4d0));
    parts.push(tinted(new TorusGeometry(r * 0.32, r * 0.08, 5, 12), 0xd8b8e8, place(x, h - r * 0.55, z, FLAT)));
  }
  return fuse(...parts);
}

export function caps(): BufferGeometry {
  const parts: BufferGeometry[] = [], colors = [0xff5a78, 0x30e0d8, 0xffa02c, 0xff5a78];
  for (const [n, [x, h, z, r]] of CLUMP.entries()) {
    const color = colors[n]!;
    parts.push(tinted(new SphereGeometry(r, 18, 9, 0, Math.PI * 2, 0, FLAT), color, place(x, h - 0.15, z, 0, 0, 0, 1, 0.72, 1)));
    parts.push(tinted(new CircleGeometry(r, 18), 0xffd8c0, place(x, h - 0.15, z, FLAT)));
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4, up = 0.35 + hash(i, r) * 0.45;
      parts.push(ball(r * 0.13, 0xffffff, x + Math.cos(a) * Math.cos(up) * r, h - 0.15 + Math.sin(up) * r * 0.72, z + Math.sin(a) * Math.cos(up) * r, 1, 0.6, 1));
    }
  }
  return fuse(...parts);
}

/** Where the lantern stands on a ledge and on a boat, to one side of the ducks. */
export const LANTERN_X = 1.45, BOAT_LANTERN_X = 1.6;
function lanternPole(deck: number, x: number): BufferGeometry[] {
  const at = (y: number, z: number, rx = 0) => place(x, deck + y * 0.9, z * 0.9, rx, 0, 0, 0.9);
  return [
    tinted(new CylinderGeometry(0.08, 0.08, 2.6, 6), DARK, at(1.3, -0.35)),
    tinted(new CylinderGeometry(0.06, 0.06, 0.5, 6), DARK, at(2.55, -0.15, FLAT)),
    tinted(new ConeGeometry(0.5, 0.32, 8), COPPER, at(2.55, 0.05)),
    tinted(new CylinderGeometry(0.34, 0.3, 0.1, 8), COPPER, at(1.6, 0.05)),
  ];
}

type Point = [number, number, number];
/** A flat piece of paper, seen from both sides. */
function fold(color: number, a: Point, b: Point, c: Point): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...b]), 3));
  g.computeVertexNormals();
  return tinted(g, color);
}

/**
 * A folded paper boat: a long hull with its prow and stern turned up, a crease down the middle and the
 * pointed fold standing amidships, which is what says "paper" from above. The deck is at 0.6. `bare`,
 * it has nothing in the middle, for somebody to sit there, and no lantern.
 */
export function paperBoat(bare = false): BufferGeometry {
  const white = 0xe8e2f8, shade = 0xa99ad0, deep = 0x7c6cab;
  const bow: Point = [3.1, 1.75, 0], stern: Point = [-3.1, 1.75, 0], keel: Point = [0, 0.45, 0];
  const parts: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const rail: Point = [0, 0.95, side * 1.5], front: Point = [1.6, 0, 0], back: Point = [-1.6, 0, 0];
    // The hull outside, then the two sloping halves of the hold.
    parts.push(fold(white, stern, rail, back), fold(shade, back, rail, front), fold(white, front, rail, bow));
    parts.push(fold(side > 0 ? shade : deep, bow, rail, keel), fold(side > 0 ? deep : shade, keel, rail, stern));
  }
  if (!bare) for (const side of [-1, 1]) parts.push(fold(side > 0 ? white : shade, [-0.45, 0.5, side * 0.75], [1.15, 0.5, side * 0.75], [0.35, 2.3, 0]));
  parts.push(tinted(tube([[-3.1, 1.75, 0], [-1.4, 0.55, 0], [0, 0.48, 0], [1.4, 0.55, 0], [3.1, 1.75, 0]], 0.07, 20, 5), deep));
  return fuse(...parts, ...(bare ? [] : lanternPole(0.6, BOAT_LANTERN_X)));
}

/** A ledge of brick on a corbel, high on a post, for a lost duck to wait on. Its top is at 7. */
export function ledge(): BufferGeometry {
  const parts: BufferGeometry[] = [tinted(new CylinderGeometry(0.5, 0.8, 6.4, 8), 0x4a2070, place(0, 3.2, 0))];
  for (let i = 0; i < 5; i++) parts.push(tinted(new BoxGeometry(0.72, 0.5, 2.3), BRICKS[i % 4]!, place((i - 2) * 0.76, 6.72, 0)));
  parts.push(tinted(new BoxGeometry(2.6, 0.4, 1.6), MORTAR, place(0, 6.3, 0)), ...lanternPole(7, LANTERN_X));
  return fuse(...parts);
}

export const lanternGlass = (): BufferGeometry => fuse(tinted(new SphereGeometry(0.42, 10, 8), 0xffc860, place(0, 0, 0.05, 0, 0, 0, 1, 1.15, 1)));

/** Small mushrooms, to finish off the top of a pier. */
export function tuft(): BufferGeometry {
  const parts: BufferGeometry[] = [], colors = [0xff5a78, 0x30e0d8, 0xffa02c];
  for (const [n, [x, h, z, r]] of ([[-0.35, 1.3, -0.2, 0.95], [0.8, 0.8, 0.3, 0.65], [-0.1, 0.6, 0.85, 0.5]] as const).entries()) {
    parts.push(tinted(new CylinderGeometry(r * 0.18, r * 0.26, h, 8), 0xc8b4c0, place(x, h / 2, z)));
    parts.push(tinted(new SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, FLAT), colors[n]!, place(x, h - 0.05, z, 0, 0, 0, 1, 0.72, 1)));
    for (let i = 0; i < 4; i++) parts.push(ball(r * 0.14, 0xffffff, x + Math.cos(i * 2.4) * r * 0.62, h - 0.05 + r * 0.55, z + Math.sin(i * 2.4) * r * 0.62, 1, 0.6, 1));
  }
  return fuse(...parts);
}

/** A soft round of light lying flat, bright in the middle and gone at the rim: added on, never a lamp. */
export function halo(): BufferGeometry {
  const g = new RingGeometry(0.001, 1, 20, 4).rotateX(-FLAT), at = g.getAttribute('position');
  tinted(g, 0);
  const color = g.getAttribute('color');
  for (let i = 0; i < at.count; i++) {
    const k = Math.max(0, 1 - Math.hypot(at.getX(i), at.getZ(i))) ** 2;
    color.setXYZ(i, k, k, k);
  }
  return g;
}

/** A red hand wheel for the side of the channel. It turns about +Y at its own origin. */
export function valve(): BufferGeometry {
  const red = 0xff2a3c, parts: BufferGeometry[] = [
    tinted(new TorusGeometry(0.72, 0.16, 8, 20), red, place(0, 0.62, 0, FLAT)),
    tinted(new CylinderGeometry(0.18, 0.18, 0.7, 8), COPPER, place(0, 0.3, 0)),
    tinted(new CylinderGeometry(0.24, 0.24, 0.16, 8), BRASS, place(0, 0.68, 0)),
  ];
  for (let i = 0; i < 4; i++) parts.push(tinted(new CylinderGeometry(0.08, 0.08, 1.4, 6), red, place(0, 0.62, 0, FLAT, 0, (i * Math.PI) / 4)));
  return fuse(...parts);
}

/** A clamp round the copper edge of the channel. */
export const clamp = (): BufferGeometry => fuse(
  tinted(new TorusGeometry(0.72, 0.12, 6, 20), BRASS),
  tinted(new BoxGeometry(0.34, 0.26, 0.5), 0xffd890, place(0, 0.8, 0)));

/** The geyser: a ring of purple stones round the pool, `a` by `b` across and along, with a lime lip. */
export function geyserRim(a: number, b: number): BufferGeometry {
  const parts: BufferGeometry[] = [], count = 26;
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2, size = 0.46 + hash(i, 5) * 0.2;
    parts.push(tinted(new DodecahedronGeometry(size), i % 2 ? 0x6a3390 : 0x9a60b8, place(Math.cos(t) * (a + 0.2), 0.1, Math.sin(t) * (b + 0.2), hash(i, 8) * 3, hash(i, 9) * 3, 0, 1, 0.72, 1)));
  }
  const points = Array.from({ length: 40 }, (_, i) => new Vector3(Math.cos((i / 40) * Math.PI * 2) * (a - 0.22), 0.24, Math.sin((i / 40) * Math.PI * 2) * (b - 0.22)));
  parts.push(tinted(new TubeGeometry(new CatmullRomCurve3(points, true), 72, 0.14, 6, true), 0xa8ff20));
  return fuse(...parts);
}

/** The column of froth the geyser lifts the flock on: a unit high and a unit across, open at both ends. */
export function froth(): BufferGeometry {
  return new LatheGeometry([[1.08, 0], [0.86, 0.3], [0.8, 0.62], [0.9, 0.86], [1, 1]].map(([x, y]) => new Vector2(x, y)), 28);
}

/** A spout of the geyser: the same unit of height, ending in a head of froth that falls outwards. */
export function spout(): BufferGeometry {
  return new LatheGeometry([[1.3, 0], [0.7, 0.35], [0.62, 0.72], [0.9, 0.86], [1.9, 0.9], [2.1, 0.97], [1.3, 1.05], [0.01, 1.08]].map(([x, y]) => new Vector2(x, y)), 18);
}

/**
 * The islet of a fork down here: a prow of purple stone edged in copper, with mushrooms along its back.
 * Its point faces whoever arrives, at the origin, and it runs 10 units on.
 */
export function stoneIslet(): BufferGeometry {
  const slab = (w: number, from: number, to: number, depth: number): BufferGeometry => {
    const shape = new Shape(), mid = from + (to - from) * 0.6;
    shape.moveTo(0, from);
    shape.bezierCurveTo(w * 0.5, from + 1.2, w, mid - 2.4, w, mid);
    shape.bezierCurveTo(w, to - 1, w * 0.55, to, 0, to);
    shape.bezierCurveTo(-w * 0.55, to, -w, to - 1, -w, mid);
    shape.bezierCurveTo(-w, mid - 2.4, -w * 0.5, from + 1.2, 0, from);
    // Drawn in (x, forward) and laid flat: forward becomes -z.
    return new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 2, curveSegments: 16 }).rotateX(-FLAT);
  };
  const parts = [
    tinted(slab(1.55, 0, 10.4, 0.3), COPPER, place(0, -0.1, 0)),
    tinted(slab(1.28, 0.6, 9.9, 0.3), 0x5e3478, place(0, 0.2, 0)),
  ];
  for (const [z, size] of [[-4, 0.8], [-6.4, 1], [-8.6, 0.6]] as const) parts.push(tuft().scale(size, size, size).translate(0, 0.6, z));
  return fuse(...parts);
}
