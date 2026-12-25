/** La Alcantarilla. It stays out of the list of levels until the world opens. */
import type { Level } from '../sim/types';
import { L, R, add, bomb, brute, gate, horde, jacuzzi, pearls } from './helpers';

export const LEVEL_19: Level = {
  id: 19, world: 4, start: 40, length: 400, seed: 1919, stars: [100, 250],
  items: [
    gate(26, L, add(30), { pair: 1901 }), gate(26, R, add(-10), { pair: 1901 }),
    horde(50, 0, 6, 60),
    horde(74, 0, 5, 12, 'mold'),
    bomb(92, -1, 8), horde(96, -1, 4, 30, 'mold'),
    jacuzzi(112, 1),
    horde(134, -1.6, 4.5, 90),
    gate(150, L, add(25), { pair: 1902 }), gate(150, R, add(40), { pair: 1902 }),
    horde(174, 0, 8, 160, 'gunk', { mix: { mold: 0.12 } }),
    pearls(186, 0, 8, 'wave'),
    brute(206, 0, 160),
    horde(232, 0, 8, 120, 'mold'),
  ],
};
