/**
 * El Gran Atasco as a puppet: every piece is sculpted once and a `Look` says how to stand them. What he
 * wears is what he throws, so his skin and his hoard are kept apart, and each thing leaves its hollow.
 */
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Euler, Quaternion, RingGeometry, SphereGeometry, Vector3, type Material,
} from 'three';
import { EYE, MOUTH, PIPE, type ClogPiece, type Junk, type Mouth } from '../clogModels';
import { toyMaterial } from '../materials';

export type Eyes = 'proud' | 'open' | 'wide' | 'dizzy' | 'happy' | 'shut';
/** `rim`: resting on the pipe. `pluck`: one holds what he has pulled off. `cling`: both hanging on. */
export type Hands = 'rim' | 'pluck' | 'throw' | 'cling' | 'charge' | 'up';
export interface Look {
  eyes: Eyes; mouth: Mouth; hands: Hands;
  /** Brows: up is surprise, positive `frown` is cross, negative is worried. */
  lift: number; frown: number;
  /** Raspberry with temper. */
  rage: boolean;
  /** Cheeks full of water, 0..1. */
  puff: number;
  /** How many of the five things are still on him. */
  worn: number;
  /** Where his body is, from his place in the pipe: along x, up, towards the player; then how he stands. */
  x: number; up: number; out: number; tilt: number; lean: number; size: number; squash: number;
  stars?: boolean; pipe?: boolean; boat?: boolean;
  /** Height of the geyser behind him, 0..1, and how far it has run clear. */
  geyser?: number; clear?: number;
}
export const CALM_LOOK: Look = { eyes: 'proud', mouth: 'grin', hands: 'rim', lift: 0, frown: 0.05, rage: false, puff: 0, worn: 5, x: 0, up: 0, out: 0, tilt: 0, lean: 0, size: 1, squash: 1, pipe: true };

/** A thing in the water, or in flight, or in his hand: world position and the share of its time left. */
export interface Floating { kind: Junk; x: number; y: number; z: number; turn: number; tilt?: number; left?: number }

/** Asks for a piece; `use` is called once it has been sculpted. */
export type Order = (name: ClogPiece, use: (g: BufferGeometry) => void) => void;

const EGGPLANT = 0x6a1f96, RASPBERRY = 0xd81b70;
/** How big the junk is on him, next to how big it floats. */
const WORN_SIZE = 0.72;
/** What he wears, in the order he throws it: the sim's cycle of can, sock and brush. */
const WORN: readonly { kind: Junk; at: [number, number, number]; turn: [number, number, number] }[] = [
  { kind: 'can', at: [-3.25, 5.0, 1.45], turn: [0, 0.3, 0.7] },
  { kind: 'sock', at: [3.3, 4.75, 1.4], turn: [1.45, -0.35, -0.8] },
  { kind: 'brush', at: [1.9, 6.05, 0.95], turn: [1.15, -0.2, 0.55] },
  { kind: 'can', at: [-3.55, 2.35, 2.35], turn: [0, 0.45, -0.45] },
  { kind: 'sock', at: [3.55, 2.2, 2.35], turn: [1.4, -0.5, 0.6] },
];
const RING: Record<Junk, [number, number]> = { can: [2.05, 1.85], sock: [2.9, 1.95], brush: [2.25, 2.1] };
// Drawn bigger than the circle the sim hits, which stays where his mouth is.
const GIRTH = 1.14;
const OUTLINE = 0.13;
const HUGGED: [number, number, number] = [2.5, 1.9, 3.1];
export const LOST = 160;

const tint = new Color();
const matrix = new Matrix4(), turn = new Quaternion(), euler = new Euler(), at = new Vector3(), size = new Vector3();
function stand(mesh: InstancedMesh, i: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy = sx, sz = sx): void {
  mesh.setMatrixAt(i, matrix.compose(at.set(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz)), size.set(sx, sy, sz)));
  mesh.instanceMatrix.needsUpdate = true;
}

/** The same shape a little fatter, to be drawn from behind: a pale edge round it. */
function fatter(g: BufferGeometry): BufferGeometry {
  const out = g.clone(), p = out.getAttribute('position') as BufferAttribute, n = out.getAttribute('normal');
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * OUTLINE, p.getY(i) + n.getY(i) * OUTLINE, p.getZ(i) + n.getZ(i) * OUTLINE);
  return out;
}

interface Loose { body: Mesh; edge: Mesh; ring: Mesh }

export class Puppet {
  /** Everything, in the world: the pipe and him at their place, and what floats wherever it is. */
  readonly group = new Group();
  private readonly home = new Group();
  private readonly he = new Group();
  private readonly skin = toyMaterial({ roughness: 0.16, rim: 0.85, bleed: 0.2 });
  private readonly dent = new MeshStandardMaterial({ roughness: 0.3 });
  private readonly plain = toyMaterial();
  private readonly metal = toyMaterial({ roughness: 0.25, metalness: 0.35, rim: 0.4 });
  private readonly pipe: Mesh;
  private readonly hands: [Mesh, Mesh];
  private readonly brows: InstancedMesh;
  private readonly whites: InstancedMesh;
  private readonly pupils: InstancedMesh;
  private readonly swirls: InstancedMesh;
  private readonly lids: InstancedMesh;
  private readonly lashes: InstancedMesh;
  private readonly cheeks: InstancedMesh;
  private readonly stars: InstancedMesh;
  private readonly hollows: InstancedMesh;
  private readonly mouths = new Map<Mouth, Mesh>();
  private readonly worn: Mesh[];
  private readonly toy: Mesh;
  private readonly watch: Mesh;
  private readonly crown: Mesh;
  private readonly boat: Mesh;
  private readonly loose = new Map<Junk, Loose>();
  private readonly geyser = new Group();
  private readonly column: Mesh;
  private readonly core: Mesh;
  private readonly spray: InstancedMesh;
  private readonly lost: InstancedMesh;
  private readonly lanterns: InstancedMesh;

  /** `duck` asks for the little model of a duck, for the lost ones that come out behind him. */
  constructor(private readonly order: Order, duck: (use: (g: BufferGeometry) => void) => void) {
    this.lost = new InstancedMesh(undefined, this.plain, LOST);
    this.lost.frustumCulled = false;
    duck((g) => { this.lost.geometry = g; });
    this.lanterns = new InstancedMesh(new SphereGeometry(0.34, 8, 6), new MeshBasicMaterial({ color: 0xffd76a }), LOST);
    this.lanterns.frustumCulled = false;
    this.group.add(this.lost, this.lanterns);
    this.lost.visible = this.lanterns.visible = false;
    this.skin.color.setHex(EGGPLANT);
    this.group.add(this.home);
    this.home.scale.setScalar(GIRTH);
    this.home.add(this.he);
    this.pipe = this.mesh('pipe', this.metal, this.home);
    this.mesh('body', this.skin);
    this.hands = [this.mesh('handLeft', this.skin), this.mesh('handRight', this.skin)];
    this.whites = this.crowd('eye', this.plain, 2);
    this.pupils = this.crowd('pupil', this.plain, 2);
    this.swirls = this.crowd('swirl', this.plain, 2);
    this.lids = this.crowd('lid', this.skin, 2);
    this.lashes = this.crowd('lash', this.plain, 2);
    this.brows = this.crowd('brow', this.plain, 2);
    this.cheeks = this.crowd('cheek', this.skin, 2);
    for (const kind of ['grin', 'grunt', 'wide', 'puff', 'roar', 'wobble', 'smile'] as const) {
      const m = this.mesh(`mouth:${kind}`, this.plain);
      m.position.set(0, MOUTH.y, MOUTH.z);
      this.mouths.set(kind, m);
    }
    // A dent in the rubber where something was: the same skin, in its own shade.
    const hollow = new SphereGeometry(0.72, 16, 10).scale(1, 0.85, 0.2);
    this.hollows = new InstancedMesh(hollow, this.dent, WORN.length);
    this.hollows.frustumCulled = false;
    this.he.add(this.hollows);
    this.worn = WORN.map((w) => {
      const m = this.mesh(w.kind, this.plain);
      m.position.set(...w.at);
      m.rotation.set(...w.turn);
      m.scale.setScalar(WORN_SIZE);
      return m;
    });
    this.toy = this.mesh('toy', this.plain);
    this.toy.position.set(-1.8, 6.35, 0.55);
    this.toy.rotation.set(0, -0.3, 0.3);
    this.watch = this.mesh('watch', this.plain);
    this.watch.position.set(2.75, 1.25, 2.95);
    this.watch.rotation.set(-0.3, 0.3, -0.5);
    this.watch.scale.setScalar(0.8);
    this.crown = this.mesh('crown', this.metal);
    this.stars = this.crowd('star', this.plain, 5);
    this.boat = this.mesh('boat', this.plain, this.home);

    for (const kind of ['can', 'sock', 'brush'] as const) {
      const body = this.mesh(kind, this.plain, this.group);
      const edge = new Mesh(undefined, new MeshBasicMaterial({ color: 0xfff4cf, side: BackSide }));
      this.order(kind, (g) => { edge.geometry = fatter(g); });
      const ring = new Mesh(new RingGeometry(0.84, 1, 64).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0.95, depthWrite: false }));
      ring.renderOrder = 2;
      this.group.add(edge, ring);
      body.visible = edge.visible = ring.visible = false;
      this.loose.set(kind, { body, edge, ring });
    }

    // The geyser that blows him out: a column with a brighter heart and drops flung round it.
    const water = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending });
    this.column = new Mesh(new CylinderGeometry(3.0, 1.9, 1, 24, 1, true).translate(0, 0.5, 0), water(0x9dff3c, 0.55));
    this.core = new Mesh(new CylinderGeometry(1.7, 1.1, 1, 18, 1, true).translate(0, 0.5, 0), water(0xd8fbff, 0.6));
    this.spray = new InstancedMesh(new SphereGeometry(0.34, 8, 6), new MeshBasicMaterial({ color: 0xffffff }), 70);
    this.spray.frustumCulled = false;
    this.geyser.add(this.column, this.core, this.spray);
    this.home.add(this.geyser);
  }

  // Nothing of his casts a shadow: it would draw him twice, and the water under him is busy enough.
  private mesh(name: ClogPiece, material: Material, parent: Group = this.he): Mesh {
    const mesh = new Mesh(undefined, material);
    this.order(name, (g) => { mesh.geometry = g; });
    parent.add(mesh);
    return mesh;
  }
  private crowd(name: ClogPiece, material: Material, count: number): InstancedMesh {
    const mesh = new InstancedMesh(undefined, material, count);
    mesh.frustumCulled = false;
    this.order(name, (g) => { mesh.geometry = g; });
    this.he.add(mesh);
    return mesh;
  }

  /** His place in the channel. */
  place(x: number, y: number, z: number): void { this.home.position.set(x, y, z); }

  /** `time` only moves what never holds still; with less motion, hand in zero. */
  set(look: Look, time: number): void {
    this.skin.color.setHex(look.rage ? RASPBERRY : EGGPLANT);
    this.dent.color.copy(this.skin.color).multiplyScalar(0.45);
    this.pipe.visible = !!look.pipe;
    this.he.position.set(look.x, look.up, look.out);
    this.he.rotation.set(look.tilt, 0, look.lean);
    this.he.scale.set(look.size / Math.sqrt(look.squash), look.size * look.squash, look.size);

    this.face(look, time);
    this.hold(look);

    const gone = WORN.length - look.worn;
    // In the boat all he has left is one tin, and he hugs it.
    this.worn.forEach((m, i) => {
      m.visible = look.boat ? i === 0 : i >= gone;
      m.position.set(...(look.boat && !i ? HUGGED : WORN[i]!.at));
    });
    this.toy.visible = this.watch.visible = !look.boat;
    this.hollows.visible = !look.boat;
    WORN.forEach((w, i) => stand(this.hollows, i, w.at[0] * 0.98, w.at[1], w.at[2] - 0.05, 0, w.at[0] * 0.14, 0, i < gone ? 1 : 0));

    // The crown, tipped over one brow; it slips when he is dizzy and stays put when the rest of him goes.
    this.crown.position.set(look.stars ? 1.1 : -0.15, look.stars ? 5.75 : 6.05, 0.35);
    this.crown.rotation.set(0.18, 0, look.stars ? -0.5 : 0.1);

    this.stars.visible = !!look.stars;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + time * 2.4;
      stand(this.stars, i, Math.cos(a) * 3.1, 7.55 + Math.sin(a) * 0.3, 1 + Math.sin(a) * 1.5, 0, 0, a, 1);
    }

    this.boat.visible = !!look.boat;
    if (look.boat) {
      // It floats on the water; he sits high enough in it for the hull to show under him.
      this.boat.position.set(look.x, 0.05, look.out);
      this.boat.scale.set(1.3, 1.45, 1.5);
    }
    this.blow(look.geyser ?? 0, look.clear ?? 0, time);
  }

  private face(look: Look, time: number): void {
    const eyes = look.eyes, shut = eyes === 'happy' || eyes === 'shut', dizzy = eyes === 'dizzy', wide = eyes === 'wide';
    this.whites.visible = !shut;
    this.pupils.visible = !shut && !dizzy;
    this.swirls.visible = dizzy;
    this.lids.visible = !dizzy;
    this.lashes.visible = shut;
    for (const i of [0, 1]) {
      const k = i ? 1 : -1, x = k * EYE.x, s = wide ? 1.18 : 1;
      stand(this.whites, i, x, EYE.y, EYE.z, 0, 0, 0, s);
      stand(this.pupils, i, x - k * 0.1 * s, EYE.y + (eyes === 'proud' ? -0.16 : -0.02) * s, EYE.z + 0.55 * s, 0, 0, 0, s * (wide ? 0.6 : 1));
      stand(this.swirls, i, x, EYE.y, EYE.z + 0.55, 0, 0, k * time * 5, 1);
      // Shut, the two halves of a lid close the eye; open, one hangs as low as the mood asks.
      const hang = shut ? 1.35 : eyes === 'proud' ? 0.12 : wide ? -1.2 : -0.6;
      stand(this.lids, i, x, EYE.y, EYE.z + 0.02, hang, 0, -k * look.frown * 0.55, s);
      stand(this.lashes, i, x, EYE.y - 0.1, EYE.z + 0.12, 0, 0, 0, 1, eyes === 'happy' ? 1 : -0.55, 1);
      stand(this.brows, i, k * 1.35, 5.35 + look.lift, 2.3, 0, k * 0.2, k * look.frown * 0.75, 1.05);
      stand(this.cheeks, i, k * 2.05, 2.55, 2.05, 0, 0, 0, look.puff * 1.15);
    }
    this.cheeks.visible = look.puff > 0;
    for (const [kind, m] of this.mouths) m.visible = kind === look.mouth;
  }

  /** Both mitts, where the pose wants them. */
  private hold({ hands, out, up, size, boat }: Look): void {
    const [left, right] = this.hands;
    const put = (m: Mesh, x: number, y: number, z: number, ry = 0, rz = 0, s = 1) => {
      m.position.set(x, y, z);
      m.rotation.set(0, ry, rz);
      m.scale.setScalar(s);
    };
    // Resting or clinging they hold the pipe, not him: however far he is pushed, the grip stays on the rim.
    const rim = boat ? 0.4 : (PIPE.z + PIPE.tube + 0.15 - out) / size;
    put(left, -4.95, 2.55, rim);
    put(right, 4.95, 2.55, rim);
    if (hands === 'pluck') put(left, -3.9, 4.9, 2.6, 0.4, -0.7);
    if (hands === 'throw') put(left, -4.6, 5.7, 2.6, 0.7, -1.25, 1.15);
    if (hands === 'cling') { const y = 3.6 - up; put(left, -5.0, y, rim + 0.4, -0.2, -0.35, 1.3); put(right, 5.0, y, rim + 0.4, 0.2, 0.35, 1.3); }
    if (hands === 'charge') { put(left, -5.1, 3.0, 2.2, 0.75, 0.3, 1.2); put(right, 5.1, 3.0, 2.2, -0.75, -0.3, 1.2); }
    if (hands === 'up') { put(left, -4.7, 5.3, 1.0, 0.2, -1.15, 1.1); put(right, 4.7, 5.3, 1.0, -0.2, 1.15, 1.1); }
  }

  private blow(height: number, clear: number, time: number): void {
    this.geyser.visible = height > 0;
    if (!height) return;
    this.geyser.position.set(0, -0.5, -2.8);
    this.column.scale.set(1, 15 * height, 1);
    this.core.scale.set(1, 17 * height, 1);
    (this.column.material as MeshBasicMaterial).color.setHex(0x9dff3c).lerp(tint.setHex(0x59c8ff), clear);
    for (let i = 0; i < this.spray.count; i++) {
      const run = (i * 0.618 + time * 0.35) % 1, a = i * 2.4, out = 1.8 + run * run * 6;
      const y = 15 * height * Math.sin(run * Math.PI * 0.72) + (i % 5) * 0.3;
      stand(this.spray, i, Math.cos(a) * out, y, Math.sin(a) * out * 0.6, 0, 0, 0, 0.5 + (i % 4) * 0.28);
      this.spray.setColorAt(i, tint.setHex([0xb6ff52, 0x3fe7df, 0xffffff][i % 3]!));
    }
    this.spray.instanceColor!.needsUpdate = true;
  }

  /** The ducklings that were stuck behind him, each with its lantern; `gift` is the one he is handed. */
  strays(ducks: readonly { x: number; y: number; z: number; yaw: number; size: number; lantern?: boolean }[]): void {
    this.lost.visible = this.lanterns.visible = ducks.length > 0;
    // Only as many as there are: an empty slot still costs its triangles.
    this.lost.count = this.lanterns.count = Math.min(LOST, ducks.length);
    for (let i = 0; i < LOST; i++) {
      const d = ducks[i];
      stand(this.lost, i, d?.x ?? 0, d?.y ?? 0, d?.z ?? 0, 0, d?.yaw ?? 0, 0, d?.size ?? 0);
      stand(this.lanterns, i, d?.x ?? 0, (d?.y ?? 0) + (d?.size ?? 0) * 2.3, d?.z ?? 0, 0, 0, 0, d?.lantern ? d.size : 0);
    }
  }

  /** Stands what is out of his hoard: in the water with its countdown, or on the way. */
  float(things: readonly Floating[]): void {
    for (const [kind, l] of this.loose) {
      const t = things.find((q) => q.kind === kind);
      l.body.visible = l.edge.visible = !!t;
      l.ring.visible = t?.left !== undefined;
      if (!t) continue;
      for (const m of [l.body, l.edge]) {
        m.position.set(t.x, t.y, t.z);
        m.rotation.set(t.tilt ?? 0, t.turn, 0);
      }
      if (t.left === undefined) continue;
      const [rx, rz] = RING[kind];
      l.ring.position.set(t.x, 0.2, t.z);
      l.ring.scale.set(rx, 1, rz);
      l.ring.geometry.setDrawRange(0, Math.ceil(64 * t.left) * 6);
    }
  }
}
