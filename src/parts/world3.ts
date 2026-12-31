/** La Piscina's share: the night party round the pool, El Tubo, the marks under the sliding gates and Pelukraken. */
import '../levels/pool/build';
import '../render/shapes/islets';
import '../render/shapes/kraken';
import { pinch } from '../render/channel';
import { KrakenShow } from '../render/game/krakenShow';
import { POOL_NIGHT, Poolside } from '../render/game/poolside';
import type { WorldPart } from '../render/game/worlds';

export const part: WorldPart = {
  boss: (forge, water) => new KrakenShow(forge, water),
  scenery: (_rubber, _forge, _cascade, tone) => {
    const pool = new Poolside(tone);
    return {
      groups: [pool.group],
      look: POOL_NIGHT,
      grime: pool.grime,
      show: (on) => {
        pool.group.visible = on;
        // The floats are shared with the other worlds, which never close in.
        if (!on) for (const v of pinch.value) v.set(0, 0, 0, 1);
      },
      lips: (lips, at, calm) => pool.tubes.set(lips, at, calm),
      wall: (s, x) => pool.tubes.wrap(s, x),
      update: (game, time, seaY, at, arriving, _fx, { s, portrait, calm }) => {
        pool.rails.update(game.gates, s, at);
        pool.narrows.update(game, at, calm ? 0 : time, true);
        pool.power.value = pool.blackout.update(game, time, at(s).y, at, calm);
        pool.update(s, game.level.length - 4, seaY, (d) => at(d).x, at(s).y, time, arriving, portrait, calm);
      },
    };
  },
};
