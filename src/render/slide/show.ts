/**
 * The slide as it is seen: its own scene, so nothing of the game has to make way for it. Reads the sim
 * and its events; decides nothing.
 */
import {
  BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, DirectionalLight, HemisphereLight, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry, TorusGeometry, Vector3, type MeshStandardMaterial, type ShaderMaterial,
} from 'three';
import { Rng } from '../../sim/rng';
import { SLIDE_SPEED, splitAt, type Slide } from '../../sim/slide';
import { clock, toyMaterial } from '../materials';
import type { Stage } from '../stage';
import type { Labels } from '../game/labels';
import { Course, DROP, frame, RADIUS } from './course';
import { hoops, jets, ringGeometry, rims, roofs, splits, trough } from './geometry';
import { jetMaterial, poolMaterial, roofMaterial, skyMaterial, troughMaterial, windMaterial } from './shaders';

const DUCKS = 60, BITS = 500, WIND = 36, CLOUDS = 70;
const POOL = 13, DUCK = 0.6, GOLDEN = 2.399963;
const WHITE = new Color(1, 1, 1), GOLD = new Color(0xffd23c), PINK = new Color(0xff7fc8), CYAN = new Color(0x6fe8ff);

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number }

export class SlideShow {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(60, 1, 0.3, 500);
  private course!: Course;
  private slide!: Slide;
  private readonly built: Mesh[] = [];
  private readonly ducks: InstancedMesh;
  private readonly easy: InstancedMesh;
  private readonly gold: InstancedMesh;
  private readonly wind: InstancedMesh;
  private readonly clouds: InstancedMesh;
  private readonly bits: InstancedMesh;
  private readonly spray: Bit[] = Array.from({ length: BITS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, size: 0 }));
  private head = 0;
  private readonly pool = new Mesh(new CircleGeometry(POOL, 56).rotateX(-Math.PI / 2), poolMaterial());
  private readonly edge = new Mesh(new TorusGeometry(POOL + 0.2, 0.9, 10, 64).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0xffffff }));
  private readonly basin = new Mesh(new CylinderGeometry(POOL + 0.6, POOL - 2, 7, 56, 1, true).translate(0, -3.5, 0), new MeshBasicMaterial({ color: 0x6b2bb5, side: DoubleSide }));
  private readonly sky = new Mesh(new SphereGeometry(300, 24, 16), skyMaterial());
  private readonly sun = new DirectionalLight(0xfff0d2, 2.4);
  private readonly materials = { trough: troughMaterial(), roof: roofMaterial(), jet: jetMaterial(), paint: toyMaterial({ roughness: 0.3, rim: 0.3, bleed: 0.3 }), flat: new MeshBasicMaterial({ vertexColors: true }) };
  /** Where the flock was a step ago, to draw between the two. */
  private was = { s: 0, x: 0 };
  private now = { s: 0, x: 0 };
  /** Seconds since each ring was caught. */
  private readonly taken = new Map<number, number>();
  private readonly rng = new Rng(1);
  private time = 0;
  private pulse = 0;
  private trauma = 0;
  private wet = 0;
  private side = 0;
  private readonly f = frame();
  private readonly g = frame();
  private readonly m = new Matrix4();
  private readonly v = new Vector3();
  private readonly w = new Vector3();
  private readonly x = new Vector3();
  private readonly y = new Vector3();
  private readonly z = new Vector3();
  private readonly landing = new Vector3();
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
    this.easy = flock(ringGeometry(0xffffff), this.materials.flat, 80);
    this.gold = flock(ringGeometry(0xffc61a), this.materials.flat, 40);
    this.wind = flock(new BoxGeometry(0.05, 0.05, 1), windMaterial(), WIND);
    this.bits = flock(new IcosahedronGeometry(1, 1), new MeshBasicMaterial(), BITS);
    this.bits.setColorAt(0, WHITE);
    this.clouds = flock(new BufferGeometry(), toyMaterial({ roughness: 0.8, rim: 0.2, bleed: 0.35 }), CLOUDS);
    this.scene.add(this.sky, this.pool, this.edge, this.basin, this.sun, this.sun.target, new HemisphereLight(0xffd9f0, 0x4030a0, 1.1));
  }

  /** The duck of the player, sculpted elsewhere. */
  shape(duck: BufferGeometry): void {
    const g = duck.clone();
    g.setAttribute('aFlash', new InstancedBufferAttribute(new Float32Array(DUCKS), 1));
    this.ducks.geometry.dispose();
    this.ducks.geometry = g;
  }

  /** The banks of foam of the game, when they have been sculpted. */
  foam(geometry: BufferGeometry): void {
    const g = geometry.clone();
    g.setAttribute('aFlash', new InstancedBufferAttribute(new Float32Array(CLOUDS), 1));
    this.clouds.geometry.dispose();
    this.clouds.geometry = g;
  }

  load(slide: Slide, calm: boolean): void {
    this.slide = slide;
    const def = slide.def, course = (this.course = new Course(def, calm));
    this.low = calm;
    this.unload();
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
    add(jets(course, def), this.materials.jet);
    add(roofs(course, def), this.materials.roof);
    course.frame(def.length + 3, this.g);
    this.landing.copy(this.g.at).setY(course.frame(def.lip, this.f).at.y - DROP);
    this.pool.position.copy(this.landing);
    this.edge.position.copy(this.landing);
    this.basin.position.copy(this.landing);
    // Banks of foam far below, to show how fast it all goes by.
    const rng = new Rng(def.seed + 7);
    this.clouds.count = CLOUDS;
    for (let i = 0; i < CLOUDS; i++) {
      const s = rng.range(-20, def.length + 90), side = i % 2 ? 1 : -1, size = rng.range(0.6, 1.5);
      course.frame(Math.min(s, def.lip), this.f);
      this.v.set(this.f.at.x + side * rng.range(9, 48), this.f.at.y - rng.range(11, 24), -s);
      // Never in the water of the pool.
      if (this.v.distanceTo(this.landing) < POOL + 7) this.v.x += side * 30;
      this.clouds.setMatrixAt(i, this.m.makeScale(size, size, size).setPosition(this.v));
    }
    this.clouds.instanceMatrix.needsUpdate = true;
    this.scene.environment = this.stage.scene.environment;
    this.scene.environmentIntensity = 0.45;
    this.was = { s: 0, x: 0 };
    this.now = { s: 0, x: 0 };
    this.taken.clear();
    for (const b of this.spray) b.life = 0;
    this.time = this.pulse = this.trauma = this.wet = this.side = 0;
  }

  unload(): void {
    for (const mesh of this.built.splice(0)) { this.scene.remove(mesh); mesh.geometry.dispose(); }
  }

  private throw(at: Vector3, vx: number, vy: number, vz: number, life: number, size: number, color: Color): void {
    const i = this.head, b = this.spray[i]!;
    this.head = (i + 1) % BITS;
    Object.assign(b, { x: at.x, y: at.y, z: at.z, vx, vy, vz, life, size });
    this.bits.setColorAt(i, color);
    this.bits.instanceColor!.needsUpdate = true;
  }

  private burst(at: Vector3, count: number, speed: number, size: number, color: Color, along = 0): void {
    for (let i = 0; i < count; i++) {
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
        this.taken.set(e.ring, 0);
        const ring = slide.def.rings[e.ring]!;
        this.course.point(this.course.frame(ring.s, this.f), ring.x / RADIUS, 1, this.v);
        this.burst(this.v, e.gold ? 26 : 14, e.gold ? 7 : 5, 0.16, e.gold ? GOLD : e.chain % 2 ? CYAN : PINK, SLIDE_SPEED * 0.8);
        this.pulse = 1;
      } else if (e.type === 'splash') {
        this.trauma = 1;
        this.v.copy(this.landing).setY(this.landing.y + 0.5);
        for (let i = 0; i < 300; i++) {
          const a = this.rng.range(0, Math.PI * 2), u = this.rng.range(1, 11);
          this.throw(this.v, Math.cos(a) * u, this.rng.range(6, 22), Math.sin(a) * u, this.rng.range(0.9, 1.9), this.rng.range(0.1, 0.4), i % 4 ? WHITE : CYAN);
        }
      }
    }
  }

  /** The flock's own place at `s`, `x` across: along the trough, or through the air past its lip. */
  private place(s: number, x: number, h: number, out: Vector3, f = this.f): Vector3 {
    const { def } = this.slide;
    this.course.frame(s, f);
    if (s <= def.lip) return this.course.point(f, x / RADIUS, h, out);
    const u = Math.min(1, (s - def.lip) / (def.length - def.lip));
    out.copy(f.at).addScaledVector(f.right, x);
    out.y = this.course.frame(def.lip, this.g).at.y + h + 5.5 * Math.sin(Math.PI * u) * (1 - u) - DROP * u * u;
    return out;
  }

  private drawDucks(s: number, x: number, jumping: number): void {
    const g = this.slide, n = Math.min(DUCKS, g.ducks);
    const spread = 0.22 * Math.sqrt(n) + 0.1;
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt((i + 0.5) / n) * spread, a = i * GOLDEN;
      let dx = Math.cos(a) * r * 1.25, ds = Math.sin(a) * r * 1.5;
      const split = splitAt(g.def, s + ds);
      let dot = x + dx;
      // The wall of a split keeps both of them on their side.
      if (split >= 0 && g.sides[split] !== undefined) dot = g.sides[split]! < 0 ? Math.min(-0.5, dot) : Math.max(0.5, dot);
      const bob = Math.sin(this.time * 9 + i * 2.4);
      if (g.phase === 'splash' || g.phase === 'done') {
        // Flung wide, then bobbing about in the pool.
        const out = 1 + 5 * (1 - Math.exp(-this.wet * 2.4));
        this.v.copy(this.landing);
        this.v.x += dx * out; this.v.z += ds * out;
        this.v.y += 0.1 + Math.max(0, Math.sin(Math.min(1, this.wet * 1.5 + i * 0.013) * Math.PI)) * 2.5 + bob * 0.08;
        this.x.set(1, 0, 0); this.y.set(0, 1, 0); this.z.set(0, 0, 1);
        const turn = i + this.wet * (i % 2 ? 2 : -2) * Math.exp(-this.wet);
        this.x.applyAxisAngle(this.y, turn); this.z.applyAxisAngle(this.y, turn);
      } else {
        this.place(s + ds, dot, 0.04 + bob * 0.04 + jumping * (i % 5) * 0.22, this.v);
        const angle = s + ds <= g.def.lip ? dot / RADIUS : 0;
        this.x.copy(this.f.right).applyAxisAngle(this.f.ahead, angle);
        this.y.copy(this.f.up).applyAxisAngle(this.f.ahead, angle);
        this.z.copy(this.f.ahead).negate();
        // Head over tail in the jump.
        if (jumping) { const tip = Math.sin(this.time * 7 + i) * 0.5 * jumping; this.y.applyAxisAngle(this.x, tip); this.z.applyAxisAngle(this.x, tip); }
      }
      const size = DUCK * (1 + 0.5 * Math.min(1, this.wet * 3 + jumping));
      if (i % 9 === 4 && g.phase === 'slide') { this.x.applyAxisAngle(this.y, 2.4); this.z.applyAxisAngle(this.y, 2.4); }
      this.m.makeBasis(this.x.multiplyScalar(size), this.y.multiplyScalar(size * (1 + bob * 0.05)), this.z.multiplyScalar(size)).setPosition(this.v);
      this.ducks.setMatrixAt(i, this.m);
    }
    this.ducks.count = n;
    this.ducks.instanceMatrix.needsUpdate = true;
  }

  private drawRings(s: number, dt: number): void {
    let easy = 0, gold = 0;
    const { rings } = this.slide.def;
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i]!;
      if (ring.s < s - 3 || ring.s > s + 95) continue;
      let size = ring.gold ? 0.95 : 1.15;
      const age = this.taken.get(i);
      if (age !== undefined) {
        this.taken.set(i, age + dt);
        if (age > 0.3) continue;
        size *= 1 + age * 2;
        size *= 1 - (age / 0.3) ** 2;
      }
      // A missed one shrinks as it is left behind: up close it would hide the flock.
      else size *= Math.max(0, Math.min(1, 1 + (ring.s - s) / 3));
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
        b.vy -= 18 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        n = i + 1;
      }
      const size = b.life > 0 ? b.size * Math.min(1, b.life * 3) : 0;
      this.bits.setMatrixAt(i, this.m.makeScale(size, size, size).setPosition(b.x, b.y, b.z));
    }
    this.bits.count = n;
    this.bits.instanceMatrix.needsUpdate = true;
  }

  private shoot(s: number, x: number, dt: number): void {
    const { def, phase } = this.slide, camera = this.camera;
    const portrait = camera.aspect < 0.9;
    const air = Math.max(0, Math.min(1, (s - def.lip) / 6));
    let shut = 0;
    for (const t of def.tubes) shut = Math.max(shut, Math.min(1, (s - t.s + 7) / 7, (t.s + t.length - s + 2) / 7));
    const up = (portrait ? 8.2 : 5.6) * (1 - shut) + (portrait ? 6 : 4.8) * shut;
    const back = (portrait ? 9.5 : 8.6) - shut * 1.2;
    camera.fov = portrait ? 66 : 54;
    // Behind along the course itself, so bends come into view as they will be swum.
    this.side += (x - this.side) * Math.min(1, dt * 6);
    this.course.frame(s - back, this.f);
    camera.position.copy(this.f.at).addScaledVector(this.f.up, up).addScaledVector(this.f.right, this.side * (0.8 - shut * 0.3));
    this.place(s, x, 0.6, this.x);
    this.course.frame(Math.min(s + 9, def.lip), this.g);
    this.w.copy(this.g.at).addScaledVector(this.g.up, 0.6).addScaledVector(this.g.right, this.side * 0.45);
    // Half way to the flock, so that no bend leaves it out of a narrow screen.
    this.w.x += (this.x.x - this.w.x) * (portrait ? 0.55 : 0.3);
    camera.position.x += (this.x.x - camera.position.x) * (portrait ? 0.35 : 0.15);
    camera.up.set(0, 1, 0).lerp(this.f.up, this.low ? 0 : 0.75).normalize();
    if (air || phase !== 'slide') {
      // Over the lip: up and behind, looking down into the pool.
      this.course.frame(def.lip, this.f);
      this.v.copy(this.f.at);
      this.v.y += 11 + (portrait ? 3 : 0);
      this.v.z += 1;
      this.v.x += 2;
      camera.position.lerp(this.v, air);
      this.w.lerp(this.v.copy(this.landing).lerp(this.place(s, x, 0, this.x), 1 - Math.min(1, this.wet * 2 + (s - def.lip) / 40)), air);
    }
    const k = this.low ? 0 : this.trauma * this.trauma, n = (p: number) => Math.sin(this.time * 41 + p) * Math.sin(this.time * 27 + p * 2.3);
    camera.position.x += n(1) * k * 1.4;
    camera.position.y += n(2) * k * 1.2;
    camera.lookAt(this.w);
    camera.updateProjectionMatrix();
    this.sky.position.copy(camera.position);
    this.sun.position.copy(camera.position).add(this.v.set(-8, 20, 4));
    this.sun.target.position.copy(this.w);
    // Wind: streaks that live round the camera and rush past it.
    let count = 0;
    if (!this.low && phase !== 'splash' && phase !== 'done') {
      for (let i = 0; i < WIND; i++) {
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
    const jumping = g.phase === 'air' ? Math.sin(Math.PI * Math.min(1, (s - g.def.lip) / (g.def.length - g.def.lip))) : 0;
    this.camera.aspect = width / height;
    this.shoot(s, x, dt);
    this.drawDucks(s, x, jumping);
    this.drawRings(s, dt);
    // Spray off both sides of the flock.
    if (g.phase === 'slide' && !this.low && this.rng.next() < dt * 45) {
      this.place(s - 0.8, x + this.rng.range(-1.3, 1.3), 0.2, this.v);
      this.burst(this.v, 2, 3, 0.11, WHITE, SLIDE_SPEED * 0.6);
    }
    this.drawBits(dt);
    this.camera.updateMatrixWorld();
    this.labels.begin(width, height);
    if (g.phase !== 'done') {
      if (g.phase === 'splash') this.v.copy(this.landing).setY(this.landing.y + 3.5);
      else this.place(s, x, 2.6, this.v);
      this.labels.count(g.ducks, false, this.pulse, this.v.x, this.v.y, this.v.z, this.camera);
    }
    this.labels.end(dt, this.camera);
    if (!render) return;
    this.stage.timer.begin();
    this.stage.gl.info.reset();
    this.stage.gl.render(this.scene, this.camera);
    this.stage.timer.end();
  }

}
