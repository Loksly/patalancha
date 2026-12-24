/** The spoon at the lip of every catapult: it bends under the flock, then throws it over the gap. */
import { BufferGeometry, Group, Mesh, type MeshStandardMaterial } from 'three';
import { SPEED } from '../../sim/constants';
import { LEAP_LOAD } from '../../sim/spans';
import type { Forge } from '../forge';
import type { Lip } from './track';

const POOL = 2, TOWER = 6.2;
/** From the pivot, at the front of the bowl, back to its middle; and how far behind the lip that middle lies. */
const BOWL = 4.6, BACK = 1.5;
/** Laid a little across the channel: seen end on, a spoon is a pan with a stub. */
const YAW = 0.34;
/** How far the spoon swings: pressed down while loading, up in the air once it lets go. */
const BENT = 0.11, THROWN = -0.75;

export class Catapults {
  readonly group = new Group();
  private readonly sets: { arm: Mesh; tower: Mesh }[];
  private lips: readonly Lip[] = [];

  constructor(rubber: MeshStandardMaterial, forge: Forge) {
    const spoons = Array.from({ length: POOL }, () => ({ arm: new Mesh(new BufferGeometry(), rubber), tower: new Mesh(new BufferGeometry(), rubber) }));
    for (const s of spoons) {
      s.arm.castShadow = s.arm.receiveShadow = true;
      s.arm.visible = s.tower.visible = false;
      this.group.add(s.arm, s.tower);
    }
    this.sets = spoons;
    forge.order(['kitchen', 'spoon', 0], (g) => { for (const s of spoons) s.arm.geometry = g; });
    forge.order(['kitchen', 'plates', 0x2fa8a0], (g) => { for (const s of spoons) s.tower.geometry = g; });
  }

  set(lips: readonly Lip[]): void { this.lips = lips.filter((l) => l.kind === 'catapult'); }

  /** `load` is what is left of the wait at the lip the flock is standing on. */
  update(s: number, load: number, time: number, seaY: number): void {
    let n = 0;
    for (const lip of this.lips) {
      if (n >= POOL || lip.s - s > 90 || s - lip.s > lip.span + 25) continue;
      const set = this.sets[n++]!;
      let pitch = 0;
      const flown = (s - lip.s) / SPEED;
      // The flock waits with its front a step past the lip it has just reached.
      if (load > 0 && Math.abs(s - lip.s) < 1) {
        const bent = 1 - load / LEAP_LOAD.catapult;
        pitch = BENT * Math.sin((bent * Math.PI) / 2) + Math.sin(time * 55) * 0.015 * bent;
      } else if (flown > 0.02) pitch = THROWN * (1 - Math.exp(-flown * 11) * Math.cos(flown * 17));
      // Bending turns about the middle of the bowl, or its floor would sink under the flock.
      set.arm.position.set(lip.x - Math.sin(YAW) * BOWL, lip.y + 0.02 + Math.max(0, pitch) * BOWL, -(lip.s - BACK) - Math.cos(YAW) * BOWL);
      set.arm.rotation.set(pitch, YAW, 0, 'YXZ');
      // The pivot rests on a stack of plates that stands on the table.
      set.tower.position.set(lip.x, seaY, -lip.s - 0.8);
      set.tower.scale.set(0.75, Math.max(0.1, (lip.y - 0.6 - seaY) / TOWER), 0.75);
      set.arm.visible = !!set.arm.geometry.getAttribute('position');
      set.tower.visible = !!set.tower.geometry.getAttribute('position');
    }
    for (; n < POOL; n++) this.sets[n]!.arm.visible = this.sets[n]!.tower.visible = false;
  }
}
