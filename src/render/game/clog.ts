/**
 * El Gran Atasco as a puppet: every piece is sculpted once and a `Look` says how to stand them. What he
 * wears is what he throws, so his skin and his hoard are kept apart, and each thing leaves its hollow.
 */
import {
  BackSide, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Euler, Quaternion, RingGeometry, ShaderMaterial, SphereGeometry, Vector2, Vector3, type Material,
} from 'three';
import { EYE, MOUTH, PIPE, type ClogPiece, type Junk, type Mouth } from '../clogModels';
import { toyMaterial } from '../materials';

export type Eyes = 'proud' | 'open' | 'wide' | 'dizzy' | 'happy' | 'shut';
/** `rim`: on the pipe. `pluck` and `throw`: the left one has something. `stilts`: down on the water, holding him up. `hug`: in the boat. */
export type Hands = 'rim' | 'pluck' | 'throw' | 'cling' | 'charge' | 'up' | 'stilts' | 'hug';
export interface Look {
  eyes: Eyes; mouth: Mouth; hands: Hands;
  /** Brows: up is surprise, positive `frown` is cross, negative is worried. */
  lift: number; frown: number;
  /** Raspberry with temper. */
  rage: boolean;
  /** Cheeks full of water, 0..1. */
  puff: number;
  /** Which of the five things are still on him, and how far (0..1) they have fallen off. */
  worn: readonly boolean[]; drop: number;
  /** Where his body is, from his place in the pipe: along x, up, towards the player; then how he stands. */
  x: number; up: number; out: number; tilt: number; lean: number; size: number; squash: number;
  stars: boolean;
  /** Height of the geyser behind him, 0..1, and how far it has run clear. */
  geyser: number; clear: number;
  /** How far the pipe has given way into the water, 0 to 1. */
  sunk: number;
}
export const CALM_LOOK: Look = {
  eyes: 'proud', mouth: 'grin', hands: 'rim', lift: 0, frown: 0.05, rage: false, puff: 0, worn: [true, true, true, true, true], drop: 0,
  x: 0, up: 0, out: 0, tilt: 0, lean: 0, size: 1, squash: 1, stars: false, geyser: 0, clear: 0, sunk: 0,
};

/** A thing in the water or on the way: world position and the share of its time left. */
export interface Floating { kind: Junk; x: number; y: number; z: number; turn: number; tilt: number; size: number; left?: number; water?: number }
/** A duckling that was stuck behind him, with its lantern. */
export interface Stray { x: number; y: number; z: number; yaw: number; roll: number; size: number }
/** The paper boat he ends in, in the world. */
export interface Boat { x: number; y: number; z: number; lean: number }

/** Asks for a piece; `use` is called once it has been sculpted. */
export type Order = (name: ClogPiece, use: (g: BufferGeometry) => void) => void;

const EGGPLANT = 0x6a1f96, RASPBERRY = 0xd81b70;
/** How big the junk is on him, next to how big it floats. */
const WORN_SIZE = 0.72;
/** What he wears, in the order he throws it: the sim's cycle of can, sock and brush. */
export const WORN: readonly { kind: Junk; at: [number, number, number]; turn: [number, number, number] }[] = [
  { kind: 'can', at: [-3.25, 5.0, 1.45], turn: [0, 0.3, 0.7] },
  { kind: 'sock', at: [3.3, 4.75, 1.4], turn: [1.45, -0.35, -0.8] },
  { kind: 'brush', at: [1.9, 6.05, 0.95], turn: [1.15, -0.2, 0.55] },
  { kind: 'can', at: [-3.55, 2.35, 2.35], turn: [0, 0.45, -0.45] },
  { kind: 'sock', at: [3.55, 2.2, 2.35], turn: [1.4, -0.5, 0.6] },
];
/** The countdown ring round each thing, across and along. */
const RING: Record<Junk, [number, number]> = { can: [2.3, 2.1], sock: [3.1, 2.25], brush: [2.5, 2.35] };
/** How many of a kind can be about at once. */
const SPARES = 3;
/** Drawn bigger than the circle the sim hits, which stays where his mouth is. */
export const GIRTH = 1.14;
const OUTLINE = 0.13;
export const STRAYS = 20;

const tint = new Color();
const matrix = new Matrix4(), turn = new Quaternion(), euler = new Euler(), at = new Vector3(), size = new Vector3(), from = new Vector3(), to = new Vector3();
const UP = new Vector3(0, 1, 0);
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

/** A column of froth with a ragged edge: lime at the foot, clear water at the head, all of it `uClear` in the end. */
function froth(time: { value: number }, clear: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uTime: time, uClear: clear },
    vertexShader: `varying vec3 p; uniform float uTime;
      float lump(vec3 q){ return sin(q.x * 3.1 + q.y * 17. - uTime * 9.) * sin(q.z * 3.7 - q.y * 11. + uTime * 7.); }
      void main(){ p = position; vec3 q = position;
        q.xz *= 1. + .2 * lump(position) + .09 * sin(position.y * 41. - uTime * 15. + atan(position.z, position.x) * 7.);
        q.y *= 1. + .05 * sin(atan(position.z, position.x) * 9. + uTime * 12.) * step(.8, position.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.); }`,
    fragmentShader: `varying vec3 p; uniform float uTime, uClear;
      void main(){ float a = atan(p.z, p.x);
        float run = sin(a * 9. + sin(p.y * 13. - uTime * 10.) * 2.) * sin(p.y * 29. - uTime * 16. + a * 3.);
        // Streaks running up, thicker towards the top but never a solid lid.
        float foam = max(smoothstep(.15, .65, run), .65 * smoothstep(.82, 1.1, p.y) * step(-.2, run));
        // Torn at the very top.
        if (p.y > .9 && sin(a * 13. + uTime * 8. + p.y * 31.) + sin(a * 23. - uTime * 5. - p.y * 19.) > .45) discard;
        vec3 body = mix(vec3(.36, .86, .03), vec3(.2, .62, .95), max(smoothstep(.15, .75, p.y), uClear));
        gl_FragColor = vec4(mix(body, vec3(.93, 1., .95), foam), .82 + .18 * foam);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

interface Loose { kind: Junk; body: Mesh; edge: Mesh; ring: Mesh; track: Mesh }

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
  private readonly stilts: [Mesh, Mesh];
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
  private readonly hugged: Mesh;
  private readonly toy: Mesh;
  private readonly watch: Mesh;
  private readonly crown: Mesh;
  private readonly boat: Mesh;
  private readonly loose: Loose[] = [];
  private readonly geyser = new Group();
  private readonly column: Mesh;
  private readonly head: Mesh;
  private readonly drops: InstancedMesh;
  private readonly run = { value: 0 };
  private readonly clear = { value: 0 };
  private readonly ducks: InstancedMesh;
  private readonly lanterns: InstancedMesh;

  /** `duck` asks for the model of a duck, for the lost ones that come out behind him. */
  constructor(private readonly order: Order, duck: (use: (g: BufferGeometry) => void) => void) {
    this.skin.color.setHex(EGGPLANT);
    this.group.add(this.home);
    this.home.scale.setScalar(GIRTH);
    this.home.add(this.he);
    this.pipe = this.mesh('pipe', this.metal, this.home);
    this.mesh('body', this.skin);
    this.hands = [this.mesh('handLeft', this.skin), this.mesh('handRight', this.skin)];
    const limb = new CylinderGeometry(0.62, 0.5, 1, 14).translate(0, 0.5, 0);
    const white = new Float32Array(limb.getAttribute('position').count * 3).fill(0.85);
    limb.setAttribute('color', new BufferAttribute(white, 3));
    this.stilts = [new Mesh(limb, this.skin), new Mesh(limb, this.skin)];
    this.home.add(...this.stilts);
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
    this.hollows = new InstancedMesh(new SphereGeometry(0.72, 16, 10).scale(1, 0.85, 0.2), this.dent, WORN.length);
    this.hollows.frustumCulled = false;
    this.he.add(this.hollows);
    this.worn = WORN.map((w) => this.mesh(w.kind, this.plain));
    this.hugged = this.mesh('can', this.plain);
    this.toy = this.mesh('toy', this.plain);
    this.watch = this.mesh('watch', this.plain);
    this.watch.position.set(2.75, 1.25, 2.95);
    this.watch.rotation.set(-0.3, 0.3, -0.5);
    this.watch.scale.setScalar(0.8);
    this.crown = this.mesh('crown', this.metal);
    this.stars = this.crowd('star', this.plain, 5);
    this.boat = this.mesh('boat', this.plain, this.group);

    for (const kind of ['can', 'sock', 'brush'] as const) {
      const shape = { body: new BufferGeometry(), edge: new BufferGeometry() };
      this.order(kind, (g) => {
        shape.edge = fatter(g);
        for (const l of this.loose) if (l.kind === kind) { l.body.geometry = g; l.edge.geometry = shape.edge; }
      });
      for (let i = 0; i < SPARES; i++) {
        const body = new Mesh(shape.body, this.plain), edge = new Mesh(shape.edge, new MeshBasicMaterial({ color: 0xfff4cf, side: BackSide }));
        const paint = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: false, toneMapped: false });
        // The whole round dark, and what is left of it bright on top: it reads as emptying. Drawn over
        // the flock, as it lands right ahead of it.
        const track = new Mesh(new RingGeometry(0.7, 1.12, 48).rotateX(-Math.PI / 2), paint(0x120826, 0.9));
        const ring = new Mesh(new RingGeometry(0.76, 1.06, 64).rotateX(-Math.PI / 2), paint(0xffe21f, 1));
        track.renderOrder = 2;
        ring.renderOrder = 3;
        this.group.add(body, edge, track, ring);
        body.visible = edge.visible = track.visible = ring.visible = false;
        this.loose.push({ kind, body, edge, ring, track });
      }
    }

    // The geyser that blows him out: a ragged column, a head that falls outwards and drops flung round it.
    const foam = froth(this.run, this.clear);
    const lathe = (points: [number, number][]) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), 36);
    this.column = new Mesh(lathe([[1.3, 0], [1.02, 0.12], [0.88, 0.3], [0.82, 0.48], [0.86, 0.64], [0.96, 0.78], [1.05, 0.9], [0.9, 1]]), foam);
    this.head = new Mesh(lathe([[0.9, 0.82], [1.7, 0.92], [2.1, 0.99], [1.8, 1.06], [1.1, 1.1], [0.01, 1.12]]), foam);
    this.drops = new InstancedMesh(new SphereGeometry(0.34, 8, 6), new MeshBasicMaterial({ color: 0xffffff }), 48);
    this.drops.frustumCulled = false;
    this.geyser.add(this.column, this.head, this.drops);
    this.geyser.visible = false;
    this.home.add(this.geyser);

    this.ducks = new InstancedMesh(undefined, this.plain, STRAYS);
    this.ducks.frustumCulled = false;
    duck((g) => { this.ducks.geometry = g; });
    // A paper lantern with its dark cap, held over each one.
    const glow = new SphereGeometry(0.3, 10, 8).scale(1, 1.2, 1), cap = new CylinderGeometry(0.09, 0.12, 0.08, 8).translate(0, 0.38, 0);
    const paint = (g: BufferGeometry, color: number) => {
      const c = new Color(color), n = g.getAttribute('position').count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(a, i * 3);
      g.setAttribute('color', new BufferAttribute(a, 3));
      return g;
    };
    const lantern = new BufferGeometry();
    const parts = [paint(glow, 0xfff0ae), paint(cap, 0xd0502a)];
    const position: number[] = [], color: number[] = [];
    for (const part of parts) {
      const flat = part.toNonIndexed();
      position.push(...flat.getAttribute('position').array);
      color.push(...flat.getAttribute('color').array);
    }
    lantern.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    lantern.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
    this.lanterns = new InstancedMesh(lantern, new MeshBasicMaterial({ vertexColors: true }), STRAYS);
    this.lanterns.frustumCulled = false;
    this.ducks.visible = this.lanterns.visible = false;
    this.group.add(this.ducks, this.lanterns);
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
    this.he.position.set(look.x, look.up, look.out);
    this.he.rotation.set(look.tilt, 0, look.lean);
    this.he.scale.set(look.size / Math.sqrt(look.squash), look.size * look.squash, look.size);
    this.pipe.visible = look.sunk < 1;
    this.pipe.position.y = -16 * look.sunk * look.sunk;

    this.face(look, time);
    this.hold(look);
    this.wear(look, time);

    // The crown, tipped over one brow; it slips when he is dizzy.
    this.crown.position.set(look.stars ? 1.1 : -0.15, look.stars ? 5.75 : 6.05, 0.35);
    this.crown.rotation.set(0.18, 0, look.stars ? -0.5 : 0.1);
    this.stars.visible = look.stars;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + time * 2.4;
      stand(this.stars, i, Math.cos(a) * 3.1, 7.55 + Math.sin(a) * 0.3, 1 + Math.sin(a) * 1.5, 0, 0, a, 1);
    }
    this.blow(look.geyser, look.clear, time);
  }

  private wear(look: Look, time: number): void {
    const boat = look.hands === 'hug', drop = look.drop, falling = drop * drop;
    this.worn.forEach((m, i) => {
      const w = WORN[i]!, k = Math.sign(w.at[0]);
      m.visible = !boat && look.worn[i]!;
      m.position.set(w.at[0] + k * drop * 1.6, w.at[1] - falling * (w.at[1] + 1), w.at[2] + drop * (1.5 + (i % 3)));
      m.rotation.set(w.turn[0] + falling * 3, w.turn[1], w.turn[2] + k * falling * 2);
      m.scale.setScalar(WORN_SIZE);
      stand(this.hollows, i, w.at[0] * 0.98, w.at[1], w.at[2] - 0.05, 0, w.at[0] * 0.14, 0, !boat && !look.worn[i] ? 1 : 0);
    });
    this.hollows.visible = !boat;
    // In the boat: one tin in one hand, the duckling he has just been given in the other.
    this.hugged.visible = boat;
    this.hugged.position.set(-4.6, 3.6, 3.0);
    this.hugged.rotation.set(0.2, 0.3, 1.2);
    this.hugged.scale.setScalar(1.15);
    this.toy.visible = true;
    this.watch.visible = !boat;
    this.toy.position.set(boat ? 4.6 : -1.8, boat ? 3.7 : 6.35, boat ? 3.0 : 0.55);
    this.toy.rotation.set(0, boat ? -1.9 : -0.3, boat ? 0.05 * Math.sin(time * 2) : 0.3);
    this.toy.scale.setScalar(boat ? 1.9 : 1);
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
    this.cheeks.visible = look.puff > 0.02;
    for (const [kind, m] of this.mouths) m.visible = kind === look.mouth;
  }

  /** Both mitts, where the pose wants them. */
  private hold({ hands, x, up, out, size: scale }: Look): void {
    const [left, right] = this.hands;
    const put = (m: Mesh, px: number, py: number, pz: number, ry = 0, rz = 0, s = 1) => {
      m.position.set(px, py, pz);
      m.rotation.set(0, ry, rz);
      m.scale.setScalar(s);
    };
    // Resting or clinging they hold the pipe, not him: however far he is pushed, the grip stays on the rim.
    const rim = (PIPE.z + PIPE.tube + 0.15 - out) / scale;
    put(left, -4.95, 2.55, rim);
    put(right, 4.95, 2.55, rim);
    for (const s of this.stilts) s.visible = hands === 'stilts';
    if (hands === 'pluck') put(left, -3.9, 4.9, 2.6, 0.4, -0.7);
    else if (hands === 'throw') put(left, -4.6, 5.7, 2.6, 0.7, -1.25, 1.15);
    else if (hands === 'cling') { const y = 3.6 - up; put(left, -5.0, y, rim + 0.4, -0.2, -0.35, 1.3); put(right, 5.0, y, rim + 0.4, 0.2, 0.35, 1.3); }
    else if (hands === 'charge') { put(left, -4.4, 3.0, 2.2, 0.75, 0.3, 1.2); put(right, 4.4, 3.0, 2.2, -0.75, -0.3, 1.2); }
    else if (hands === 'up') { put(left, -4.7, 5.3, 1.0, 0.2, -1.15, 1.1); put(right, 4.7, 5.3, 1.0, -0.2, 1.15, 1.1); }
    else if (hands === 'hug') { put(left, -4.5, 2.6, 2.0, 0.6, -0.2); put(right, 4.5, 2.6, 2.0, -0.6, 0.2); }
    else if (hands === 'stilts') {
      // Down on the water well inside each half of the channel, the way between them left clear.
      const foot = 3.15 / GIRTH;
      this.hands.forEach((m, i) => {
        const k = i ? 1 : -1;
        put(m, (k * foot - x) / scale, (0.55 - up) / scale, 0.3, 0, k * 1.35, 0.9 / scale);
        from.set(k * foot, 0.7, out);
        to.set(x + k * 2.6 * scale, up + 2.4 * scale, out);
        const stilt = this.stilts[i]!;
        stilt.position.copy(from);
        stilt.scale.set(1, to.distanceTo(from), 1);
        stilt.quaternion.setFromUnitVectors(UP, to.sub(from).normalize());
      });
    }
  }

  private blow(height: number, clear: number, time: number): void {
    this.geyser.visible = height > 0.01;
    if (!this.geyser.visible) return;
    this.run.value = time;
    this.clear.value = clear;
    this.geyser.position.set(0, -0.5, -2.6);
    this.column.scale.set(2.3, 13.5 * height, 1.7);
    this.head.scale.set(1.9, 13.5 * height, 1.4);
    for (let i = 0; i < this.drops.count; i++) {
      const run = (i * 0.618 + time * 0.45) % 1, a = i * 2.4, out = 2 + run * run * 5.5;
      const y = 13.5 * height * (0.55 + 0.55 * Math.sin(run * Math.PI * 0.8)) - run * run * 6;
      stand(this.drops, i, Math.cos(a) * out, y, Math.sin(a) * out * 0.6, 0, 0, 0, (0.4 + (i % 4) * 0.25) * Math.min(1, height * 3));
      this.drops.setColorAt(i, tint.setHex([clear > 0.5 ? 0xbfefff : 0xb6ff52, 0x3fe7df, 0xffffff][i % 3]!));
    }
    this.drops.instanceColor!.needsUpdate = true;
  }

  /** Stands what is out of his hoard: in the water with its countdown, or on the way. */
  float(things: readonly Floating[]): void {
    const used = { can: 0, sock: 0, brush: 0 };
    const taken = new Set<Loose>();
    for (const t of things) {
      const l = this.loose[['can', 'sock', 'brush'].indexOf(t.kind) * SPARES + used[t.kind]];
      if (used[t.kind] >= SPARES || !l) continue;
      used[t.kind]++;
      taken.add(l);
      l.body.visible = l.edge.visible = true;
      for (const m of [l.body, l.edge]) {
        m.position.set(t.x, t.y, t.z);
        m.rotation.set(t.tilt, t.turn, 0);
        m.scale.setScalar(t.size);
      }
      l.ring.visible = l.track.visible = t.left !== undefined;
      if (t.left === undefined) continue;
      const [rx, rz] = RING[t.kind];
      for (const m of [l.ring, l.track]) {
        m.position.set(t.x, (t.water ?? 0) + 0.22, t.z);
        m.scale.set(rx, 1, rz);
      }
      l.ring.geometry.setDrawRange(0, Math.ceil(64 * Math.max(0, Math.min(1, t.left))) * 6);
    }
    for (const l of this.loose) if (!taken.has(l)) l.body.visible = l.edge.visible = l.ring.visible = l.track.visible = false;
  }

  /** The ducklings that were stuck behind him. */
  strays(ducks: readonly Stray[]): void {
    this.ducks.visible = this.lanterns.visible = ducks.length > 0;
    // Only as many as there are: an empty slot still costs its triangles.
    this.ducks.count = this.lanterns.count = Math.min(STRAYS, ducks.length);
    ducks.slice(0, STRAYS).forEach((d, i) => {
      stand(this.ducks, i, d.x, d.y, d.z, 0, d.yaw, d.roll, d.size);
      stand(this.lanterns, i, d.x, d.y + d.size * 1.9, d.z, 0, 0, d.roll * 0.5, d.size * 0.65);
    });
  }

  /** The paper boat, or none. */
  sail(boat: Boat | undefined): void {
    this.boat.visible = !!boat;
    if (!boat) return;
    this.boat.position.set(boat.x, boat.y, boat.z);
    this.boat.rotation.set(0, 0, boat.lean);
    this.boat.scale.set(1.05, 1.25, 1.15);
  }
}
