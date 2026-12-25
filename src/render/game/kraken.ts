/**
 * Pelukraken as a puppet: every piece is built once and a `Look` says how to stand them. What he does
 * with his braids is the whole of the fight, and his hair says how it is going.
 */
import { BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import * as K from '../krakenModels';
import { toyMaterial } from '../materials';

export type Eyes = 'open' | 'half' | 'shut' | 'wide';
export type Arm = 'rest' | 'cap' | 'comb' | 'mirror' | 'raise' | 'stuck' | 'undone' | 'cheek' | 'gone';
export interface Look {
  eyes: Eyes; mouth: K.Mouth; left: Arm; right: Arm;
  /** Brows: up is surprise, negative `frown` is pleading, positive is cross. */
  lift: number; frown: number;
  /** How dishevelled, 0..3. */
  mess: 0 | 1 | 2 | 3;
  cap: 'head' | 'braid' | 'none';
  wild?: boolean;
  pompom?: boolean;
}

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

/** Where each braid goes, seen from his right (+x); the left one mirrors it. */
type Path = [number, number, number][];
const PATHS: Record<Exclude<Arm, 'gone' | 'undone'>, Path> = {
  rest: [[2.6, 3.3, 0.2], [4.3, 3.0, 0.4], [5.4, 1.8, 0.7], [5.6, 0.7, 1.4], [6.2, 0.5, 1.9]],
  cap: [[2.7, 3.1, 0.4], [4.3, 3.4, 0.9], [5.1, 4.8, 1.2], [4.6, 6.2, 1.3], [3.7, 6.7, 1.3]],
  comb: [[2.8, 2.6, 0.6], [4.4, 2.9, 1.6], [4.5, 4.5, 2.4], [3.4, 5.1, 2.8], [2.5, 5.15, 2.9]],
  mirror: [[2.8, 2.0, 0.6], [4.3, 1.3, 1.6], [4.6, 1.2, 2.9], [3.9, 1.8, 3.6]],
  raise: [[2.6, 3.4, 0], [4.6, 4.6, -0.2], [4.8, 7.0, 0.3], [3.2, 8.4, 1.2], [1.6, 7.9, 2.2], [1.7, 6.7, 2.8]],
  stuck: [[2.7, 3.0, 0.4], [4.2, 3.9, 1.8], [3.8, 3.3, 4.6], [2.7, 1.6, 6.6], [2.3, 0.25, 7.8]],
  cheek: [[3.0, 2.3, 0.7], [4.7, 1.7, 1.9], [4.2, 1.9, 3.1], [2.5, 2.15, 3.15]],
};

export class Kraken {
  readonly group = new Group();
  private readonly skin = hair();
  private readonly plain = toyMaterial();
  private readonly glow = new MeshBasicMaterial({ vertexColors: true });
  private readonly beast = new Group();
  private readonly fringe: Mesh;
  private readonly wild: Mesh;
  private readonly strays: Mesh[];
  private readonly eyes: { group: Group; white: Mesh; pupil: Mesh; lid: Mesh; shut: Mesh }[];
  private readonly brows: Mesh[];
  private readonly mouths = new Map<K.Mouth, Mesh>();
  private readonly cheeks: Mesh[];
  private readonly pins: Mesh[];
  private readonly goggles: Mesh;
  private readonly tears: Mesh[];
  private readonly cap: Mesh;
  private readonly comb: Mesh;
  private readonly mirror: Mesh;
  private readonly arms = new Map<string, Group>();
  private readonly splash: Mesh;
  private readonly fluff = new Group();

  constructor() {
    const mesh = (g: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial = this.plain, parent: Group = this.beast): Mesh => {
      const m = new Mesh(g, material);
      m.castShadow = material !== this.glow;
      parent.add(m);
      return m;
    };
    mesh(K.krakenMop(), this.skin);
    mesh(K.krakenTresses(), this.skin);
    mesh(K.krakenStreaks(), this.glow);
    this.fringe = mesh(K.krakenFringe(), this.skin);
    this.wild = mesh(K.wildHair(), this.skin);
    this.strays = ([1, 2, 3] as const).map((step) => mesh(K.strays(step), this.skin));
    const white = K.eyeWhite(), pupil = K.eyePupil(), lid = K.eyeLid();
    this.eyes = [-1, 1].map((k) => {
      const group = new Group();
      group.position.set(k * K.EYE.x, K.EYE.y, K.EYE.z);
      this.beast.add(group);
      const eye = { group, white: mesh(white, this.plain, group), pupil: mesh(pupil, this.plain, group), lid: mesh(lid, this.skin, group), shut: mesh(K.eyeShut(k), this.glow, group) };
      eye.pupil.position.z = 0.55;
      eye.shut.position.z = 0.3;
      return eye;
    });
    const brow = K.brow();
    this.brows = [-1, 1].map(() => mesh(brow, this.skin));
    for (const kind of ['smug', 'pout', 'scream', 'grit', 'grin', 'wail'] as const) {
      const m = mesh(K.mouth(kind));
      m.position.set(0, K.MOUTH.y, K.MOUTH.z);
      this.mouths.set(kind, m);
    }
    const blush = K.blush();
    this.cheeks = [-1, 1].map((k) => {
      const m = mesh(blush);
      m.position.set(k * 2.05, 1.75, 2.0);
      m.rotation.y = k * 0.55;
      return m;
    });
    const pin = K.hairpin();
    this.pins = K.PINS.map(() => mesh(pin));
    this.goggles = mesh(K.goggles());
    const tear = K.tear();
    this.tears = [-1, 1].map(() => mesh(tear));
    this.cap = mesh(K.cap());
    this.comb = mesh(K.comb());
    this.mirror = mesh(K.mirror());
    this.splash = mesh(K.foamRing(34, 5));
    this.group.add(this.beast, this.fluff);
    const ball = mesh(K.pompom(), this.plain, this.fluff);
    ball.position.y = 2.1;
    for (const k of [-1, 1]) {
      const eye = mesh(K.eyeShut(k), this.glow, this.fluff);
      eye.position.set(k * 0.68, 2.45, 2.05);
      eye.scale.setScalar(0.8);
      const cheek = mesh(blush, this.plain, this.fluff);
      cheek.position.set(k * 1.15, 1.85, 1.82);
      cheek.rotation.y = k * 0.55;
    }
    const smile = mesh(K.mouth('grin'), this.plain, this.fluff);
    smile.position.set(0, 1.62, 2.08);
    smile.scale.setScalar(0.62);
    const bow = mesh(K.bow(), this.plain, this.fluff);
    bow.position.set(0.55, 4.0, 0.5);
    bow.rotation.z = -0.25;
    bow.scale.setScalar(1.35);
    mesh(K.foamRing(60, 11), this.plain, this.fluff).scale.setScalar(3.2);
  }

  /** The braid (or what is left of it) for one side, built the first time it is asked for. */
  private arm(side: number, kind: Arm): Group | null {
    if (kind === 'gone') return null;
    const key = `${kind}${side}`;
    let arm = this.arms.get(key);
    if (arm) return arm;
    arm = new Group();
    this.arms.set(key, arm);
    this.beast.add(arm);
    const flip = (p: Path): Path => p.map(([x, y, z]) => [x * side, y, z]);
    const streak = side > 0 ? K.TURQUOISE : K.PINK;
    const add = (g: BufferGeometry) => {
      const m = new Mesh(g, this.skin);
      m.castShadow = true;
      arm.add(m);
    };
    if (kind === 'undone') {
      // Three corkscrews where there was one braid.
      const from: [number, number, number] = [side * 2.8, 3.1, 0.4];
      add(K.curl(from, [side * 6.3, 5.2, 1.2], 0.55, 4, 0.2, K.HAIR_LIT));
      add(K.curl(from, [side * 6.6, 2.4, 1.6], 0.6, 4.5, 0.2, streak));
      add(K.curl(from, [side * 5.4, 0.5, 2.6], 0.5, 3.5, 0.2, K.HAIR));
    } else {
      const path = flip(PATHS[kind]);
      add(K.braid(path, kind === 'stuck' ? 0.72 : 0.6, streak));
      if (kind === 'rest' || kind === 'raise') {
        const bow = new Mesh(K.bow(side > 0 ? K.TURQUOISE : K.PINK), this.plain);
        const at = path[path.length - 1]!;
        bow.position.set(at[0], at[1] + 0.35, at[2] + 0.45);
        bow.scale.setScalar(0.7);
        arm.add(bow);
      }
    }
    return arm;
  }

  /** `time` only makes him breathe; with less motion, hand in zero. */
  set(look: Look, time: number): void {
    const mess = look.mess;
    this.beast.visible = !look.pompom;
    this.fluff.visible = !!look.pompom;
    if (look.pompom) {
      this.fluff.position.y = Math.sin(time * 2) * 0.12;
      this.fluff.rotation.z = Math.sin(time * 1.4) * 0.07;
      return;
    }
    const breathe = Math.sin(time * 2.1) * 0.015;
    this.beast.scale.set(1 - breathe, 1 + breathe, 1 - breathe);
    this.fringe.visible = !look.wild;
    this.wild.visible = !!look.wild;
    this.strays.forEach((m, i) => { m.visible = mess > i; });

    this.eyes.forEach((e, i) => {
      const k = i ? 1 : -1, shut = look.eyes === 'shut', wide = look.eyes === 'wide';
      e.white.visible = e.pupil.visible = e.lid.visible = !shut;
      e.shut.visible = shut;
      // Past the second step one eye starts to go.
      const odd = mess >= 2 && k > 0 ? (mess === 3 ? 0.78 : 0.88) : 1;
      e.group.scale.setScalar(odd * (wide ? 1.18 : 1));
      e.pupil.scale.setScalar(wide ? 0.55 : 1);
      e.pupil.position.set(-k * (wide ? 0 : 0.1), look.eyes === 'half' ? -0.18 : -0.05, 0.55);
      e.lid.rotation.x = look.eyes === 'half' ? 0.28 : wide ? -1.25 : -0.62;
      e.lid.rotation.z = -k * look.frown * 0.5;
    });
    this.brows.forEach((b, i) => {
      const k = i ? 1 : -1;
      b.position.set(k * 1.15, 3.7 + look.lift + (mess === 3 && k > 0 ? 0.18 : 0), 2.62);
      b.rotation.z = k * look.frown * 0.6 + (mess === 3 && k > 0 ? 0.25 : 0);
    });
    for (const [kind, m] of this.mouths) m.visible = kind === look.mouth;
    this.mouths.get(look.mouth)!.rotation.z = mess >= 2 && look.mouth === 'smug' ? 0.12 : 0;
    for (const c of this.cheeks) c.visible = true;

    this.pins.forEach((pin, i) => {
      const [x, y, z, roll] = K.PINS[i]!;
      // Crooked in turn; the worst of them hang by a hair.
      const loose = mess * 2 > i ? mess : 0, way = i % 2 ? 1 : -1;
      pin.position.set(x * (1 + loose * 0.04), y - loose * 0.17 * (i % 3), z + 0.25 + loose * 0.12);
      pin.rotation.z = roll + way * loose * 0.55;
    });
    this.tears.forEach((t, i) => {
      const k = i ? 1 : -1, run = (time * 0.9 + i * 0.5) % 1;
      t.visible = mess === 3;
      t.position.set(k * (1.95 + run * 0.25), 2.25 - run * 0.9, 2.75);
      t.rotation.z = k * 0.35;
    });
    this.goggles.position.set(mess * 0.14, 4.42 - mess * 0.12, 2.45);
    this.goggles.rotation.set(-0.3, 0, -mess * 0.14);

    for (const a of this.arms.values()) a.visible = false;
    for (const [side, kind] of [[-1, look.left], [1, look.right]] as const) {
      const a = this.arm(side, kind);
      if (a) a.visible = true;
    }
    const side = look.right === 'cap' || look.right === 'comb' || look.right === 'stuck' ? 1 : -1;
    this.cap.visible = look.cap !== 'none';
    if (look.cap === 'braid') {
      this.cap.position.set(3.15 * side, 7.0, 1.45);
      this.cap.rotation.set(0.15, 0, -side * 0.55);
    } else {
      this.cap.position.set(-0.85 - mess * 0.22, 5.72 - mess * 0.1, 1.5);
      this.cap.rotation.set(0.12, 0, 0.3 + mess * 0.2);
    }
    this.comb.visible = look.right === 'comb';
    this.comb.position.set(1.7, 5.1, 2.95);
    this.comb.rotation.z = -0.28 + Math.sin(time * 9) * 0.05;
    this.mirror.visible = look.left === 'mirror';
    this.mirror.position.set(-3.35, 2.95, 3.75);
    this.mirror.rotation.set(0, 0.5, 0.2);
    this.splash.visible = look.right === 'stuck' || look.left === 'stuck';
    this.splash.position.set(look.right === 'stuck' ? 2.3 : -2.3, 0.05, 8.4);
    this.splash.scale.setScalar(1.3);
  }
}
