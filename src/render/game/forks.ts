/** The islet at the mouth of each fork and the picture boards that say what lies down each side. */
import {
  AdditiveBlending, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, Shape, SphereGeometry, SRGBColorSpace,
  TorusGeometry, Vector3, type MeshStandardMaterial,
} from 'three';
import type { ForkItem, Sign, SignIcon } from '../../sim/types';
import { ISLETS3 } from '../../sim/leap';
import { BRANCH, BRANCH3 } from './track';
import { place } from '../models';
import { fuse, tinted } from '../sculpt';

export const BOARD = 4.5;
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
    // A scrubbing brush: wooden back, grip on top, a comb of bristles underneath.
    g.lineCap = 'round';
    for (let x = -42; x <= 42; x += 17) {
      g.strokeStyle = ink; g.lineWidth = 17; g.beginPath(); g.moveTo(x, 0); g.lineTo(x * 1.12, 44); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 8; g.stroke();
    }
    path(g, '#ffb020', ink, 9, () => g.roundRect(-52, -20, 104, 30, 14));
    g.strokeStyle = ink; g.lineWidth = 24; g.beginPath(); g.moveTo(-28, -20); g.bezierCurveTo(-28, -58, 28, -58, 28, -20); g.stroke();
    g.strokeStyle = '#ffb020'; g.lineWidth = 11; g.stroke();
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

/** A round-backed islet of sand and grass, its point facing whoever arrives, with a palm and a float. */
function islet(rubber: MeshStandardMaterial, kitchen: boolean): Mesh {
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
  if (kitchen) return cuttingBoard(rubber, slab);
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
  const mesh = new Mesh(fuse(...parts), rubber);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** The same islet in La Cocina: a chopping board, half a lemon on it and mint standing where the palm was. */
function cuttingBoard(rubber: MeshStandardMaterial, slab: (w: number, from: number, to: number, depth: number, bevel: number) => ExtrudeGeometry): Mesh {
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
  const mesh = new Mesh(fuse(...parts), rubber);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** In a blackout the boards are neon: how far ahead they strike up, and the tint of one that is off. */
const STRIKE = 55, UNLIT = new Color().setRGB(0.022, 0.042, 0.17), WHITE = new Color(1, 1, 1);

/** A neon tube catching: two short stutters, or with less motion a plain fade. */
function strike(age: number, calm: boolean): number {
  if (calm) return Math.min(1, age / 0.6);
  return (age > 0.08 && age < 0.18) || (age > 0.26 && age < 0.42) ? 0.12 : 1;
}

/** The light a lit board throws round itself, in the colour of its path. */
function glow(width: number, depth: number, color: Color): Mesh<PlaneGeometry, ShaderMaterial> {
  const mesh = new Mesh(new PlaneGeometry(width, depth), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, forceSinglePass: true,
    uniforms: { uColor: { value: color }, uOn: { value: 0 } },
    vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uColor; uniform float uOn; varying vec2 q;
      void main(){
        float d = max(0., 1. - length(q));
        gl_FragColor = vec4(uColor, d * d * uOn);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 11.4;
  mesh.visible = false;
  return mesh;
}

interface Neon { face: Mesh<PlaneGeometry, MeshBasicMaterial>; glows: Mesh<PlaneGeometry, ShaderMaterial>[] }
const NOWHERE = new Matrix4().makeScale(0, 0, 0);
/** With three ways: how far apart the boards hang, how much smaller, and how much narrower each islet. */
const APART3 = 3.25, BOARD3 = 0.68, ISLE3 = 0.5;

/** Where the board of way `side` hangs, and where it drifts off to with its stretch of channel. */
const hung = (side: number, ways: number): [number, number] => (ways === 3 ? [(side - 1) * APART3, (side - 1) * BRANCH3] : [side ? 3 : -3, side ? 3 + BRANCH : -3 - BRANCH]);

interface Built { fork: ForkItem; boards: Group[]; posts?: InstancedMesh; neon: Neon[]; chosen: number; since: number; lit: number }

export class Forks {
  readonly group = new Group();
  private built: Built[] = [];
  private readonly textures: CanvasTexture[] = [];

  constructor(private readonly rubber: MeshStandardMaterial) {}

  /** `own` is the islet of a world that has its own. */
  load(forks: readonly ForkItem[], kitchen = false, own?: () => BufferGeometry): void {
    this.group.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); if (o.material !== this.rubber) (o.material as MeshBasicMaterial).dispose(); } });
    for (const t of this.textures.splice(0)) t.dispose();
    this.group.clear();
    this.built = forks.map((fork) => {
      // Two islets are one mesh, and cast no shadow: the channels round them already cost enough.
      const three = fork.paths.length === 3;
      const isle = own ? new Mesh(own(), this.rubber) : islet(this.rubber, kitchen);
      if (own) isle.castShadow = isle.receiveShadow = true;
      if (three) {
        const one = isle.geometry;
        isle.geometry = fuse(...[-ISLETS3, ISLETS3].map((x) => one.clone().applyMatrix4(new Matrix4().makeScale(ISLE3, 0.8, 0.85).setPosition(x, 0, 0))));
        one.dispose();
        isle.castShadow = false;
      }
      isle.position.set(0, 0, -fork.s);
      this.group.add(isle);
      const neon: Neon[] = [];
      const stick = () => fuse(tinted(new CylinderGeometry(0.16, 0.16, 2.4, 10), 0xffffff, place(0, 1.1, -0.45)));
      // Three posts are drawn at once; each follows its board.
      const posts = three ? new InstancedMesh(stick(), this.rubber, 3) : undefined;
      if (posts) {
        posts.frustumCulled = false;
        this.group.add(posts);
      }
      const boards = fork.signs.map((sign, side) => {
        const map = board(sign);
        this.textures.push(map);
        const face = new Mesh(new PlaneGeometry(BOARD, BOARD), new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.3, side: DoubleSide, forceSinglePass: true, toneMapped: false }));
        face.position.y = 4;
        face.rotation.x = -0.45;
        const g = new Group();
        // One halo behind the board and one spilt on the water under it.
        const tone = new Color(TONE[sign.tone][0]);
        const halo = glow(BOARD * 2, BOARD * 2, tone), spill = glow(7, 9, tone);
        halo.position.set(0, 4, -0.6);
        halo.rotation.x = face.rotation.x;
        spill.position.set(0, 0.12, 1.5);
        spill.rotation.x = -Math.PI / 2;
        neon.push({ face, glows: [halo, spill] });
        if (!posts) g.add(new Mesh(stick(), this.rubber));
        g.add(face, halo, spill);
        g.position.set(hung(side, fork.paths.length)[0], 0, -fork.s + 0.5);
        this.group.add(g);
        return g;
      });
      return { fork, boards, posts, neon, chosen: -1, since: 0, lit: 0 };
    });
  }

  /** Where each board on screen is, for whoever must keep out of their way. Good until the next update. */
  private readonly spots: Vector3[] = [];
  boards(): readonly Vector3[] {
    this.spots.length = 0;
    for (const b of this.built) for (const g of b.boards) if (g.visible && g.scale.x > 0.4) this.spots.push(this.pool[this.spots.length]!.set(g.position.x, g.position.y + 4, g.position.z));
    return this.spots;
  }
  private readonly pool = Array.from({ length: 12 }, () => new Vector3());

  /** 0 to 1: how close the flock at `s` is to choosing among three, whose outer boards need the camera in the middle. */
  crossroads(s: number): number {
    let most = 0;
    for (const b of this.built) {
      if (b.fork.paths.length !== 3) continue;
      const ahead = b.fork.s - s;
      most = Math.max(most, Math.min(1, (45 - ahead) / 15, (ahead + 6) / 6));
    }
    return Math.max(0, most);
  }

  choose(index: number, path: number): void {
    const b = this.built[index];
    if (b) b.chosen = path;
  }

  /** `y` is the height of the water at each fork; `night`, whether the lights are out. */
  update(s: number, time: number, dt: number, y: (s: number) => number, night = false, calm = false): void {
    for (const b of this.built) {
      const near = b.fork.s - s < 75 && s - b.fork.s < 40;
      for (const child of b.boards) child.visible = near;
      if (b.posts) b.posts.visible = near;
      if (!near) continue;
      const height = y(b.fork.s);
      if (b.chosen >= 0) b.since += dt;
      if (night && b.fork.s - s < STRIKE) b.lit += dt;
      // Both go dark as the flock passes, whichever it took.
      const on = night && b.lit > 0 ? strike(b.lit, calm) * (b.chosen < 0 ? 1 : Math.max(0, 1 - b.since / 0.4)) : 0;
      for (const { face, glows } of b.neon) {
        // Above the sheet of darkness, so that the board gives light of its own.
        face.renderOrder = night ? 11.5 : 0;
        if (night) face.material.color.lerpColors(UNLIT, WHITE, on);
        else face.material.color.copy(WHITE);
        for (const m of glows) { m.visible = on > 0; m.material.uniforms.uOn!.value = on * 0.75; }
      }
      b.boards.forEach((g, side) => {
        const taken = b.chosen === side, ways = b.fork.paths.length, [from, to] = hung(side, ways), small = ways === 3 ? BOARD3 : 1;
        // The board flown under pops away; the other drifts off with its side of the channel.
        const drift = b.chosen >= 0 && !taken ? Math.min(1, b.since / 2) : 0;
        g.position.x = from + (to - from) * drift * drift * (3 - 2 * drift);
        g.position.y = height + Math.sin(time * 2.4 + side * 2) * 0.08;
        g.scale.setScalar(small * (taken ? Math.max(0.001, 1 - b.since * 4) : 1));
        if (taken && b.since > 0.25) g.visible = false;
        if (b.posts) {
          g.updateMatrix();
          b.posts.setMatrixAt(side, g.visible ? g.matrix : NOWHERE);
          b.posts.instanceMatrix.needsUpdate = true;
        }
      });
    }
    for (const o of this.group.children) if (o instanceof Mesh && !(o instanceof InstancedMesh)) o.position.y = y(-o.position.z);
  }
}
