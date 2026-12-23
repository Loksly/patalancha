/** The islet at the mouth of each fork and the picture boards that say what lies down each side. */
import {
  CanvasTexture, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry,
  type MeshStandardMaterial,
} from 'three';
import type { ForkItem, Sign, SignIcon } from '../../sim/types';
import { place } from '../models';
import { fuse, tinted } from '../sculpt';

const BOARD = 3.5;
const TONE: Record<Sign['tone'], [string, string]> = { good: ['#1894ff', '#0b3f9e'], brave: ['#ff5a2c', '#8a1f06'], secret: ['#9b4dff', '#3d0f86'] };

type Ctx = CanvasRenderingContext2D;
const path = (g: Ctx, fill: string, stroke: string, width: number, draw: () => void) => {
  g.beginPath();
  draw();
  g.closePath();
  g.lineWidth = width;
  g.strokeStyle = stroke;
  g.stroke();
  g.fillStyle = fill;
  g.fill();
};
const dot = (g: Ctx, x: number, y: number, r: number, fill: string) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = fill; g.fill(); };

/** One picture, centred on the origin and about 100 wide. */
function icon(g: Ctx, name: SignIcon, ink: string): void {
  if (name === 'gunk' || name === 'big') {
    path(g, '#c24bff', ink, 9, () => { g.moveTo(-46, 34); g.bezierCurveTo(-60, -20, -30, -46, 0, -44); g.bezierCurveTo(32, -46, 62, -18, 46, 34); g.quadraticCurveTo(0, 52, -46, 34); });
    if (name === 'big') for (const side of [-1, 1]) path(g, '#ffe04a', ink, 8, () => { g.moveTo(side * 16, -40); g.lineTo(side * 48, -66); g.lineTo(side * 42, -26); });
    for (const side of [-1, 1]) { dot(g, side * 17, -10, 14, '#fff'); dot(g, side * 15, -8, 7, '#15131f'); }
    path(g, '#4a0d63', ink, 4, () => { g.moveTo(-20, 14); g.quadraticCurveTo(0, name === 'big' ? 8 : 34, 20, 14); g.quadraticCurveTo(0, 22, -20, 14); });
  } else if (name === 'gate') {
    path(g, '#6fe0ff', ink, 8, () => g.rect(-38, -26, 76, 56));
    for (const side of [-1, 1]) { path(g, '#fff', ink, 7, () => g.rect(side * 46 - 8, -36, 16, 74)); dot(g, side * 46, -42, 13, '#ffd60a'); }
    path(g, '#fff', ink, 5, () => { g.rect(-7, -14, 14, 32); }); path(g, '#fff', '#fff', 1, () => g.rect(-16, -5, 32, 14));
  } else if (name === 'pearls') {
    for (const [x, y, r] of [[-26, 16, 24], [26, 18, 22], [2, -22, 27]] as const) {
      path(g, '#ffe3fb', ink, 8, () => g.arc(x, y, r, 0, 7));
      dot(g, x - r * 0.3, y - r * 0.3, r * 0.28, '#fff');
    }
  } else if (name === 'brush') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.lineCap = 'round';
      g.strokeStyle = ink; g.lineWidth = 17; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 50, Math.sin(a) * 50); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 8; g.stroke();
    }
    path(g, '#ffb020', ink, 8, () => g.arc(0, 0, 21, 0, 7));
  } else {
    g.font = '128px "Lilita One", system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 22; g.strokeStyle = ink; g.strokeText('?', 0, 6); g.fillStyle = '#ffe04a'; g.fillText('?', 0, 6);
  }
}

/** The shape says as much as the colour: round is calm, spiky is brave, a diamond is a secret. */
function board(sign: Sign): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!, [fill, ink] = TONE[sign.tone];
  g.translate(128, 128);
  g.lineJoin = 'round';
  path(g, fill, '#fff', 20, () => {
    if (sign.tone === 'good') g.arc(0, 0, 112, 0, 7);
    else if (sign.tone === 'brave') for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = i % 2 ? 98 : 122; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    else { g.moveTo(0, -118); g.lineTo(118, 0); g.lineTo(0, 118); g.lineTo(-118, 0); }
  });
  const n = sign.icons.length;
  sign.icons.forEach((name, i) => {
    g.save();
    if (n > 1) { g.translate(i ? 28 : -28, i ? 38 : -34); g.scale(0.82, 0.82); }
    else g.scale(1.3, 1.3);
    icon(g, name, ink);
    g.restore();
  });
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A sandbar shaped like a drop, its point facing whoever arrives, with a float and a few toys on it. */
function islet(rubber: MeshStandardMaterial): Mesh {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.5, 1.5, 1.3, 4, 1.2, 8);
  shape.bezierCurveTo(1.1, 11, 0.5, 13, 0, 14);
  shape.bezierCurveTo(-0.5, 13, -1.1, 11, -1.2, 8);
  shape.bezierCurveTo(-1.3, 4, -0.5, 1.5, 0, 0);
  // Drawn in (x, forward) and laid flat: forward becomes -z.
  const sand = new ExtrudeGeometry(shape, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.22, bevelSegments: 4, curveSegments: 20 }).rotateX(-Math.PI / 2);
  const parts = [
    tinted(sand, 0xffd98a, place(0, -0.1, 0)),
    tinted(new TorusGeometry(0.75, 0.3, 12, 24), 0xff4f6e, place(0, 0.75, -3.4, Math.PI / 2.3)),
    tinted(new SphereGeometry(0.55, 18, 14), 0x6fe36a, place(0.2, 0.75, -6.6)),
    tinted(new CylinderGeometry(0.1, 0.13, 2.4, 10), 0xc98a3f, place(-0.15, 1.6, -9, 0, 0, 0.12)),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push(tinted(new SphereGeometry(0.5, 12, 8), i % 2 ? 0x2fbf71 : 0x47d98a, place(-0.3 + Math.cos(a) * 0.8, 2.85, -9 + Math.sin(a) * 0.8, 0.5 * Math.sin(a), 0, -0.5 * Math.cos(a), 1.3, 0.22, 0.7)));
  }
  const mesh = new Mesh(fuse(...parts), rubber);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

interface Built { fork: ForkItem; boards: Group[]; chosen: number; since: number }

export class Forks {
  readonly group = new Group();
  private built: Built[] = [];
  private readonly textures: CanvasTexture[] = [];

  constructor(private readonly rubber: MeshStandardMaterial) {}

  load(forks: readonly ForkItem[]): void {
    this.group.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); if (o.material !== this.rubber) (o.material as MeshBasicMaterial).dispose(); } });
    for (const t of this.textures.splice(0)) t.dispose();
    this.group.clear();
    this.built = forks.map((fork) => {
      const isle = islet(this.rubber);
      isle.position.set(0, 0, -fork.s);
      this.group.add(isle);
      const boards = fork.signs.map((sign, side) => {
        const map = board(sign);
        this.textures.push(map);
        const face = new Mesh(new PlaneGeometry(BOARD, BOARD), new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.3, side: DoubleSide, forceSinglePass: true, toneMapped: false }));
        face.position.y = 3.6;
        face.rotation.x = -0.45;
        const post = new Mesh(fuse(tinted(new CylinderGeometry(0.16, 0.16, 2.4, 10), 0xffffff, place(0, 1.1, -0.45))), this.rubber);
        post.castShadow = true;
        const g = new Group();
        g.add(post, face);
        g.position.set(side ? 2.5 : -2.5, 0, -fork.s + 0.5);
        this.group.add(g);
        return g;
      });
      return { fork, boards, chosen: -1, since: 0 };
    });
  }

  choose(index: number, path: number): void {
    const b = this.built[index];
    if (b) b.chosen = path;
  }

  /** `y` is the height of the water at each fork. */
  update(s: number, time: number, dt: number, y: (s: number) => number): void {
    for (const b of this.built) {
      const near = b.fork.s - s < 75 && s - b.fork.s < 40;
      for (const child of b.boards) child.visible = near;
      if (!near) continue;
      const height = y(b.fork.s);
      if (b.chosen >= 0) b.since += dt;
      b.boards.forEach((g, side) => {
        const taken = b.chosen === side, sign = side ? 1 : -1;
        // The board flown under pops away; the other drifts off with its side of the channel.
        const drift = b.chosen >= 0 && !taken ? Math.min(1, b.since / 2) : 0;
        g.position.x = sign * (2.5 + drift * drift * (3 - 2 * drift) * 6.6);
        g.position.y = height + Math.sin(time * 2.4 + side * 2) * 0.08;
        g.scale.setScalar(taken ? Math.max(0.001, 1 - b.since * 4) : 1);
        if (taken && b.since > 0.25) g.visible = false;
      });
    }
    for (const o of this.group.children) if (o instanceof Mesh) o.position.y = y(-o.position.z);
  }
}
