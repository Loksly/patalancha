/** La Cocina's share: the table and what stands on it, the spoons, the lemon of the final dish, the fireducks' bombs and Chef Grasa. */
import '../render/shapes/islets';
import '../render/shapes/boss';
import '../render/shapes/kitchen';
import { Catapults } from '../render/game/catapults';
import { GreaseShow } from '../render/game/grease';
import { Kitchen } from '../render/game/kitchen';
import { Lobs } from '../render/game/lobs';
import { Group } from 'three';
import type { WorldPart } from '../render/game/worlds';

export const part: WorldPart = {
  boss: (forge, water) => new GreaseShow(forge, water),
  scenery: (rubber, forge, cascade) => {
    const table = new Kitchen(rubber, forge), spoons = new Catapults(rubber, forge), lobs = new Lobs(forge), air = new Group();
    air.add(lobs.mesh);
    cascade.dress(forge);
    return {
      groups: [table.group, spoons.group, air],
      show: (on) => { table.group.visible = spoons.group.visible = air.visible = on; },
      lips: (lips) => spoons.set(lips),
      update: (game, time, seaY, at, arriving, fx, { endless }) => {
        table.update(game.flock.s, endless ? Infinity : game.level.length - 4, seaY, (s) => at(s).x, arriving);
        spoons.update(game.flock.s, game.load, time, seaY);
        lobs.draw(game, time, at, fx);
      },
    };
  },
};
