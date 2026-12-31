/** La Alcantarilla's share: the vaults and their lake, the Moho in its mushroom hats and the geyser. */
import { BufferGeometry, Color } from 'three';
import { K_MOLD } from '../sim/pools';
import { Herd } from '../render/materials';
import '../render/shapes/clog';
import { ClogShow } from '../render/game/clogShow';
import { SEWER, Sewer } from '../render/game/sewer';
import { stoneIslet } from '../render/sewerDecor';
import type { WorldPart } from '../render/game/worlds';

export const part: WorldPart = {
  boss: (forge) => new ClogShow(forge),
  scenery: (rubber, forge) => {
    const sewer = new Sewer(rubber, forge);
    // Green would not show on this water: here the Moho is violet, like the rest, under coral hats.
    const near = forge.later(new Herd(new BufferGeometry(), sewer.grime, 320), ['spore', 'game']);
    const far = forge.later(new Herd(new BufferGeometry(), sewer.grime, 420, false), ['spore', 'far']);
    const speck = forge.later(new Herd(new BufferGeometry(), sewer.grime, 420, false), ['spore', 'speck']);
    sewer.group.add(near.mesh, far.mesh, speck.mesh);
    return {
      groups: [sewer.group],
      look: SEWER,
      grime: sewer.grime,
      kinds: { [K_MOLD]: { near, far, speck, splat: new Color(0xc24bff) } },
      bath: sewer.bath,
      soakLift: sewer.lift,
      islet: stoneIslet,
      show: (on) => { sewer.group.visible = on; },
      lips: (lips, at) => sewer.pipework.set(lips, at),
      update: (game, time, seaY, at, arriving, fx, { s, portrait, calm, endless }) =>
        sewer.update(game, s, endless ? Infinity : game.level.length - 4, seaY, at, time, arriving, portrait, calm, fx),
    };
  },
};
