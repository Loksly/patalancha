/**
 * Pelukraken as a puppet: every piece is sculpted once and a `Look` says how to stand them. What he does
 * with his braids is the whole of the fight, and his hair says how it is going.
 */
import { Euler, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry, type Material } from 'three';
import { EYE, MOUTH, PINS, type KrakenPiece, type Mouth, type Plait } from '../krakenModels';
import { toyMaterial } from '../materials';

export type Eyes = 'open' | 'half' | 'shut' | 'wide';
export type Arm = Exclude<Plait, 'lie'> | 'gone';
export interface Look {
  eyes: Eyes; mouth: Mouth; left: Arm; right: Arm;
  /** Brows: up is surprise, negative `frown` is pleading, positive is cross. */
  lift: number; frown: number;
  /** How dishevelled, 0..3. */
  mess: number;
  cap: 'head' | 'braid' | 'none';
  wild?: boolean;
}

/** Asks for a piece; `use` is called once it has been sculpted. */
export type Order = (name: KrakenPiece, use: (g: BufferGeometry) => void) => void;

/** Night hair: its own violet edge, or it would be one more shadow on the water. */
function hair(): MeshStandardMaterial {
  const m = toyMaterial({ roughness: 0.42, rim: 0.7, bleed: 0.22 }), base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, gl) => {
    base.call(m, s, gl);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight += vec3(.7, .3, 1.) * pow(1. - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.6) * .55;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${key.call(m)}-mop`;
  return m;
}

const MOUTHS: readonly Mouth[] = ['smug', 'pout', 'scream', 'grit', 'grin', 'wail'];
/** Every braid he is ever seen with on his head, by side. */
const ARMS: readonly [Exclude<Arm, 'gone'>, -1 | 1][] = [
  ['rest', -1], ['rest', 1], ['raise', -1], ['raise', 1], ['cheek', -1], ['cheek', 1], ['undone', -1], ['undone', 1], ['cap', 1], ['comb', 1], ['mirror', -1],
];

const matrix = new Matrix4(), turn = new Quaternion(), euler = new Euler(), at = new Vector3(), size = new Vector3();
/** One of a crowd of the same thing. A size of 0 leaves it out. */
export function stand(mesh: InstancedMesh, i: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy = sx, sz = sx): void {
  mesh.setMatrixAt(i, matrix.compose(at.set(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz)), size.set(sx, sy, sz)));
  mesh.instanceMatrix.needsUpdate = true;
}

export class Puppet {
  readonly group = new Group();
  readonly skin = hair();
  readonly plain = toyMaterial();
  readonly glow = new MeshBasicMaterial({ vertexColors: true });
  private readonly fringe: Mesh;
  private readonly wild: Mesh;
  private readonly strays: Mesh[];
  private readonly shut: Mesh;
  private readonly whites: InstancedMesh;
  private readonly pupils: InstancedMesh;
  private readonly lids: InstancedMesh;
  private readonly brows: InstancedMesh;
  private readonly tears: InstancedMesh;
  private readonly pins: InstancedMesh;
  private readonly mouths = new Map<Mouth, Mesh>();
  private readonly goggles: Mesh;
  private readonly cap: Mesh;
  private readonly comb: Mesh;
  private readonly mirror: Mesh;
  private readonly arms = new Map<string, Mesh>();

  constructor(private readonly order: Order) {
    this.mesh('mop', this.skin);
    this.mesh('streaks', this.glow);
    this.fringe = this.mesh('fringe', this.skin);
    this.wild = this.mesh('wild', this.skin);
    this.strays = (['strays1', 'strays2', 'strays3'] as const).map((name) => this.mesh(name, this.skin));
    this.shut = this.mesh('shut', this.skin);
    this.whites = this.crowd('white', this.plain, 2);
    this.lids = this.crowd('lid', this.skin, 2);
    this.pupils = this.crowd('pupil', this.plain, 2);
    this.brows = this.crowd('brow', this.skin, 2);
    this.tears = this.crowd('tear', this.plain, 2);
    this.pins = this.crowd('pin', this.plain, PINS.length);
    for (const kind of MOUTHS) {
      const m = this.mesh(`mouth:${kind}`, this.plain);
      m.position.set(0, MOUTH.y, MOUTH.z);
      this.mouths.set(kind, m);
    }
    this.goggles = this.mesh('goggles', this.plain);
    this.cap = this.mesh('cap', this.plain);
    this.comb = this.mesh('comb', this.plain);
    this.mirror = this.mesh('mirror', this.plain);
    for (const [kind, side] of ARMS) this.arms.set(`${kind}${side}`, this.mesh(`plait:${kind}:${side}`, this.skin));
  }

  // Nothing of his casts a shadow: at night on the water it would not be seen, and it would draw him twice.
  private mesh(name: KrakenPiece, material: Material): Mesh {
    const mesh = new Mesh(undefined, material);
    this.order(name, (g) => { mesh.geometry = g; });
    this.group.add(mesh);
    return mesh;
  }
  private crowd(name: KrakenPiece, material: Material, count: number): InstancedMesh {
    const mesh = new InstancedMesh(undefined, material, count);
    mesh.frustumCulled = false;
    this.order(name, (g) => { mesh.geometry = g; });
    this.group.add(mesh);
    return mesh;
  }

  /** `time` only moves what never holds still; with less motion, hand in zero. */
  set(look: Look, time: number): void {
    const mess = look.mess, shut = look.eyes === 'shut', wide = look.eyes === 'wide';
    this.fringe.visible = !look.wild;
    this.wild.visible = !!look.wild;
    this.strays.forEach((m, i) => { m.visible = mess === i + 1; });
    this.shut.visible = shut;
    this.whites.visible = this.pupils.visible = this.lids.visible = !shut;
    for (const i of [0, 1]) {
      const k = i ? 1 : -1;
      // Past the second step one eye starts to go.
      const odd = mess >= 2 && k > 0 ? (mess === 3 ? 0.78 : 0.88) : 1, s = odd * (wide ? 1.18 : 1), x = k * EYE.x;
      stand(this.whites, i, x, EYE.y, EYE.z, 0, 0, 0, s);
      stand(this.pupils, i, x - k * (wide ? 0 : 0.1) * s, EYE.y + (look.eyes === 'half' ? -0.18 : -0.05) * s, EYE.z + 0.55 * s, 0, 0, 0, s * (wide ? 0.55 : 1));
      stand(this.lids, i, x, EYE.y, EYE.z, look.eyes === 'half' ? 0.28 : wide ? -1.25 : -0.62, 0, -k * look.frown * 0.5, s);
      const cocked = mess === 3 && k > 0;
      stand(this.brows, i, k * 1.15, 3.7 + look.lift + (cocked ? 0.18 : 0), 2.62, 0, 0, k * look.frown * 0.6 + (cocked ? 0.25 : 0), 1);
      const run = (time * 0.9 + i * 0.5) % 1;
      stand(this.tears, i, k * (1.95 + run * 0.25), 2.25 - run * 0.9, 2.75, 0, 0, k * 0.35, mess === 3 && !shut ? 1 : 0);
    }
    for (const [kind, m] of this.mouths) m.visible = kind === look.mouth;
    this.mouths.get(look.mouth)!.rotation.z = mess >= 2 && look.mouth === 'smug' ? 0.12 : 0;

    PINS.forEach(([x, y, z, roll], i) => {
      // Crooked in turn; the worst of them hang by a hair.
      const loose = mess * 2 > i ? mess : 0, way = i % 2 ? 1 : -1;
      stand(this.pins, i, x * (1 + loose * 0.04), y - loose * 0.17 * (i % 3), z + 0.25 + loose * 0.12, 0, 0, roll + way * loose * 0.55, 1);
    });
    this.goggles.position.set(mess * 0.14, 4.42 - mess * 0.12, 2.45);
    this.goggles.rotation.set(-0.3, 0, -mess * 0.14);

    for (const a of this.arms.values()) a.visible = false;
    for (const [side, kind] of [[-1, look.left], [1, look.right]] as const) {
      const a = this.arms.get(`${kind}${side}`);
      if (a) a.visible = true;
    }
    this.cap.visible = look.cap !== 'none';
    if (look.cap === 'braid') {
      this.cap.position.set(3.15, 7.0, 1.45);
      this.cap.rotation.set(0.15, 0, -0.55);
    } else {
      // It slides further down one side with every step.
      this.cap.position.set(-0.85 - mess * 0.5, 5.72 - mess * 0.33, 1.5 + mess * 0.12);
      this.cap.rotation.set(0.12, 0, 0.3 + mess * 0.34);
    }
    this.comb.visible = look.right === 'comb';
    this.comb.position.set(1.7, 5.1, 2.95);
    this.comb.rotation.z = -0.28 + Math.sin(time * 9) * 0.05;
    this.mirror.visible = look.left === 'mirror';
    this.mirror.position.set(-3.35, 2.95, 3.75);
    this.mirror.rotation.set(0, 0.5, 0.2);
  }
}
