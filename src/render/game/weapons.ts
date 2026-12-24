/** The bath toys on screen: what the flock carries, what it throws, the hose's jet and the dryer's gust. */
import {
  BoxGeometry, BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh,
  Object3D, ShaderMaterial, SphereGeometry, TorusGeometry, type MeshStandardMaterial,
} from 'three';
import { TOY_CAP, WEAPONS, type WeaponId } from '../../sim/weapons/state';
import { dryerHalf, dryerReach } from '../../sim/weapons/dryer';
import { HOSE_WIDTH, hoseEnd, hoseSpread } from '../../sim/weapons/hose';
import { mounts } from '../../sim/weapons';
import type { Game } from '../../sim/state';
import { clock, toyMaterial } from '../materials';
import { place } from '../models';
import { fuse, tinted } from '../sculpt';
import type { Offset } from './track';

type Place = (s: number) => Offset;

const HALF = Math.PI / 2;
const duckling = (y: number, z: number, scale: number): BufferGeometry[] => [
  tinted(new SphereGeometry(0.3 * scale, 10, 8), 0xffd60a, place(0, y, z)),
  tinted(new ConeGeometry(0.11 * scale, 0.22 * scale, 8), 0xff6a13, place(0, y - 0.04 * scale, z - 0.34 * scale, -HALF)),
  ...[-1, 1].map((side) => tinted(new SphereGeometry(0.05 * scale, 6, 5), 0x15131f, place(side * 0.14 * scale, y + 0.08 * scale, z - 0.24 * scale))),
];

/** What is thrown, pointing up the channel (-z), about one unit across. */
const THROWN: Record<'balloons' | 'soap' | 'torpedo' | 'crowned', () => BufferGeometry> = {
  // A patosaurio's torpedo wears a crown.
  crowned: () => fuse(
    THROWN.torpedo(),
    tinted(new CylinderGeometry(0.19, 0.19, 0.1, 10, 1, true), 0xffc400, place(0, 0.52, -0.35)),
    ...[0, 1, 2, 3, 4].map((i) => tinted(new ConeGeometry(0.06, 0.18, 6), 0xffc400, place(Math.sin(i * 1.257) * 0.16, 0.64, -0.35 + Math.cos(i * 1.257) * 0.16))),
  ),
  balloons: () => fuse(
    tinted(new SphereGeometry(0.5, 14, 11), 0x2fb8ff, place(0, 0, 0)),
    tinted(new ConeGeometry(0.17, 0.24, 8), 0x1466d8, place(0, 0.54, 0, Math.PI)),
    tinted(new SphereGeometry(0.11, 6, 5), 0xffffff, place(-0.24, 0.24, 0.3)),
  ),
  soap: () => fuse(
    tinted(new CapsuleGeometry(0.34, 0.5, 4, 12), 0xff8fcc, place(0, 0, 0, 0, 0, HALF)),
    tinted(new TorusGeometry(0.19, 0.04, 6, 16), 0xffd9ee, place(0, 0.32, 0, HALF)),
    tinted(new SphereGeometry(0.16, 8, 6), 0xffffff, place(0.52, 0.1, 0.3)),
  ),
  torpedo: () => fuse(
    tinted(new CapsuleGeometry(0.27, 0.5, 4, 12), 0xe8453c, place(0, 0, 0.1, HALF)),
    ...duckling(0.2, -0.35, 1),
    tinted(new BoxGeometry(0.62, 0.05, 0.22), 0xffffff, place(0, 0, 0.55)),
    tinted(new BoxGeometry(0.05, 0.42, 0.22), 0xffffff, place(0, 0.1, 0.55)),
    tinted(new TorusGeometry(0.13, 0.04, 6, 12), 0xc9d4e6, place(0, 0.38, 0.3)),
  ),
};

/** What ducklings carry on their heads and patosaurios, much bigger, on theirs. Origin at the top of a head. */
const CARRIED: Record<WeaponId, () => BufferGeometry> = {
  hose: () => fuse(
    tinted(new TorusGeometry(0.26, 0.08, 8, 16), 0x2fbf5a, place(0, 0.08, 0.1, HALF)),
    tinted(new CylinderGeometry(0.09, 0.12, 0.5, 10), 0x2fbf5a, place(0, 0.22, -0.1, -HALF)),
    tinted(new CylinderGeometry(0.15, 0.11, 0.22, 10), 0xffb02e, place(0, 0.22, -0.42, -HALF)),
  ),
  balloons: () => fuse(
    tinted(new SphereGeometry(0.3, 12, 9), 0x2fb8ff, place(0.1, 0.3, 0)),
    tinted(new SphereGeometry(0.22, 12, 9), 0xff5fa8, place(-0.24, 0.2, 0.08)),
    tinted(new ConeGeometry(0.09, 0.14, 6), 0x1466d8, place(0.1, 0.02, 0, Math.PI)),
  ),
  soap: () => fuse(
    tinted(new CapsuleGeometry(0.19, 0.3, 4, 10), 0xff8fcc, place(0, 0.2, 0, 0, 0.4, HALF)),
    tinted(new SphereGeometry(0.12, 8, 6), 0xffffff, place(0.2, 0.38, 0.05)),
    tinted(new SphereGeometry(0.08, 8, 6), 0xffffff, place(-0.12, 0.42, 0)),
  ),
  bubbles: () => fuse(
    tinted(new TorusGeometry(0.2, 0.05, 8, 18), 0xb04dff, place(0, 0.45, -0.05)),
    tinted(new CylinderGeometry(0.045, 0.045, 0.3, 8), 0xb04dff, place(0, 0.14, -0.05)),
    tinted(new SphereGeometry(0.09, 8, 6), 0xbff4ff, place(0.3, 0.55, -0.1)),
  ),
  torpedo: () => fuse(
    tinted(new SphereGeometry(0.31, 14, 9, 0, 6.29, 0, HALF), 0x6f8a3a, place(0, -0.04, 0)),
    tinted(new TorusGeometry(0.31, 0.045, 6, 18), 0x4c6128, place(0, -0.02, 0, HALF)),
    tinted(new CylinderGeometry(0.035, 0.035, 0.22, 6), 0xc9d4e6, place(0, 0.32, 0.1)),
    tinted(new TorusGeometry(0.1, 0.035, 6, 12), 0xc9d4e6, place(0, 0.47, 0.1)),
  ),
  dryer: () => fuse(
    tinted(new CapsuleGeometry(0.17, 0.24, 4, 10), 0xff4a5e, place(0, 0.26, -0.02, HALF)),
    tinted(new CylinderGeometry(0.11, 0.13, 0.18, 10), 0xc9d4e6, place(0, 0.26, -0.36, -HALF)),
    tinted(new CylinderGeometry(0.07, 0.07, 0.28, 8), 0x8a1530, place(0, 0.08, 0.1, 0.3)),
  ),
};

const vertex = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`;
/** A jet with body: a white core, blue flanks, and foam that opens towards the far end. */
const jet = () => new ShaderMaterial({
  uniforms: { uTime: clock },
  vertexShader: `varying vec2 vUv; varying vec3 vN, vView; void main(){ vUv = uv; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vView = -p.xyz; gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vN, vView;
    void main(){ float face = abs(dot(normalize(vN), normalize(vView))), out_ = vUv.y;
      float run = out_ * 26. - uTime * 30.;
      float ring = smoothstep(.35, 1., sin(run + sin(vUv.x * 12.57) * 1.4) * .5 + .5);
      float lace = smoothstep(.3, .9, sin(run * 1.7 + vUv.x * 37.7) * .5 + .5);
      // Dark flanks and a white heart: pale blue alone would drown in the channel.
      float heart = smoothstep(.42, .78, face), foam = smoothstep(.35, .95, out_);
      vec3 c = mix(vec3(.0, .13, .62), vec3(.93, .99, 1.), heart * (.62 + ring * .38));
      c = mix(c, vec3(.1, .58, 1.), (1. - ring) * heart * .55 * (1. - foam));
      // The far end tears into threads instead of stopping at a line.
      float torn = 1. - smoothstep(.0, .3, out_ - .62 - .3 * lace);
      float a = mix(1., .35 + lace * .6, foam) * torn * smoothstep(.0, .12, face);
      gl_FragColor = vec4(c, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false,
});

/** Wind as dashes racing along a flat fan: see-through, so what it pushes stays in plain sight. */
const wind = () => new ShaderMaterial({
  uniforms: { uTime: clock },
  vertexShader: vertex,
  fragmentShader: `uniform float uTime; varying vec2 vUv;
    void main(){ float lane = floor(vUv.x * 11.), across = fract(vUv.x * 11.);
      float run = fract(vUv.y * 2.2 - uTime * 2.6 + fract(lane * .618));
      float dash = smoothstep(.0, .35, run) * smoothstep(.75, .5, run) * smoothstep(.0, .3, across) * smoothstep(1., .7, across);
      float edge = smoothstep(0., .12, vUv.x) * smoothstep(1., .88, vUv.x) * (1. - vUv.y * .7);
      gl_FragColor = vec4(mix(vec3(1., .78, .35), vec3(1.), dash), (.14 + dash * .8) * edge);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, side: DoubleSide,
});

/** A fan one unit long up the channel, one unit to each side at the far end. */
function fan(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([-0.35, 0, 0, 0.35, 0, 0, 1, 0, -1, -1, 0, -1], 3));
  g.setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** A tube one unit long up the channel from its origin, `wide` times as broad at the far end. */
function tube(wide: number): BufferGeometry {
  const g = new CylinderGeometry(wide, 1, 1, 14, 1, true);
  g.rotateX(-HALF);
  g.translate(0, 0, -0.5);
  return g;
}

export class Weapons {
  readonly group = new Group();
  private readonly thrown = {} as Record<keyof typeof THROWN, InstancedMesh>;
  private readonly carried = {} as Record<WeaponId, InstancedMesh>;
  private readonly bubbles: InstancedMesh;
  private readonly jets: InstancedMesh;
  private readonly gusts: InstancedMesh;
  private readonly dummy = new Object3D();

  constructor(rubber: MeshStandardMaterial) {
    const shiny = toyMaterial({ bleed: 0.6 });
    const pool = (g: BufferGeometry, m: InstancedMesh['material'], cap: number) => {
      const mesh = new InstancedMesh(g, m, cap);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      this.group.add(mesh);
      return mesh;
    };
    for (const k of Object.keys(THROWN) as (keyof typeof THROWN)[]) this.thrown[k] = pool(THROWN[k](), shiny, TOY_CAP);
    for (const k of WEAPONS) this.carried[k] = pool(CARRIED[k](), rubber, 16);
    // A soap film: thin in the middle, bright at the rim.
    this.bubbles = pool(new SphereGeometry(0.5, 16, 12), new ShaderMaterial({
      uniforms: { uTime: clock },
      vertexShader: `varying vec3 vN, vView; void main(){ vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vView = -p.xyz; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float uTime; varying vec3 vN, vView;
        void main(){ vec3 n = normalize(vN); float rim = 1. - abs(dot(n, normalize(vView)));
          vec3 irid = .5 + .5 * cos(rim * 7. + n.y * 3. + uTime + vec3(0., 2.1, 4.2));
          float shine = smoothstep(.9, .97, dot(n, normalize(vec3(-.4, .7, .6))));
          gl_FragColor = vec4(mix(vec3(.5, .3, .95), irid, .55) + rim * rim * .35 + shine, min(1., .3 + rim * .75 + shine * .6));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false,
    }), TOY_CAP);
    // Below the gates in the drawing order, so no number is ever washed out by them.
    this.jets = pool(tube(1.5), jet(), 4);
    this.gusts = pool(fan(), wind(), 2);
    for (const m of [this.jets, this.gusts, this.bubbles]) m.renderOrder = 1;
  }

  private put(mesh: InstancedMesh, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, yaw = 0, pitch = 0, roll = 0): void {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    const d = this.dummy;
    d.position.set(x, y, z);
    d.scale.set(sx, sy, sz);
    d.rotation.set(pitch, yaw, roll);
    d.updateMatrix();
    mesh.setMatrixAt(mesh.count++, d.matrix);
  }

  draw(game: Game, alpha: number, time: number, at: Place, shown: boolean): void {
    const meshes = this.group.children as InstancedMesh[];
    for (const m of meshes) m.count = 0;
    if (shown) {
      this.flying(game, alpha, time, at);
      if (game.weapon.id && !game.air && game.phase === 'play') this.held(game, alpha, time, at);
    }
    for (const m of meshes) {
      m.visible = m.count > 0;
      if (m.visible) m.instanceMatrix.needsUpdate = true;
    }
  }

  private flying(game: Game, alpha: number, time: number, at: Place): void {
    const t = game.toys;
    for (let i = 0; i < TOY_CAP; i++) {
      if (!t.alive[i]) continue;
      const kind = WEAPONS[t.kind[i]!]!, s = t.ps[i]! + (t.s[i]! - t.ps[i]!) * alpha, o = at(s);
      const x = t.px[i]! + (t.x[i]! - t.px[i]!) * alpha + o.x, big = t.big[i] ? 1.9 : 1, size = big * (game.weapon.level === 2 ? 1.2 : 1);
      const u = Math.min(1, t.t[i]! / t.life[i]!);
      if (kind === 'balloons') {
        const squash = 1 + Math.sin(time * 17 + i) * 0.12;
        this.put(this.thrown.balloons, x, o.y + 0.8 + Math.sin(u * Math.PI) * 2.2, -s, 0.75 * size, 0.75 * size * squash, 0.75 * size, 0, -0.7 + u * 2);
      } else if (kind === 'soap') {
        this.put(this.thrown.soap, x, o.y + 0.42, -s, 1.15 * size, 1.15 * size, 1.15 * size, time * 9 * Math.sign(t.vx[i]!) + i);
      } else if (kind === 'torpedo') {
        this.put(t.big[i] ? this.thrown.crowned : this.thrown.torpedo, x, o.y + 0.55 + Math.sin(time * 14 + i) * 0.08, -s, 1.1 * size, 1.1 * size, 1.1 * size, Math.atan2(-t.vx[i]!, t.vs[i]!));
      } else {
        const r = t.radius[i]! * (0.6 + Math.min(1, t.t[i]! * 4) * 0.6);
        this.put(this.bubbles, x, o.y + 0.75 + Math.sin(time * 5 + i) * 0.18 + u * 0.5, -s, r, r * (1 + Math.sin(time * 11 + i) * 0.06), r);
      }
    }
  }

  private held(game: Game, alpha: number, time: number, at: Place): void {
    const id = game.weapon.id!, b = game.bodies, mesh = this.carried[id], level = game.weapon.level === 2 ? 1.25 : 1;
    let small = 0;
    for (let i = 0; i < b.count; i++) if (!b.tier[i]) small++;
    // Every so many ducklings, one carries the toy: enough to read, never a second flock of hats.
    const every = Math.max(1, Math.ceil(small / 9));
    let seen = 0;
    for (let i = 0; i < b.count; i++) {
      const big = b.tier[i]!;
      if (!big && seen++ % every) continue;
      const s = b.ps[i]! + (b.s[i]! - b.ps[i]!) * alpha, o = at(s), x = b.px[i]! + (b.x[i]! - b.px[i]!) * alpha + o.x;
      const bob = Math.sin(time * 6 + b.id[i]! * 2.4) * 0.04;
      const size = (big ? 2.3 : 1) * level;
      this.put(mesh, x, o.y + (big ? 3.55 : 0.82) + bob, -s - (big ? 0.5 : 0.1), size);
    }
    // The same mounts the sim fires from; the power does not matter for drawing.
    for (const m of mounts(game, 1)) {
      const o = at(m.s), y = o.y + (m.big ? 2.4 : 0.75);
      if (id === 'hose') {
        for (const off of hoseSpread(m)) {
          const x = m.x + off, end = hoseEnd(game, x, m.s), far = at(end), width = HOSE_WIDTH * m.size * 0.95 * (1 + Math.sin(time * 34 + off) * 0.1);
          const dx = far.x - o.x, dy = far.y + 0.6 - y, len = end - m.s;
          this.put(this.jets, x + o.x, y, -m.s, width, width, Math.hypot(len, dy), Math.atan2(-dx, len), Math.atan2(dy, len));
        }
      } else if (id === 'dryer') {
        const reach = dryerReach(m), half = dryerHalf(reach, m);
        this.put(this.gusts, m.x + o.x, o.y + 0.7, -m.s, half, 1, reach);
      }
    }
  }
}
