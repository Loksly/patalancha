/** The waterfalls at every lip in the middle of a level: the fall itself, two side curtains and the mist below. */
import { Color, Group, Mesh } from 'three';
import type { Fx } from '../fx';
import { waterfallMesh } from '../props';
import type { Lip } from './track';

const DROP = 9.3, POOL = 4;
const WHITE = new Color(1, 1, 1);

export class Falls {
  readonly group = new Group();
  private readonly sets: Group[];
  private lips: readonly Lip[] = [];
  private mist = 0;

  constructor() {
    const main = waterfallMesh(9.4, DROP, 6), curtain = waterfallMesh(1.5, DROP + 1.6, 7);
    this.sets = Array.from({ length: POOL }, () => {
      const g = new Group();
      for (const x of [-5.3, 5.3]) {
        const side = new Mesh(curtain.geometry, curtain.material);
        side.position.set(x, 0.55, 0.3);
        side.renderOrder = 1;
        g.add(side);
      }
      // Two sheets, one inside the other, so the water has some body seen from the side.
      for (const [x, y, reach] of [[0, 0, 1], [0, -0.25, 0.72]] as const) {
        const fall = new Mesh(main.geometry, main.material);
        fall.position.set(x, y, 0);
        fall.scale.set(1, 1, reach);
        fall.renderOrder = 1;
        g.add(fall);
      }
      g.visible = false;
      this.group.add(g);
      return g;
    });
  }

  set(lips: readonly Lip[]): void { this.lips = lips; }

  update(s: number, dt: number, fx: Fx, seaY: number): void {
    let n = 0;
    this.mist += dt;
    const puff = this.mist > 0.045;
    if (puff) this.mist = 0;
    for (const lip of this.lips) {
      if (n >= POOL || lip.s - s > 100 || s - lip.s > lip.span + 25) continue;
      const g = this.sets[n++]!;
      g.visible = true;
      g.position.set(lip.x, lip.y + 0.02, -lip.s);
      if (!puff || lip.s - s > 45) continue;
      fx.lift = 0;
      const x = lip.x + (Math.random() - 0.5) * 10, foot = Math.max(seaY, lip.y - DROP);
      // A boiling bank of foam where it hits the sea, and drops thrown off the lip.
      for (let k = 0; k < 2; k++) fx.foam(lip.x + (Math.random() - 0.5) * 11, foot + 0.7 + Math.random() * 0.7, -lip.s - 5 - Math.random() * 1.6, 0.6 + Math.random() * 0.9);
      fx.spray(x, foot + 0.6, -lip.s - 5, 3);
      fx.spray(x, lip.y + 0.15, -lip.s - 0.3, 5);
      if (Math.random() < 0.3) fx.bubble(x, foot + 1, -lip.s - 5, 0.3 + Math.random() * 0.7);
      if (Math.random() < 0.25) fx.sparkle(x, lip.y + 0.1, -lip.s, WHITE);
    }
    for (; n < POOL; n++) this.sets[n]!.visible = false;
  }
}
