/** La Cocina's share: the table and what stands on it, the spoons and the lemon of the final dish. */
import '../render/shapes/kitchen';
import { Catapults } from '../render/game/catapults';
import { Kitchen } from '../render/game/kitchen';
import type { WorldPart } from '../render/game/worlds';

export const part: WorldPart = {
  scenery: (rubber, forge, cascade) => {
    const table = new Kitchen(rubber, forge), spoons = new Catapults(rubber, forge);
    cascade.dress(forge);
    return {
      groups: [table.group, spoons.group],
      show: (on) => { table.group.visible = spoons.group.visible = on; },
      lips: (lips) => spoons.set(lips),
      update: (game, time, seaY, centre, arriving) => {
        table.update(game.flock.s, game.level.length - 4, seaY, centre, arriving);
        spoons.update(game.flock.s, game.load, time, seaY);
      },
    };
  },
};
