import { expect, it } from 'vitest';
import { levelById } from '../src/levels';
import { createBot, createGame, finalScore, hashState, step, type BotKind, type Difficulty } from '../src/sim';

// Recorded before there was a second boss: nothing added for another one may move this fight by a tick.
it('Don Tapón fights exactly as he did', () => {
  const lines: string[] = [];
  for (const difficulty of ['splash', 'normal', 'storm'] as Difficulty[])
    for (const kind of ['expert', 'clumsy', 'idle'] as BotKind[])
      for (const seed of [66, 1, 2024]) {
        const g = createGame({ ...levelById(6)!, seed }, { difficulty }), bot = createBot(kind, seed);
        let beaten = 0;
        while (g.phase === 'play' && g.ticks < 60 * 240) {
          step(g, bot(g));
          if (!beaten && g.boss!.mood === 'beaten') beaten = g.ticks;
        }
        lines.push(`${difficulty} ${kind} ${seed}: ${g.phase} ducks ${g.flock.n} score ${finalScore(g)} boss ${beaten} end ${g.ticks} rng ${g.rng.state} ${hashState(g)}`);
      }
  expect(lines).toMatchInlineSnapshot(`
    [
      "splash expert 66: won ducks 233 score 51893 boss 2856 end 3011 rng 603031921 e47a7609",
      "splash expert 1: won ducks 233 score 52120 boss 2862 end 3017 rng 3130374536 0884d0bb",
      "splash expert 2024: won ducks 231 score 52337 boss 2862 end 3017 rng 1930646416 c12b7e78",
      "splash clumsy 66: won ducks 118 score 53997 boss 3047 end 3202 rng 4161010053 3d4788f7",
      "splash clumsy 1: won ducks 39 score 60900 boss 4642 end 4797 rng 1132130123 3a0608e9",
      "splash clumsy 2024: won ducks 36 score 55770 boss 3660 end 3815 rng 2765212774 2431c6a1",
      "splash idle 66: won ducks 1 score 101040 boss 11837 end 11992 rng 2433355001 31b08f35",
      "splash idle 1: won ducks 1 score 94226 boss 10366 end 10521 rng 3009740415 0786a27c",
      "splash idle 2024: won ducks 1 score 97702 boss 10752 end 10907 rng 2716096150 49eafce2",
      "normal expert 66: won ducks 227 score 88212 boss 3423 end 3578 rng 3558564877 982d8308",
      "normal expert 1: won ducks 227 score 88266 boss 3435 end 3590 rng 3558564812 da080837",
      "normal expert 2024: won ducks 226 score 88154 boss 3435 end 3590 rng 1790942219 49d7978f",
      "normal clumsy 66: won ducks 45 score 108713 boss 4035 end 4190 rng 390895521 cac2ae9c",
      "normal clumsy 1: lost ducks 0 score 75947 boss 0 end 3932 rng 1948213084 70af6ec0",
      "normal clumsy 2024: lost ducks 0 score 90534 boss 0 end 4407 rng 3711594220 bb6802fa",
      "normal idle 66: lost ducks 0 score 17160 boss 0 end 1317 rng 1630336576 6b9b70d0",
      "normal idle 1: lost ducks 0 score 15980 boss 0 end 938 rng 2894007851 2f7bd848",
      "normal idle 2024: lost ducks 0 score 17680 boss 0 end 1326 rng 998502864 6fb590a9",
      "storm expert 66: won ducks 292 score 210840 boss 3959 end 4114 rng 427862315 c81acdce",
      "storm expert 1: won ducks 300 score 211559 boss 3940 end 4095 rng 2195486866 ab863d03",
      "storm expert 2024: won ducks 292 score 215084 boss 3980 end 4135 rng 3459160229 b7b2f984",
      "storm clumsy 66: lost ducks 0 score 213929 boss 0 end 5834 rng 1690618949 2a48cb46",
      "storm clumsy 1: lost ducks 0 score 207220 boss 0 end 6035 rng 373913444 9c0a23bc",
      "storm clumsy 2024: won ducks 17 score 248439 boss 6713 end 6868 rng 2080929683 a36c738e",
      "storm idle 66: lost ducks 0 score 26220 boss 0 end 920 rng 140290942 924388cf",
      "storm idle 1: lost ducks 0 score 27495 boss 0 end 928 rng 3803422503 d37b057b",
      "storm idle 2024: lost ducks 0 score 28545 boss 0 end 934 rng 2539753186 e0455fd6",
    ]
  `);
}, 60_000);
