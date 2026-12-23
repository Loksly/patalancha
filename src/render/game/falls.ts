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
      const fall = new Mesh(main.geometry, main.material);
      fall.renderOrder = 1;
      g.add(fall);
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
      fx.spray(x, foot + 0.4, -lip.s - 4.2, 2);
      if (Math.random() < 0.3) fx.bubble(x, foot + 0.6, -lip.s - 4, 0.3 + Math.random() * 0.7);
      if (Math.random() < 0.25) fx.sparkle(x, lip.y + 0.1, -lip.s, WHITE);
    }
    for (; n < POOL; n++) this.sets[n]!.visible = false;
  }
}
