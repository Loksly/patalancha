/**
 * The slide as it is seen: its own scene, so nothing of the game has to make way for it. Reads the sim
 * and its events; decides nothing.
 */
import {
  BufferAttribute, BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, DirectionalLight, HemisphereLight, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, TorusGeometry, Vector3, type ShaderMaterial,
} from 'three';
import { Rng } from '../../sim/rng';
import { SLIDE_SPEED, splitAt, type Slide, type SlideDef } from '../../sim/slide';
import type { DecorKind } from '../decor';
import { clock, toyMaterial } from '../materials';
import { Crown } from '../splash';
import type { Stage } from '../stage';
import type { Labels } from '../game/labels';
import { Course, DROP, frame, RADIUS } from './course';
import { hoops, jets, poolRim, ringGeometry, rims, roofs, splits, trough, type Jets } from './geometry';
import { HomeRide } from './home';
import { homeward, jetMaterial, poolMaterial, roofMaterial, seaMaterial, SKY_LOW, skyMaterial, troughMaterial, windMaterial } from './shaders';

/** Ducks drawn at most: any more and they are a heap of balls, not a flock. */
const DUCKS = 32, BITS = 700, WIND = 36, CLOUDS = 70;
const POOL = 13, DUCK = 0.56, GOLDEN = 2.399963;
/** Half the width and half the length of the flock, and how far behind the rules' point it swims: a ring bursts as its front arrives. */
const BROAD = 1.75, LONG = 2.7, TRAIL = 2;
/** At this many a patosaurio leads. */
const KING_AT = 150, KING = 1.05;
const DAY = 0xfff0c4;
const WHITE = new Color(1, 1, 1), GOLD = new Color(0xffd23c), PINK = new Color(0xff7fc8), CYAN = new Color(0x6fe8ff);
const FLOATS = [0xff3f6c, 0x37e0c2, 0x9d6bff, 0xffa62b].map((c) => new Color(c));
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number; fall: number }

export class SlideShow {
  /** The bathroom things afloat round the pool. */
  static readonly TOYS: readonly (readonly [DecorKind, number])[] = [
    ['soap', 0xff8fc0], ['bottle', 0x2fd0b0], ['sponge', 0xffd23c], ['ring', 0xff3f6c], ['bottle', 0xffa62b], ['soap', 0x9be36a], ['ring', 0x9d6bff],
  ];
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(60, 1, 0.3, 700);
  private course!: Course;
  private slide!: Slide;
  private readonly built: Mesh[] = [];
  private streams: Jets['mouths'] = [];
  private readonly ducks: InstancedMesh;
  private readonly floats: InstancedMesh;
  private readonly boss: { mesh: Mesh; born: number };
  private readonly easy: InstancedMesh;
  private readonly gold: InstancedMesh;
  private readonly wind: InstancedMesh;
  private readonly clouds: InstancedMesh;
  private readonly bits: InstancedMesh;
  private readonly spray: Bit[] = Array.from({ length: BITS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0, fall: 0 }));
  private head = 0;
  private readonly water = poolMaterial(POOL);
  private readonly pool = new Mesh(new CircleGeometry(POOL, 64).rotateX(-Math.PI / 2), this.water.material);
  private readonly edge = new Mesh(poolRim(POOL + 0.5), toyMaterial({ roughness: 0.3, rim: 0.25, bleed: 0.3 }));
  private readonly basin = new Mesh(new CylinderGeometry(POOL + 0.8, POOL + 3, 5, 56, 1, true).translate(0, -2.5, 0), new MeshBasicMaterial({ color: 0x6b2bb5, side: DoubleSide }));
  private readonly sea = new Mesh(new PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), seaMaterial());
  private readonly toys = SlideShow.TOYS.map(() => new Mesh(new BufferGeometry(), toyMaterial({ roughness: 0.3, rim: 0.2, bleed: 0.3 })));
  private readonly crowns = [new Crown(), new Crown()];
  private readonly sky = new Mesh(new SphereGeometry(500, 24, 16), skyMaterial());
  private readonly sun = new DirectionalLight(0xfff0d2, 2.4);
  /** Rings nearer to the camera than this are seen through: the flock is behind them. */
  private readonly near = { value: 0 };
  private readonly materials = { trough: troughMaterial(), roof: roofMaterial(), jet: jetMaterial(), paint: toyMaterial({ roughness: 0.3, rim: 0.3, bleed: 0.3 }), flat: new MeshBasicMaterial({ vertexColors: true }) };
  /** Where the flock was a step ago, to draw between the two. */
  private was = { s: 0, x: 0 };
  private now = { s: 0, x: 0 };
  private readonly caught = new Set<number>();
  private readonly rng = new Rng(1);
  private time = 0;
  private pulse = 0;
  private trauma = 0;
  private wet = 0;
  private side = 0;
  private burstIn = 0;
  private readonly f = frame();
  private readonly g = frame();
  private readonly m = new Matrix4();
  private readonly v = new Vector3();
  private readonly w = new Vector3();
  private readonly w2 = new Vector3();
  private readonly x = new Vector3();
  private readonly y = new Vector3();
  private readonly z = new Vector3();
  private readonly anchor = new Vector3();
  private readonly landing = new Vector3();
  private calm = false;
  private readonly ride: HomeRide;
  private readonly fogDay = new Color(DAY);
  /** Whether this is the slide home. */
  private home = false;
  private low = false;

  constructor(private readonly stage: Stage, private readonly labels: Labels, rubber: MeshStandardMaterial) {
    const flock = (geometry: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial | ShaderMaterial, count: number) => {
      const mesh = new InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.scene.add(mesh);
      return mesh;
    };
    this.ducks = flock(new BoxGeometry(1, 1, 1), rubber, DUCKS);
    this.floats = flock(new TorusGeometry(0.72, 0.24, 10, 24).rotateX(Math.PI / 2), new MeshStandardMaterial({ roughness: 0.3, emissive: 0x222222 }), DUCKS);
    this.floats.setColorAt(0, WHITE);
    this.boss = { mesh: new Mesh(new BufferGeometry(), rubber), born: 0 };
    this.boss.mesh.matrixAutoUpdate = false;
    this.boss.mesh.frustumCulled = false;
    // Near rings are thinned to a screen door, so the flock shows through them.
    const through = new MeshBasicMaterial({ vertexColors: true });
    through.onBeforeCompile = (shader) => {
      shader.uniforms.uNear = this.near;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDeep;').replace('#include <project_vertex>', '#include <project_vertex>\nvDeep = -mvPosition.z;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNear;\nvarying float vDeep;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vDeep < uNear && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.0058)))) > 0.3) discard;');
    };
    this.easy = flock(ringGeometry(0xffffff), through, 80);
    this.gold = flock(ringGeometry(0xffc61a), through, 40);
    this.wind = flock(new BoxGeometry(0.05, 0.05, 1), windMaterial(), WIND);
    this.bits = flock(new IcosahedronGeometry(1, 1), new MeshBasicMaterial(), BITS);
    this.bits.setColorAt(0, WHITE);
    this.clouds = flock(new BufferGeometry(), toyMaterial({ roughness: 0.8, rim: 0.2, bleed: 0.35 }), CLOUDS);
    for (const mesh of [this.sky, this.pool, this.edge, this.basin, this.sea, ...this.toys, ...this.crowns.map((c) => c.group), this.boss.mesh]) this.scene.add(mesh);
    this.scene.add(this.sun, this.sun.target, new HemisphereLight(0xffd9f0, 0x4030a0, 1.1));
    this.ride = new HomeRide(rubber);
    this.scene.add(this.ride.group);
  }

  /** What the slide home needs beside the rest. */
  get homeParts(): Pick<HomeRide, 'glass' | 'rim' | 'duck'> {
    const ride = this.ride;
    return { glass: ride.glass, rim: ride.rim, duck: (g) => ride.duck(g) };
  }

  /** The duck of the player, wings up, sculpted elsewhere. */
  shape(duck: BufferGeometry): void {
    const g = duck.clone();
    g.setAttribute('aFlash', new InstancedBufferAttribute(new Float32Array(DUCKS), 1));
    this.ducks.geometry.dispose();
    this.ducks.geometry = g;
  }

  /** The patosaurio in the player's skin. */
  king(geometry: BufferGeometry): void {
    this.boss.mesh.geometry.dispose();
    this.boss.mesh.geometry = geometry;
  }
  /** The banks of foam of the game, when they have been sculpted. */
  foam(geometry: BufferGeometry): void {
    const g = geometry.clone();
    g.setAttribute('aFlash', new InstancedBufferAttribute(new Float32Array(CLOUDS), 1));
    this.clouds.geometry.dispose();
    this.clouds.geometry = g;
  }

  /** One of the things afloat round the pool. */
  toy(kind: DecorKind, color: number, geometry: BufferGeometry): void {
    const mesh = this.toys[SlideShow.TOYS.findIndex((t) => t[0] === kind && t[1] === color)]!;
    if (!geometry.getAttribute('color')) geometry.setAttribute('color', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3).fill(1), 3));
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }

  load(slide: Slide, calm: boolean, low: boolean, home = false): void {
    this.slide = slide;
    this.home = home;
    homeward.uHome.value = home ? 1 : 0;
    homeward.uRush.value = calm ? 0 : 1;
    homeward.uMorning.value = 0;
    this.materials.trough.uniforms.uLip!.value = slide.def.lip;
    (this.materials.trough.uniforms.uFog!.value as Color).set(SKY_LOW);
    const def = slide.def, course = (this.course = new Course(def, calm, home));
    this.calm = calm;
    this.low = low;
    // The one made ready ahead is kept: building it again would cost its hitch at the very start.
    const built = `${def.seed}.${def.lip}.${calm}.${home}`;
    if (built !== this.builtFor) {
      this.unload();
      this.build(course, def);
      // Only once whole: a build that broke halfway is done again.
      this.builtFor = built;
    }
    course.frame(def.length + 3, this.g);
    this.landing.copy(this.g.at).setY(course.frame(def.lip, this.f).at.y - DROP);
    this.pool.position.copy(this.landing);
    this.edge.position.copy(this.landing).y += 0.3;
    this.basin.position.copy(this.landing);
    this.sea.position.copy(this.landing).y -= 4.5;
    // Going home there is no pool: the tub of the first level waits over the lip.
    for (const mesh of [this.pool, this.edge, this.basin]) mesh.visible = !home;
    this.ride.group.visible = home;
    if (home) {
      this.ride.load(course, def);
      this.landing.copy(this.ride.landing);
      this.sea.position.set(this.landing.x, -16, this.landing.z);
    }
    // Round the pool, clear of the way in.
    this.toys.forEach((toy, i) => {
      const angle = [3.45, 4.2, 4.75, 5.3, 6, 2.55, 0.6][i]!, far = POOL + (i % 2 ? 10 : 7);
      toy.visible = !home && (!low || i % 2 === 0);
      toy.scale.setScalar(SlideShow.TOYS[i]![0] === 'bottle' ? 2 : 2.2);
      toy.position.set(this.landing.x + Math.cos(angle) * far, this.sea.position.y, this.landing.z + Math.sin(angle) * far);
      toy.rotation.set(0, -angle + 1.2, 0);
    });
    // Banks of foam on the way down, to show how fast it all goes by.
    const rng = new Rng(def.seed + 7);
    this.clouds.count = low ? 30 : CLOUDS;
    for (let i = 0; i < CLOUDS; i++) {
      const s = rng.range(-20, def.length + 90), side = i % 2 ? 1 : -1, size = rng.range(0.6, 1.5);
      course.frame(Math.min(s, def.lip), this.f);
      this.v.set(this.f.at.x + side * rng.range(home ? 20 : 9, 48), this.f.at.y - rng.range(11, 24), -s);
      // Never over the pool or its toys.
      if (this.v.distanceTo(this.landing) < POOL + 24) this.v.x += side * 45;
      this.clouds.setMatrixAt(i, this.m.makeScale(size, size, size).setPosition(this.v));
    }
    this.clouds.instanceMatrix.needsUpdate = true;
    this.scene.environment = this.stage.scene.environment;
    this.scene.environmentIntensity = 0.45;
    this.was = { s: 0, x: 0 };
    this.now = { s: 0, x: 0 };
    this.caught.clear();
    for (const b of this.spray) b.life = 0;
    this.time = this.pulse = this.trauma = this.wet = this.side = this.burstIn = 0;
    this.water.splash.value = -1;
    this.boss.born = 0;
    this.boss.mesh.visible = false;
    for (const crown of this.crowns) crown.group.visible = false;
  }

  private builtFor = '';
  private build(course: Course, def: SlideDef): void {
    const add = (geometry: BufferGeometry | null, material: MeshStandardMaterial | MeshBasicMaterial | ShaderMaterial) => {
      if (!geometry) return;
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      this.built.push(mesh);
      this.scene.add(mesh);
    };
    add(trough(course, def), this.materials.trough);
    add(rims(course, def), this.materials.flat);
    add(hoops(course, def), this.materials.paint);
    add(splits(course, def), this.materials.paint);
    const streams = jets(course, def);
    add(streams?.water ?? null, this.materials.jet);
    add(streams?.nozzles ?? null, this.materials.paint);
    this.streams = streams?.mouths ?? [];
    add(roofs(course, def), this.materials.roof);
  }

  unload(): void {
    this.builtFor = '';
    for (const mesh of this.built.splice(0)) { this.scene.remove(mesh); mesh.geometry.dispose(); }
  }

  private throw(at: Vector3, vx: number, vy: number, vz: number, life: number, size: number, color: Color, fall = 18): void {
    const i = this.head, b = this.spray[i]!;
    this.head = (i + 1) % BITS;
    Object.assign(b, { x: at.x, y: at.y, z: at.z, vx, vy, vz, life, size, fall });
    this.bits.setColorAt(i, color);
    this.bits.instanceColor!.needsUpdate = true;
  }

  private burst(at: Vector3, count: number, speed: number, size: number, color: Color, along = 0): void {
    for (let i = 0; i < (this.low ? count / 2 : count); i++) {
      const a = this.rng.range(0, Math.PI * 2), u = this.rng.range(0.3, 1) * speed;
      this.throw(at, Math.cos(a) * u, this.rng.range(0.2, 1) * speed, Math.sin(a) * u - along, this.rng.range(0.4, 1), this.rng.range(0.4, 1) * size, color);
    }
  }

  /** To be called after every sim step, while its events are still there. */
  consume(slide: Slide): void {
    this.was = this.now;
    this.now = { s: slide.s, x: slide.x };
    for (const e of slide.events) {
      if (e.type === 'ring') {
        // Gone at once: it bursts instead of hanging over the flock.
        this.caught.add(e.ring);
        const ring = slide.def.rings[e.ring]!;
        this.course.point(this.course.frame(ring.s, this.f), ring.x / RADIUS, 1, this.v);
        this.burst(this.v, e.gold ? 30 : 18, e.gold ? 8 : 6, 0.18, e.gold ? GOLD : e.chain % 2 ? CYAN : PINK, SLIDE_SPEED * 0.8);
        this.pulse = 1;
      } else if (e.type === 'splash') {
        this.trauma = 1;
        this.v.copy(this.landing);
        this.crowns[0]!.start(this.v.x, this.v.y, this.v.z);
        this.crowns[0]!.group.scale.set(1.8, 2.2, 1.8);
        for (let i = 0; i < (this.low ? 110 : 300); i++) {
          const a = this.rng.range(0, Math.PI * 2), u = this.rng.range(1, 11);
          this.throw(this.v, Math.cos(a) * u, this.rng.range(6, 22), Math.sin(a) * u, this.rng.range(0.9, 1.9), this.rng.range(0.08, 0.28), i % 4 ? WHITE : CYAN);
        }
      }
    }
  }

  /** Every ring taken: bubbles go off over the pool like fireworks. */
  private fireworks(dt: number): void {
    const g = this.slide;
    if (g.phase !== 'splash' || !g.passed || g.caught < g.passed || (this.burstIn -= dt) > 0) return;
    this.burstIn = 0.22;
    this.v.copy(this.landing);
    this.v.x += this.rng.range(-9, 9);
    this.v.y += this.rng.range(5, 10);
    this.v.z += this.rng.range(-10, 2);
    const color = FLOATS[Math.floor(this.rng.range(0, FLOATS.length))]!;
    for (let i = 0; i < (this.low ? 20 : 44); i++) {
      const a = i * GOLDEN, up = 1 - (2 * (i + 0.5)) / (this.low ? 20 : 44), r = Math.sqrt(1 - up * up) * 8;
      this.throw(this.v, Math.cos(a) * r, up * 8, Math.sin(a) * r, this.rng.range(0.6, 1), this.rng.range(0.2, 0.36), i % 5 ? color : WHITE, 3);
    }
  }

  /** The flock's own place at `s`, `x` across the trough. */
  private place(s: number, x: number, h: number, out: Vector3, f = this.f): Vector3 {
    return this.course.point(this.course.frame(Math.min(s, this.slide.def.lip), f), x / RADIUS, h, out);
  }

  /** How far through the flight, 0 to 1, lingering at the top: only what is drawn slows down. */
  private flown(s: number): number {
    const { lip, length } = this.slide.def, u = clamp((s - lip) / (length - lip));
    return this.calm ? u : u + (0.65 * Math.sin(2 * Math.PI * u)) / (2 * Math.PI);
  }

  /** Where the middle of the flock is, `p` through its flight from the lip to the pool. */
  private midair(x: number, led: boolean, p: number, out: Vector3): Vector3 {
    this.place(this.slide.def.lip - TRAIL - (led ? 2 : 0), x, 0.3, out);
    if (this.home) return this.ride.fountain(this.w2.copy(out), p, 0.5, 0, 0, out);
    const from = out.y;
    out.lerp(this.landing, p);
    out.y = from + (this.landing.y - from) * p * p + 4.5 * Math.sin(Math.PI * p);
    return out;
  }

  /** One swimmer's own axes, leaning back and turned `yaw`, at `dot` across and `at` down the slide. */
  private seat(at: number, dot: number, h: number, yaw: number, lean: number): void {
    this.place(at, dot, h, this.v);
    const angle = dot / RADIUS;
    this.x.copy(this.f.right).applyAxisAngle(this.f.ahead, angle);
    this.y.copy(this.f.up).applyAxisAngle(this.f.ahead, angle);
    this.z.copy(this.f.ahead).negate();
    this.turn(yaw, lean);
  }

  /** Square to the world, then turned `yaw` and leaning back `lean`. */
  private level(yaw: number, lean: number): void {
    this.x.set(1, 0, 0); this.y.set(0, 1, 0); this.z.set(0, 0, 1);
    this.turn(yaw, lean);
  }

  private turn(yaw: number, lean: number): void {
    this.x.applyAxisAngle(this.y, yaw); this.z.applyAxisAngle(this.y, yaw);
    this.y.applyAxisAngle(this.x, lean); this.z.applyAxisAngle(this.x, lean);
  }

  private drawDucks(s: number, x: number, dt: number): void {
    const g = this.slide, n = Math.min(DUCKS, g.ducks), led = g.ducks >= KING_AT, portrait = this.camera.aspect < 0.9;
    const grown = 0.6 + 0.4 * Math.sqrt(n / DUCKS), landed = g.phase === 'splash' || g.phase === 'done', flying = g.phase === 'air';
    // The patosaurio goes first, and the flock makes room behind it.
    const centre = s - TRAIL - (led ? 2 : 0), takeoff = g.def.lip - TRAIL - (led ? 2 : 0);
    const p = flying ? this.flown(s) : 1, arc = Math.sin(Math.PI * p);
    let floats = 0;
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt((i + 0.5) / n) * grown, a = i * GOLDEN, c = Math.cos(a) * r, d = Math.sin(a) * r;
      const dx = c * BROAD, ds = d * LONG;
      const bob = Math.sin(this.time * 9 + i * 2.4), floating = i % 5 === 2;
      // Mostly in profile, so eyes and beaks show; one in seven looks back to see who is coming.
      const yaw = (i % 7 === 3 ? 2.5 : (i % 2 ? 1 : -1) * (0.45 + (i % 3) * 0.28)) + Math.sin(this.time * 2.2 + i) * 0.18;
      if (!flying && !landed) {
        // The wall of a split keeps them all on the flock's side.
        let dot = x + dx;
        const split = splitAt(g.def, centre + ds);
        if (split >= 0 && g.sides[split] !== undefined) dot = g.sides[split]! * Math.max(0.6, g.sides[split]! * x + dx * 0.55 + 0.7);
        this.seat(centre + ds, dot, (floating ? 0.3 : 0.02) + bob * 0.04, yaw, 0.3);
      } else {
        // Where it comes down, a loose ring of them round the middle of the pool.
        this.w.copy(this.landing);
        this.w.x += c * (this.home ? 3.4 : portrait ? 2.8 : 5);
        this.w.z -= d * (this.home ? 2 : 4);
        this.w.y += 0.1;
        if (flying) {
          // Each on an arc of its own: they open out as they rise and close little as they fall.
          this.place(takeoff + ds, x + dx, 0.05, this.v);
          const from = this.v.y;
          this.v.lerp(this.w, p);
          this.v.x += c * (portrait ? 1.8 : 4.5) * arc;
          this.v.z -= d * 1.5 * arc;
          this.v.y = from + (this.w.y - from) * p * p + (2 + (d + 1) * (portrait ? 2.2 : 1.4) + (i % 3) * 0.4) * arc;
          if (this.home) {
            this.place(takeoff + ds, x + dx, 0.05, this.v);
            this.ride.fountain(this.w2.copy(this.v), p, i / n, this.w.x - this.landing.x, this.w.z - this.landing.z, this.v);
          }
          const wild = this.calm ? 0.25 : 1;
          this.level(yaw + (i % 2 ? 1 : -1) * p * Math.PI * 2 * (this.calm ? 0 : 1 + (i % 3 === 0 ? 1 : 0)), 0.3 + arc * wild * 0.7 * Math.sin(i * 1.7 + p * 5));
          this.y.applyAxisAngle(this.z, arc * wild * 0.6 * Math.sin(i * 2.9)); this.x.applyAxisAngle(this.z, arc * wild * 0.6 * Math.sin(i * 2.9));
        } else {
          // Flung wide, then bobbing about in the pool.
          const out = 1 - Math.exp(-this.wet * 2.6), far = Math.sqrt((i + 0.5) / n) * (this.home ? 1 : POOL * 0.72);
          this.v.copy(this.w);
          this.v.x += (Math.cos(a) * far * (this.home ? 3.8 : 1) + this.landing.x - this.w.x) * out;
          this.v.z += (Math.sin(a) * far * (this.home ? 2.4 : 1) + this.landing.z - this.w.z) * out;
          this.v.y += Math.max(0, Math.sin(Math.min(1, this.wet * 1.4 + i * 0.012) * Math.PI)) * 3 + bob * 0.08;
          this.level(yaw + this.wet * (i % 2 ? 2 : -2) * Math.exp(-this.wet), 0);
        }
      }
      // Bigger once off the slide: there is nothing else to look at.
      const size = DUCK * (landed ? 1.8 : 1 + 0.6 * clamp((s - g.def.lip) / 5));
      if (floating) {
        this.w.copy(this.v).addScaledVector(this.y, -0.02);
        this.m.makeBasis(this.g.right.copy(this.x).multiplyScalar(size), this.g.up.copy(this.y).multiplyScalar(size), this.g.ahead.copy(this.z).multiplyScalar(size)).setPosition(this.w);
        this.floats.setMatrixAt(floats, this.m);
        this.floats.setColorAt(floats++, FLOATS[i % FLOATS.length]!);
      }
      this.m.makeBasis(this.x.multiplyScalar(size), this.y.multiplyScalar(size * (1 + bob * 0.05)), this.z.multiplyScalar(size)).setPosition(this.v);
      this.ducks.setMatrixAt(i, this.m);
    }
    this.ducks.count = n;
    this.floats.count = floats;
    this.ducks.instanceMatrix.needsUpdate = this.floats.instanceMatrix.needsUpdate = true;
    this.floats.instanceColor!.needsUpdate = true;

    const boss = this.boss;
    boss.mesh.visible = led;
    if (!led) return;
    boss.born = Math.min(1, boss.born + dt * 2.5);
    let size = KING * (boss.born + 0.25 * Math.sin(boss.born * Math.PI));
    if (flying) {
      // Out in front and over them all, head over heels.
      this.place(g.def.lip - 0.4, x, 0.1, this.v);
      const from = this.v.y;
      this.v.lerp(this.w.copy(this.landing).setZ(this.landing.z - 2), p);
      // A short screen has less sky between the count and the flock.
      const high = !portrait ? 7 : this.stage.gl.domElement.clientHeight < 700 ? 8.2 : 10.5 - Math.max(0, this.camera.aspect - 0.45) * 8;
      this.v.y = from + (this.landing.y - from) * p * p + high * arc;
      this.v.z -= 2.5 * arc;
      // Home, it leads the jet up the drain.
      if (this.home) { this.place(g.def.lip - 0.4, x, 0.1, this.v); this.ride.fountain(this.w2.copy(this.v), p, 0, 0, 0, this.v); }
      size *= 1 + (this.home ? 0.5 : portrait ? 0.9 : 1.3) * clamp(p * 4);
      // Calm, it sits the fall out facing us.
      this.level((this.calm ? Math.PI : 0) + Math.sin(p * 5) * 0.4, this.calm ? 0.2 : 0.2 - p * Math.PI * 2);
      // It spins about its middle, not its feet.
      this.v.y += 0.7 * size;
      this.v.addScaledVector(this.y, -0.7 * size);
    } else if (landed) {
      this.v.copy(this.landing).y += 0.1 + Math.sin(this.time * 3) * 0.1;
      size *= 1.5;
      this.level(Math.PI, 0);
    } else this.seat(s - 0.4, x, 0.05 + Math.sin(this.time * 7) * 0.05, Math.sin(this.time * 2) * 0.25, 0.18);
    boss.mesh.matrix.makeBasis(this.x.multiplyScalar(size), this.y.multiplyScalar(size), this.z.multiplyScalar(size)).setPosition(this.v);
  }

  /** The count rides just above the highest of them, never on top of the flock. */
  private tally(width: number, height: number, bump: number): void {
    const camera = this.camera, led = this.boss.mesh.visible;
    let top = -1, across = 0;
    const see = (lift: number) => {
      this.v.setFromMatrixPosition(this.m);
      this.v.y += lift;
      this.v.project(camera);
      if (this.v.z < 1 && this.v.y > top) top = this.v.y;
    };
    for (let i = 0; i < this.ducks.count; i++) {
      this.ducks.getMatrixAt(i, this.m);
      see(DUCK * 1.6);
      across += this.v.x;
    }
    if (led) { this.m.copy(this.boss.mesh.matrix); see(this.m.getMaxScaleOnAxis() * 2.2); }
    // Clear of the chain and its prize at the top of the screen.
    const under = 1 - (2 * (height > width ? 185 : 92)) / height;
    this.v.set(across / Math.max(1, this.ducks.count), Math.min(under, top + 52 / height), 0.9).unproject(camera);
    this.labels.count(this.slide.ducks, false, bump, this.v.x, this.v.y, this.v.z, camera);
  }

  private drawRings(s: number): void {
    let easy = 0, gold = 0;
    const { rings } = this.slide.def;
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i]!;
      if (this.caught.has(i) || ring.s < s - 3 || ring.s > s + 95) continue;
      // A missed one shrinks away as it is left behind.
      const size = (ring.gold ? 0.95 : 1.15) * clamp(1 + (ring.s - s) / 3);
      this.course.frame(ring.s, this.f);
      this.course.point(this.f, ring.x / RADIUS, 1.05, this.v);
      const angle = ring.x / RADIUS;
      this.x.copy(this.f.right).applyAxisAngle(this.f.ahead, angle).multiplyScalar(size);
      this.y.copy(this.f.up).applyAxisAngle(this.f.ahead, angle).multiplyScalar(size);
      this.z.copy(this.f.ahead).multiplyScalar(-size);
      this.m.makeBasis(this.x, this.y, this.z).setPosition(this.v);
      if (ring.gold) this.gold.setMatrixAt(gold++, this.m);
      else this.easy.setMatrixAt(easy++, this.m);
    }
    this.easy.count = easy;
    this.gold.count = gold;
    this.easy.instanceMatrix.needsUpdate = this.gold.instanceMatrix.needsUpdate = true;
  }

  private drawBits(dt: number): void {
    let n = 0;
    for (let i = 0; i < BITS; i++) {
      const b = this.spray[i]!;
      if (b.life > 0) {
        b.life -= dt;
        b.vy -= b.fall * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        n = i + 1;
      }
      const size = b.life > 0 ? b.size * Math.min(1, b.life * 3) : 0;
      this.bits.setMatrixAt(i, this.m.makeScale(size, size, size).setPosition(b.x, b.y, b.z));
    }
    this.bits.count = n;
    this.bits.instanceMatrix.needsUpdate = true;
  }

  /**
   * Whatever the bend, the roll or the wall, the flock stays in the middle third of the screen: the aim is
   * moved until it does. Measured on the screen itself, so a rolled horizon cannot throw it off.
   */
  private hold(s: number, x: number, fork: number): void {
    const camera = this.camera, tall = Math.tan((camera.fov * Math.PI) / 360), broad = tall * camera.aspect;
    this.place(s - TRAIL, x, 0.6, this.anchor);
    // At a split the two mouths matter more than the middle.
    const side = 0.16 + 0.66 * fork, low = (this.home ? -0.56 : -0.3) - (this.home ? 0.14 : 0.4) * fork;
    for (let turn = 0; turn < 5; turn++) {
      camera.lookAt(this.w);
      camera.updateMatrixWorld();
      this.v.copy(this.anchor).applyMatrix4(camera.matrixWorldInverse);
      const nx = this.v.x / (-this.v.z * broad), ny = this.v.y / (-this.v.z * tall);
      const dx = nx - Math.max(-side, Math.min(side, nx)), dy = ny - Math.max(low, Math.min(0.1, ny));
      if (!dx && !dy) return;
      const far = this.w.distanceTo(camera.position);
      this.w.addScaledVector(this.x.setFromMatrixColumn(camera.matrixWorld, 0), dx * far * broad)
        .addScaledVector(this.y.setFromMatrixColumn(camera.matrixWorld, 1), dy * far * tall);
    }
  }

  /** Both mouths of a split, whole: the aim is turned until the gate is in the middle. */
  private frameGate(gate: number, fork: number): void {
    const camera = this.camera, broad = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    this.course.frame(gate, this.g);
    camera.lookAt(this.w);
    camera.updateMatrixWorld();
    this.v.copy(this.g.at).addScaledVector(this.g.up, 2.5).applyMatrix4(camera.matrixWorldInverse);
    const nx = this.v.x / (-this.v.z * broad);
    this.w.addScaledVector(this.x.setFromMatrixColumn(camera.matrixWorld, 0), nx * fork * broad * this.w.distanceTo(camera.position));
  }

  private shoot(s: number, x: number, dt: number): void {
    const { def, phase } = this.slide, camera = this.camera;
    const portrait = camera.aspect < 0.9;
    let shut = 0, fork = 0, gate = 0, roofed = false;
    // The camera stays low until it is out itself, not only the flock: it used to rise through the roof.
    const trail = portrait ? 11.4 : 9.4;
    for (const t of def.tubes) shut = Math.max(shut, Math.min(1, (s - t.s + 7) / 7, (t.s + t.length - (s - trail)) / 7 + 1));
    // Two seconds before a split the camera climbs and falls back, to show both mouths whole. With a tube
    // just before, it would go through the roof and lose sight of the flock: there it only turns.
    const stand = portrait ? 22 : 16;
    for (const p of def.splits) {
      const k = Math.min(clamp((s - (p.s - 30)) / 9), clamp((p.s + 6 - s) / 9));
      if (k > fork) { fork = k; gate = p.s; roofed = def.tubes.some((t) => t.s < gate && t.s + t.length > gate - stand); }
    }
    fork = fork * fork * (3 - 2 * fork);
    const climb = roofed ? 0 : fork * (1 - clamp(shut));
    // Climbing, the camera sits low and looks almost level: the track then rises in front of it.
    const open = this.home ? (portrait ? 6.8 : 4.8) : portrait ? 9.6 : 6.2, tubed = this.home ? (portrait ? 5.6 : 4.4) : portrait ? 6.6 : 5;
    const up = (open * (1 - shut) + tubed * shut) * (1 - climb) + (portrait ? 13 : 8.4) * climb;
    const back = (portrait ? 13 : 11) - shut * 1.6;
    camera.fov = portrait ? 66 : 54;
    // Behind along the course itself, so bends come into view as they will be swum.
    this.side += (x - this.side) * Math.min(1, dt * 6);
    let from = s - back;
    if (climb) from += (Math.min(from, gate - stand) - from) * climb;
    this.course.frame(from, this.f);
    camera.position.copy(this.f.at).addScaledVector(this.f.up, up).addScaledVector(this.f.right, this.side * (0.8 - shut * 0.3) * (1 - climb));
    this.course.frame(Math.min(s + 6, def.lip), this.g);
    this.w.copy(this.g.at).addScaledVector(this.g.up, 0.4).addScaledVector(this.g.right, this.side * 0.45);
    if (fork) {
      this.course.frame(gate, this.g);
      this.w.lerp(this.v.copy(this.g.at).addScaledVector(this.g.up, 2), fork);
    }
    camera.up.set(0, 1, 0).lerp(this.f.up, this.calm ? 0 : 0.75 * (1 - fork)).normalize();
    if (this.home) {
      // World level, but for a little of the lean into the bends, and an aim barely above the horizon.
      camera.up.set(0, 1, 0).addScaledVector(this.f.right, this.calm ? 0 : this.f.up.dot(this.f.right.clone().setY(0))).normalize();
      this.z.copy(this.w).sub(camera.position).setY(0).normalize().setY(Math.tan(0.07 + 0.16 * shut)).multiplyScalar(20).add(camera.position);
      this.w.lerp(this.z, 1 - fork);
    }

    if (fork) this.frameGate(gate, fork);
    // From low down the flock is nearer, and would be cut by the edge if it were let go as far.
    this.hold(s, x, roofed ? fork * 0.6 : fork);
    this.materials.roof.uniforms.uGone!.value = phase === 'slide' ? 0 : clamp(phase === 'air' ? this.flown(s) / 0.04 : 1);

    if (phase !== 'slide') {
      // Over the lip the camera goes with them, close, and down as they fall; then it draws back with the splash.
      const led = this.slide.ducks >= KING_AT, p = phase === 'air' ? this.flown(s) : 1;
      this.midair(x, led, p, this.anchor);
      const away = portrait ? 17 : 14.5;
      this.v.set(0.1, 0.5, 0.86).normalize().multiplyScalar(away).add(this.anchor);
      this.x.copy(this.anchor);
      this.x.y += portrait ? 3.6 : 4.2;
      this.x.z -= 1;
      if (phase !== 'air') {
        const pull = 1 - (1 - clamp(this.wet / 0.9)) ** 3;
        this.z.copy(this.landing);
        this.z.y += this.home ? (portrait ? 9 : 6) : portrait ? 14 : 8;
        this.z.z += portrait ? 27 : 21;
        this.v.lerp(this.z, pull);
        this.z.copy(this.landing).y += portrait ? 2.5 : 2;
        this.x.lerp(this.z, pull);
      }
      // Home, the camera stays outside the tub and watches the jet through the glass.
      if (this.home && phase === 'air') {
        this.z.copy(this.landing);
        this.z.y += portrait ? 7 : 4;
        this.z.z += portrait ? 27 : 20;
        this.v.copy(this.z);
        this.x.copy(this.landing).y += portrait ? 1 : 0;
      }
      const off = clamp(p / (this.home ? 0.4 : 0.14)), blend = off * off * (3 - 2 * off);
      camera.position.lerp(this.v, blend);
      this.w.lerp(this.x, blend);
      camera.up.lerp(this.y.set(0, 1, 0), blend).normalize();
    }
    const k = this.calm ? 0 : this.trauma * this.trauma, n = (p: number) => Math.sin(this.time * 41 + p) * Math.sin(this.time * 27 + p * 2.3);
    camera.position.x += n(1) * k * 1.4;
    camera.position.y += n(2) * k * 1.2;
    camera.lookAt(this.w);
    camera.updateProjectionMatrix();
    this.sky.position.copy(camera.position);
    this.sun.position.copy(camera.position).add(this.v.set(-8, 20, 4));
    this.sun.target.position.copy(this.w);
    // Wind: streaks that live round the camera and rush past it.
    let count = 0;
    if (!this.calm && phase !== 'splash' && phase !== 'done') {
      for (let i = 0; i < (this.low ? WIND / 3 : WIND); i++) {
        const u = (this.time * (1.5 + (i % 5) * 0.2) + i * 0.618) % 1, a = i * GOLDEN, r = 4.5 + (i % 7);
        this.v.set(Math.cos(a) * r, Math.sin(a) * r * 0.8, -26 + u * 30).applyQuaternion(camera.quaternion).add(camera.position);
        this.m.compose(this.v, camera.quaternion, this.x.set(1, 1, 3 + (i % 3)));
        this.wind.setMatrixAt(count++, this.m);
      }
      this.wind.instanceMatrix.needsUpdate = true;
    }
    this.wind.count = count;
  }

  draw(alpha: number, dt: number, width: number, height: number, render = true): void {
    const g = this.slide;
    this.time += dt;
    clock.value += dt;
    if (g.phase === 'splash' || g.phase === 'done') this.wet += dt;
    this.pulse = Math.max(0, this.pulse - dt * 5);
    this.trauma = Math.max(0, this.trauma - dt * 1.2);
    const s = this.was.s + (this.now.s - this.was.s) * alpha, x = this.was.x + (this.now.x - this.was.x) * alpha;
    this.camera.aspect = width / height;
    if (this.home) {
      homeward.uMorning.value = clamp((s / g.def.lip - 0.25) / 0.7);
      (this.materials.trough.uniforms.uFog!.value as Color).set(0x3a2168).lerp(this.fogDay, homeward.uMorning.value);
    }
    this.shoot(s, x, dt);
    if (this.home) {
      this.camera.updateMatrixWorld();
      this.ride.update(this.time, this.calm, this.camera);
    }
    this.drawDucks(s, x, dt);
    this.drawRings(s);
    // Spray off both sides of the flock, and out of the nozzles coming up.
    if (g.phase === 'slide' && !this.calm) {
      if (this.rng.next() < dt * (this.low ? 15 : 45)) {
        this.place(s - TRAIL, x + this.rng.range(-2, 2), 0.2, this.v);
        this.burst(this.v, 2, 3, 0.11, WHITE, SLIDE_SPEED * 0.6);
      }
      for (const m of this.streams) {
        if (m.s - s > 16 || m.s - s < -2 || this.rng.next() > dt * (this.low ? 8 : 24)) continue;
        const u = this.rng.range(7, 11);
        this.throw(m.at, m.towards.x * u, m.towards.y * u + 1, m.towards.z * u, 0.45, this.rng.range(0.14, 0.26), WHITE);
      }
    }
    this.water.splash.value = g.phase === 'splash' || g.phase === 'done' ? this.wet : -1;
    if (this.wet > 0.3 && this.wet - dt <= 0.3) {
      this.crowns[1]!.start(this.landing.x, this.landing.y, this.landing.z);
      this.crowns[1]!.group.scale.set(1, 1.5, 1);
    }
    for (const crown of this.crowns) crown.update(dt);
    this.fireworks(dt);
    this.drawBits(dt);
    this.toys.forEach((toy, i) => { toy.position.y = this.sea.position.y + Math.sin(this.time * 1.6 + i * 2) * 0.35; toy.rotation.z = Math.sin(this.time * 1.1 + i) * 0.07; });
    this.camera.updateMatrixWorld();
    // What the rings must not hide: from the camera to a little past the front of the flock.
    this.near.value = -this.v.copy(this.anchor).applyMatrix4(this.camera.matrixWorldInverse).z + TRAIL + 0.8;
    this.labels.begin(width, height);
    if (g.phase !== 'done') this.tally(width, height, this.pulse);
    this.labels.end(dt, this.camera);
    if (!render) return;
    this.stage.timer.begin();
    this.stage.gl.info.reset();
    this.stage.gl.render(this.scene, this.camera);
    this.stage.timer.end();
  }

}
