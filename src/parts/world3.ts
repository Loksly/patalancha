/** La Piscina's share: the night party round the pool, El Tubo and the marks under the sliding gates. */
import { POOL_NIGHT, Poolside } from '../render/game/poolside';
import type { WorldPart } from '../render/game/worlds';

export const part: WorldPart = {
  scenery: () => {
    const pool = new Poolside();
    return {
      groups: [pool.group],
      look: POOL_NIGHT,
      grime: pool.grime,
      show: (on) => { pool.group.visible = on; },
      lips: (lips, at, calm) => pool.tubes.set(lips, at, calm),
      wall: (s, x) => pool.tubes.wrap(s, x),
      update: (game, time, seaY, centre, arriving, { s, at, portrait, calm }) => {
        pool.rails.update(game.gates, s, at);
        pool.update(s, game.level.length - 4, seaY, centre, at(s).y, time, arriving, portrait, calm);
      },
    };
  },
};
