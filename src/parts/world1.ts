/** The bathroom's share: Don Tapón. The bathroom itself is the first thing anyone sees, so it is not here. */
import '../render/shapes/islets';
import '../render/shapes/boss';
import { BossShow } from '../render/game/boss';
import type { WorldPart } from '../render/game/worlds';

export const part: WorldPart = { boss: (forge, water) => new BossShow(forge, water) };
