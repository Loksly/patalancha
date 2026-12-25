import { expect, it } from 'vitest';
import { levelById } from '../src/levels';
import { createBot, createGame, finalScore, hashState, step, type BotKind } from '../src/sim';

// Recorded before the pool was opened: nothing added for it may move the levels of the first two worlds by a tick.
it('levels 1 to 9 play out exactly as they did', () => {
  const lines: string[] = [];
  for (let id = 1; id <= 9; id++)
    for (const kind of ['expert', 'clumsy'] as BotKind[]) {
      const g = createGame(levelById(id)!), bot = createBot(kind, 7);
      while (g.phase === 'play' && g.ticks < 60 * 240) step(g, bot(g));
      lines.push(`${id} ${kind}: ${g.phase} ducks ${g.flock.n} score ${finalScore(g)} end ${g.ticks} rng ${g.rng.state} ${hashState(g)}`);
    }
  expect(lines).toMatchInlineSnapshot(`
    [
      "1 expert: won ducks 135 score 53045 end 3000 rng 4163426089 5f10d6e2",
      "1 clumsy: won ducks 31 score 49745 end 3000 rng 11493787 1cffd0af",
      "2 expert: won ducks 157 score 52915 end 3060 rng 2607023178 bf17bcd6",
      "2 clumsy: won ducks 106 score 51660 end 3060 rng 2806423069 477affef",
      "3 expert: won ducks 280 score 67220 end 3060 rng 1214554749 424ffddc",
      "3 clumsy: won ducks 105 score 62795 end 3060 rng 3636743935 f2a8627f",
      "4 expert: won ducks 235 score 68334 end 3274 rng 1742151642 596d28bb",
      "4 clumsy: won ducks 51 score 73884 end 3447 rng 4141611928 69baa042",
      "5 expert: won ducks 323 score 60045 end 3336 rng 1354258968 d8d0c4ac",
      "5 clumsy: lost ducks 0 score 45780 end 1970 rng 1555488271 23ee7238",
      "6 expert: won ducks 227 score 88212 end 3578 rng 3558564877 982d8308",
      "6 clumsy: won ducks 29 score 112714 end 4776 rng 1041214588 171b1f03",
      "7 expert: won ducks 314 score 95629 end 3446 rng 2940967112 8595c710",
      "7 clumsy: won ducks 100 score 105404 end 3501 rng 740906717 6a5ae509",
      "8 expert: won ducks 300 score 73400 end 3450 rng 2097909759 e5dcea63",
      "8 clumsy: lost ducks 0 score 43848 end 2222 rng 2389139956 257c337c",
      "9 expert: won ducks 331 score 60365 end 3484 rng 1308801212 b7d25626",
      "9 clumsy: lost ducks 0 score 19725 end 2230 rng 847889645 f2bf2889",
    ]
  `);
}, 60_000);
