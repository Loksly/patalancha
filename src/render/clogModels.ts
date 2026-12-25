/**
 * El Gran Atasco in pieces: a rubbery eggplant mass wedged in the mouth of a great copper pipe, with
 * scouring pads for brows, an opened tin for a crown and everything that ever went down a drain stuck on
 * him. Looks towards +Z (the player), standing on the water at y = 0.
 *
 * His skin is sculpted white, only its shading baked in, and coloured by the material: that is how he
 * turns raspberry without a second model.
 */
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { place } from './models';
import { blend, capsule, ellipsoid, fuse, roundBox, sculpt, sphere, tinted, type Sdf } from './sculpt';

export type Junk = 'can' | 'sock' | 'brush';
export type Mouth = 'grin' | 'grunt' | 'wide' | 'puff' | 'roar' | 'wobble' | 'smile';
export type ClogPiece =
  | 'body' | 'handLeft' | 'handRight' | 'brow' | 'eye' | 'pupil' | 'swirl' | 'lid' | 'lash' | 'cheek'
  | `mouth:${Mouth}` | Junk | 'toy' | 'watch' | 'pipe' | 'crown' | 'star' | 'boat';

const WHITE = 0xffffff, INK = 0x1c0826, LIP = 0xe79ae8, TONGUE = 0xff8fc4, TOOTH = 0xfff6e0;
const SILVER = 0xd5dced, LIME = 0xa6f23a, TURQUOISE = 0x17d6d0, YELLOW = 0xffd21e, ORANGE = 0xff8a2a, COPPER = 0xd9843f, COPPER_DARK = 0x8a4a2c;
type V = [number, number, number];

const ball = (r: number, color: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 16) =>
  tinted(new SphereGeometry(r, seg, Math.max(6, seg - 4)), color, place(x, y, z, 0, 0, 0, sx, sy, sz));
/** A rounded cord along a path. */
function cord(path: V[], radius: number, color: number, seg = 5): BufferGeometry {
  const c = new CatmullRomCurve3(path.map((p) => new Vector3(...p)));
  return fuse(
    tinted(new TubeGeometry(c, path.length * 5, radius, seg + 2, false), color),
    ball(radius, color, ...path[0]!, 1, 1, 1, 8), ball(radius, color, ...path[path.length - 1]!, 1, 1, 1, 8),
  );
}
const gloss = (x: number, y: number, z: number, out: Color): void => {
  out.setScalar(0.72 + 0.28 * Math.max(0, Math.min(1, y / 6)) + 0.04 * Math.sin(x * 2.1 + z * 1.7));
};

function body(): BufferGeometry {
  const lumps: Sdf[] = [
    ellipsoid(0, 3.2, -0.4, 3.9, 3.2, 2.6),
    // What no longer fits spills over the lip of the pipe.
    ellipsoid(0, 1.05, 0.55, 4.7, 1.45, 2.25),
    sphere(-3.4, 3.9, -0.3, 1.25), sphere(3.5, 3.6, -0.3, 1.2), sphere(-2.2, 5.5, -0.5, 1.1), sphere(2.4, 5.4, -0.6, 1.15),
    sphere(-3.9, 0.7, 1.2, 1.05), sphere(4.0, 0.6, 1.1, 1.0),
    capsule([-2.5, 1.2, 2.1], [-2.7, 0, 2.9], 0.62, 0.4), capsule([2.2, 1.1, 2.2], [2.3, 0, 3.0], 0.55, 0.34), capsule([0.3, 0.9, 2.4], [0.4, -0.1, 3.1], 0.5, 0.3),
  ];
  return sculpt(blend(0.7, ...lumps), { bounds: [-5.8, -0.6, -3.4, 5.8, 6.9, 3.8], cell: 0.25, color: gloss, ao: 0.55, aoDistance: 0.55 });
}

/** A mitt with its arm, holding on round the rim: modelled for the left, mirrored for the right. */
function hand(k: -1 | 1): BufferGeometry {
  const fingers = [0.78, 0.26, -0.26, -0.78].map((y) => blend(0.18,
    capsule([0, y, 0.1], [k * 0.75, y * 1.08, 0.3], 0.34, 0.33),
    capsule([k * 0.75, y * 1.08, 0.3], [k * 1.05, y * 1.1, -0.45], 0.33, 0.27)));
  const mitt = blend(0.22, ellipsoid(0, 0, 0.05, 0.8, 1.15, 0.62), ...fingers, capsule([-k * 0.1, 0.9, 0.2], [k * 0.45, 1.45, 0.35], 0.36, 0.3));
  const arm = capsule([0, -0.1, 0], [-k * 2.1, -0.45, -0.5], 0.55, 0.85);
  return sculpt(blend(0.35, mitt, arm), { bounds: [-2.9, -1.8, -1.6, 2.9, 2, 1.2], cell: 0.17, color: gloss, ao: 0.55, aoDistance: 0.3 });
}

/** A brow of scouring pad: yellow sponge, green scourer on top, rough all over. Turned about its middle. */
function brow(): BufferGeometry {
  const bar = blend(0.2, roundBox(0, -0.04, 0, 1.0, 0.24, 0.3, 0.16), roundBox(0, 0.25, 0, 0.98, 0.14, 0.3, 0.1));
  const rough: Sdf = (x, y, z) => bar(x, y, z) - 0.045 * Math.sin(x * 17) * Math.sin(y * 19 + x * 3) * Math.sin(z * 15 + 1);
  const sponge = new Color(YELLOW), scourer = new Color(0x2f9e58);
  return sculpt(rough, { bounds: [-1.3, -0.45, -0.5, 1.3, 0.6, 0.5], cell: 0.085, color: (_x, y, _z, out) => out.copy(y > 0.16 ? scourer : sponge), ao: 0.4, aoDistance: 0.12 });
}

export const EYE = { x: 1.3, y: 4.3, z: 1.95, r: 0.8 };
export const MOUTH = { y: 2.25, z: 2.2 };

function mouth(kind: Mouth): BufferGeometry {
  const teeth = (xs: number[], y: number, z: number, s = 1) => xs.map((x) => ball(0.33 * s, TOOTH, x, y, z, 0.95, 1.05, 0.5));
  if (kind === 'grin') return fuse(
    ball(1.15, INK, 0, -0.1, -0.2, 1.45, 0.6, 0.4, 26),
    ...teeth([-0.55, 0.55], 0.28, 0.24),
    cord([[-1.85, 0.5, -0.05], [-0.9, 0.62, 0.35], [0, 0.52, 0.42], [0.9, 0.62, 0.35], [1.85, 0.5, -0.05]], 0.17, LIP),
    ball(0.55, TONGUE, 0.2, -0.45, 0.08, 1.35, 0.5, 0.45),
  );
  if (kind === 'grunt') return fuse(
    ball(1.0, INK, 0, 0, -0.22, 1.35, 0.45, 0.4, 24),
    cord([[-1.45, -0.15, 0.05], [-0.7, 0.35, 0.35], [0, 0.12, 0.42], [0.7, 0.42, 0.35], [1.45, 0.1, 0.05]], 0.16, LIP),
    // The tip of the tongue out: throwing takes concentration.
    ball(0.42, TONGUE, 0.95, -0.28, 0.38, 1, 1.15, 0.6),
  );
  if (kind === 'wide') return fuse(
    ball(1.55, INK, 0, -0.15, -0.6, 1.25, 1.05, 0.5, 32),
    tinted(new TorusGeometry(1.62, 0.24, 10, 40), LIP, place(0, -0.15, 0.05, 0, 0, 0, 1.2, 1.0, 1)),
    ball(1.0, TONGUE, 0, -1.05, 0.0, 1.25, 0.5, 0.45, 22),
    ...teeth([-0.6, 0.6], 1.12, 0.2, 1.15),
  );
  if (kind === 'puff') return fuse(
    ball(0.36, INK, 0, 0, 0.3, 1, 1, 0.6),
    tinted(new TorusGeometry(0.42, 0.2, 10, 24), LIP, place(0, 0, 0.45)),
  );
  if (kind === 'roar') return fuse(
    ball(1.3, INK, 0, -0.15, -0.35, 1.35, 0.8, 0.45, 28),
    tinted(new TorusGeometry(1.3, 0.2, 10, 36), LIP, place(0, -0.15, 0.12, 0, 0, 0, 1.33, 0.8, 1)),
    ...teeth([-1.0, -0.34, 0.34, 1.0], 0.55, 0.22, 0.85), ...teeth([-0.66, 0, 0.66], -0.9, 0.22, 0.75),
  );
  if (kind === 'wobble') return fuse(
    cord([[-1.3, -0.2, 0.15], [-0.8, 0.18, 0.4], [-0.3, -0.18, 0.45], [0.3, 0.2, 0.45], [0.8, -0.18, 0.4], [1.3, 0.15, 0.15]], 0.18, INK),
    ball(0.34, TONGUE, 0.55, -0.35, 0.3, 1, 1.2, 0.55),
  );
  return fuse(
    cord([[-1.3, 0.3, 0.1], [-0.6, -0.2, 0.4], [0, -0.32, 0.45], [0.6, -0.2, 0.4], [1.3, 0.3, 0.1]], 0.17, INK),
    ball(0.16, LIP, -1.38, 0.36, 0.1), ball(0.16, LIP, 1.38, 0.36, 0.1),
  );
}

// Every trasto is modelled at the size it floats at, its middle at the origin, and worn smaller.

/** A tin on its side, along x: a turquoise label with a yellow sun. */
function can(): BufferGeometry {
  const tin: Sdf = (x, y, z) => {
    const qr = Math.hypot(y, z) - 0.98, qx = Math.abs(x) - 1.14;
    const d = Math.min(Math.max(qr, qx), 0) + Math.hypot(Math.max(qr, 0), Math.max(qx, 0)) - 0.14;
    const rim = Math.hypot(Math.hypot(y, z) - 1.02, Math.abs(x) - 1.22) - 0.16;
    return Math.min(d, rim);
  };
  const steel = new Color(SILVER), label = new Color(TURQUOISE), sun = new Color(YELLOW), white = new Color(WHITE);
  return sculpt(tin, {
    bounds: [-1.6, -1.35, -1.35, 1.6, 1.35, 1.35], cell: 0.11, ao: 0.35, aoDistance: 0.12,
    color: (x, y, z, out) => {
      if (Math.abs(x) > 0.92) return void out.copy(steel);
      const r = Math.hypot(x, Math.atan2(y, z) * 1.1 - 0.8);
      out.copy(r < 0.42 ? sun : Math.abs(Math.abs(x) - 0.72) < 0.09 ? white : label);
    },
  });
}

/** A sock lying flat: leg along x, the foot turned towards the player. Orange and white bands, a yellow heel. */
function sock(): BufferGeometry {
  const leg = capsule([-1.75, 0, -0.35], [0.75, 0, -0.35], 0.68, 0.72), foot = capsule([0.75, 0, -0.35], [1.7, 0, 0.75], 0.72, 0.64);
  const cuff: Sdf = (x, y, z) => Math.hypot(Math.hypot(y, z + 0.35) - 0.66, x + 1.95) - 0.22;
  const shape = blend(0.3, leg, foot, cuff);
  const orange = new Color(ORANGE), white = new Color(0xfff4e4), heel = new Color(YELLOW);
  return sculpt(shape, {
    bounds: [-2.7, -0.95, -1.3, 2.55, 0.95, 1.65], cell: 0.12, ao: 0.4, aoDistance: 0.15,
    color: (x, _y, z, out) => {
      if (x < -1.7) return void out.copy(white);
      if (Math.hypot(x - 1.0, z + 0.85) < 0.62 || Math.hypot(x - 1.85, z - 0.95) < 0.55) return void out.copy(heel);
      out.copy(Math.floor((x + 2) / 0.55) % 2 ? orange : white);
    },
  });
}

/** A toothbrush lying along x, bristles up: it has to read from above, spinning. */
function brush(): BufferGeometry {
  const handle = blend(0.25, capsule([-1.75, 0, 0], [0.2, 0, 0], 0.34, 0.24), roundBox(1.05, 0, 0, 0.82, 0.24, 0.42, 0.2));
  const stick = sculpt(handle, { bounds: [-2.2, -0.45, -0.6, 2.05, 0.45, 0.6], cell: 0.1, color: 0xff4fb4, ao: 0.3, aoDistance: 0.1 });
  const tufts: BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) for (const z of [-0.2, 0.2]) tufts.push(
    tinted(new CylinderGeometry(0.17, 0.15, 0.68, 8), i % 2 ? WHITE : TURQUOISE, place(0.45 + i * 0.3, 0.5, z)),
    ball(0.17, i % 2 ? WHITE : TURQUOISE, 0.45 + i * 0.3, 0.84, z, 1, 0.7, 1, 8),
  );
  return fuse(stick, ...tufts);
}

/** A wind-up duck, only worn. */
function toy(): BufferGeometry {
  return fuse(
    ball(0.72, YELLOW, 0, -0.15, 0, 1.15, 0.85, 0.9), ball(0.48, YELLOW, 0.35, 0.6, 0.12),
    tinted(new CylinderGeometry(0.03, 0.2, 0.42, 10), ORANGE, place(0.82, 0.55, 0.3, 0, 0.45, -Math.PI / 2)),
    ball(0.1, INK, 0.5, 0.76, 0.52), ball(0.04, WHITE, 0.53, 0.8, 0.6),
    tinted(new CylinderGeometry(0.09, 0.09, 0.6, 8), SILVER, place(-0.9, 0, 0, 0, 0, Math.PI / 2)),
    tinted(new TorusGeometry(0.24, 0.1, 8, 16), SILVER, place(-1.32, 0.2, 0, 0, 0.3, 0)), tinted(new TorusGeometry(0.24, 0.1, 8, 16), SILVER, place(-1.32, -0.24, 0, 0, 0.3, 0)),
  );
}

/** A diver's watch, only worn. */
function watch(): BufferGeometry {
  return fuse(
    tinted(new TorusGeometry(0.66, 0.17, 10, 28), 0x2456c8),
    tinted(new CircleGeometry(0.62, 28), 0xeaffff, place(0, 0, 0.05)),
    cord([[0, 0, 0.1], [0, 0.42, 0.1]], 0.05, INK), cord([[0, 0, 0.1], [0.3, -0.12, 0.1]], 0.06, INK),
    ball(0.09, ORANGE, 0, 0, 0.14), ball(0.14, SILVER, 0.86, 0, 0),
    cord([[0, 0.78, -0.05], [0.12, 1.35, -0.3], [0.05, 1.75, -0.7]], 0.24, ORANGE), cord([[0, -0.78, -0.05], [-0.15, -1.35, -0.2], [-0.05, -1.75, -0.6]], 0.24, ORANGE),
  );
}

/** The pipe: its mouth is a ring in the xy plane round (0, PIPE.y, PIPE.z), running away from the player. */
export const PIPE = { y: 2.6, z: -1.3, r: 5.45, tube: 0.75 };
function pipe(): BufferGeometry {
  const rivets = [...Array(16)].map((_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return ball(0.2, YELLOW, Math.cos(a) * PIPE.r, Math.sin(a) * PIPE.r, PIPE.tube * 0.98, 1, 1, 0.7, 8);
  });
  const barrel = new CylinderGeometry(PIPE.r + 0.25, PIPE.r + 0.25, 7, 36, 1, true);
  return fuse(
    tinted(new TorusGeometry(PIPE.r, PIPE.tube, 12, 56), COPPER),
    tinted(new TorusGeometry(PIPE.r + 0.2, 0.35, 8, 56), COPPER_DARK, place(0, 0, -1)),
    tinted(new TorusGeometry(PIPE.r + 0.25, 0.5, 8, 56), COPPER, place(0, 0, -4.6)),
    tinted(barrel, COPPER_DARK, place(0, 0, -3.6, Math.PI / 2)),
    tinted(new CircleGeometry(PIPE.r, 40), 0x1b0d24, place(0, 0, -2.2)),
    ...rivets,
  ).applyMatrix4(place(0, PIPE.y, PIPE.z));
}

/** An opened tin for a crown, its jagged edge up and the lid still hanging on. Its foot at y = 0. */
function crown(): BufferGeometry {
  const wall = (r: number, inside: boolean, color: number) => {
    const g = new CylinderGeometry(r, r, 1.15, 24, 1, true);
    const at = g.getAttribute('position') as BufferAttribute;
    // The top ring comes first: every other point of it stands up.
    for (let i = 0; i <= 24; i++) at.setY(i, at.getY(i) + (i % 4 === 0 ? 0.62 : i % 2 === 0 ? 0.2 : -0.12));
    if (inside) {
      const index = [...g.index!.array];
      for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
      g.setIndex(index);
    }
    g.computeVertexNormals();
    return tinted(g, color, place(0, 0.58, 0));
  };
  return fuse(
    wall(1.12, false, SILVER), wall(1.06, true, 0x8e98b0),
    tinted(new CylinderGeometry(1.15, 1.15, 0.5, 24, 1, true), LIME, place(0, 0.42, 0)),
    tinted(new TorusGeometry(1.12, 0.1, 8, 32), SILVER, place(0, 0.02, 0, Math.PI / 2)),
    tinted(new CylinderGeometry(1.05, 1.05, 0.09, 24), SILVER, place(1.72, 1.45, 0, 0, 0, -0.95)),
    tinted(new TorusGeometry(0.7, 0.06, 6, 24), 0x8e98b0, place(1.76, 1.51, 0, Math.PI / 2, -0.95, 0)),
    ball(0.2, YELLOW, 0, 0.45, 1.16, 1, 1, 0.5),
  );
}

function star(): BufferGeometry {
  const s = new Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.26 : 0.6;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return tinted(new ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1 }), YELLOW);
}

/** A folded paper boat, about 5 long, floating with its waterline at y = 0. */
function boat(): BufferGeometry {
  const tris: number[] = [], shade: number[] = [];
  const tri = (a: V, b: V, c: V, v: number) => { tris.push(...a, ...b, ...c, ...a, ...c, ...b); for (let i = 0; i < 6; i++) shade.push(v); };
  const quad = (a: V, b: V, c: V, d: V, v: number) => { tri(a, b, c, v); tri(a, c, d, v); };
  const bow: V = [-2.9, 1.35, 0], stern: V = [2.9, 1.35, 0], fl: V = [-1.5, -0.1, 0], fr: V = [1.5, -0.1, 0];
  quad(bow, fl, [-1.1, 0.95, 1.2], bow, 0.95);
  for (const k of [1, -1]) {
    const a: V = [-1.3, 0.95, 1.25 * k], b: V = [1.3, 0.95, 1.25 * k];
    tri(bow, a, fl, 0.82); quad(fl, a, b, fr, k > 0 ? 0.97 : 0.72); tri(fr, b, stern, 0.7);
    // The peak of the fold stands behind whoever sits in it.
    tri([-1.3, 0.95, -0.75], [1.3, 0.95, -0.75], [0, 3.1, -0.85], k > 0 ? 0.9 : 0.8);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(tris), 3));
  const colors = new Float32Array(tris.length), c = new Color();
  shade.forEach((v, i) => c.set(0xf4f8ff).multiplyScalar(v).toArray(colors, i * 3));
  g.setAttribute('color', new BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.setIndex([...Array(tris.length / 3).keys()]);
  return g;
}

export function clogPiece(piece: ClogPiece): BufferGeometry {
  if (piece.startsWith('mouth:')) return mouth(piece.slice(6) as Mouth);
  switch (piece as Exclude<ClogPiece, `mouth:${Mouth}`>) {
    case 'body': return body();
    case 'handLeft': return hand(-1);
    case 'handRight': return hand(1);
    case 'brow': return brow();
    case 'eye': return ball(EYE.r, WHITE, 0, 0, 0, 1, 1.08, 0.62, 24);
    case 'pupil': return fuse(ball(0.4, INK, 0, 0, 0, 1, 1.1, 0.4, 20), ball(0.13, WHITE, 0.13, 0.16, 0.16), ball(0.06, WHITE, -0.13, -0.13, 0.17));
    case 'swirl': return fuse(...[0.5, 0.26].map((r, i) => tinted(new TorusGeometry(r, 0.075, 6, 20, Math.PI * 1.65), INK, place(0, 0, 0, 0, 0, i * 2.4))), ball(0.08, INK, 0, 0, 0));
    case 'lid': return tinted(new SphereGeometry(EYE.r * 1.09, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), WHITE, place(0, 0, 0, 0, 0, 0, 1, 1.08, 0.7));
    case 'lash': return cord([[-0.66, -0.12, 0.42], [-0.34, 0.2, 0.6], [0, 0.3, 0.66], [0.34, 0.2, 0.6], [0.66, -0.12, 0.42]], 0.12, INK);
    case 'cheek': return tinted(new SphereGeometry(1.35, 24, 18), WHITE, place(0, 0, 0, 0, 0, 0, 1.05, 0.95, 0.8));
    case 'can': return can();
    case 'sock': return sock();
    case 'brush': return brush();
    case 'toy': return toy();
    case 'watch': return watch();
    case 'pipe': return pipe();
    case 'crown': return crown();
    case 'star': return star();
    case 'boat': return boat();
  }
}
