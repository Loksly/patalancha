/** The fireducks' bath bombs in the air: a high arc, tumbling, with a wake of bubbles and sparks. */
import { BufferGeometry, type InstancedMesh } from 'three';
import { LOB_FLIGHT } from '../../sim/constants';
import type { Game } from '../../sim/state';
import type { Forge } from '../forge';
import type { Fx } from '../fx';
import { Herd, toyMaterial } from '../materials';
import type { Offset } from './track';

/** Two fireducks, each throwing far less often than a bomb takes to land. */
const CAP = 4;

export class Lobs {
  private readonly bombs: Herd;
  private tick = 0;

  constructor(forge: Forge) {
    this.bombs = forge.later(new Herd(new BufferGeometry(), toyMaterial({ bleed: 0.8 }), CAP, false), ['kitchen', 'lob', 0]);
  }

  get mesh(): InstancedMesh { return this.bombs.mesh; }

  draw(game: Game, time: number, at: (s: number) => Offset, fx: Fx): void {
    this.bombs.begin();
    this.tick++;
    for (const lob of game.lobs) {
      const u = Math.min(1, lob.t / LOB_FLIGHT), s = lob.s0 + (lob.s - lob.s0) * u, o = at(s);
      const x = lob.x0 + (lob.x - lob.x0) * u + o.x, y = o.y + 1.2 + Math.sin(u * Math.PI) * 3.4;
      this.bombs.put(x, y - 0.45, -s, time * 9, time * 7, 0, 0.74);
      fx.lift = o.y;
      fx.bubble(x, y - o.y, -s, 0.22 + Math.random() * 0.18);
      if (this.tick % 4 === 0) fx.foam(x, y - o.y, -s, 0.2);
    }
    this.bombs.commit();
    this.bombs.mesh.visible = this.bombs.mesh.count > 0 && !!this.bombs.mesh.geometry.getAttribute('position');
  }
}
