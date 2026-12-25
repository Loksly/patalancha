/**
 * The slide home, after the last boss: it climbs instead of dropping, the water clears from the sewer's
 * lime to the bathtub's turquoise, lost ducklings go up beside it with their lanterns, and it ends under
 * the glass tub of the first level, out of whose drain the flock comes like a fountain. Only what is
 * drawn: the rules are those of any slide.
 */
import {
  AdditiveBlending, BufferGeometry, ConeGeometry, CylinderGeometry, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, ShaderMaterial, SphereGeometry, Vector3, type MeshStandardMaterial,
} from 'three';
import type { SlideDef } from '../../sim/slide';
import { bathtub, TUB, type Tub } from '../tub';
import { Course, frame, RADIUS } from './course';

/** How high the water of the tub stands above its floor. */
const DEPTH = TUB.height * 0.62;
/** How far above the lip the water lies, and how far beyond it. */
const RISE = 9, BEYOND = 17;
const LOST = 24;
/** The share of the flight spent getting under the tub, and how late the last duck sets off. */
const UNDER = 0.34, STRAGGLE = 0.22;

export class HomeRide {
  readonly group = new Group();
  private readonly tub: Tub;
  private readonly ducks: InstancedMesh;
  private readonly lanterns: InstancedMesh;
  private readonly hoods: InstancedMesh;
  private readonly glows: InstancedMesh;
  private readonly cords: InstancedMesh;
  private readonly seats: { at: Vector3; yaw: number; phase: number }[] = [];
  /** The middle of the water, where the flock ends up. */
  readonly landing = new Vector3();
  /** The hole in the floor of the tub it comes out of. */
  private readonly drain = new Vector3();
  private readonly f = frame();
  private readonly m = new Matrix4();
  private readonly v = new Vector3();

  constructor(rubber: MeshStandardMaterial) {
    this.tub = bathtub(rubber);
    this.tub.water.scale.y = DEPTH;
    this.ducks = new InstancedMesh(new BufferGeometry(), rubber, LOST);
    // A paper lantern: warm light under a dark hood, and the air lit round it.
    this.lanterns = new InstancedMesh(new SphereGeometry(0.46, 16, 12).scale(1, 1.15, 1), new MeshBasicMaterial({ color: 0xffc457 }), LOST);
    this.hoods = new InstancedMesh(new ConeGeometry(0.5, 0.36, 14).translate(0, 0.56, 0), new MeshBasicMaterial({ color: 0x2a1650 }), LOST);
    this.glows = new InstancedMesh(new SphereGeometry(1.15, 16, 12), new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertexShader: 'varying float f; void main(){ vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelViewMatrix * instanceMatrix) * normal); f = max(0.0, dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float f; void main(){ gl_FragColor = vec4(vec3(1.0, 0.66, 0.2) * f * f * 0.55, 1.0); }',
    }), LOST);
    this.cords = new InstancedMesh(new CylinderGeometry(0.03, 0.03, 1, 5), new MeshBasicMaterial({ color: 0x2a1650 }), LOST);
    for (const mesh of [this.ducks, this.lanterns, this.hoods, this.glows, this.cords]) { mesh.frustumCulled = false; mesh.count = 0; }
    this.group.add(this.tub.group, this.ducks, this.lanterns, this.hoods, this.glows, this.cords);
    this.group.visible = false;
  }

  /** The models the tub and the lost ducklings are made of, when they arrive. */
  get glass(): Tub['glass'] { return this.tub.glass; }
  get rim(): Tub['rim'] { return this.tub.rim; }
  duck(geometry: BufferGeometry): void {
    const g = geometry.clone();
    g.setAttribute('aFlash', new InstancedBufferAttribute(new Float32Array(LOST), 1));
    this.ducks.geometry.dispose();
    this.ducks.geometry = g;
  }

  load(course: Course, def: SlideDef): void {
    course.frame(def.lip, this.f);
    this.landing.set(this.f.at.x, this.f.at.y + RISE, -def.lip - BEYOND);
    this.tub.group.position.copy(this.landing).y -= DEPTH;
    this.drain.copy(this.landing).y -= DEPTH - 0.3;
    this.seats.length = 0;
    for (let i = 0; i < LOST; i++) {
      const s = 14 + (i * (def.lip - 30)) / LOST, side = i % 2 ? 1 : -1;
      course.frame(s, this.f);
      const at = this.f.at.clone().addScaledVector(this.f.right, side * (RADIUS + 2.6 + (i % 3) * 0.9));
      this.seats.push({ at, yaw: -side * 0.9, phase: (i * 0.618) % 1 });
    }
  }

  /** The lost ones go up, over and over, beside whatever part of the climb is in sight. */
  update(time: number, calm: boolean): void {
    this.seats.forEach((seat, i) => {
      const up = (seat.phase + time * (calm ? 0.04 : 0.11)) % 1, y = seat.at.y - 3 + up * 9, sway = calm ? 0 : Math.sin(time * 1.7 + i) * 0.25;
      // Small at both ends of the way, so none is seen to vanish.
      const size = Math.min(1, up * 6, (1 - up) * 6);
      this.ducks.setMatrixAt(i, this.m.makeRotationY(seat.yaw).scale(this.v.setScalar(1.15 * size)).setPosition(seat.at.x + sway, y, seat.at.z));
      this.m.makeScale(size, size, size).setPosition(seat.at.x + sway * 1.6, y + 3.1 * size, seat.at.z);
      for (const mesh of [this.lanterns, this.hoods, this.glows]) mesh.setMatrixAt(i, this.m);
      this.cords.setMatrixAt(i, this.m.makeScale(size, 1.6 * size, size).setPosition(seat.at.x + sway * 1.3, y + 1.9 * size, seat.at.z));
    });
    for (const mesh of [this.ducks, this.lanterns, this.hoods, this.glows, this.cords]) { mesh.count = this.seats.length; mesh.instanceMatrix.needsUpdate = true; }
  }

  /**
   * Where one of the flock is, `p` through the flight: from `from` it goes in under the tub, comes up the
   * drain and is thrown up, to fall at `(dx, dz)` from the middle of the water. `late` (0 to 1) strings
   * them out into a jet.
   */
  fountain(from: Vector3, p: number, late: number, dx: number, dz: number, out: Vector3): Vector3 {
    const t = Math.max(0, Math.min(1, (p - late * STRAGGLE) / (1 - STRAGGLE)));
    if (t < UNDER) {
      const u = t / UNDER;
      return out.copy(from).lerp(this.drain, u * u * (3 - 2 * u)).setY(from.y + (this.drain.y - from.y) * u - Math.sin(Math.PI * u) * 0.8);
    }
    const u = (t - UNDER) / (1 - UNDER);
    out.set(this.drain.x + dx * u, this.drain.y + (this.landing.y - this.drain.y) * u + 30 * u * (1 - u) * (1 - 0.25 * late), this.drain.z + dz * u);
    return out;
  }
}
