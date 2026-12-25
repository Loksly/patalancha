/**
 * Pelukraken in pieces: every hair ever lost in the pool, woken up in a very bad mood. A great eggplant
 * mop with streaks that glow, two big eyes under the fringe, yellow hairpins, diving goggles and a
 * flowered swim cap far too small for it. Looks towards +Z (the player), standing on the water at y = 0.
 */
import { BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Matrix4, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { place } from './models';
import { blend, ellipsoid, flatBottom, fuse, sculpt, sphere, tinted } from './sculpt';

export const HAIR = 0x4a1666, HAIR_BRIGHT = 0xbb55d8, HAIR_DARK = 0x2a0b3e, HAIR_LIT = 0x8a37a8, PINK = 0xff3fa8, TURQUOISE = 0x22e6e0, PIN = 0xffd21e;
const WHITE = 0xffffff, INK = 0x170a22, LIP = 0xff4f8b;
type V = [number, number, number];

const ball = (r: number, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 14) =>
  tinted(new SphereGeometry(r, seg, Math.max(6, seg - 4)), color, place(x, y, z, 0, 0, 0, sx, sy, sz));
const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const curve = (path: V[]) => new CatmullRomCurve3(path.map((p) => new Vector3(...p)));

/** A lock of hair along a path: a tube thinning to nothing, with a round end where it starts. */
function lock(path: V[], radius: number, color: number, tip = 0.2): BufferGeometry {
  const c = curve(path), steps = path.length * 4, sides = 5;
  const tube = new TubeGeometry(c, steps, radius, sides, false);
  const at = tube.getAttribute('position'), p = new Vector3(), centre = new Vector3();
  for (let i = 0; i <= steps; i++) {
    c.getPointAt(i / steps, centre);
    const k = 1 - (1 - tip) * (i / steps);
    for (let j = 0; j <= sides; j++) {
      const n = i * (sides + 1) + j;
      p.fromBufferAttribute(at, n).sub(centre).multiplyScalar(k).add(centre);
      at.setXYZ(n, p.x, p.y, p.z);
    }
  }
  const [a, b] = [path[0]!, path[path.length - 1]!];
  return fuse(tinted(tube, color), ball(radius, color, ...a, 1, 1, 1, 7), ball(radius * tip, color, ...b, 1, 1, 1, 4));
}

/** A spiral of hair: what a braid turns into once it comes undone. */
export function curl(from: V, to: V, wide: number, turns: number, radius: number, color: number): BufferGeometry {
  const a = new Vector3(...from), along = new Vector3(...to).sub(a);
  const side = new Vector3(0, 0, 1).cross(along);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  const other = along.clone().normalize().cross(side);
  const path: V[] = [];
  const n = Math.ceil(turns * 6);
  for (let i = 0; i <= n; i++) {
    const t = i / n, turn = t * turns * Math.PI * 2, r = wide * Math.min(1, t * 3) * (1 - t * 0.35);
    const p = a.clone().addScaledVector(along, t).addScaledVector(side, Math.cos(turn) * r).addScaledVector(other, Math.sin(turn) * r);
    path.push([p.x, p.y, p.z]);
  }
  return lock(path, radius, color, 0.35);
}

/** The middle of the mop, on whose surface everything else is pinned. */
const MOP = { y: 2.5, rx: 3.3, ry: 2.75, rz: 2.15 };
/** A point of the mop: `a` round it from the front, `h` up from its middle (-1..1), `out` times its size. */
const on = (a: number, h: number, out = 1): V => {
  const r = Math.sqrt(Math.max(0, 1 - h * h));
  return [Math.sin(a) * r * MOP.rx * out, MOP.y + h * MOP.ry * out, Math.cos(a) * r * MOP.rz * out];
};

export function krakenMop(): BufferGeometry {
  const rand = random(31);
  const curls = [...Array(16)].map((_, i) => {
    const a = i * 2.4, h = -0.35 + (i / 15) * 1.25;
    const [x, y, z] = on(a, Math.min(0.95, h), 0.9);
    return sphere(x, y, Math.min(z, 0.9), 0.55 + rand() * 0.45);
  });
  const heap = flatBottom(blend(0.5, ellipsoid(0, MOP.y, 0, MOP.rx, MOP.ry, MOP.rz), ellipsoid(0, 0.35, -0.2, 4.3, 0.85, 2.7), ...curls), 0, 0.15);
  const strands = (x: number, y: number, z: number) => Math.sin(Math.atan2(x, z) * 23 + y * 2.4 + Math.sin(y * 2.1 + x) * 2) * 0.055;
  const c0 = new Color(HAIR_DARK), c1 = new Color(HAIR), c2 = new Color(HAIR_LIT);
  return sculpt((x, y, z) => heap(x, y, z) - strands(x, y, z), {
    bounds: [-4.8, -0.2, -3.4, 4.8, 6.4, 3.3], cell: 0.26, ao: 0.6, aoDistance: 0.45,
    color: (x, y, z, out) => out.copy(c0).lerp(c1, 0.55 + 9 * strands(x, y, z)).lerp(c2, Math.max(0, (y - 3.2) / 3)),
  });
}

/** Locks lying all over the mop, parted on top and curling up at the ends: hair, not a jelly. */
export function krakenTresses(): BufferGeometry {
  const rand = random(131), out: BufferGeometry[] = [];
  for (let i = 0; i < 30; i++) {
    // Round the sides and the back; the face is left clear.
    const a = (i % 2 ? 1 : -1) * (0.92 + (Math.floor(i / 2) / 14) * 2.2), bend = (rand() - 0.5) * 0.35;
    const flick = (a < 0 ? -1 : 1) * (0.7 + rand() * 0.8), low = -0.35 - rand() * 0.3, end = on(a + bend, low, 1.24);
    out.push(lock([on(a * 0.45, 0.97, 0.99), on(a * 0.85, 0.66, 1.04), on(a + bend, 0.18, 1.06), end, [end[0] + flick, end[1] + 0.35 + rand() * 0.9, end[2] + 0.15]], 0.3 + rand() * 0.12, [HAIR_LIT, HAIR, HAIR_BRIGHT, HAIR_DARK][i % 4]!, 0.08));
  }
  return fuse(...out);
}

/** The streaks that glow, drawn unlit: they and the edge of light are how he is seen at night. */
export function krakenStreaks(): BufferGeometry {
  const rand = random(77), out: BufferGeometry[] = [];
  // Falling from the crown down the flanks and the back of the head, never across the face.
  const angles = [-2.6, -1.9, -1.35, -1.02, 1.02, 1.35, 1.9, 2.6];
  angles.forEach((a, i) => {
    const color = i % 2 ? PINK : TURQUOISE, lean = (rand() - 0.5) * 0.5;
    out.push(lock([on(a * 0.5, 0.94, 1.02), on(a * 0.85 + lean, 0.6, 1.07), on(a + lean * 0.3, 0.12, 1.1), on(a - lean, -0.36, 1.1), on(a + lean, -0.66, 1.26)], 0.16, color, 0.25));
  });
  // Loose ends lapping on the water.
  for (let i = 0; i < 6; i++) {
    const k = i % 2 ? 1 : -1, x = k * (2.2 + rand() * 1.6), z = 1.4 - Math.floor(i / 2) * 1.4;
    out.push(lock([[x, 0.6, z], [x + k * 0.9, 0.25, z + 0.7], [x + k * 1.7, 0.12, z + 0.3], [x + k * 2.1, 0.45, z + 0.6]], 0.12, i % 3 ? TURQUOISE : PINK));
  }
  return fuse(...out);
}

/** The fringe, which stops just above the eyes, and the great swept quiff he is so proud of. */
export function krakenFringe(): BufferGeometry {
  const out: BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8 - 0.5, x = t * 4.2;
    out.push(lock([[x * 0.5, 5.05 - t * t, 1.0], [x * 0.85, 4.65 - t * t * 1.2, 2.15], [x * 1.05 - 0.14, 3.95 - t * t * 1.8, 2.55], [x * 1.18 - 0.45, 3.7 - t * t * 1.9, 2.5]], 0.34, i % 2 ? HAIR_LIT : HAIR_BRIGHT, 0.1));
  }
  out.push(
    lock([[-1.6, 4.55, 1.5], [-0.5, 5.6, 1.9], [0.9, 5.65, 1.85], [1.85, 4.95, 1.9], [1.45, 4.55, 2.2], [1.05, 4.75, 2.35]], 0.55, HAIR_LIT, 0.1),
    lock([[-1.2, 4.9, 1.4], [-0.1, 5.9, 1.5], [1.2, 5.75, 1.4], [1.8, 5.3, 1.5]], 0.28, PINK, 0.2),
    lock([[-1.4, 4.6, 1.95], [-0.4, 5.3, 2.35], [0.8, 5.3, 2.35], [1.5, 4.85, 2.4]], 0.13, TURQUOISE, 0.2),
  );
  return fuse(...out);
}

export const EYE = { x: 1.08, y: 2.75, z: 2.0, r: 0.82 };
export const eyeWhite = (): BufferGeometry => ball(EYE.r, WHITE, 0, 0, 0, 1, 1.1, 0.62, 20);
export const eyePupil = (): BufferGeometry => fuse(ball(0.4, INK, 0, 0, 0, 1, 1.12, 0.4, 20), ball(0.13, WHITE, 0.14, 0.17, 0.17), ball(0.06, WHITE, -0.13, -0.14, 0.18));
/** The upper lid: hair coloured, hinged on the middle of the eye. */
export const eyeLid = (): BufferGeometry => tinted(new SphereGeometry(EYE.r * 1.07, 26, 12, 0, Math.PI * 2, 0, Math.PI / 2), HAIR_LIT, place(0, 0, 0, 0, 0, 0, 1, 1.1, 0.68));
/** A shut eye, smiling: barely a lid, and a great sweep of lashes. */
export function eyeShut(k: number, lid = 0x6c2a8c): BufferGeometry {
  return fuse(
    ball(EYE.r * 0.94, lid, 0, 0, -0.22, 1, 1, 0.42, 26),
    // A pale edge under the lashes, or they would be lost on a lid as dark as they are.
    lock([[-0.7, -0.3, 0.14], [-0.36, 0.04, 0.32], [0, 0.15, 0.37], [0.36, 0.04, 0.32], [0.7, -0.3, 0.14]], 0.07, 0xe29bf5, 0.9),
    lock([[-0.74, -0.14, 0.14], [-0.38, 0.22, 0.32], [0, 0.34, 0.36], [0.38, 0.22, 0.32], [0.74, -0.14, 0.14]], 0.2, INK, 0.9),
    ...[0.22, 0.5, 0.74].map((t) => lock([[k * t, 0.34 - t * 0.62, 0.32], [k * (t + 0.18), 0.56 - t * 0.55, 0.36], [k * (t + 0.42), 0.66 - t * 0.6, 0.34]], 0.1, INK)),
  );
}
/** A shaggy brow, turned about its own middle. */
export const brow = (): BufferGeometry => fuse(
  lock([[-0.72, -0.06, 0], [-0.2, 0.12, 0.12], [0.3, 0.1, 0.12], [0.78, -0.1, 0]], 0.25, HAIR_DARK, 0.5),
  lock([[-0.5, 0.1, 0.1], [0, 0.3, 0.2], [0.45, 0.22, 0.14]], 0.09, PINK, 0.4),
);

export type Mouth = 'smug' | 'pout' | 'scream' | 'grit' | 'grin' | 'wail';
/** Where the mouth goes. */
export const MOUTH = { y: 1.35, z: 2.32 };
export function mouth(kind: Mouth): BufferGeometry {
  if (kind === 'smug') return fuse(
    lock([[-0.72, 0.12, 0], [-0.28, -0.2, 0.14], [0.28, -0.17, 0.16], [0.85, 0.3, 0]], 0.17, LIP, 0.75),
    ball(0.1, LIP, 0.92, 0.36, 0),
  );
  if (kind === 'pout') return fuse(
    ball(0.3, LIP, -0.2, 0.08, 0.12, 1, 0.75, 0.8), ball(0.3, LIP, 0.2, 0.08, 0.12, 1, 0.75, 0.8), ball(0.36, LIP, 0, -0.18, 0.1, 1, 0.65, 0.8),
  );
  if (kind === 'grit') return fuse(
    ball(0.85, INK, 0, 0, -0.12, 1.15, 0.45, 0.35, 22),
    ...[-0.62, -0.31, 0, 0.31, 0.62].map((x) => ball(0.19, 0xfff6e0, x, 0.02, 0.1, 0.85, 1.25, 0.7)),
  );
  if (kind === 'grin') return fuse(
    ball(1.0, INK, 0, -0.04, -0.14, 1.2, 0.62, 0.35, 24),
    ball(0.55, 0xff6f91, 0.05, -0.35, 0.02, 1.2, 0.55, 0.5),
    ...[-0.4, -0.13, 0.13, 0.4].map((x) => ball(0.18, 0xfff6e0, x * 1.4, 0.3, 0.12, 0.95, 1, 0.55)),
    lock([[-1.18, 0.1, 0], [-0.5, 0.45, 0.2], [0.5, 0.45, 0.2], [1.18, 0.1, 0]], 0.14, LIP, 0.9),
  );
  if (kind === 'scream') return fuse(
    ball(0.8, INK, 0, -0.18, -0.12, 0.95, 1.12, 0.4, 24),
    ball(0.42, 0xff6f91, 0, -0.72, 0.1, 1.15, 0.6, 0.5),
    tinted(new TorusGeometry(0.78, 0.16, 10, 30), LIP, place(0, -0.18, 0.1, 0, 0, 0, 0.98, 1.16, 1)),
  );
  // A wail: the corners turned right down and a wobbling lip.
  return fuse(
    ball(0.75, INK, 0, -0.28, -0.14, 1.2, 0.7, 0.35, 24),
    ball(0.4, 0xff6f91, 0, -0.62, 0.02, 1.3, 0.45, 0.5),
    lock([[-1.05, -0.65, 0.05], [-0.55, 0.1, 0.18], [-0.15, 0.22, 0.2], [0.2, 0.08, 0.2], [0.55, 0.24, 0.18], [1.05, -0.65, 0.05]], 0.17, LIP, 0.9),
  );
}
export const blush = (): BufferGeometry => ball(0.36, 0xff5cae, 0, 0, 0, 1.25, 0.6, 0.25);

/** A drop for an eye that can bear it no longer. */
export const tear = (): BufferGeometry => fuse(
  ball(0.27, 0x8fe6ff, 0, 0, 0, 1, 1, 0.8), tinted(new CylinderGeometry(0.02, 0.24, 0.45, 12), 0x8fe6ff, place(0, 0.29, 0)), ball(0.07, WHITE, 0.09, 0.06, 0.21),
);

/** A yellow hairpin, lying along x. */
export function hairpin(): BufferGeometry {
  return pin().scale(0.85, 0.85, 0.85);
}
function pin(): BufferGeometry {
  const leg = (y: number) => tinted(new CylinderGeometry(0.085, 0.085, 1.15, 8), PIN, place(0, y, 0, 0, 0, Math.PI / 2));
  return fuse(leg(0.13), leg(-0.13), tinted(new TorusGeometry(0.13, 0.085, 8, 12, Math.PI), PIN, place(0.575, 0, 0, 0, 0, -Math.PI / 2)), ball(0.17, PIN, -0.6, 0.13, 0), ball(0.14, PIN, -0.6, -0.13, 0));
}
/** Where the hairpins are worn, neat: (x, y, z, roll). */
export const PINS: [number, number, number, number][] = [
  [-2.5, 4.1, 1.6, 0.75], [-3.05, 2.85, 1.45, 0.3], [2.5, 4.1, 1.6, -0.75], [3.05, 2.85, 1.45, -0.3], [-1.75, 4.85, 1.75, 0.25], [2.0, 4.65, 1.8, -0.45],
];

/** Diving goggles pushed up on the forehead, strap and all. Centred between the two glasses. */
export function goggles(): BufferGeometry {
  const eye = (k: number) => [
    tinted(new TorusGeometry(0.46, 0.14, 7, 18), 0x10d8ff, place(k * 0.6, 0, 0, 0, 0, 0, 1.12, 0.95, 1)),
    ball(0.45, 0x123a7a, k * 0.6, 0, -0.08, 1.12, 0.95, 0.3, 12),
    lock([[k * 0.6 - 0.26, 0.06, 0.1], [k * 0.6 - 0.1, 0.24, 0.1], [k * 0.6 + 0.08, 0.27, 0.1]], 0.055, WHITE, 0.6),
    lock([[k * 1.05, 0, 0], [k * 1.75, 0.05, -0.35], [k * 2.2, 0, -0.95]], 0.1, 0x0c8fc0, 1),
  ];
  return fuse(...eye(-1), ...eye(1), ball(0.13, 0x10d8ff, 0, 0.04, 0, 1.6, 0.7, 0.7));
}

/** A flowered swim cap, a child's size. Sits with its rim at y = 0. */
export function cap(): BufferGeometry {
  const flower = (x: number, y: number, z: number, petal: number): BufferGeometry[] => {
    const n = new Vector3(x, y, z).normalize(), turn = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n));
    turn.setPosition(x, y, z);
    return [
      ...[0, 1, 2, 3, 4].map((i) => ball(0.17, petal, Math.cos(i * 1.257) * 0.2, Math.sin(i * 1.257) * 0.2, 0, 1, 1, 0.45, 7).applyMatrix4(turn)),
      ball(0.12, PIN, 0, 0, 0.08, 1, 1, 0.7, 7).applyMatrix4(turn),
    ];
  };
  return fuse(
    tinted(new SphereGeometry(0.9, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), 0xbff4ff, place(0, 0, 0, 0, 0, 0, 1, 1.05, 1)),
    tinted(new TorusGeometry(0.9, 0.11, 6, 24), WHITE, place(0, 0.03, 0, Math.PI / 2)),
    ...flower(0, 0.45, 0.82, PINK), ...flower(-0.66, 0.4, 0.55, 0xffffff), ...flower(0.68, 0.45, 0.52, 0xff8a3c), ...flower(-0.18, 0.95, 0.15, 0xff8a3c), ...flower(0.55, 0.8, -0.2, PINK), ...flower(-0.7, 0.6, -0.25, PINK),
    // The strap, dangling: it never fitted.
    lock([[-0.88, 0.05, 0.1], [-1.05, -0.45, 0.35], [-0.85, -0.85, 0.5]], 0.06, WHITE, 1),
  );
}

/** A bow, for the end of a braid and for the pompom. */
export function bow(color = PINK): BufferGeometry {
  const loop = (k: number) => [
    tinted(new TorusGeometry(0.36, 0.17, 10, 20), color, place(k * 0.46, 0.04, 0, 0, 0, k * 0.35, 1.15, 0.75, 0.8)),
    lock([[k * 0.1, -0.05, 0.05], [k * 0.32, -0.42, 0.14], [k * 0.55, -0.72, 0.1]], 0.14, color, 0.7),
  ];
  return fuse(...loop(-1), ...loop(1), ball(0.23, color, 0, 0, 0.08, 1, 1, 0.85));
}

/**
 * A plait along a path: plump bights laid left and right in turn, a streak of colour in one of them, an
 * elastic and a tuft at the end. It reads as a braid from the other end of the pool.
 */
export function braid(path: V[], radius: number, streak: number, ribbon?: number): BufferGeometry {
  const c = curve(path), length = c.getLength(), n = Math.max(6, Math.round(length / (radius * 0.6)));
  const out: BufferGeometry[] = [], p = new Vector3(), t = new Vector3(), side = new Vector3(), front = new Vector3(), q = new Quaternion();
  const basis = new Matrix4(), tilt = new Matrix4();
  for (let i = 0; i < n; i++) {
    const u = i / n, k = i % 2 ? 1 : -1, r = radius * (1 - u * 0.3);
    c.getPointAt(u, p);
    c.getTangentAt(u, t);
    side.set(0, 0, 1).cross(t);
    if (side.lengthSq() < 0.05) side.set(1, 0, 0);
    side.normalize();
    front.crossVectors(side, t).normalize();
    basis.makeBasis(side, t, front);
    basis.setPosition(p.addScaledVector(side, k * r * 0.34));
    tilt.makeRotationFromQuaternion(q.setFromAxisAngle(new Vector3(0, 0, 1), -k * 0.95));
    const color = i % 4 === 1 ? streak : i % 2 ? HAIR_LIT : HAIR_LIT;
    out.push(tinted(new SphereGeometry(r, 10, 7), color, basis.clone().multiply(tilt).scale(new Vector3(0.72, 1.22, 0.85))));
  }
  const end = c.getPointAt(1), way = c.getTangentAt(1), r = radius * 0.7;
  const wrap = new Matrix4().makeRotationFromQuaternion(q.setFromUnitVectors(new Vector3(0, 0, 1), way));
  wrap.setPosition(end.x, end.y, end.z);
  out.push(tinted(new TorusGeometry(r * 0.62, r * 0.4, 8, 18), streak === PINK ? TURQUOISE : PINK, wrap));
  side.set(0, 0, 1).cross(way);
  if (side.lengthSq() < 0.05) side.set(1, 0, 0);
  side.normalize();
  for (const k of [-1, 0, 1]) {
    const a = end.clone().addScaledVector(way, r * 0.2), b = a.clone().addScaledVector(way, radius * 1.5).addScaledVector(side, k * radius * 0.8), m = a.clone().lerp(b, 0.5).addScaledVector(side, k * radius * 0.45);
    out.push(lock([[a.x, a.y, a.z], [m.x, m.y, m.z], [b.x, b.y, b.z]], r * 0.55, k ? HAIR_LIT : streak, 0.05));
  }
  if (ribbon !== undefined) out.push(bow(ribbon).applyMatrix4(place(end.x, end.y + 0.35, end.z + 0.45, 0, 0, 0, 0.7)));
  return fuse(...out);
}

/**
 * Loose locks, few and fat so they break the outline even from the other end of the pool: up to `step`,
 * each step keeping those before it.
 */
export function strays(step: 1 | 2 | 3): BufferGeometry {
  // (angle round him, height, length); front ones first, out to the sides and over the top.
  const LOCKS: [number, number, number][][] = [
    [[-1.1, 0.82, 2.4], [1.45, 0.65, 2.5], [-0.3, 0.96, 2.1], [0.75, 0.93, 2]],
    [[-1.6, -0.05, 2.1], [1.55, 0.05, 2.2], [-1.2, 0.75, 2], [0.15, 0.96, 1.7], [1.35, 0.3, 1.9]],
    [[-1.9, 0.6, 2.2], [1.9, 0.75, 2.2], [-0.2, 0.9, 2.2], [-1.35, 0.55, 1.8], [1.2, 0.65, 2.3], [-0.9, 0.9, 1.9], [0.6, 0.93, 2]],
  ];
  const rand = random(1013), out: BufferGeometry[] = [];
  LOCKS.slice(0, step).flat().forEach(([a, h, length], i) => {
    const from = new Vector3(...on(a, h, 0.96));
    const way = from.clone().sub(new Vector3(0, MOP.y - 0.3, 0)).normalize();
    const to = from.clone().addScaledVector(way, length), color = [TURQUOISE, PINK, HAIR_BRIGHT, HAIR_BRIGHT][i % 4]!;
    if (i % 4 === 3) out.push(curl([from.x, from.y, from.z], [to.x, to.y, to.z], 0.45, 1.6, 0.24, color));
    else {
      // A kink half way, as only a hair that has given up can.
      const mid = from.clone().lerp(to, 0.55);
      mid.x += (rand() - 0.5) * 0.9;
      mid.y += 0.45;
      out.push(lock([[from.x, from.y, from.z], [mid.x, mid.y, mid.z], [to.x, to.y - 0.3, to.z]], 0.44, color, 0.22));
    }
  });
  return fuse(...out);
}

/** The second half of the fight: the cap gone and every hair on end, like the front row of a concert. */
export function wildHair(): BufferGeometry {
  const rand = random(271), out: BufferGeometry[] = [];
  for (let i = 0; i < 30; i++) {
    const a = -1.55 + (i % 15) * 0.222 + (rand() - 0.5) * 0.1, front = i < 15;
    const h = front ? 0.74 : 0.45;
    const from = new Vector3(...on(front ? a : a * 1.25, h, 0.9));
    if (!front) from.z -= 0.7;
    const way = new Vector3(Math.sin(a) * 1.05, Math.cos(a) + 0.45, front ? 0.12 : -0.15).normalize();
    const length = (front ? 1.6 : 2.4) + rand() * 1.1, side = new Vector3(way.y, -way.x, 0);
    const mid = from.clone().addScaledVector(way, length * 0.55).addScaledVector(side, (i % 2 ? 1 : -1) * 0.28), to = from.clone().addScaledVector(way, length);
    out.push(lock([[from.x, from.y, from.z], [mid.x, mid.y, mid.z], [to.x, to.y, to.z]], front ? 0.34 : 0.4, i % 4 === 1 ? PINK : i % 4 === 3 ? TURQUOISE : i % 2 ? HAIR_LIT : HAIR, 0.04));
  }
  return fuse(...out);
}

export function comb(): BufferGeometry {
  return fuse(
    tinted(new CylinderGeometry(0.2, 0.2, 2.5, 10), PINK, place(0, 0, 0, 0, 0, Math.PI / 2)),
    ball(0.2, PINK, -1.25, 0, 0), ball(0.2, PINK, 1.25, 0, 0),
    ...[...Array(9)].map((_, i) => tinted(new CylinderGeometry(0.085, 0.05, 0.85, 6), PINK, place(-1.08 + i * 0.27, -0.55, 0))),
  );
}
/** A hand mirror, glass towards +Z. */
export function mirror(): BufferGeometry {
  return fuse(
    tinted(new TorusGeometry(0.95, 0.19, 7, 22), PIN, place(0, 0, 0, 0, 0, 0, 0.92, 1.08, 1)),
    ball(0.95, 0x9fe8ff, 0, 0, -0.05, 0.92, 1.08, 0.12, 16),
    lock([[-0.5, 0.15, 0.1], [-0.25, 0.55, 0.1], [0.1, 0.68, 0.1]], 0.09, WHITE, 0.4),
    ball(0.09, WHITE, -0.55, -0.12, 0.1),
    tinted(new CylinderGeometry(0.17, 0.22, 1.1, 10), PIN, place(0, -1.6, 0)), ball(0.24, PIN, 0, -2.18, 0),
  );
}

/** What is left of it all in the end: a clean, fluffy pompom, delighted with life. Its middle is at y = 0. */
export function pompom(): BufferGeometry {
  const rand = random(9), tufts = [...Array(70)].map((_, i) => {
    const h = 1 - (2 * (i + 0.5)) / 70, r = Math.sqrt(1 - h * h), a = i * 2.4;
    return sphere(Math.cos(a) * r * 1.75, h * 1.6, Math.sin(a) * r * 1.6, 0.34 + rand() * 0.14);
  });
  const fluff = blend(0.12, sphere(0, 0, 0, 1.65), ...tufts);
  const low = new Color(0xc9a0ee), high = new Color(0xfff1fb);
  return sculpt(fluff, { bounds: [-2.4, -2.3, -2.3, 2.4, 2.3, 2.3], cell: 0.2, ao: 0.45, aoDistance: 0.25, color: (_x, y, _z, out) => out.copy(low).lerp(high, Math.max(0, Math.min(1, (y + 1.3) / 2))) });
}
/** Shampoo foam and pearly bubbles, scattered in a ring of radius 1. */
export function foamRing(count: number, seed: number): BufferGeometry {
  const rand = random(seed);
  return fuse(...[...Array(count)].map((_, i) => {
    const a = (i / count) * Math.PI * 2 + rand() * 0.3, r = 0.82 + rand() * 0.36, size = 0.06 + rand() * 0.13;
    return ball(size, i % 4 ? 0xffffff : 0xd8f6ff, Math.cos(a) * r, size * 0.4 + rand() * 0.06, Math.sin(a) * r, 1, 1, 1, 10);
  }));
}

type Path = V[];
export type Plait = 'rest' | 'cap' | 'comb' | 'mirror' | 'raise' | 'cheek' | 'undone' | 'lie';
/** Where each braid goes, seen from the side of +x; the other side mirrors it. */
const PATHS: Record<Exclude<Plait, 'undone' | 'lie'>, Path> = {
  rest: [[2.6, 3.3, 0.2], [4.3, 3.0, 0.4], [5.4, 1.8, 0.7], [5.6, 0.7, 1.4], [6.2, 0.5, 1.9]],
  cap: [[2.7, 3.1, 0.4], [4.3, 3.4, 0.9], [5.1, 4.8, 1.2], [4.6, 6.2, 1.3], [3.7, 6.7, 1.3]],
  comb: [[2.8, 2.6, 0.6], [4.4, 2.9, 1.6], [4.5, 4.5, 2.4], [3.4, 5.1, 2.8], [2.5, 5.15, 2.9]],
  mirror: [[2.8, 2.0, 0.6], [4.3, 1.3, 1.6], [4.6, 1.2, 2.9], [3.9, 1.8, 3.6]],
  raise: [[2.6, 3.4, 0], [4.6, 4.6, -0.2], [4.8, 7.0, 0.3], [3.2, 8.4, 1.2], [1.6, 7.9, 2.2], [1.7, 6.7, 2.8]],
  cheek: [[3.0, 2.3, 0.7], [4.7, 1.7, 1.9], [4.2, 1.9, 3.1], [2.5, 2.15, 3.15]],
};
/** Length of a braid lying on the water as modelled, from its root to its tip along +z. */
export const LIE = 12;

function plait(kind: Plait, side: number): BufferGeometry {
  const streak = side > 0 ? TURQUOISE : PINK;
  // Thrown down the channel: up from the head, down and along the water.
  if (kind === 'lie') return braid([[0, 0, 0], [0, 0.9, LIE * 0.2], [0, -1, LIE * 0.45], [0, -2.5, LIE * 0.68], [0, -2.6, LIE]], 0.78, streak);
  if (kind === 'undone') {
    // Three corkscrews where there was one braid.
    const from: V = [side * 2.8, 3.1, 0.4];
    return fuse(curl(from, [side * 6.3, 5.2, 1.2], 0.55, 4, 0.2, HAIR_LIT), curl(from, [side * 6.6, 2.4, 1.6], 0.6, 4.5, 0.2, streak), curl(from, [side * 5.4, 0.5, 2.6], 0.5, 3.5, 0.2, HAIR));
  }
  return braid(PATHS[kind].map(([x, y, z]) => [x * side, y, z]), 0.6, streak, kind === 'rest' || kind === 'raise' ? streak : undefined);
}

/** A ball of the yarn he throws, hair and all, of radius 1. */
function yarn(): BufferGeometry {
  return fuse(
    ball(0.92, HAIR_LIT, 0, 0, 0, 1, 1, 1, 18),
    ...[0, 1, 2, 3, 4].map((i) => tinted(new TorusGeometry(0.9, 0.11, 6, 24), [PINK, HAIR_BRIGHT, TURQUOISE, HAIR_BRIGHT, HAIR][i]!, place(0, 0, 0, i * 1.2, i * 0.8, i * 0.5))),
    lock([[0.7, -0.6, 0], [1.3, -0.9, 0.3], [1.7, -0.5, 0]], 0.13, PINK),
  );
}

/** One turn of loose yarn round a circle of radius 1: three threads that never quite agree. */
function strand(): BufferGeometry {
  const rand = random(41);
  return fuse(...[PINK, HAIR_BRIGHT, TURQUOISE].map((color) => {
    const phase = rand() * 6, path: V[] = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2, r = 1 + Math.sin(a * 3 + phase) * 0.09;
      path.push([Math.cos(a) * r, Math.sin(a * 2 + phase) * 0.12, Math.sin(a) * r]);
    }
    return lock(path, 0.022, color, 1);
  }));
}

/** The pompom and all he wears, in one. */
function delighted(): BufferGeometry {
  return fuse(
    pompom().applyMatrix4(place(0, 2.1, 0)),
    ...[-1, 1].flatMap((k) => [
      eyeShut(k, 0xffe3f4).applyMatrix4(place(k * 0.68, 2.45, 2.0, 0, 0, 0, 0.8)),
      blush().applyMatrix4(place(k * 1.15, 1.85, 1.82, 0, k * 0.55, 0)),
    ]),
    mouth('grin').applyMatrix4(place(0, 1.62, 2.08, 0, 0, 0, 0.62)),
    bow().applyMatrix4(place(0.55, 4.0, 0.5, 0, 0, -0.25, 1.35)),
  );
}

export type KrakenPiece =
  | 'mop' | 'streaks' | 'fringe' | 'wild' | 'strays1' | 'strays2' | 'strays3' | 'white' | 'pupil' | 'lid' | 'shut' | 'brow' | 'tear'
  | 'pin' | 'goggles' | 'cap' | 'comb' | 'mirror' | 'splash' | 'foam' | 'pompom' | 'yarn' | 'loop' | 'curl'
  | `mouth:${Mouth}` | `plait:${Plait}:${-1 | 1}`;

/** Any one piece of him, by name: what the sculpting worker is asked for. */
export function krakenPiece(name: KrakenPiece): BufferGeometry {
  const [kind, what, side] = name.split(':');
  if (kind === 'mouth') return mouth(what as Mouth);
  if (kind === 'plait') return plait(what as Plait, Number(side));
  switch (name) {
    case 'mop': return fuse(krakenMop(), krakenTresses(), ...[-1, 1].map((k) => blush().applyMatrix4(place(k * 2.05, 1.75, 2.0, 0, k * 0.55, 0))));
    case 'streaks': return krakenStreaks();
    case 'fringe': return krakenFringe();
    case 'wild': return wildHair();
    case 'strays1': return strays(1);
    case 'strays2': return strays(2);
    case 'strays3': return strays(3);
    case 'white': return eyeWhite();
    case 'pupil': return eyePupil();
    case 'lid': return eyeLid();
    case 'shut': return fuse(...[-1, 1].map((k) => eyeShut(k).applyMatrix4(place(k * EYE.x, EYE.y, EYE.z + 0.3))));
    case 'brow': return brow();
    case 'tear': return tear();
    case 'pin': return hairpin();
    case 'goggles': return goggles();
    case 'cap': return cap();
    case 'comb': return comb();
    case 'mirror': return mirror();
    case 'splash': return foamRing(30, 5);
    case 'foam': return foamRing(44, 11);
    case 'pompom': return delighted();
    case 'yarn': return yarn();
    case 'loop': return strand();
    case 'curl': return curl([0, 0, 0], [1.6, 0.3, 0], 0.35, 2.5, 0.13, HAIR_BRIGHT);
    default: throw new Error(`no such piece: ${name}`);
  }
}
