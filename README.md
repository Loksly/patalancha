# Patalancha 🦆🌊

**A rubber-duck avalanche against the Grime.** The crowd-runner game the ads promise, playable for real: free, open source, no ads, no purchases, no tracking.

### ▶ [Play it now](https://loksly.github.io/patalancha/)

![A patosaurio and its ducklings going over the Great Waterfall](docs/img/patosaurio.jpg)

![The +1 row against the horde, two bath bombs going off, and the flock pouring into the bathtub](docs/img/game.jpg)

**The whole story is playable:** four worlds, twenty-four levels, four bosses and an ending. After it the road goes on with generated courses at the level of your rank, plus an endless river, a wave of the day, profiles, tactics, skins, sound and offline play.

Grow your flock through soap-film gates until a hundred ducklings melt into a crowned **patosaurio**, a boss of your own, pick up bath toys that work as weapons (a hose, water balloons, bouncing soap, bubbles), switch formation on the fly, set off bath bombs that dye the water, and save your **Avalanche!** for the right moment. Every run moves your duck along a winding journey, from egg to rubber, bronze, gold and beyond, with sixteen badges to earn on the way. Halfway down, the channel ends in a waterfall, or splits around an islet: the blue sign is the calm way, the orange one is harder and pays better. A jacuzzi on one side lets the ducks rest and multiply, as long as you can do without their shooting.

Play a level again and your best run swims beside you as a **ghost**. Or **challenge** somebody: the whole run travels inside a link, with no server behind it, and whoever opens it plays the same course under the same conditions.

**Controls:** drag anywhere (or use the arrow keys) to move, `1` `2` `3` to change formation, `Space` for the avalanche.

![148 ducks going over the Great Waterfall, with the path not taken on the right](docs/img/waterfall.jpg)

![Don Tapón (Big Plug in English), the first boss, about to bring his chain down on the striped half of the channel](docs/img/boss.jpg)

![The water slide: rings to chain, a split with a golden mouth, a tube of lights, and the jump into the pool](docs/img/slide.jpg)

Beat the first boss and the plug is out: the whole flock goes down the **water slide**, twenty seconds of rings to chain with nothing to lose, and a big splash at the end.

![A wooden spoon flings 120 ducks over the edge of the kitchen table](docs/img/kitchen.jpg)

The drain comes out in **La Cocina**: a tablecloth as big as a field, a wooden spoon that works as a catapult, burnt crusts that shrug off droplets, gates that grow while you shoot at them, scouring pads to slip between, a pot to simmer in, a duckling in a fireman's helmet who throws bath bombs, and fluffs that outrun everything.

![Chef Grasa behind the lid of his pot, tugging at his stuck fork, and split into two halves that take turns](docs/img/chef.jpg)

At the end waits **Chef Grasa**, a giant drop of frying oil in a chef's hat. The lid of a pot covers half of him and his fork comes down on the other half, which is the only one you can hurt.

![The Tube: a see-through slide with neon rings, ducks climbing its wall, across a hotel pool at night](docs/img/pool.jpg)

The next slide lands in **La Piscina**, at night, in the middle of a hotel pool party. Gates that slide from side to side, eddies that sling the flock across, a lifeguard with a whistle, a channel that closes in, a see-through tube to climb the walls of, and a level where the lights go out and only gates and bombs light the way.

![Pelukraken waving with a flowery cap, shocked at a braid coming undone, marking both sides of the channel, and turned into a clean pompom](docs/img/kraken.jpg)

Its host is **Pelukraken** (Hairkraken in English), all the hair the pool ever lost, very proud of its hairdo. It slams its braids down: get out of the way, then swim right back and undo them.

![The sewer: a three-way fork with its signs, giant mushrooms, pipes with eyes inside, and 123 ducks blowing bubbles](docs/img/sewer.jpg)

And down where everything that slips through a drain ends up is **La Alcantarilla** (the sewer): purple brick, giant mushrooms and more eyes than you would like. Pipes that swallow the flock and spit it out further down, forks in three with a question mark among the signs, mould that splits when it pops, walls of soap to find the gap in, and a level where nearly every gate starts in the red.

![El Gran Atasco throwing his sock, taking an avalanche with his mouth open, charging down the channel, and seeing stars](docs/img/clog.jpg)

**El Gran Atasco** (The Great Clog) is made of everything people ever lost, and he is very fond of all of it. Shoot what he throws and he gets it back in the face. What happens once he is unplugged is for you to see.

![Two locks on the endless river: ducks jumping to safety on both docks, and the choice of an upgrade before the far gate opens](docs/img/lock.jpg)

**The endless river** is the one for records: how many ducks can you bring to safety before the Grime stops you? The river goes from lock to lock. Every duck that reaches one is safe for good, you pick an upgrade that lasts the whole trip, and a fresh handful of volunteers sets off against a tougher Grime. Leave at any lock and carry on another day.

**The wave of the day** is one course for everybody each day, with two tactics already chosen. A duck sticker on the calendar for every day you beat, and nothing lost on the days you do not play.

- Runs in the browser and installs as an app on phones, tablets and computers. After the first visit it works offline.
- Everything stays on your device: up to six profiles, progress, records and settings. You can export them to a file.
- Every model, effect, sound and note of music is generated by code. The only assets are two fonts and the app icons, which are pictures of the game's own duck.

## Run it

```sh
npm install
npm run dev
```

`npm test` checks the rules and lets bots play every level to prove it can be won. `npm run courses` looks for new generated courses and keeps the ones the bots find fair. `npm run field` serves a build to the phones on your network and shows how fast it runs there; that measuring code is not in the public build.

Open the address it prints. The visual target lives at `/lookdev.html?shot=battle` (also `skins`, `family` and `bosses`).

The full design is in [docs/DESIGN.md](docs/DESIGN.md) (Spanish).

## En español

Una avalancha de patitos de goma, con su propio jefe, el patosaurio, contra la Mugre: el juego que prometen los anuncios, pero de verdad. Libre, sin anuncios, sin compras y sin rastreo. **[Juega aquí](https://loksly.github.io/patalancha/)**: la historia entera, con cuatro mundos, veinticuatro niveles, cascadas, caminos a elegir, cuatro jefes, toboganes de agua y un final. Después, recorridos generados que no se acaban, y además el río sin fin, la ola del día, fantasmas, retos por enlace, perfiles, tácticas, aspectos, sonido y juego sin conexión. El [diseño completo](docs/DESIGN.md) está en español.

## License

[MIT](LICENSE). Fonts: Lilita One and Baloo 2, under the SIL Open Font License.
