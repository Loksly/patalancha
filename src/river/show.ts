/**
 * What the river adds to the channel: the gates of the locks, the little docks where the saved ducks
 * stand, the water that lifts them and the buoy of the record. It draws; the trip says how far along.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HALF } from '../sim/constants';
import type { Game } from '../sim/state';
import type { Aside, AsideScene } from '../render/game/view';
import { toyMaterial } from '../render/materials';

const HEIGHT = 2.1, THICK = 0.45;
/** Docks along both rims: how far in from the middle they start, how wide and long they are. */
const DOCK_IN = 2.9, DOCK_W = 2.2, DOCK_L = 11, DOCK_Y = 0.55;
/** How many of the saved are seen: a crowd reads as a crowd long before the hundreds. */
const MOST_SEEN = 64;
/** How long a jump takes, and how far apart the first and the last leave, as shares of the whole. */
const HOP = 0.3, SPREAD = 0.7;

const ease = (u: number): number => { const c = Math.max(0, Math.min(1, u)); return c * c * (3 - 2 * c); };

/** How tall the poles of a gate are, and the colours of the bunting. */
const MAST = 4.3, BUNTING = [0xff4f6e, 0xffd23c, 0x47c9ff, 0x7ddc5a, 0xb46bff];

/** Any geometry painted all over with one colour. */
function painted(g: BufferGeometry, color: number): BufferGeometry {
  const c = new Color(color), n = g.attributes.position!.count, colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  return g.setAttribute('color', new BufferAttribute(colors, 3));
}

/**
 * What dresses a gate: a mast at each end with a lantern on top, bunting slung between them and a
 * lifebuoy hung on one. All one piece, and nothing gives light: the glass is only bright.
 */
function dressing(): BufferGeometry {
  const at = HALF + 0.45, parts: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * at;
    parts.push(box(0.26, MAST, 0.26, x, MAST / 2, 0, 0x4a2a18));
    parts.push(painted(new CylinderGeometry(0.24, 0.24, 0.52, 8).translate(x, MAST + 0.34, 0), 0xfff3a0));
    parts.push(painted(new ConeGeometry(0.42, 0.3, 8).translate(x, MAST + 0.75, 0), 0xc8321e), painted(new CylinderGeometry(0.33, 0.33, 0.1, 8).translate(x, MAST + 0.05, 0), 0xc8321e));
  }
  const flags = 13, sag = (u: number) => MAST - 0.15 - Math.sin(u * Math.PI) * 0.85;
  for (let i = 0; i < flags; i++) {
    const u = (i + 0.5) / flags, x = -at + u * at * 2;
    // A flat cone of three sides, point down, makes a pennant seen from both sides of the gate.
    parts.push(painted(new ConeGeometry(0.34, 0.72, 3).rotateX(Math.PI).scale(1, 1, 0.16).translate(x, sag(u) - 0.36, 0), BUNTING[i % BUNTING.length]!));
  }
  for (let i = 0; i < 20; i++) {
    const u = (i + 0.5) / 20;
    parts.push(box((at * 2) / 20, 0.06, 0.06, -at + u * at * 2, sag(u), 0, 0xfff1dc));
  }
  for (let i = 0; i < 8; i++) parts.push(painted(new TorusGeometry(0.55, 0.2, 8, 6, Math.PI / 4).rotateZ((i * Math.PI) / 4).translate(-at + 0.1, 1.9, 0.3), i % 2 ? 0xff3348 : 0xfff6ee));
  return mergeGeometries(parts)!;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, color: number): BufferGeometry {
  return painted(new BoxGeometry(w, h, d).translate(x, y, z), color);
}

/** One leaf of a gate, hinged at its left edge and reaching to the middle of the channel. */
function leaf(side: number): BufferGeometry {
  const planks = [...Array(6)].map((_, i) => box(HALF / 6 - 0.05, HEIGHT, THICK, -side * (i + 0.5) * (HALF / 6), HEIGHT / 2, 0, i % 2 ? 0x9a5a2c : 0x7f4520));
  const bands = [0.4, 1.65].map((y) => box(HALF, 0.22, THICK + 0.12, (-side * HALF) / 2, y, 0, 0xffc21c));
  return mergeGeometries([...planks, ...bands, box(0.5, HEIGHT + 0.5, 0.7, 0, (HEIGHT + 0.5) / 2, 0, 0x4a2a18)])!;
}

function docks(): BufferGeometry {
  return mergeGeometries([-1, 1].flatMap((side) => {
    const x = side * (DOCK_IN + DOCK_W / 2);
    return [...Array(10)].map((_, i) => box(DOCK_W, 0.3, DOCK_L / 10 - 0.08, x, DOCK_Y - 0.15, -(i + 0.5) * (DOCK_L / 10), i % 2 ? 0xc98a4b : 0xb3733a))
      .concat([0.3, DOCK_L - 0.3].map((z) => box(0.35, 1.4, 0.35, side * DOCK_IN, DOCK_Y - 0.4, -z, 0x5a3318)));
  }))!;
}

export class RiverShow implements Aside {
  readonly group = new Group();
  private readonly back = new Group();
  private readonly front = new Group();
  private readonly docks: Mesh;
  private readonly water: Mesh;
  private readonly buoy: Mesh;
  /** 0 is open and 1 is shut. */
  shut = { back: 0, front: 1 };
  /** How far the saved ducks are into their jump, how high the water is, and how many of them there are. */
  jump = 0;
  rise = 0;
  saved = 0;
  /** Whether the flock has left the water, and the gates of the lock stand behind it. */
  locking = false;
  /** A gate swinging open ahead at the start of a stretch. */
  opening = false;
  /** The end of the river: fireworks. */
  party = false;
  private burst = 0;
  /** Seconds since the record was passed, or less than 0. */
  record = -1;
  /** Where the flock was when the lock closed, and what the labels say. */
  private from: { x: number; z: number }[] = [];
  private where = 0;
  /** Set by the trip while a panel covers part of the lock. */
  readonly shift = { x: 0, y: 0 };
  caption = '';
  cheer = '';

  constructor() {
    const wood = toyMaterial({ roughness: 0.6, rim: 0.25, bleed: 0.1 }), trim = dressing();
    for (const gate of [this.back, this.front]) {
      for (const side of [-1, 1]) {
        const mesh = new Mesh(leaf(side), wood);
        mesh.position.x = side * HALF;
        // No shadows cast: with the sun low and the sea far below they fall as long dark stripes.
        mesh.receiveShadow = true;
        gate.add(mesh);
      }
      // After the leaves: it stays put while they swing.
      gate.add(new Mesh(trim, wood));
    }
    this.docks = new Mesh(docks(), wood);
    this.docks.receiveShadow = true;
    this.water = new Mesh(new PlaneGeometry(HALF * 2, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x46c8ff, transparent: true, opacity: 0.45, depthWrite: false }));
    const ring = new TorusGeometry(0.85, 0.34, 12, 24).rotateX(Math.PI / 2), c = new Float32Array(ring.attributes.position!.count * 3);
    for (let i = 0; i < c.length; i += 3) {
      const a = Math.atan2(ring.attributes.position!.getZ(i / 3), ring.attributes.position!.getX(i / 3));
      c.set(Math.floor((a / Math.PI + 1) * 4) % 2 ? [0.8, 0.03, 0.05] : [0.95, 0.95, 0.95], i);
    }
    this.buoy = new Mesh(ring.setAttribute('color', new BufferAttribute(c, 3)), wood);
    this.group.add(this.back, this.front, this.docks, this.water, this.buoy);
  }

  get hidesFlock(): boolean { return this.locking; }
  readonly past = DOCK_L + 6;

  /** A new stretch: nothing of the last lock stays. */
  reset(): void {
    this.shut = { back: 0, front: 1 };
    this.jump = this.rise = this.saved = 0;
    this.locking = this.opening = this.party = false;
    this.record = -1;
    this.from = [];
    this.caption = this.cheer = '';
    this.shift.x = this.shift.y = 0;
  }

  /** Close the lock behind the flock of `g`, which has just arrived with `n` ducks. */
  arrive(g: Game, n: number): void {
    this.locking = true;
    this.where = g.flock.s;
    this.saved = n;
    const b = g.bodies, seen = Math.min(MOST_SEEN, n);
    this.from = [...Array(seen)].map((_, i) => {
      const k = i % Math.max(1, b.count);
      return { x: (b.x[k] ?? 0) + Math.sin(i * 7.3) * 0.5, z: -(b.s[k] ?? g.flock.s) + Math.cos(i * 4.1) * 0.5 };
    });
  }

  draw({ game, s, time, dt, fx, ducks, mates, guide, at, calm }: AsideScene): void {
    // The gate that opened at the start stays until it is well behind.
    if (this.opening && s > 18) {
      this.opening = false;
      this.shut.front = 1;
    }
    const gate = (group: Group, z: number, shut: number) => {
      const o = at(z);
      group.position.set(o.x, o.y, -z);
      group.children.slice(0, 2).forEach((m, i) => { m.rotation.y = (i ? -1 : 1) * (1 - ease(shut)) * 1.75; });
    };
    // Before the lock, the far gate waits past the finish; after a swap, the same one opens at the start.
    gate(this.front, this.locking ? this.where + DOCK_L + 1.5 : this.opening ? 7 : game.level.length + 1.5, this.shut.front);
    gate(this.back, this.where - 5.5, this.shut.back);
    this.back.visible = this.locking && this.shut.back > 0;
    this.docks.visible = this.water.visible = this.locking;
    this.front.visible = this.locking || this.opening || game.level.length - s < 90;
    this.buoy.visible = this.record >= 0;
    if (!this.locking) return;

    const o = at(this.where), z0 = -this.where;
    this.docks.position.set(o.x, o.y, z0 + 2.5);
    this.water.position.set(o.x, o.y + 0.12 + ease(this.rise) * 0.9, z0 - 2);
    this.water.scale.z = DOCK_L + 8;
    fx.lift = o.y;
    if (this.rise > 0.05 && this.rise < 1 && !calm) {
      for (let i = 0; i < 3; i++) fx.spray(o.x + (Math.random() - 0.5) * HALF * 2, 0.3 + this.rise, z0 - Math.random() * 8, 3);
    }

    if (this.party && !calm && (this.burst -= dt) <= 0) {
      // Under three flashes a second.
      this.burst = 0.4;
      fx.bathBomb(o.x + (Math.random() - 0.5) * 9, z0 - Math.random() * 9, 2.2, Math.random() < 0.5 ? [0xffd23c, 0xfff0a0] : [0xff5fd2, 0xffd1f2]);
    }

    // The guide stays in the water, and turns round to see them wave.
    const gone = ease(Math.min(1, this.jump));
    guide.put(o.x + game.flock.x * (1 - gone), this.water.position.y + 0.15 + Math.sin(time * 3.4) * 0.07, z0, gone * Math.PI + Math.sin(time * 1.3) * 0.2, 0, Math.sin(time * 2.6) * 0.06, 1.45);

    const columns = 4;
    this.from.forEach((start, i) => {
      const side = i % 2 ? 1 : -1, place = i >> 1;
      const x1 = side * (DOCK_IN + 0.3 + (place % columns) * ((DOCK_W - 0.6) / (columns - 1)));
      const z1 = z0 + 0.6 - Math.floor(place / columns) * 1.15;
      const u = Math.max(0, Math.min(1, (this.jump - (i / this.from.length) * SPREAD) / HOP));
      const x = start.x + (x1 - start.x) * u, z = start.z + (z1 - start.z) * u;
      const there = u >= 1, wave = there ? Math.sin(time * 9 + i * 1.7) : 0;
      const y = u * DOCK_Y + Math.sin(u * Math.PI) * (calm ? 0.2 : 2.6) + (there ? Math.abs(wave) * 0.16 : 0);
      // Turned round to face whoever brought them, and rocking: the nearest a duck gets to waving.
      const herd = i % 5 === 4 ? mates : ducks;
      herd.put(x + o.x, y + o.y, z, there ? Math.sin(i) * 0.3 : u * Math.PI * 2, 0, there ? wave * 0.32 : 0, 0.62);
    });

    if (this.record >= 0) {
      this.record += dt;
      const up = ease(this.record * 3), bob = Math.sin(time * 4) * 0.12;
      this.buoy.position.set(o.x, o.y + 0.3 + bob + ease(this.rise) * 0.9, z0 - 3);
      this.buoy.scale.setScalar(up);
      mates.put(o.x, this.buoy.position.y + 0.1, z0 - 3, Math.sin(time * 2) * 0.4, 0, bob, 1.3 * up);
    }
  }

  labels({ s, at, labels, camera }: AsideScene): void {
    if (!this.locking) return;
    const o = at(s);
    if (this.caption) labels.tag('lockSafe', this.caption, 'count lock', o.x, o.y + 4.2, -this.where - 4, camera);
    if (this.cheer) labels.tag('lockCheer', this.cheer, 'count cheer', o.x, o.y + 2.5, -this.where - 3, camera);
  }
}
