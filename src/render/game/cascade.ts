/** The reward: the flock pours off the end of the channel into a glass bathtub, and the water rises to the stars. */
import type { Forge } from '../forge';
import { Color, Group, Mesh, Vector3, type MeshStandardMaterial, type PerspectiveCamera } from 'three';
import type { Game } from '../../sim/state';
import type { Fx } from '../fx';
import type { Herd } from '../materials';
import { waterfallMesh } from '../props';
import { bathtub, TUB, type Tub } from '../tub';
import type { Labels } from './labels';

export const CASCADE_SECONDS = 5;
/** Water height (share of the tub) at one, two and three stars. Arriving at all is already a good bath. */
const MARKS = [0.45, 0.72, 0.95] as const;
export function tubFill(ducks: number, [two, three]: readonly [number, number]): number {
  if (ducks <= 0) return 0;
  if (ducks < two) return MARKS[0] + (MARKS[1] - MARKS[0]) * (ducks / two);
  if (ducks < three) return MARKS[1] + (MARKS[2] - MARKS[1]) * ((ducks - two) / Math.max(1, three - two));
  return MARKS[2] + (1 - MARKS[2]) * Math.min(1, (ducks - three) / three);
}
export const FLOOR = -9.3;
const FALL = 0.95, POUR = 2.2, MAX_DUCKS = 220;

interface Jumper { big: boolean; x0: number; z0: number; x1: number; z1: number; delay: number; phase: number; landed: boolean }

export class Cascade {
  readonly group = new Group();
  private readonly water: Mesh;
  private readonly bath: Tub;
  private readonly tub = new Group();
  private readonly fall: Mesh;
  private jumpers: Jumper[] = [];
  private endZ = 0;
  /** Where the last stretch of channel lies. */
  private readonly origin = new Vector3();
  private fill = 0;
  private fizz = 0;
  private level = 0;
  time = -1;
  /** Ducks that have splashed into the tub, for whoever wants to hear them. */
  splashes = 0;
  private readonly from = new Vector3();
  private readonly fromLook = new Vector3();

  constructor(rubber: MeshStandardMaterial, forge: Forge) {
    // The tub is only seen at the end of a level.
    const tub = bathtub(rubber);
    this.bath = tub;
    this.water = tub.water;
    this.tub.add(tub.group);
    forge.order(['tubGlass'], tub.glass);
    forge.order(['tubRim'], tub.rim);
    forge.order(['dishRim'], tub.dishRim);
    this.fall = waterfallMesh(9.4, -FLOOR - 1.5, 4.5);
    this.group.add(this.tub, this.fall);
    this.group.visible = false;
  }

  /** La Cocina serves a dish with a slice of lemon, whose model travels with that world. */
  dress(forge: Forge): void {
    forge.order(['kitchen', 'slice', 0xffffff], this.bath.lemon);
  }

  /** The tub stands ready before the end, so it comes into view on the way there. */
  load(game: Game): void {
    this.endZ = -(game.level.length + 2.5);
    this.tub.position.set(0, FLOOR, this.endZ - 5.5);
    this.fall.position.set(0, 0.02, this.endZ);
    this.time = -1;
    this.water.scale.y = 0.3;
    this.bath.serve(game.level.world === 2);
    this.group.visible = false;
  }

  /** Follows the last stretch wherever the forks have left it. */
  place(x: number, y: number): void {
    this.origin.set(x, y, 0);
    this.group.position.copy(this.origin);
  }

  get active(): boolean { return this.time >= 0; }
  get done(): boolean { return this.time >= CASCADE_SECONDS; }

  start(game: Game, camera: PerspectiveCamera, look: Vector3): void {
    this.time = 0;
    this.splashes = 0;
    this.from.copy(camera.position);
    this.fromLook.copy(look);
    const b = game.bodies;
    // The patosaurios jump as themselves, at the head of the queue; only the rest as ducklings.
    const bigs: number[] = [], small: number[] = [];
    for (let i = 0; i < b.count; i++) (b.tier[i] ? bigs : small).push(i);
    const big = Math.min(bigs.length, 8);
    const n = big + Math.min(MAX_DUCKS, game.flock.n - bigs.reduce((sum, i) => sum + b.hp[i]!, 0));
    this.fill = tubFill(game.flock.n, game.level.stars);
    this.level = 0;
    this.jumpers = Array.from({ length: n }, (_, i) => {
      const k = i < big ? bigs[i]! : small[i % Math.max(1, small.length)] ?? 0;
      const spread = () => (Math.random() - 0.5);
      return {
        big: i < big,
        x0: (b.x[k] ?? 0) + spread() * 0.7, z0: -(b.s[k] ?? game.flock.s) + spread() * 0.7,
        x1: spread() * (TUB.width - 1.4), z1: this.tub.position.z + spread() * (TUB.depth - 1.4),
        delay: (i / n) * POUR + Math.random() * 0.12, phase: Math.random() * 6.28, landed: false,
      };
    });
  }

  skip(): void {
    if (this.active) { this.time = CASCADE_SECONDS; this.level = this.fill; }
  }

  private surface(): number { return FLOOR + 0.35 + (TUB.height - 0.9) * this.level; }

  update(game: Game, dt: number, time: number, fx: Fx, ducks: Herd, mates: Herd, kings: Herd, guide: Herd): void {
    this.group.visible = game.level.length - game.flock.s < 90;
    this.bath.float(this.water.scale.y, time);
    if (!this.active) return;
    this.time += dt;
    let landed = 0;
    const first = this.jumpers.findIndex((j) => !j.big);
    for (const j of this.jumpers) if (j.landed) landed++;
    const goal = this.jumpers.length ? this.fill * (landed / this.jumpers.length) : 0;
    this.level += (goal - this.level) * Math.min(1, dt * 5);
    this.water.scale.y = Math.max(0.3, this.surface() - FLOOR);
    const o = this.origin;
    fx.lift = o.y;
    const surface = this.surface(), skipped = this.time >= CASCADE_SECONDS;
    if (skipped) this.level = this.fill;
    // Three stars switch the jets on: the flock stays in for a soak.
    const jets = game.stars === 3 && this.level > this.fill * 0.7;
    if (jets && (this.fizz -= dt) <= 0) {
      this.fizz = 0.05;
      const z = this.tub.position.z;
      for (const side of [-1, 1]) for (const end of [-1, 1]) {
        const x = o.x + side * (TUB.width / 2 - 1) + (Math.random() - 0.5) * 0.9, back = z + end * (TUB.depth / 2 - 1) + (Math.random() - 0.5) * 0.9;
        fx.bubble(x, surface + 0.15, back, 0.25 + Math.random() * 0.45);
      }
      fx.bubble(o.x + (Math.random() - 0.5) * (TUB.width - 2), surface + 0.1, z + (Math.random() - 0.5) * (TUB.depth - 2), 0.2 + Math.random() * 0.3);
    }
    this.jumpers.forEach((j, i) => {
      const swim = 0.45, t = this.time - j.delay;
      let x = j.x0, y = 0, z = j.z0, pitch = 0, yaw = 0;
      if (skipped || t > swim + FALL) {
        if (!j.landed) {
          j.landed = true;
          if (!skipped) this.splashes++;
          if (!skipped && i % 3 === 0) { fx.bubble(j.x1 + o.x, surface + 0.3, j.z1, 0.45); fx.sparkle(j.x1 + o.x, surface + 0.3, j.z1, WHITE); }
        }
        x = j.x1; z = j.z1;
        y = surface + Math.sin(time * (jets ? 9 : 4) + j.phase) * (jets ? 0.24 : 0.12) - 0.12;
        yaw = Math.sin(time * 1.7 + j.phase) * 0.45;
      } else if (t > swim) {
        const u = (t - swim) / FALL;
        x = j.x0 + (j.x1 - j.x0) * u;
        z = this.endZ + (j.z1 - this.endZ) * u;
        y = surface * u * u + Math.sin(u * Math.PI) * 3.2;
        pitch = u * 6.28; yaw = Math.sin(j.phase) * u * 3;
      } else if (t > 0) {
        const u = t / swim;
        z = j.z0 + (this.endZ - j.z0) * u * u;
        y = Math.abs(Math.sin(t * 12)) * 0.2;
      }
      if (j.big) kings.put(x + o.x, y + o.y, z, yaw, pitch * 0.2, 0, 1.7);
      else if (i === first) guide.put(x + o.x, y + o.y + 0.1, z, yaw, pitch, 0, 1.3);
      else (i % 5 === 4 ? mates : ducks).put(x + o.x, y + o.y, z, yaw, pitch, 0, 0.62);
    });
  }

  /** Flies the camera from where it was to a seat in front of the tub. */
  aim(camera: PerspectiveCamera): void {
    const u = Math.min(1, this.time / 1.5), e = u * u * (3 - 2 * u), portrait = camera.aspect < 0.9;
    const z = this.tub.position.z;
    // On a wide screen the result panel sits to the right: aim past the tub so it stays in view.
    const side = portrait ? 0 : -4.5;
    const to = new Vector3(side, portrait ? 12 : 6, z - (portrait ? 29 : 20)).add(this.origin), look = new Vector3(side, FLOOR + (portrait ? 5 : 4.4), z).add(this.origin);
    camera.position.copy(this.from).lerp(to, e);
    // Swing wide on the way so the camera does not cut through the channel.
    camera.position.x += Math.sin(e * Math.PI) * 17;
    camera.position.y += Math.sin(e * Math.PI) * 7;
    camera.lookAt(this.fromLook.clone().lerp(look, e));
    camera.updateMatrixWorld();
  }

  labels(game: Game, labels: Labels, camera: PerspectiveCamera): void {
    if (!this.active) return;
    const o = this.origin, height = (share: number) => o.y + FLOOR + 0.35 + (TUB.height - 0.9) * share;
    MARKS.forEach((share, i) => {
      labels.tag(`mark${i}`, '★'.repeat(i + 1), this.level >= share - 0.01 ? 'mark reached' : 'mark', o.x + TUB.width / 2 + 0.3, height(share), this.tub.position.z - TUB.depth / 2 - 0.3, camera);
    });
    const shown = this.fill ? Math.round(game.flock.n * Math.min(1, this.level / this.fill)) : 0;
    labels.tag('tubCount', String(shown), 'count tub', o.x, o.y + FLOOR + TUB.height + 1.6, this.tub.position.z, camera);
  }
}
const WHITE = new Color(1, 1, 1);
