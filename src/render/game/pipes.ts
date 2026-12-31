/**
 * Las Tuberías, the sewer's leap: the channel ends in a copper whirlpool, the flock shoots round a
 * corkscrew of glass and is spat out of the other mouth. The sim knows nothing of it: it is an ordinary leap.
 */
import {
  BufferAttribute, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, ShaderMaterial,
  SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { flare } from '../materials';
import { place } from '../models';
import { fuse, tinted } from '../sculpt';
import type { Lip, Offset } from './track';

/** Half width and half height of the pipe, and how high its middle rides over the water inside. */
const RX = 5.5, RY = 3.8, UP = 3;
const ALONG = 70, AROUND = 32, POOL = 2;
/** Copper collars along the glass, one every this many units, and capped mouths beside each leap. */
const COLLAR_EVERY = 3, COLLARS = 7, CAPPED = 6;

const glass = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide,
  uniforms: { uFlow: { value: 0 } },
  vertexShader: `attribute vec2 wall; varying vec2 w; varying float away; varying vec3 n; varying vec3 v;
    void main(){ w = wall; vec4 mv = modelViewMatrix * vec4(position, 1.); away = length(mv.xyz); n = normalMatrix * normal; v = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
  // w.x goes round the pipe from the bottom, w.y along it.
  fragmentShader: `uniform float uFlow; varying vec2 w; varying float away; varying vec3 n; varying vec3 v;
    void main(){
      float edge = 1. - abs(dot(normalize(n), normalize(v)));
      float streak = pow(max(0., sin(w.x * 9. + sin(w.y * .5)) * sin(w.y * 1.1 - uFlow * 14. + w.x * 3.)), 8.);
      float shine = smoothstep(.12, 0., abs(abs(w.x) - 2.2)) + .5 * smoothstep(.06, 0., abs(abs(w.x) - 1.9));
      vec3 c = mix(vec3(.3, .85, .75), vec3(.92, 1., .95), max(edge * edge, shine));
      float alpha = .07 + edge * edge * .42 + shine * .35 + streak * .3;
      // Never between the camera and the game.
      gl_FragColor = vec4(c, alpha * smoothstep(8., 17., away));
      #include <colorspace_fragment>
    }`,
});

/** Copper that melts away before it gets in front of the flock. */
function copper(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(0xd8803c), roughness: 0.3, metalness: 0.55, emissive: new Color(0x3a1804), transparent: true });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      gl_FragColor.a *= smoothstep(12., 19., length(vViewPosition));`);
    flare(s);
  };
  m.customProgramCacheKey = () => 'pipe-copper';
  return m;
}

/** The water going round at a mouth: two arms of foam that wind into a dark middle. */
const whirl = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 } },
  vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float uTime; varying vec2 q;
    void main(){
      float r = length(q), a = atan(q.y, q.x);
      float arms = .5 + .5 * sin(a * 2. + r * 11. - uTime * 7.);
      vec3 c = mix(vec3(0., .05, .04), vec3(.05, .55, .42), smoothstep(.1, .8, r));
      c = mix(c, vec3(.85, 1., .9), smoothstep(.7, .98, arms) * smoothstep(.12, .5, r));
      gl_FragColor = vec4(c, smoothstep(1., .86, r));
      #include <colorspace_fragment>
    }`,
});

/** A stub of pipe with its lid screwed on: a way nobody takes. It lies along +Z. */
function capped(): BufferGeometry {
  const parts = [
    tinted(new CylinderGeometry(1.5, 1.5, 3.2, 20, 1, true), 0x9a5428, place(0, 0, -1.6, Math.PI / 2)),
    tinted(new TorusGeometry(1.55, 0.3, 8, 24), 0xe0a050),
    tinted(new CircleGeometry(1.5, 24), 0x7a4020, place(0, 0, 0.05)),
    tinted(new CylinderGeometry(0.34, 0.34, 0.3, 8), 0xf0c070, place(0, 0, 0.2, Math.PI / 2)),
  ];
  for (let i = 0; i < 6; i++) parts.push(tinted(new SphereGeometry(0.16, 8, 6), 0xf0c070, place(Math.cos(i * 1.047) * 1.05, Math.sin(i * 1.047) * 1.05, 0.12)));
  return fuse(...parts);
}

interface Set_ { mesh: Mesh; lip?: Lip }

export class Pipes {
  readonly group = new Group();
  private readonly glass = glass();
  private readonly whirl = whirl();
  private readonly sets: Set_[];
  private readonly collars: InstancedMesh;
  private readonly caps: InstancedMesh;
  private readonly pools: InstancedMesh;

  constructor(rubber: MeshStandardMaterial) {
    this.sets = Array.from({ length: POOL }, () => {
      const mesh = new Mesh(new BufferGeometry(), this.glass);
      mesh.renderOrder = 3;
      return { mesh };
    });
    this.collars = new InstancedMesh(new TorusGeometry(1, 0.05, 8, 40), copper(), POOL * (COLLARS + 2));
    this.collars.renderOrder = 3;
    this.caps = new InstancedMesh(capped(), rubber, POOL * CAPPED);
    this.pools = new InstancedMesh(new CircleGeometry(1, 40).rotateX(-Math.PI / 2), this.whirl, POOL * 2);
    this.pools.renderOrder = 1;
    const all = [...this.sets.map((s) => s.mesh), this.collars, this.caps, this.pools];
    for (const o of all) { o.frustumCulled = false; o.visible = false; }
    this.group.add(...all);
  }

  /** `at` is where the lane runs; the pipes are bent to follow it. */
  set(lips: readonly Lip[], at: (s: number) => Offset): void {
    const mine = lips.filter((l) => l.kind === 'pipes').slice(0, POOL);
    const m = new Matrix4(), q = new Quaternion(), size = new Vector3(), where = new Vector3(), up = new Vector3(0, 1, 0);
    let collars = 0, stubs = 0;
    const collar = (s: number, grow: number, thick = 1): void => {
      const o = at(s);
      this.collars.setMatrixAt(collars++, m.compose(where.set(o.x, o.y + UP, -s), q.identity(), size.set(RX * grow, RY * grow, thick * 2)));
    };
    this.sets.forEach((set, n) => {
      const lip = mine[n];
      set.lip = lip;
      set.mesh.visible = false;
      for (const end of [0, 1]) this.pools.setMatrixAt(n * 2 + end, m.makeScale(0, 0, 0));
      this.pools.instanceMatrix.needsUpdate = true;
      if (!lip) return;
      const position = new Float32Array((ALONG + 1) * (AROUND + 1) * 3), wall = new Float32Array((ALONG + 1) * (AROUND + 1) * 2), index: number[] = [];
      for (let i = 0, v = 0; i <= ALONG; i++) {
        const d = (i / ALONG) * lip.span, o = at(lip.s + d);
        for (let j = 0; j <= AROUND; j++, v++) {
          const a = (j / AROUND) * Math.PI * 2 - Math.PI;
          position.set([o.x + Math.sin(a) * RX, o.y + UP - Math.cos(a) * RY, -(lip.s + d)], v * 3);
          wall.set([a, d], v * 2);
          if (i < ALONG && j < AROUND) index.push(v, v + AROUND + 1, v + 1, v + 1, v + AROUND + 1, v + AROUND + 2);
        }
      }
      set.mesh.geometry.dispose();
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(position, 3));
      g.setAttribute('wall', new BufferAttribute(wall, 2));
      g.setIndex(index);
      g.computeVertexNormals();
      set.mesh.geometry = g;
      // A fat collar at each mouth and thin ones between.
      collar(lip.s, 1.04, 2.6);
      collar(lip.s + lip.span, 1.04, 2.6);
      for (let k = 1; k <= COLLARS && k * COLLAR_EVERY < lip.span; k++) collar(lip.s + k * COLLAR_EVERY, 1);
      for (const [end, d] of [-1.5, lip.span + 0.5].entries()) {
        const s = lip.s + d, o = at(s);
        this.pools.setMatrixAt(n * 2 + end, m.compose(where.set(o.x, o.y + 0.1, -s), q.identity(), size.set(4.4, 1, 3.2)));
      }
      for (let k = 0; k < CAPPED; k++) {
        const s = lip.s + (k + 0.5) * (lip.span / CAPPED), o = at(s), aside = k % 2 ? 1 : -1;
        this.caps.setMatrixAt(stubs++, m.compose(where.set(o.x + aside * (9 + (k % 3)), o.y + ((k * 5) % 7) - 2, -s), q.setFromAxisAngle(up, -aside * 0.9), size.set(1, 1, 1)));
      }
    });
    for (const [mesh, count] of [[this.collars, collars], [this.caps, stubs]] as const) {
      mesh.count = count;
      mesh.visible = false;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  update(s: number, time: number): void {
    this.glass.uniforms.uFlow!.value = time;
    this.whirl.uniforms.uTime!.value = time;
    let any = false;
    this.sets.forEach((set) => {
      const near = !!set.lip && set.lip.s - s < 65 && s - set.lip.s < set.lip.span + 2;
      set.mesh.visible = near;
      any ||= near;
    });
    // Nothing of the pipes is drawn, or paid for, until one is close.
    this.collars.visible = this.caps.visible = this.pools.visible = any;
  }
}
