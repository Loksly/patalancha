/**
 * The end of the story: the glass tub of the first level, clean, on a sunny morning, with every duck in
 * it and the player's own in the middle. And, to say it is only for now, something purple that peeks
 * over the rim, looks about and ducks out of sight.
 */
import {
  BackSide, BoxGeometry, BufferGeometry, Color, DirectionalLight, Group, HemisphereLight, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, Scene, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { clock, toyMaterial } from '../materials';
import type { Stage } from '../stage';
import { bathtub, TUB, type Tub } from '../tub';

const DUCKLINGS = 90, BUBBLES = 40, DEPTH = TUB.height * 0.66, GOLDEN = 2.399963;
/** Seconds between one peek of the purple bubble and the next, and when the first comes. */
const PEEK = 7, FIRST = 2.2;
const smooth = (v: number): number => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); };

/** A bathroom in the morning, seen all round: white tiles below, a window's worth of sky above. */
const room = () => new ShaderMaterial({
  side: BackSide, depthWrite: false, uniforms: { uTime: clock },
  vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `
    uniform float uTime; varying vec3 d;
    void main(){
      vec2 at = vec2(atan(d.x, -d.z) * 14., asin(d.y) * 14.);
      vec2 tile = fract(at), edge = min(tile, 1. - tile);
      vec3 c = mix(vec3(.30, .74, .86), vec3(.58, .88, .93), smoothstep(-.6, .5, d.y));
      c = mix(vec3(.82, .97, 1.), c, smoothstep(.02, .06, min(edge.x, edge.y)));
      // The sun through the window, and its shafts turning slowly.
      vec2 sun = vec2(d.x + .2, d.y + .08);
      float far = length(sun), ray = .5 + .5 * sin(atan(sun.y, sun.x) * 11. + uTime * .25);
      c += vec3(1., .82, .4) * (smoothstep(.34, .0, far) * .8 + ray * smoothstep(.9, .1, far) * .16);
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
});

export class Finale {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(34, 1, 0.5, 300);
  private readonly tub: Tub;
  private readonly flock: InstancedMesh;
  private readonly mine = new Mesh(new BufferGeometry());
  private readonly float: Mesh;
  private readonly bubbles: InstancedMesh;
  private readonly purple = new Group();
  private readonly eyes: Group[] = [];
  private readonly m = new Matrix4();
  private readonly v = new Vector3();
  private time = 0;
  /** Where the picture goes, as fractions of the screen left free by the words. */
  private readonly free = { x: 0, y: 0, w: 1, h: 1 };

  constructor(private readonly stage: Stage, rubber: MeshStandardMaterial) {
    this.tub = bathtub(rubber);
    this.tub.water.scale.y = DEPTH;
    this.flock = new InstancedMesh(new BufferGeometry(), rubber, DUCKLINGS);
    this.flock.count = 0;
    this.flock.frustumCulled = false;
    this.mine.material = rubber;
    this.float = new Mesh(new TorusGeometry(1.55, 0.5, 12, 32).rotateX(Math.PI / 2), toyMaterial({ roughness: 0.3, rim: 0.2, bleed: 0.3 }));
    this.float.geometry.setAttribute('color', this.float.geometry.getAttribute('position').clone());
    const paint = this.float.geometry.getAttribute('color'), red = new Color(0xff3f6c), white = new Color(0xffffff);
    for (let i = 0; i < paint.count; i++) {
      const p = this.float.geometry.getAttribute('position'), c = Math.floor((Math.atan2(p.getZ(i), p.getX(i)) / Math.PI) * 4 + 8) % 2 ? red : white;
      paint.setXYZ(i, c.r, c.g, c.b);
    }
    this.bubbles = new InstancedMesh(new IcosahedronGeometry(1, 2), new MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, roughness: 0.05, emissive: 0x6fb8d8, depthWrite: false }), BUBBLES);
    this.bubbles.frustumCulled = false;
    const skin = new Mesh(new SphereGeometry(1, 28, 20), new MeshStandardMaterial({ color: 0x8b2fc9, roughness: 0.12, emissive: 0x2a0a4a }));
    this.purple.add(skin);
    for (const side of [-1, 1]) {
      const eye = new Group(), white = new Mesh(new SphereGeometry(0.34, 16, 12), new MeshBasicMaterial({ color: 0xffffff })), dot = new Mesh(new SphereGeometry(0.16, 12, 8), new MeshBasicMaterial({ color: 0x14042a }));
      dot.position.z = 0.27;
      eye.add(white, dot);
      eye.position.set(side * 0.36, 0.3, 0.82);
      this.eyes.push(eye);
      this.purple.add(eye);
    }
    const sky = new Mesh(new SphereGeometry(120, 32, 20), room());
    const counter = new Mesh(new BoxGeometry(60, 1, 30), new MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.25 }));
    counter.position.y = -1.3;
    const sun = new DirectionalLight(0xfff0c8, 2.2);
    sun.position.set(-9, 16, 12);
    this.scene.add(sky, counter, this.tub.group, this.flock, this.mine, this.float, this.bubbles, this.purple, sun, new HemisphereLight(0xffffff, 0x7fc8e0, 1.3));
  }

  /** What it is made of, to be sculpted elsewhere: the tub, the ducklings and the player's duck. */
  get parts(): { glass: Tub['glass']; rim: Tub['rim']; ducklings: (g: BufferGeometry) => void; duck: (g: BufferGeometry) => void } {
    const flash = (g: BufferGeometry, n: number) => { const copy = g.clone(); copy.setAttribute('aFlash', new InstancedBufferAttribute(new Float32Array(n), 1)); return copy; };
    return {
      glass: this.tub.glass, rim: this.tub.rim,
      ducklings: (g) => { this.flock.geometry = flash(g, DUCKLINGS); this.flock.count = DUCKLINGS; },
      duck: (g) => { this.mine.geometry = g.clone(); this.mine.geometry.setAttribute('aFlash', new InstancedBufferAttribute(new Float32Array(1), 1)); },
    };
  }

  /** From the beginning, peek and all. */
  start(): void {
    this.time = 0;
    this.scene.environment = this.stage.scene.environment;
    this.scene.environmentIntensity = 0.55;
  }

  /** The part of the screen the words leave free, each from 0 to 1. */
  frame(x: number, y: number, w: number, h: number): void { Object.assign(this.free, { x, y, w, h }); }

  draw(dt: number, width: number, height: number, calm: boolean): void {
    this.time += dt;
    clock.value += dt;
    const t = this.time, still = calm ? 0 : t;
    for (let i = 0; i < this.flock.count; i++) {
      // Spread over the water, clear of the one in the middle.
      const r = 0.34 + 0.66 * Math.sqrt((i + 0.5) / DUCKLINGS), a = i * GOLDEN;
      const x = Math.cos(a) * r * (TUB.width / 2 - 0.6), z = Math.sin(a) * r * (TUB.depth / 2 - 0.5);
      const bob = Math.sin(still * 2.4 + i * 1.7) * 0.09;
      this.m.makeRotationY(Math.PI + (i % 2 ? 1 : -1) * (0.2 + (i % 5) * 0.22) + Math.sin(still * 0.9 + i) * 0.2).scale(this.v.setScalar(0.62)).setPosition(x, DEPTH - 0.08 + bob, z);
      this.flock.setMatrixAt(i, this.m);
    }
    this.flock.instanceMatrix.needsUpdate = true;
    const bob = Math.sin(still * 1.8) * 0.1;
    this.float.position.set(0, DEPTH + 0.3 + bob, 0);
    this.mine.position.set(0, DEPTH + 0.55 + bob, 0);
    this.mine.rotation.y = Math.PI + Math.sin(still * 0.7) * 0.18;
    this.mine.scale.setScalar(2.4);
    for (let i = 0; i < BUBBLES; i++) {
      const u = ((i * 0.618 + still * (0.03 + (i % 5) * 0.006)) % 1), size = (0.14 + (i % 4) * 0.08) * Math.min(1, u * 5, (1 - u) * 5);
      this.bubbles.setMatrixAt(i, this.m.makeScale(size, size, size).setPosition(Math.sin(i * 7.3) * 6.5 + Math.sin(still + i) * 0.3, DEPTH + u * 8, Math.cos(i * 3.1) * 3));
    }
    this.bubbles.instanceMatrix.needsUpdate = true;
    // Up from behind the rim, a look to each side, and gone.
    const k = t < FIRST ? -1 : (t - FIRST) % PEEK;
    const out = k < 0 ? 0 : smooth(k / 0.7) * (1 - smooth((k - 3) / (calm ? 0.8 : 0.25)));
    this.purple.visible = out > 0.01;
    this.purple.position.set(TUB.width / 2 - 1.1, TUB.height - 1.5 + out * 2.1, -TUB.depth / 2 - 0.9);
    this.purple.scale.setScalar(1.15);
    const look = calm ? -0.3 : k < 1.2 ? -0.5 : k < 2 ? 0.45 : -0.35;
    for (const eye of this.eyes) eye.rotation.y += (look - eye.rotation.y) * Math.min(1, dt * 9);

    const camera = this.camera, f = this.free, aspect = width / height;
    camera.aspect = aspect;
    // Far enough for the whole tub, rim, sun on the duck and all, to fit what is left free.
    const tall = Math.tan((camera.fov * Math.PI) / 360), far = Math.max((TUB.width / 2 + 1.7) / (tall * aspect * f.w), (aspect > 1 ? 6.2 : 5) / (tall * f.h));
    camera.position.set(0, 3.4 + far * 0.68, far * 0.73);
    camera.lookAt(0, 3.3, 0);
    camera.setViewOffset(width, height, (0.5 - (f.x + f.w / 2)) * width, (0.5 - (f.y + f.h / 2)) * height, width, height);
    this.stage.timer.begin();
    this.stage.gl.info.reset();
    this.stage.gl.render(this.scene, camera);
    this.stage.timer.end();
  }
}
