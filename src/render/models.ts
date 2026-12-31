import { BoxGeometry, CapsuleGeometry, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, PlaneGeometry, Matrix4, SphereGeometry, TorusGeometry, Euler, Quaternion, Vector3 } from 'three';
import { SKINS, type SkinId } from '../store/catalog';
import { blend, capsule, carve, ellipsoid, flatBottom, fuse, join, mirrorX, roundBox, sculpt, sphere, tinted, type Sdf } from './sculpt';

/**
 * `big` is for what stands tall on screen in play; `mid` for a crowd too big to look at one by one, with
 * the whole face; `far` for half that size; and `speck` for a dot that only has to keep shape and eyes.
 */
export type Lod = 'hero' | 'big' | 'game' | 'mid' | 'far' | 'speck';
const CELL: Record<Lod, number> = { hero: 0.045, big: 0.065, game: 0.105, mid: 0.135, far: 0.17, speck: 0.19 };
const SEG: Record<Lod, number> = { hero: 20, big: 14, game: 10, mid: 6, far: 5, speck: 4 };
/** Triangles a sculpture is thinned down to, in the light models. */
type Budget = Partial<Record<Lod, number>>;

export const place = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(sx, sy, sz));

const ball = (r: number, color: number, m: Matrix4, seg: number, rows = Math.max(4, Math.round(seg * 0.7))) =>
  tinted(new SphereGeometry(r, seg, rows), color, m);

export type { SkinId };
export { SKINS };

interface SkinPalette { body: number; belly?: number; beak: number }
export const SKIN_PALETTE: Record<SkinId, SkinPalette> = {
  classic: { body: 0xffd60a, beak: 0xff6a13 },
  pirate: { body: 0xffce14, beak: 0xff6a13 },
  ninja: { body: 0x2f3450, beak: 0xff8b1f },
  astronaut: { body: 0xf3f6ff, beak: 0xff8b1f },
  viking: { body: 0xffb52b, beak: 0xf2600c },
  wizard: { body: 0x8d6bff, beak: 0xffb01f },
  chef: { body: 0xfff3dc, beak: 0xff7a1a },
  punk: { body: 0xff5fa8, beak: 0xffd21f },
  flamenco: { body: 0xffd60a, beak: 0xe8391d },
  robot: { body: 0x9fb4c8, beak: 0x46586b },
  unicorn: { body: 0xffffff, beak: 0xffb1d8 },
  disco: { body: 0xffd84a, beak: 0xff4fa0 },
};

/** The rubber duck. It looks towards -Z, the way the flock swims, and floats with y = 0 at the bottom. */
/** `relaxed`: the eyes shut in two happy arcs, for the jacuzzi. */
export function duckGeometry(skin: SkinId = 'classic', lod: Lod = 'game', relaxed = false, cheering = false, pal = SKIN_PALETTE[skin]): BufferGeometry {
  const cell = CELL[lod], seg = SEG[lod];
  let body = blend(0.2,
    ellipsoid(0, 0.33, 0.06, 0.47, 0.35, 0.56),
    capsule([0, 0.4, 0.4], [0, 0.74, 0.74], 0.17, 0.05),
  );
  body = join(body, sphere(0, 0.93, -0.24, 0.335), 0.2);
  body = join(body, mirrorX(ellipsoid(0.43, 0.42, 0.14, 0.12, 0.19, 0.34, -0.35, -0.2)), 0.05);
  // Wings in the air, for the ride down the slide.
  if (cheering) body = join(body, mirrorX(capsule([0.36, 0.45, 0.02], [0.74, 1.02, 0.2], 0.14, 0.09)), 0.09);
  body = flatBottom(body, 0.03, 0.12);
  const wide = cheering ? 0.95 : 0.75;
  const parts: BufferGeometry[] = [
    sculpt(body, { bounds: [-wide, -0.1, -0.75, wide, 1.42, 0.95], cell, color: pal.body, ao: 0.6, tris: ({ mid: 320, far: 160 } as Budget)[lod] }),
  ];
  const beak = join(
    ellipsoid(0, 0.885, -0.6, 0.19, 0.055, 0.17, 0.22),
    ellipsoid(0, 0.82, -0.57, 0.14, 0.045, 0.13, -0.1), 0.025,
  );
  parts.push(sculpt(beak, {
    bounds: [-0.3, 0.65, -0.9, 0.3, 1.05, -0.3], cell: lod === 'hero' ? 0.026 : lod === 'game' ? 0.06 : lod === 'mid' ? 0.066 : 0.08, color: pal.beak, ao: 0.4,
    tris: ({ mid: 72, far: 36 } as Budget)[lod],
  }));
  if (relaxed) for (const s of [-1, 1]) parts.push(tinted(new TorusGeometry(0.075, 0.022, 5, 10, Math.PI), 0x15131f, place(s * 0.165, 0.985, -0.55, -0.15, s * -0.35)));
  else if (lod !== 'far') for (const s of [-1, 1]) {
    parts.push(ball(0.078, 0x15131f, place(s * 0.165, 1.0, -0.505, 0, 0, 0, 0.8, 1.15, 0.6), seg));
    const glint = place(s * 0.165 + 0.022, 1.035, -0.553);
    parts.push(lod === 'mid' ? ball(0.028, 0xffffff, glint, 4, 2) : ball(0.026, 0xffffff, glint, Math.max(5, seg >> 1)));
  }
  parts.push(...accessories(skin, seg, cell));
  return fuse(...parts);
}

function accessories(skin: SkinId, seg: number, cell: number): BufferGeometry[] {
  const round = seg * 2;
  switch (skin) {
    case 'classic': return [];
    case 'pirate': {
      const hat = join(
        carve(ellipsoid(0, 1.24, -0.22, 0.5, 0.2, 0.27, 0.1), ellipsoid(0, 1.44, -0.22, 0.6, 0.14, 0.12), 0.05),
        ellipsoid(0, 1.27, -0.2, 0.25, 0.23, 0.24), 0.08);
      return [
        sculpt(hat, { bounds: [-0.7, 0.95, -0.7, 0.7, 1.65, 0.3], cell: cell * 0.8, color: 0x2a2440, ao: 0.4 }),
        ball(0.085, 0xffffff, place(0, 1.31, 0.03, 0, 0, 0, 1, 1, 0.45), seg),
        tinted(new BoxGeometry(0.26, 0.045, 0.03), 0xffffff, place(0, 1.19, 0.055, 0, 0, 0.4)),
        tinted(new BoxGeometry(0.26, 0.045, 0.03), 0xffffff, place(0, 1.19, 0.055, 0, 0, -0.4)),
        tinted(new TorusGeometry(0.28, 0.026, 5, round), 0xe5304a, place(0, 1.15, -0.23, Math.PI / 2 + 0.2)),
      ];
    }
    case 'ninja': return [
      tinted(new TorusGeometry(0.255, 0.045, 6, round), 0xe5304a, place(0, 1.175, -0.23, Math.PI / 2 + 0.22, 0, 0, 1.03, 1.08, 1)),
      tinted(new ConeGeometry(0.07, 0.42, 5), 0xe5304a, place(0.12, 1.1, 0.27, 1.9, 0, -0.35, 1, 1, 0.35)),
      tinted(new ConeGeometry(0.06, 0.36, 5), 0xc21f3a, place(-0.05, 1.05, 0.26, 2.1, 0, 0.3, 1, 1, 0.35)),
      tinted(new BoxGeometry(0.05, 0.62, 0.06), 0xdfe6f2, place(-0.06, 0.84, 0.26, 0.15, 0, 0.75)),
      tinted(new CylinderGeometry(0.035, 0.035, 0.2, 6), 0xf2c230, place(0.2, 1.1, 0.29, 0.15, 0, 0.75)),
    ];
    case 'astronaut': return [
      tinted(new TorusGeometry(0.33, 0.075, 7, round), 0xff7a1a, place(0, 0.7, -0.18, Math.PI / 2 - 0.25)),
      tinted(new TorusGeometry(0.42, 0.05, 6, round), 0xd9e4ff, place(0, 1.0, -0.22, 0, 0, 0)),
      sculpt(roundBox(0, 0.72, 0.28, 0.24, 0.23, 0.12, 0.07), { bounds: [-0.4, 0.4, 0.05, 0.4, 1.05, 0.5], cell, color: 0xdfe6f2, ao: 0.3 }),
      ball(0.05, 0x2fd3ff, place(-0.1, 0.78, 0.41), 6), ball(0.05, 0xff4060, place(0.1, 0.78, 0.41), 6),
      tinted(new CylinderGeometry(0.015, 0.015, 0.34, 5), 0xb9c4d8, place(0.26, 1.36, -0.2, 0, 0, -0.25)),
      ball(0.06, 0xff4060, place(0.305, 1.54, -0.2), 7),
    ];
    case 'viking': return [
      sculpt(flatBottom(ellipsoid(0, 1.08, -0.23, 0.37, 0.31, 0.37), 1.08, 0.04), { bounds: [-0.5, 0.95, -0.7, 0.5, 1.5, 0.25], cell, color: 0xaab4c6, ao: 0.2 }),
      tinted(new TorusGeometry(0.36, 0.05, 6, round), 0xd9972b, place(0, 1.09, -0.23, Math.PI / 2)),
      ...[-1, 1].map((s) => sculpt(
        blend(0.06, capsule([s * 0.32, 1.2, -0.23], [s * 0.56, 1.26, -0.23], 0.095, 0.075), capsule([s * 0.56, 1.26, -0.23], [s * 0.62, 1.58, -0.23], 0.075, 0.02)),
        { bounds: [s < 0 ? -0.8 : 0.15, 1.0, -0.45, s < 0 ? -0.15 : 0.8, 1.7, 0], cell: cell * 0.7, color: 0xfff1d6, ao: 0.3 })),
    ];
    case 'wizard': return [
      tinted(new CylinderGeometry(0.52, 0.55, 0.05, round), 0x3a2d9c, place(0, 1.16, -0.2, 0.12)),
      sculpt(blend(0.08, capsule([0, 1.2, -0.2], [0, 1.6, -0.12], 0.27, 0.13), capsule([0, 1.6, -0.12], [0.06, 1.88, 0.1], 0.13, 0.03)),
        { bounds: [-0.45, 0.9, -0.6, 0.45, 2.0, 0.3], cell, color: 0x4a39c4, ao: 0.4 }),
      tinted(new TorusGeometry(0.285, 0.045, 6, round), 0xffd23c, place(0, 1.24, -0.2, Math.PI / 2 + 0.12)),
      ball(0.06, 0xffe98a, place(0.07, 1.92, 0.12), 7), ball(0.05, 0xffe98a, place(-0.12, 1.45, 0.07), 6), ball(0.04, 0xffe98a, place(0.12, 1.58, 0.05), 6),
    ];
    case 'chef': return [
      tinted(new CylinderGeometry(0.27, 0.25, 0.26, round), 0xffffff, place(0, 1.27, -0.22)),
      sculpt(blend(0.09, sphere(0, 1.52, -0.22, 0.22), sphere(0.2, 1.47, -0.22, 0.17), sphere(-0.2, 1.47, -0.22, 0.17), sphere(0, 1.47, -0.02, 0.17), sphere(0, 1.47, -0.42, 0.17)),
        { bounds: [-0.5, 1.2, -0.75, 0.5, 1.85, 0.3], cell, color: 0xffffff, ao: 0.5 }),
      tinted(new TorusGeometry(0.3, 0.06, 6, round), 0xe5304a, place(0, 0.68, -0.18, Math.PI / 2 - 0.3)),
    ];
    case 'punk': return [0, 1, 2, 3, 4].map((i) => {
      const a = -0.75 + i * 0.42;
      return tinted(new ConeGeometry(0.085, 0.42 - Math.abs(i - 1.8) * 0.04, 6), [0x35f0c0, 0x2fd3ff, 0x7b6cff, 0xc04bff, 0xff4fd0][i]!,
        place(0, 0.93 + Math.cos(a) * 0.46, -0.24 + Math.sin(a) * 0.46, a, 0, 0, 0.6, 1, 1.25));
    });
    case 'flamenco': return [
      ...[[0.2, 1.2, -0.12, 0.13], [0.31, 1.1, -0.05, 0.1], [0.12, 1.29, 0.0, 0.1]].map(([x, y, z, r]) => ball(r!, 0xe5203c, place(x!, y!, z!), seg)),
      ball(0.05, 0xff8a9c, place(0.22, 1.29, -0.06), 6),
      tinted(new CylinderGeometry(0.17, 0.09, 0.3, round, 1), 0x8a3b12, place(-0.03, 1.33, 0.06, 0.5, 0, 0, 1, 1, 0.3)),
      ...[0.34, 0.42, 0.5].map((r, i) => tinted(new TorusGeometry(r, 0.055, 6, round), i % 2 ? 0xffffff : 0xe5203c, place(0, 0.26 - i * 0.05, 0.4 + i * 0.05, Math.PI / 2 - 0.55))),
    ];
    case 'robot': return [
      tinted(new CylinderGeometry(0.02, 0.02, 0.3, 5), 0x46586b, place(0, 1.38, -0.22)), ball(0.075, 0xff3b52, place(0, 1.56, -0.22), 8),
      ...[-1, 1].map((s) => tinted(new CylinderGeometry(0.1, 0.1, 0.09, round), 0x46586b, place(s * 0.35, 0.96, -0.22, 0, 0, Math.PI / 2))),
      sculpt(roundBox(0, 0.62, 0.42, 0.2, 0.14, 0.1, 0.04), { bounds: [-0.35, 0.4, 0.2, 0.35, 0.85, 0.6], cell, color: 0x46586b, ao: 0.2 }),
      ball(0.04, 0x35f0c0, place(-0.09, 0.66, 0.51), 6), ball(0.04, 0xffd23c, place(0.0, 0.66, 0.52), 6), ball(0.04, 0xff3b52, place(0.09, 0.66, 0.51), 6),
    ];
    case 'unicorn': return [
      tinted(new ConeGeometry(0.085, 0.5, 8), 0xffd23c, place(0, 1.44, -0.38, -0.35)),
      ...[0xff6fae, 0xffb347, 0xffe45c, 0x5fe0a0, 0x5cb8ff, 0xb07bff].map((c, i) => {
        const a = -0.15 + i * 0.36;
        return ball(0.125 - i * 0.006, c, place((i % 2 ? 1 : -1) * 0.045, 0.93 + Math.cos(a) * 0.35, -0.22 + Math.sin(a) * 0.35, 0, 0, 0, 0.9, 1, 1), seg);
      }),
    ];
    case 'disco': return [
      sculpt(blend(0.08, sphere(0, 1.2, -0.18, 0.3), sphere(0.26, 1.08, -0.12, 0.2), sphere(-0.26, 1.08, -0.12, 0.2), sphere(0, 1.12, 0.1, 0.25), sphere(0.16, 1.36, -0.1, 0.18), sphere(-0.16, 1.36, -0.1, 0.18)),
        { bounds: [-0.6, 0.75, -0.6, 0.6, 1.7, 0.5], cell, color: 0x6a2c91, ao: 0.6 }),
      tinted(new TorusGeometry(0.3, 0.03, 6, round), 0xffe98a, place(0, 0.66, -0.2, Math.PI / 2 - 0.3)),
      ball(0.075, 0xffe98a, place(0, 0.58, -0.5), 8),
    ];
  }
}

/** How far each hat lifts the crown of a patosaurio, so it sits on top of it. */
const CROWN_LIFT: Partial<Record<SkinId, number>> = { pirate: 0.3, viking: 0.16, wizard: -0.06, chef: 0.5, punk: 0.26, robot: 0.14, disco: 0.24, astronaut: 0.14 };

/**
 * The patosaurio, our own boss: not a duckling made bigger but a broad, proud bird, chest out, wings like
 * fists on hips, a determined frown and a crown. Its head sits where a duck's does, so every skin fits.
 */
export function patosaurioGeometry(skin: SkinId = 'classic', lod: 'hero' | 'game' | 'far' = 'hero'): BufferGeometry {
  const pal = SKIN_PALETTE[skin];
  const { cell, seg, capeCell, beakCell, collar } = {
    hero: { cell: 0.062, seg: 14, capeCell: 0.05, beakCell: 0.036, collar: [8, 28] },
    game: { cell: 0.086, seg: 10, capeCell: 0.07, beakCell: 0.05, collar: [6, 18] },
    far: { cell: 0.13, seg: 5, capeCell: 0.1, beakCell: 0.07, collar: [4, 10] },
  }[lod];
  const low = lod === 'far';
  let body = blend(0.2,
    ellipsoid(0, 0.33, 0.1, 0.48, 0.36, 0.54),
    ellipsoid(0, 0.46, -0.2, 0.4, 0.34, 0.33),
    capsule([0, 0.42, 0.42], [0, 0.86, 0.72], 0.19, 0.05),
  );
  body = join(body, sphere(0, 0.93, -0.24, 0.345), 0.15);
  body = join(body, mirrorX(ellipsoid(0.47, 0.45, 0.06, 0.13, 0.23, 0.34, -0.3, -0.42)), 0.045);
  body = join(body, mirrorX(capsule([0.45, 0.33, -0.08], [0.55, 0.27, -0.3], 0.1, 0.06)), 0.05);
  body = flatBottom(body, 0.03, 0.12);
  const beak = join(
    ellipsoid(0, 0.885, -0.62, 0.22, 0.065, 0.19, 0.18),
    ellipsoid(0, 0.8, -0.58, 0.16, 0.05, 0.14, -0.16), 0.025,
  );
  // A cape down the back and a collar: from above and behind, that is what says who is in charge.
  const under = body;
  const cape: Sdf = (x, y, z) => Math.max(under(x, y, z) - 0.055, -0.1 - z, 0.34 + Math.abs(x) * 0.25 - y, z - 0.58);
  const parts: BufferGeometry[] = [
    sculpt(body, { bounds: [-0.85, -0.1, -0.75, 0.85, 1.42, 0.95], cell, color: pal.body, ao: 0.65, tris: low ? 400 : undefined }),
    sculpt(cape, { bounds: [-0.75, 0.25, -0.2, 0.75, 1.0, 0.7], cell: capeCell, color: 0xd91f3d, ao: 0.3, tris: low ? 130 : undefined }),
    tinted(new TorusGeometry(0.3, 0.06, collar[0], collar[1]), 0xffc21a, place(0, 0.69, -0.18, Math.PI / 2 - 0.3)),
    sculpt(beak, { bounds: [-0.34, 0.62, -0.95, 0.34, 1.05, -0.3], cell: beakCell, color: pal.beak, ao: 0.4, tris: low ? 50 : undefined }),
  ];
  // Dark skins need a pale frown to show it.
  const brow = skin === 'ninja' ? 0xf3f6ff : 0x4a2608;
  for (const s of [-1, 1]) {
    parts.push(ball(0.08, 0x15131f, place(s * 0.165, 0.995, -0.525, 0, 0, 0, 0.82, 1.05, 0.6), seg));
    if (!low) parts.push(ball(0.027, 0xffffff, place(s * 0.165 + 0.022, 1.025, -0.575), lod === 'hero' ? 8 : 6));
    parts.push(tinted(new BoxGeometry(0.25, 0.07, 0.09), brow, place(s * 0.16, 1.1, -0.545, -0.3, s * -0.3, s * 0.42)));
  }
  parts.push(...accessories(skin, seg, cell));
  const crown = crownGeometry(lod);
  // A size up from its head, about the point where it sits.
  crown.translate(0, -1.25, 0.23).scale(1.25, 1.25, 1.25).translate(0, 1.25 + (CROWN_LIFT[skin] ?? 0), -0.23);
  parts.push(crown);
  return fuse(...parts);
}

/**
 * The guide, who chooses for all: a white unicorn with its wings up, in a blue swimming ring. It is small and
 * seen from behind, among yellow ducklings: the ring is what sets it apart from them, and the horn is not gold.
 */
export function guideGeometry(): BufferGeometry {
  const parts = [duckGeometry('classic', 'game', false, true, { body: 0xffffff, beak: 0xff8b1f })];
  parts.push(tinted(new ConeGeometry(0.13, 0.8, 10), 0xff3d8b, place(0, 1.6, -0.34, -0.12)));
  [0xff4f97, 0xff9a1f, 0xffdf2e, 0x2fd07e, 0x2f9bff].forEach((c, i) => {
    const a = 0.1 + i * 0.4;
    parts.push(ball(0.13, c, place(0, 0.93 + Math.cos(a) * 0.36, -0.22 + Math.sin(a) * 0.38), 8));
  });
  const pieces = 8, turn = (Math.PI * 2) / pieces;
  for (let i = 0; i < pieces; i++) parts.push(tinted(new TorusGeometry(0.68, 0.2, 8, 5, turn), i % 2 ? 0xffffff : 0x1450f0, new Matrix4().makeRotationX(Math.PI / 2).premultiply(new Matrix4().makeRotationY(i * turn)).premultiply(new Matrix4().makeTranslation(0, 0.2, 0.05))));
  return fuse(...parts);
}

export type RoleModel = 'fireman' | 'umbrella' | 'whistle';
/** Specialists swim in front, so each one needs a silhouette readable from behind. */
export function roleGeometry(role: RoleModel, lod: Lod = 'game'): BufferGeometry {
  const seg = SEG[lod], round = seg * 2, cell = CELL[lod];
  const duck = duckGeometry('classic', lod);
  if (role === 'fireman') return fuse(duck,
    sculpt(flatBottom(ellipsoid(0, 1.14, -0.21, 0.36, 0.33, 0.38), 1.12, 0.03), { bounds: [-0.5, 1.0, -0.7, 0.5, 1.6, 0.3], cell, color: 0xe5203c, ao: 0.3 }),
    // Glints painted on: the helmet shines even from where no light catches it.
    ball(0.07, 0xffffff, place(-0.2, 1.36, -0.05, 0, 0, 0.6, 0.6, 1.5, 0.6), seg),
    ball(0.035, 0xffffff, place(-0.27, 1.24, -0.09), seg),
    tinted(new CylinderGeometry(0.44, 0.46, 0.05, round), 0xe5203c, place(0, 1.14, -0.15, -0.12, 0, 0, 1, 1, 1.12)),
    tinted(new BoxGeometry(0.07, 0.09, 0.74), 0xffd23c, place(0, 1.45, -0.2)),
    ball(0.1, 0xffd23c, place(0, 1.3, -0.55, 0, 0, 0, 1, 1.1, 0.5), seg));
  if (role === 'umbrella') return fuse(duck,
    tinted(new CylinderGeometry(0.035, 0.035, 0.95, 6), 0xffffff, place(0.3, 1.2, 0.05, 0, 0, -0.2)),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => tinted(new ConeGeometry(0.78, 0.34, 4, 1, true, (i * Math.PI) / 4, Math.PI / 4), i % 2 ? 0xffffff : 0x2f9bff, place(0.4, 1.72, 0.05, 0, 0, -0.2))),
    ball(0.07, 0xffd23c, place(0.44, 1.93, 0.05), seg));
  // The lifeguard: a red cap with its peak, a whistle on a cord and the red torpedo float across the back.
  return fuse(duck,
    sculpt(flatBottom(ellipsoid(0, 1.15, -0.21, 0.34, 0.27, 0.36), 1.13, 0.03), { bounds: [-0.5, 1.0, -0.7, 0.5, 1.5, 0.3], cell, color: 0xe5203c, ao: 0.3 }),
    tinted(new CylinderGeometry(0.2, 0.22, 0.04, round), 0xe5203c, place(0, 1.15, 0.14, 0.12, 0, 0, 1, 1, 1.2)),
    ball(0.07, 0xffffff, place(0, 1.43, -0.2, 0, 0, 0, 1.3, 0.6, 1.3), seg),
    tinted(new TorusGeometry(0.31, 0.03, 6, round), 0xffffff, place(0, 0.68, -0.18, Math.PI / 2 - 0.35)),
    tinted(new CylinderGeometry(0.09, 0.09, 0.2, round), 0xffd23c, place(0.05, 0.54, 0.19, 0, 0, Math.PI / 2)),
    tinted(new BoxGeometry(0.1, 0.08, 0.12), 0xffd23c, place(-0.11, 0.56, 0.2)),
    tinted(new CapsuleGeometry(0.19, 0.95, 4, round), 0xff3a2e, place(0, 0.82, -0.72, 0, 0, Math.PI / 2 - 0.22)),
    ...[-0.34, 0.34].map((x) => tinted(new TorusGeometry(0.2, 0.035, 6, round), 0xffffff, place(x, 0.82 + x * 0.22, -0.72, 0, Math.PI / 2, 0))));
}

/** Gold crown of a patosaurio. The red velvet at its foot is what sets the gold off from a yellow head. */
export function crownGeometry(lod: 'hero' | 'game' | 'far' = 'hero'): BufferGeometry {
  const d = {
    hero: { band: 20, hem: [8, 24], tip: 8, pearl: [7, 5], gem: [8, 6] },
    game: { band: 12, hem: [5, 14], tip: 6, pearl: [6, 4], gem: [6, 4] },
    far: { band: 8, hem: [3, 8], tip: 4, pearl: [4, 2], gem: [4, 2] },
  }[lod];
  const around = (n: number, r: number, f: (x: number, z: number, i: number) => BufferGeometry) =>
    Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return f(Math.cos(a) * r, -0.23 + Math.sin(a) * r, i); });
  return fuse(
    tinted(new CylinderGeometry(0.29, 0.25, 0.17, d.band, 1, true), 0xffc400, place(0, 1.33, -0.23)),
    tinted(new CylinderGeometry(0.25, 0.29, 0.17, d.band, 1, true), 0xffc400, place(0, 1.33, -0.23, Math.PI)),
    tinted(new TorusGeometry(0.265, 0.04, d.hem[0], d.hem[1]), 0xd91f3d, place(0, 1.25, -0.23, Math.PI / 2)),
    ...around(5, 0.26, (x, z) => tinted(new ConeGeometry(0.09, 0.26, d.tip), 0xffc400, place(x, 1.53, z))),
    ...around(5, 0.26, (x, z) => ball(0.05, 0xffffff, place(x, 1.67, z), d.pearl[0]!, d.pearl[1])),
    ...around(5, 0.285, (x, z, i) => ball(0.055, i % 2 ? 0x1d6bff : 0xe5203c, place(x, 1.33, z), d.gem[0]!, d.gem[1])));
}

export type GrimeKind = 'gunk' | 'fluff' | 'crust' | 'mold';
/** The Grime. It looks towards +Z, straight at the player, because its face carries all the comedy. */
/** `spore` is the Moho dressed for La Alcantarilla. */
export function grimeGeometry(kind: GrimeKind = 'gunk', lod: Lod = 'game', spore = false): BufferGeometry {
  const cell = CELL[lod], seg = SEG[lod];
  const base = new Color(), low = new Color(), tip = new Color();
  const gradient = (a: number, b: number, c: number, h: number) => (_x: number, y: number, _z: number, out: Color) => {
    base.set(a); low.set(b); tip.set(c);
    const t = Math.max(0, Math.min(1, y / h));
    out.copy(low).lerp(base, Math.min(1, t * 2)).lerp(tip, Math.max(0, t * 2 - 1));
  };
  const face = (y: number, z: number, s: number, brow: number): BufferGeometry[] => {
    const out: BufferGeometry[] = [];
    // Flat eyes and brows are all a speck can show, and it always faces whoever looks.
    if (lod === 'speck') {
      for (const k of [-1, 1]) out.push(
        tinted(new CircleGeometry(0.16 * s, 6), 0xffffff, place(k * 0.165 * s, y, z + 0.105 * s)),
        tinted(new CircleGeometry(0.085 * s, 4), 0x1a1020, place(k * 0.14 * s, y - 0.01, z + 0.12 * s)),
        tinted(new PlaneGeometry(0.29 * s, 0.085 * s), brow, place(k * 0.17 * s, y + 0.14 * s, z + 0.13 * s, 0, 0, k * 0.42)));
      return out;
    }
    const [white, pupil, mouth] = lod === 'far' ? [[5, 3], [4, 2], [4, 2]] : lod === 'mid' ? [[6, 4], [5, 2], [6, 3]]
      : [[seg, Math.round(seg * 0.7)], [Math.max(6, seg >> 1), Math.max(4, Math.round(Math.max(6, seg >> 1) * 0.7))], [seg, Math.round(seg * 0.7)]];
    for (const k of [-1, 1]) {
      out.push(ball(0.15 * s, 0xffffff, place(k * 0.155 * s, y, z, 0, 0, 0, 1, 1.1, 0.7), white![0]!, white![1]));
      out.push(ball(0.068 * s, 0x1a1020, place(k * 0.13 * s, y - 0.01, z + 0.095 * s, 0, 0, 0, 1, 1.1, 0.5), pupil![0]!, pupil![1]));
      out.push(tinted(new BoxGeometry(0.27 * s, 0.075 * s, 0.1 * s), brow, place(k * 0.165 * s, y + 0.13 * s, z + 0.07 * s, 0, 0, k * 0.42)));
    }
    out.push(ball(0.13 * s, 0x2a0d2e, place(0, y - 0.24 * s, z + 0.035 * s, 0, 0, 0, 1.25, 0.62, 0.5), mouth![0]!, mouth![1]));
    if (lod !== 'far') for (const k of [-1, 1]) out.push(tinted(new ConeGeometry(0.035 * s, 0.085 * s, 4), 0xfff6d8, place(k * 0.075 * s, y - 0.2 * s, z + 0.1 * s, Math.PI)));
    return out;
  };
  if (kind === 'fluff') {
    // A ball of scourer fluff: a round heart wrapped in springy curls, big eyed and more cheeky than cross.
    const curls = lod === 'speck' ? 7 : lod === 'far' ? 6 : lod === 'mid' ? 8 : 14;
    const loops = [...Array(curls)].map((_, i) => {
      // Spread evenly over the ball, leaving the face clear.
      const up = 1 - (2 * (i + 0.5)) / curls, ring = Math.sqrt(1 - up * up), turn = i * 2.39996;
      const x = Math.cos(turn) * ring, z = Math.sin(turn) * ring, front = z > 0.55 && Math.abs(up) < 0.6;
      const r = front ? 0.47 : 0.38, tint = [0xe4dcfa, 0xcfc6ee, 0xb4dcf4][i % 3]!;
      if (front) return null;
      // Too small for a spring to read: a knot of fluff does.
      if (lod === 'speck') return ball(0.17, tint, place(x * r, 0.48 + up * r, z * r), 4, 2);
      return tinted(new TorusGeometry(0.15, lod === 'far' ? 0.05 : 0.035, 3, lod === 'far' ? 4 : lod === 'mid' ? 5 : 8), tint,
        place(x * r, 0.48 + up * r, z * r, turn * 1.7, Math.atan2(x, z) + 0.7, up));
    }).filter((loop): loop is BufferGeometry => !!loop);
    // Coarser than the rest of the Grime: they come by the hundred and the curls hide the heart.
    return fuse(
      sculpt(sphere(0, 0.48, 0, 0.4), { bounds: [-0.55, -0.05, -0.55, 0.55, 1.05, 0.55], cell: cell * 1.35, color: gradient(0xd9d2f5, 0x9c93c4, 0xe4dcfa, 0.95), ao: 0.4, tris: ({ mid: 80, far: 40, speck: 20 } as Budget)[lod] }),
      ...loops,
      // A tuft on top, which is what bounces in one's eye.
      ...(lod === 'speck' ? [] : [tinted(new TorusGeometry(0.11, 0.028, 3, lod === 'far' ? 4 : lod === 'mid' ? 6 : 8), 0xe4dcfa, place(0.03, 0.98, 0, 0, 0.6, 0.3))]),
      ...face(0.56, 0.34, 1.12, 0x6a5f9a));
  }
  if (kind === 'crust') {
    const rocks = [...Array(9)].map((_, i) => {
      const a = i * 2.4 + 0.3, h = (i % 3) * 0.26 + 0.18;
      return ellipsoid(Math.cos(a) * 0.42, h, Math.sin(a) * 0.36 - 0.06, 0.26, 0.2, 0.26, a, a * 0.7);
    });
    return fuse(
      sculpt(flatBottom(blend(0.04, ellipsoid(0, 0.48, 0, 0.5, 0.5, 0.44), ...rocks), 0, 0.05), { bounds: [-0.95, -0.1, -0.95, 0.95, 1.2, 0.9], cell, color: gradient(0xa5673a, 0x5c3424, 0xd9a066, 1), ao: 0.8, tris: ({ mid: 230, far: 110, speck: 56 } as Budget)[lod] }),
      ...face(0.62, 0.42, 1.1, 0x3d2016));
  }
  if (kind === 'mold') {
    const caps = [[-0.26, 0.86, -0.06, 0.22], [0.24, 0.98, -0.1, 0.27], [0.02, 0.8, -0.3, 0.2]] as const;
    return fuse(
      sculpt(flatBottom(blend(0.16, ellipsoid(0, 0.4, 0, 0.44, 0.38, 0.4), ellipsoid(0, 0.06, 0, 0.6, 0.1, 0.55), ...caps.map(([x, y, z]) => capsule([x * 0.6, 0.5, z * 0.6], [x, y, z], 0.08))), 0, 0.05),
        { bounds: [-0.8, -0.1, -0.8, 0.8, 1.15, 0.8], cell, color: spore ? gradient(0xa42bd6, 0x4b1690, 0xff5fd2, 0.9) : gradient(0x3fae6b, 0x1c5a4e, 0x9be36a, 0.9), ao: 0.7, tris: ({ mid: 110, far: 56, speck: 28 } as Budget)[lod] }),
      // The hats are bigger down there, to be told from the Pringue at a glance.
      ...caps.map(([x, y, z, size]) => { const r = spore ? size * 1.35 : size; return sculpt(flatBottom(ellipsoid(x, y, z, r, r * 0.8, r), y, 0.05), { bounds: [x - 0.5, y - 0.15, z - 0.5, x + 0.5, y + 0.5, z + 0.5], cell: cell * 0.8, color: spore ? 0xff7058 : 0xff5f7a, ao: 0.3, tris: ({ mid: 40, far: 24, speck: 12 } as Budget)[lod] }); }),
      ...(lod === 'speck' ? [] : caps).flatMap(([x, y, z, size]) => {
        const r = spore ? size * 1.35 : size, dot = (dx: number, dy: number, dz: number, k: number) => ball(r * k, 0xffffff, place(x + r * dx, y + r * dy, z + r * dz, 0, 0, 0, 1, 0.5, 1), ...((lod === 'mid' || lod === 'far' ? [4, 2] : [6, 4]) as [number, number]));
        return spore && lod !== 'far' ? [dot(0.2, 0.72, 0.3, 0.26), dot(-0.55, 0.5, 0.35, 0.17), dot(0.6, 0.45, -0.2, 0.17)] : [dot(0.2, 0.7, 0.3, 0.25)];
      }),
      ...face(0.46, 0.33, 1, spore ? 0x2f0d5a : 0x123d35));
  }
  const goo = blend(0.17,
    ellipsoid(0, 0.4, 0, 0.42, 0.42, 0.38), ellipsoid(0, 0.05, 0, 0.6, 0.1, 0.55),
    capsule([0.05, 0.7, -0.02], [0.13, 1.08, 0.02], 0.13, 0.045), capsule([-0.2, 0.62, 0], [-0.33, 0.86, 0.02], 0.1, 0.04),
    capsule([0.32, 0.5, 0], [0.55, 0.62, 0.12], 0.1, 0.075), capsule([-0.34, 0.42, 0], [-0.55, 0.3, 0.16], 0.1, 0.08),
  );
  return fuse(
    sculpt(flatBottom(goo, 0, 0.06), { bounds: [-0.85, -0.1, -0.8, 0.85, 1.3, 0.8], cell, color: gradient(0xa42bd6, 0x4b1690, 0xff5fd2, 1.05), ao: 0.7, tris: ({ mid: 230, far: 110, speck: 56 } as Budget)[lod] }),
    ...face(0.55, 0.31, 1.08, 0x2f0d5a));
}

/** Fizzing bath bomb: the explosive barrel of this world. */
export function bathBombGeometry(a: number, b: number, lod: Lod = 'game'): BufferGeometry {
  const ca = new Color(a), cb = new Color(b), white = new Color(0xffffff);
  const shape = join(sphere(0, 0.85, 0, 0.8), ellipsoid(0, 0.85, 0, 0.92, 0.07, 0.92), 0.08);
  return sculpt(shape, {
    bounds: [-1.1, -0.1, -1.1, 1.1, 1.8, 1.1], cell: (lod === 'far' ? 0.17 : CELL[lod]) * 1.1, ao: 0.5,
    color: (x, y, z, out) => {
      const swirl = Math.sin(Math.atan2(z, x) * 3 + y * 5.5);
      out.copy(ca).lerp(cb, swirl > 0 ? 1 : 0);
      const speck = Math.sin(x * 23.1) * Math.sin(y * 19.7 + 1) * Math.sin(z * 21.3 + 2);
      if (speck > 0.45) out.lerp(white, 0.75);
    },
  });
}
