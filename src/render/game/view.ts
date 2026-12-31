/** Draws the sim. Reads its state and events; never decides anything. */
import { Ahead } from '../ahead';
import { Color, Matrix4, Vector3, BufferGeometry, type Group, type Object3D, type PerspectiveCamera, type ShaderMaterial } from 'three';
import { bruteScale } from '../../sim/combat';
import { AVALANCHE_REACH, AVALANCHE_SPEED, WHISTLE_REACH } from '../../sim/constants';
import { Cause, Ev, type GameEvent } from '../../sim/events';
import { present } from '../../sim/boss/state';
import { BRAID_AHEAD } from '../../sim/boss/hair';
import { K_BRUTE, K_FLUFF, KINDS } from '../../sim/pools';
import type { LeapKind } from '../../sim/types';
import { LEAP_LOAD } from '../../sim/spans';
import type { BossStage, WorldPart, WorldScenery } from './worlds';
import type { World } from '../../parts';
import type { Game } from '../../sim/state';
import { t } from '../../i18n';
import { dropGeometry, Fx } from '../fx';
import { clock, Herd, sight, toneOf, toyMaterial } from '../materials';
import { duckGeometry, type SkinId } from '../models';
import type { IsletKind } from '../islets';
import { aheadFor, crowded, pixelsPerUnit, steady } from '../lod';
import { crush, pickOf, thinned, thinning } from '../thin';
import type { Recipe } from '../recipes';
import { Crown } from '../splash';
import { BATHROOM, KITCHEN, Stage, type Dressed, type LeapShot, type Quality } from '../stage';
import { WAVE_HEIGHT, waveMesh } from '../wave';
import { Cascade } from './cascade';
import { Telegraph } from './telegraph';
import { Whistle } from './whistle';
import { Debris } from './debris';
import { Falls } from './falls';
import { hatch, HATCH_SECONDS, PLOP_AT, spiral, SPIRAL_DUCKS } from './hatch';
import { Forks } from './forks';
import { GhostFlock } from './ghostFlock';
import { ghosts, type Ghost } from './ghosts';
import { Lens } from './lens';
import { smooth, Track, type Offset } from './track';
import { edgeAt } from '../../sim/narrow';
import { Forge } from '../forge';
import { Labels } from './labels';
import { Scenery } from './scenery';
import type { Finale } from '../slide/finale';
import type { SlideShow } from '../slide/show';
import type { Slide } from '../../sim/slide';
import type { TrailId } from '../../store/catalog';
import { dropColor, wakeColor } from '../trails';
import { bombPalette, Things, type Shown } from './things';
import { Weapons } from './weapons';
import { WEAPONS } from '../../sim/weapons/state';

const GRIME_COLOR = [new Color(0xc24bff), new Color(0xe9e4fa), new Color(0xc9803f), new Color(0x57d98a), new Color(0xc24bff)];
/** The splats of a tougher Grime, by its tone. */
const TONE_SPLAT = [null, new Color(0xffa8d4), new Color(0x5a4210)] as const;
const DUCK_YELLOW = new Color(0xffd60a), GOLD = new Color(0xffd23c), WHITE = new Color(1, 1, 1), PINK = new Color(0xff9ee0), BLUE = new Color(0x4fd0ff), VIOLET = new Color(0xc98aff);
/** How long a fireduck's throwing gesture lasts. */
const THROW_SECONDS = 0.45;
const GRIME_SCALE = [0.8, 0.74, 1.02, 0.95];
const DUCK_SCALE = [0.6, 2.9], GUIDE_SCALE = 1.45;
/** Leaps ridden inside something: watched from behind, with nobody thrown off a lip. */
const enclosed = (kind: LeapKind): boolean => kind === 'tube' || kind === 'pipes';
/** Las Tuberías, in shares of the way: spinning in, gone down the last stretch, and popping out in three lots. */
const SPUN = 0.2, GONE = 0.81, FIRST_POP = 0.84, POP_GAP = 0.05, POP = 0.035;
/** Beyond this distance ahead of the flock, the Grime leaves no wake. */
const WAKE = 25;
/** Height of a Grime, and below how many pixels of it on screen it takes the lower model, and the speck. */
const GRIME_TALL = 0.9, FAR_PX = 30, FAR_PX_FEW = 25, SPECK_PX = 20;
/** Third of a crowd that is only scenery, and how much bigger each of them is drawn. */
const GHOST_KEEP = 1 / 3, GHOST_BIG = 1.35;
/** How far the flock swims past a fork while the path not taken thins out. */
const GHOST_FADE = 8;
/** Up to this many of a herd are looked at one by one; so is any herd shown huge, in pixels per unit. */
const FEW_DUCKS = 24, FEW_GRIME = 12, HUGE = 110;
/** Share of normal speed, and for how long, as the flock tips over a lip. */
const SLOW = 0.45, SLOW_SECONDS = 0.7;
/** How much of the distance a wide screen gives back facing a boss, or he is small with water to spare. */
const WIDE_CLOSER = 0.25;
/** And how far the camera steps back along the lane with it, so the flock does not sink off the bottom. */
const WIDE_BACK = 1.5;
/** How far round the camera swings during a leap, in radians from dead behind. */
const SWING = 1.25;

/** What someone else may add to the channel: it can have the herds, and take the flock off the water. */
export interface AsideScene {
  game: Game; s: number; time: number; dt: number; fx: Fx; ducks: Herd; mates: Herd; guide: Herd;
  labels: Labels; camera: PerspectiveCamera; at: (s: number) => Offset; calm: boolean;
}
export interface Aside {
  readonly group: Group;
  readonly hidesFlock: boolean;
  /** How far past the finish the channel goes on, for it to stand on. */
  readonly past: number;
  /** How far to move the picture up and to the left, as shares of the screen, to clear a panel. */
  readonly shift: { x: number; y: number };
  draw(scene: AsideScene): void;
  labels(scene: AsideScene): void;
}

/** Lime, turquoise and pearl: how El Gran Atasco goes out. Nothing here may pass for blood. */
const CLOG_OUT: readonly [number, number][] = [[0xa6f23a, 0xeaffc8], [0x22d8d0, 0xd6fffb], [0xfff2fb, 0xcfe8ff]];

/** What a world put on the stage. */
interface Staged { boss?: BossStage; scenery?: WorldScenery }
const isletOf = (world: World, scenery?: WorldScenery): IsletKind => scenery?.islet ?? (world === 2 ? 'board' : 'sand');

export class GameView {
  readonly stage: Stage;
  /** While there is one, a finished stretch is not celebrated with the bathtub: it has an end of its own. */
  private aside?: Aside;
  private readonly fx: Fx;
  private readonly labels: Labels;
  private readonly rubber = toyMaterial();
  private readonly tone = { value: 0 };
  private readonly grimy = toyMaterial({ tone: this.tone });
  private readonly ducks: Herd;
  private readonly mates: Herd;
  /** The patosaurios. */
  private readonly kings: Herd;
  /** The white one in the very middle of the flock: the point that chooses gate and way. */
  private readonly guide: Herd;
  /** How high above the water it is. */
  private perch = 0;
  /** Those whose birth has already splashed, and whether the flock has been told what they are. */
  private readonly plopped = new Set<number>();
  private told = false;
  /** While the patosaurio is being announced, lesser labels give way to it. */
  private hush = 0;
  private readonly orbit = { x: 0, y: 0, z: 0, yaw: 0 };
  /** Ducks with their eyes shut, in a jacuzzi: plain and in the skin worn. */
  private readonly sleepers: [Herd, Herd];
  private readonly roles: Herd[];
  private readonly near: Herd[];
  private readonly far: Herd[];
  /** The Grime of the level in the water: a world may bring its own models for a kind. */
  private nearGrime: Herd[] = [];
  private farGrime: Herd[] = [];
  private readonly specks: Herd[];
  private speckGrime: Herd[] = [];
  /** Past these distances ahead, the lower model and the speck. */
  private farFrom = 25;
  private speckFrom = 45;
  /** 0 with a few of them far off, which are all drawn, to 1 with a crowd. */
  private crush = 0;
  /** How many of the Grime were drawn that far off in the last frame; less than none before the first. */
  private afar = -1;
  /** Whether there has been a count to go by since the level was loaded. */
  private settled = false;
  /** How far the flock was when each fork was chosen. */
  private readonly forkedAt = new Map<number, number>();
  private readonly brutes: Herd;
  private readonly drops: Herd;
  /** The one big duck of the wardrobe. */
  private readonly model: Herd;
  private readonly ducksBySkin = new Map<SkinId, BufferGeometry>();
  private skin: SkinId = 'classic';
  private trail: TrailId = 'water';
  private shown: { skin: SkinId; trail: TrailId } | null = null;
  private readonly wave = waveMesh(9.6);
  private readonly scenery: Scenery;
  /** The worlds whose part is on stage, and the ones being put there. */
  private readonly worlds = new Map<World, Staged>();
  private readonly mounting = new Map<World, Promise<void>>();
  private readonly summoning = new Map<World, Promise<void>>();
  private readonly sculpted = new Set<World>();
  private boss?: BossStage;
  private scenes?: WorldScenery;
  private readonly things: Things;
  private readonly cascade: Cascade;
  private readonly weapons: Weapons;
  private readonly debris = new Debris();
  private readonly forge = new Forge();
  private readonly forks: Forks;
  private popped = 0;
  private readonly falls = new Falls();
  private readonly crown = new Crown();
  private readonly lens: Lens;
  /** The recorded run that swims beside the flock. */
  readonly rival: GhostFlock;
  private readonly telegraph = new Telegraph();
  /** 0..1 as the camera leans in towards a boss. */
  private facing = 0;
  private hitWait = 0;
  /** When each fireduck last threw, by body. */
  private readonly threw = new Map<number, number>();
  private track?: Track;
  private game?: Game;
  private ghosts: Ghost[] = [];
  private readonly scratch: Offset = { x: 0, y: 0 };
  private camY = 0;
  private seaY = -9;
  private dive = 0;
  private readonly shot: LeapShot = { x: 0, y: 0, z: 0, lipY: 0, lipZ: 0, side: 1, angle: SWING, amount: 0, tall: 0 };
  private slow = 0;
  /** How fast the sim should run: below 1 for a moment at the lip of a leap. */
  timeScale = 1;
  /** The very first load is the menu at start-up, which must not wait for anything. */
  private warmUp = false;
  private readonly flashes = new Map<number, number>();
  private readonly bruteShown = new Map<number, number>();
  private time = 0;
  private frameCount = 0;
  private camX = 0;
  private zoom = 1;
  private hop = 0;
  private lost = 0;
  private lostWait = 0;
  private quackWait = 0;
  private clonkWait = 0;
  private splats = 0;
  private readonly blast = { x: 0, z: 0, radius: 0, age: 9 };
  private readonly look = new Vector3();
  private readonly seen = new Matrix4();
  private width = 1;
  private height = 1;
  /** Seconds of hit-stop requested by what just happened. */
  hitStop = 0;
  reducedMotion = false;
  private readonly whistle = new Whistle();

  constructor(canvas: HTMLCanvasElement, overlay: HTMLElement, quality: Quality, mate: SkinId = 'classic') {
    this.stage = new Stage(canvas, BATHROOM, quality);
    this.stage.gl.info.autoReset = false;
    this.labels = new Labels(overlay);
    this.fx = new Fx(this.stage.field, quality === 'low' ? 0.5 : 1);
    const herd = (g: BufferGeometry, cap: number, shadows = true, material = this.rubber) => new Herd(g, material, cap, shadows);
    // What the menu does not show is sculpted afterwards.
    const later = (recipe: Recipe, cap: number, shadows = true, material = this.rubber) => this.forge.later(herd(new BufferGeometry(), cap, shadows, material), recipe);
    this.ducks = herd(duckGeometry('classic'), 460);
    this.skin = mate;
    this.mates = herd(this.duck(mate), 140);
    this.model = herd(this.duck('classic'), 1);
    this.kings = later(['patosaurio', mate, 'game'], 100);
    this.guide = later(['guide'], 1);
    this.sleepers = [later(['sleeper', 'classic'], 200), later(['sleeper', mate], 80)];
    this.roles = (['fireman', 'umbrella', 'whistle'] as const).map((r) => later(['role', r], 3));
    this.near = KINDS.map((k, i) => later(['grime', k, 'game'], i ? 320 : 900, true, this.grimy));
    this.far = KINDS.map((k, i) => later(['grime', k, 'far'], i ? 420 : 1500, false, this.grimy));
    this.specks = KINDS.map((_, i) => herd(new BufferGeometry(), i ? 420 : 1500, false, this.grimy));
    this.brutes = later(['grime', 'gunk', 'big'], 6, true, this.grimy);
    this.drops = new Herd(dropGeometry(), toyMaterial({ bleed: 0.9 }), 600, false);
    this.lighten(this.ducks, 'mid', ['duck', 'classic', 'mid']);
    this.lighten(this.ducks, 'low', ['duck', 'classic', 'far']);
    this.lighten(this.mates, 'mid', ['duck', mate, 'mid']);
    this.lighten(this.mates, 'low', ['duck', mate, 'far']);
    this.lighten(this.kings, 'low', ['patosaurio', mate, 'far']);
    this.lighten(this.brutes, 'mid', ['grime', 'gunk', 'mid']);
    KINDS.forEach((k, i) => {
      this.lighten(this.near[i]!, 'mid', ['grime', k, 'mid']);
      // The speck also throws the shadow of the near crowd: it only needs an outline.
      const speck = this.specks[i]!;
      speck.mesh.visible = false;
      this.forge.order(['grime', k, 'speck'], (g) => { speck.shape(g); this.near[i]!.lighter('low', g); });
    });
    this.wave.visible = false;
    this.scenery = new Scenery(this.rubber, this.forge);
    this.things = new Things(this.rubber, (map) => this.stage.gl.initTexture(map));
    this.things.order(this.forge);
    this.weapons = new Weapons(this.rubber);
    this.cascade = new Cascade(this.rubber, this.forge);
    this.forks = new Forks(this.rubber);
    this.lens = new Lens(overlay);
    this.rival = new GhostFlock(this.forge);
    this.stage.scene.add(
      this.rival.mesh,
      this.weapons.group, this.scenery.group, this.things.group, this.cascade.group, this.fx.group, this.wave, this.forks.group, this.falls.group, this.crown.group, this.telegraph.group, this.whistle.group,
      ...this.herds().map((h) => h.mesh),
    );
  }

  /** Lighter models are never worth waiting for: they join their herd when they are sculpted. */
  private lighten(herd: Herd, which: 'mid' | 'low', recipe: Recipe): void {
    this.forge.order(recipe, (g) => herd.lighter(which, g), false);
  }

  private herds(): Herd[] {
    const own = Object.values(this.scenes?.kinds ?? {}).flatMap((k) => [k!.near, k!.far, k!.speck]);
    return [this.ducks, this.mates, ...this.sleepers, this.kings, this.guide, ...this.roles, ...this.near, ...this.far, ...this.specks, ...own, this.brutes, this.drops, this.model];
  }

  /** Skins are sculpted the first time somebody wears or looks at them. */
  private duck(skin: SkinId): BufferGeometry {
    let g = this.ducksBySkin.get(skin);
    if (!g) this.ducksBySkin.set(skin, g = duckGeometry(skin));
    return g;
  }

  setLook(skin: SkinId, trail: TrailId): void {
    this.trail = trail;
    if (skin === this.skin) return;
    this.skin = skin;
    this.mates.shape(this.duck(skin));
    this.forge.order(['patosaurio', skin, 'game'], (g) => this.kings.shape(g));
    this.forge.order(['sleeper', skin], (g) => this.sleepers[1].shape(g));
    this.lighten(this.mates, 'mid', ['duck', skin, 'mid']);
    this.lighten(this.mates, 'low', ['duck', skin, 'far']);
    this.lighten(this.kings, 'low', ['patosaurio', skin, 'far']);
  }

  /** Put one duck centre stage for the wardrobe, or go back to the flock. */
  preview(look: { skin: SkinId; trail: TrailId } | null): void {
    if (look && look.skin !== this.shown?.skin) this.model.shape(this.duck(look.skin));
    this.shown = look;
    if (!look) this.stage.camera.clearViewOffset();
  }

  /** False until the shaders of the menu are built; drawing earlier would stall on them. */
  ready = false;
  /** Compile what the menu shows and draw it piece by piece, then sculpt the rest in idle time. */
  prepare(): Promise<void> {
    return this.stage.compile().then(() => this.stage.reveal()).then(() => {
      this.ready = true;
      return new Promise((done) => this.forge.work(() => { this.things.prepare(); void this.stage.compile().then(() => this.stage.warmGently([], this.busy)).then(done); }));
    });
  }
  /** Whether a level of this world can be played: one with its boss also needs him sculpted. */
  mounted(world: World, boss = false): boolean { return this.worlds.has(world) && (!boss || this.sculpted.has(world)); }

  /** Puts a world's share on stage, sculpted and compiled, ahead of its levels. */
  mount(world: World, part: WorldPart, boss = false): Promise<void> {
    let done = this.mounting.get(world);
    if (!done) this.mounting.set(world, done = this.build(world, part));
    if (!boss) return done;
    let fit = this.summoning.get(world);
    if (!fit) this.summoning.set(world, fit = done.then(async () => {
      if (this.sculpted.has(world)) return;
      this.worlds.get(world)?.boss?.summon?.();
      await this.forge.settled(true);
      await this.stage.compile();
      this.sculpted.add(world);
      void this.stage.warmGently([], this.busy);
    }));
    return fit;
  }

  private async build(world: World, part: WorldPart): Promise<void> {
    const boss = part.boss?.(this.forge, this.stage.field);
    const scenery = part.scenery?.(this.rubber, this.forge, this.cascade, this.tone);
    scenery?.show(false);
    this.stage.scene.add(...(scenery?.groups ?? []), ...(boss ? [boss.group] : []));
    await this.forge.settled();
    this.forks.order(this.forge, isletOf(world, scenery));
    this.stage.readyWorld(scenery?.look ?? (world === 2 ? KITCHEN : BATHROOM));
    const wardrobe = this.wardrobe(scenery);
    await this.stage.compile(wardrobe);
    this.worlds.set(world, { boss, scenery });
    void this.stage.warmGently(wardrobe, this.busy);
  }

  /** Set by whoever knows when a frame can be spared for getting ready what comes later. */
  busy = (): boolean => false;

  /** The usual Grime in what it wears in a world. */
  private wardrobe(scenery?: WorldScenery): Dressed[] {
    const { grime } = scenery ?? {};
    return grime ? [...this.near, ...this.far, ...this.specks, this.brutes].map(({ mesh }) => ({ mesh, material: grime })) : [];
  }

  setAside(aside: Aside | undefined): void {
    if (aside === this.aside) return;
    if (this.aside) this.stage.scene.remove(this.aside.group);
    if (aside) this.stage.scene.add(aside.group);
    this.aside = aside;
  }

  get gpuMs(): number { return this.stage.timer.ms; }

  resize(w: number, h: number, dpr: number): void {
    this.width = w;
    this.height = h;
    this.stage.resize(w, h, dpr);
  }
  setQuality(q: Quality): void { this.stage.setQuality(q); }

  load(game: Game): void {
    if (this.warmUp) { this.stage.hurry(); this.forge.finish(); }
    this.labels.clear();
    this.debris.list.length = 0;
    this.flashes.clear();
    this.bruteShown.clear();
    this.threw.clear();
    this.whistle.reset();
    this.plopped.clear();
    this.told = false;
    this.hush = 0;
    this.game = game;
    this.tone.value = toneOf(game.mods.grimeLife);
    this.track = new Track(game.level, this.reducedMotion);
    const kitchen = game.level.world === 2;
    const world = this.worlds.get(game.level.world as World);
    this.scenes = world?.scenery;
    this.boss = world?.boss;
    const look = this.scenes?.look;
    this.stage.setWorld(look ?? (kitchen ? KITCHEN : BATHROOM));
    this.scenery.group.visible = !kitchen && !look;
    this.things.wrap = this.scenes?.wall;
    this.things.bath = this.scenes?.bath;
    this.nearGrime = this.near.map((h, kind) => this.scenes?.kinds?.[kind]?.near ?? h);
    this.farGrime = this.far.map((h, kind) => this.scenes?.kinds?.[kind]?.far ?? h);
    this.speckGrime = this.specks.map((h, kind) => this.scenes?.kinds?.[kind]?.speck ?? h);
    this.forkedAt.clear();
    this.afar = -1;
    this.settled = false;
    for (const h of [...this.near, ...this.far, ...this.specks, this.brutes]) h.mesh.material = this.scenes?.grime ?? this.grimy;
    for (const other of this.worlds.values()) {
      other.scenery?.show(other === world);
      if (other.boss) other.boss.group.visible = false;
    }
    this.ghosts = ghosts(game, this.track.forks);
    this.things.load(game, this.ghosts.map((g) => g.stock));
    this.forks.load(this.track.forks, isletOf(game.level.world as World, this.scenes));
    this.cascade.load(game);
    this.boss?.load(game);
    // A boss may have left the big ducks half seen through.
    this.kings.mesh.material = this.rubber;
    this.rival.restart();
    this.facing = 0;
    this.relay(game);
    this.lens.clear();
    this.crown.group.visible = false;
    this.camY = this.dive = this.slow = 0;
    this.seaY = -9;
    this.timeScale = 1;
    this.camX = 0;
    this.zoom = 1;
    this.hop = this.lost = this.hitStop = 0;
    this.blast.age = 9;
    this.fx.trauma = 0;
    this.stage.field.clear(this.stage.gl);
    // Gate textures and buffers reach the GPU now, not on the first frame of play.
    if (this.warmUp) this.stage.warm(this.elsewhere(world));
    this.warmUp = true;
  }

  /** What stands on the stage and has no part in the level of `here`. */
  private elsewhere(here: Staged | undefined): Set<Object3D> {
    const gone = new Set<Object3D>();
    for (const w of this.worlds.values()) {
      if (w !== here) for (const g of w.scenery?.groups ?? []) gone.add(g);
      if (w.boss && (w !== here || !this.game?.boss)) gone.add(w.boss.group);
    }
    return gone;
  }

  /** Where the lane is at `s`, on the route taken. The result is only good until the next call. */
  private readonly at = (s: number): Offset => this.track!.offset(s, this.game!.choices, this.scratch);

  /** Lays the channel, its falls and whatever stands on them out again, after a level load or a fork. */
  private relay(game: Game): void {
    const { pieces, lips } = this.track!.layout(game.choices);
    // A lock stands on the channel, which has to reach its far gate.
    if (this.aside) for (const p of pieces) if (p.to > game.level.length) p.to = game.level.length + this.aside.past;
    this.stage.setPieces(pieces);
    this.falls.set(lips);
    this.scenes?.lips(lips, this.at, this.reducedMotion);
    for (const g of this.ghosts) {
      g.route = [...game.choices];
      g.route[g.fork] = g.path;
    }
    const end = this.at(game.level.length);
    this.cascade.place(end.x, end.y);
  }

  private shownGhosts(game: Game): (Ghost & Shown)[] {
    return this.ghosts.filter((g) => game.choices[g.fork] !== g.path).map((g) => ({ ...g, at: (s: number) => this.track!.offset(s, g.route, this.scratch) }));
  }

  get cascadeDone(): boolean { return this.cascade.done; }
  get splashes(): number { return this.cascade.splashes; }
  get cascading(): boolean { return this.cascade.active; }
  skipCascade(): void { if (this.cascade.time > 0.4) this.cascade.skip(); }
  /** The slide has a scene of its own; it shares the renderer, the labels and the duck. */
  private sliding?: SlideShow;
  /** Set once the slide's part has arrived; it has to be before `slide`. */
  slideScene?: typeof SlideShow;
  private slideSkin?: SkinId;
  private orderSlide(home: boolean): SlideShow {
    if (!this.sliding) {
      const show = (this.sliding = new this.slideScene!(this.stage, this.labels, this.rubber));
      this.forge.order(['decor', 'foam', 0xffffff, 'far'], (g) => show.foam(g));
      for (const [kind, color] of this.slideScene!.TOYS) this.forge.order(['decor', kind, color], (g) => show.toy(kind, color, g));
    }
    const show = this.sliding;
    if (this.slideSkin !== this.skin) {
      this.slideSkin = this.skin;
      this.forge.order(['sledder', this.skin], (g) => show.shape(g));
      this.forge.order(['patosaurio', this.skin], (g) => show.king(g));
    }
    if (home && !this.homeOrdered) {
      this.homeOrdered = true;
      const parts = show.homeParts;
      this.forge.order(['tubGlass'], parts.glass);
      this.forge.order(['tubRim'], parts.rim);
      this.forge.order(['sledder', 'classic'], parts.duck);
    }
    return show;
  }
  private homeOrdered = false;

  /** Everything ordered so far, waiting for the worker rather than holding up the picture. */
  private sculpture(): Promise<void> {
    if (!this.forge.started) this.forge.finish();
    return this.forge.settled();
  }

  private readonly slideAhead = new Ahead();
  private readonly finaleAhead = new Ahead();
  /** Whether `slide` would start without a hitch. */
  slideReady(home: boolean): boolean { return this.slideAhead.is(`${this.skin}.${home}`); }
  /** Sculpts, builds and compiles the slide ahead of its ride, standing aside while `hold` says so. */
  readySlide(run: Slide, home: boolean, hold?: () => boolean): Promise<void> {
    return this.slideAhead.make(`${this.skin}.${home}`, async (urgent) => {
      const show = this.orderSlide(home);
      await this.sculpture();
      show.load(run, this.reducedMotion, this.stage.level === 'low', home);
      await this.stage.warmScene(show.scene, show.camera, () => this.stage.repaint(), urgent, hold);
    });
  }

  /** The player is waiting for one of the above: no more going easy on the frames. */
  hurry(): void {
    this.slideAhead.hurry();
    this.finaleAhead.hurry();
  }

  /** `home`: the one after the last boss, which climbs. */
  slide(run: Slide, home = false): SlideShow {
    this.labels.clear();
    this.fx.dark();
    const show = this.orderSlide(home);
    // The slide borrows the reflections of whatever was last played: not the copper of the kitchen.
    this.stage.setWorld(BATHROOM);
    // Nothing left to do if it was made ready, as it should have been.
    this.forge.finish();
    show.load(run, this.reducedMotion, this.stage.level === 'low', home);
    return show;
  }
  drawSlide(alpha: number, dt: number, render: boolean): void { this.sliding!.draw(alpha, dt, this.width, this.height, render); }

  /** The end of the story has a scene of its own too; like the slide's, it arrives with its part. */
  private ending?: Finale;
  private endingSkin?: SkinId;
  private orderFinale(Scene: typeof Finale): Finale {
    const show = (this.ending ??= new Scene(this.stage, this.rubber));
    if (this.endingSkin !== this.skin) {
      this.endingSkin = this.skin;
      const parts = show.parts;
      this.forge.order(['tubGlass'], parts.glass);
      this.forge.order(['tubRim'], parts.rim);
      this.forge.order(['duck', this.skin, 'mid'], parts.ducklings);
      this.forge.order(['sledder', this.skin], parts.duck);
    }
    return show;
  }
  /** Sculpts and compiles the last scene ahead of its opening; `riding`: the slide is what is on screen. */
  readyFinale(Scene: typeof Finale, riding: () => boolean): Promise<void> {
    return this.finaleAhead.make(this.skin, async (urgent) => {
      const show = this.orderFinale(Scene);
      await this.sculpture();
      // The reflections are part of what the shaders are built for.
      show.start();
      // Made during the ride, as a rule: its picture is put back over each draw.
      const slide = this.sliding;
      await this.stage.warmScene(show.scene, show.camera, () => (slide && riding() ? this.stage.gl.render(slide.scene, slide.camera) : this.stage.repaint()), urgent);
    });
  }
  finale(Scene: typeof Finale): Finale {
    this.labels.clear();
    this.fx.dark();
    const show = this.orderFinale(Scene);
    this.forge.finish();
    this.stage.setWorld(BATHROOM);
    show.start();
    return show;
  }
  drawFinale(dt: number): void { this.ending!.draw(dt, this.width, this.height, this.reducedMotion); }

  get drawCalls(): number { return this.stage.gl.info.render.calls; }
  get triangles(): number { return this.stage.gl.info.render.triangles; }

  /** To be called after every sim step, while its events are still there. */
  consume(game: Game): void {
    this.splats = Math.max(0, this.splats - 1.4);
    for (let i = 0; i < game.events.length; i++) this.react(game, game.events.list[i]!);
  }

  private react(game: Game, e: GameEvent): void {
    const o = this.at(e.s), x = e.x + o.x, y = o.y, z = -e.s, fx = this.fx;
    fx.lift = y;
    switch (e.type) {
      case Ev.Kill: {
        const kind = e.id, color = TONE_SPLAT[this.tone.value] ?? this.scenes?.kinds?.[kind]?.splat ?? GRIME_COLOR[kind]!, cause = e.b as Cause;
        if (kind === K_BRUTE) {
          for (let k = 0; k < 5; k++) fx.bathBomb(x + (Math.random() - 0.5) * 3, z + (Math.random() - 0.5) * 3, 2.2, [0xc24bff, 0xff7ae0]);
          for (let k = 0; k < 22; k++) this.debris.throw(0, x + (Math.random() - 0.5) * 2, z + (Math.random() - 0.5) * 2, x, z, 8, 0.6, y);
          this.hitStop = 0.07;
        } else if (cause === Cause.Blast && this.blast.age < 0.3) {
          this.debris.throw(kind, x, z, this.blast.x, this.blast.z, 5 + this.blast.radius * 1.4, GRIME_SCALE[kind]!, y);
          if (this.splats++ < 14) fx.splat(x, 0.5, z, color);
        } else if (cause === Cause.Avalanche) {
          this.debris.carry(kind, x, z, AVALANCHE_SPEED, GRIME_SCALE[kind]! * 1.5, y);
          if (this.splats++ < 14) fx.splat(x, 0.5, z, color);
        } else if (this.splats++ < 10) fx.splat(x, 0.55, z, color, cause === Cause.Contact ? 1.15 : 0.95);
        break;
      }
      case Ev.Hit:
        if (e.b === Cause.Shot && e.id < 0) this.things.onHit(game.blocks[-e.id - 1]!);
        else if (e.b === Cause.Shot) { if (this.splats++ < 6) fx.sparkle(x, 1, z, WHITE); }
        else this.flashes.set(e.id, 1);
        break;
      case Ev.Blast: {
        // A kamikaze duck is a small pop, not a bath bomb: dozens can go off at once.
        if (e.a < 1.5) { fx.splat(x, 0.8, z, DUCK_YELLOW, 2.4); fx.sparkle(x, 0.8, z, GOLD); break; }
        let palette: [number, number] = [0x12c8ff, 0xb8f4ff];
        if (game.blocks.some((b) => b.type === 'bomb' && b.x === e.x && Math.abs(b.s - e.s) < 0.01)) palette = bombPalette(e.s);
        // A boss goes out in every colour of the shelf; Pelukraken in shampoo, and the last one in no red at all.
        else if (game.boss?.mood === 'dying' && game.boss.id === 'clog') palette = CLOG_OUT[game.boss.bursts % CLOG_OUT.length]!;
        else if (game.boss?.mood === 'dying' && game.boss.id === 'hairkraken') palette = [0xff8fd8, 0xffffff];
        else if (game.boss?.mood === 'dying') palette = bombPalette(game.boss.bursts);
        fx.bathBomb(x, z, e.a, palette);
        Object.assign(this.blast, { x, z, radius: e.a, age: 0 });
        if (e.a >= 3) this.hitStop = 0.05;
        break;
      }
      case Ev.Gate: {
        const gate = game.gates[e.id]!, w = gate.item.w, good = !!e.b;
        for (let k = 0; k < 14; k++) fx.bubble(x + (Math.random() - 0.5) * w, 0.3 + Math.random() * 1.8, z + Math.random() * 0.3, 0.2 + Math.random() * 0.45, Math.random() * 0.1);
        for (let k = 0; k < 4; k++) fx.sparkle(x + (k / 3 - 0.5) * w * 0.9, 1.3, z, good ? BLUE : GOLD);
        if (e.a && gate.item.op.k !== 'role') this.labels.change(e.a > 0 ? `+${e.a}` : `−${-e.a}`, e.a > 0 ? 'gain' : 'loss');
        if (good) this.hop = 0.55;
        break;
      }
      case Ev.DuckLost:
        this.lost++;
        if (this.debris.list.length < 200) this.debris.throw(4, x, z, game.flock.x + o.x, -game.flock.s + 2, 4, DUCK_SCALE[e.a]!, y);
        if (this.quackWait <= 0) { this.quackWait = 0.7; this.labels.pop(t('quack'), 'quack', x + (e.x < game.flock.x ? -1.3 : 1.3), y + 0.6, z, 0.7); }
        break;
      case Ev.DuckGain:
        this.labels.change(`+${e.a}`, 'gain');
        for (let k = 0; k < 10; k++) fx.bubble(x + (Math.random() - 0.5) * 2, 0.5, z + (Math.random() - 0.5) * 2, 0.35);
        break;
      case Ev.Merge:
        if (!this.told) {
          this.told = true;
          this.hush = game.time + 1.6;
          this.labels.pop(t('patosaurio'), 'shout', x, y + 5, z - 6, 1.4);
        }
        break;
      case Ev.Split:
        fx.sparkle(x, 1, z, GOLD);
        fx.bubble(x, 0.9, z, 0.9);
        this.stage.field.foam(x, z, 1.6, 1, 1);
        break;
      case Ev.DoorOpen:
        for (let k = 0; k < 16; k++) fx.splat(x + (k / 15 - 0.5) * e.a, 0.3, z, GOLD, 0.7);
        break;
      case Ev.Break: {
        const color = e.a ? GOLD : PINK;
        for (let k = 0; k < 5; k++) fx.splat(x + (Math.random() - 0.5) * 1.4, 0.6, z + (Math.random() - 0.5), color, 1.4);
        for (let k = 0; k < 8; k++) fx.bubble(x, 0.8, z, 0.3 + Math.random() * 0.4);
        break;
      }
      case Ev.Upgrade:
      case Ev.Role: {
        const name = e.type === Ev.Upgrade ? t(`up_${(['rate', 'range', 'damage', 'pierce'] as const)[e.b]}`) : t(`role_${(['fireman', 'umbrella', 'whistle'] as const)[e.b]}`);
        // Far ahead, clear of the flock counter.
        this.labels.pop(name, 'prize', x, y + 3, z - 10, 1.4);
        for (let k = 0; k < 6; k++) fx.sparkle(x + (Math.random() - 0.5) * 2, 1.4, z + (Math.random() - 0.5) * 2, GOLD);
        break;
      }
      case Ev.Whistle:
        this.whistle.blow(game.time);
        break;
      case Ev.Lob:
        this.threw.set(e.id, game.time);
        fx.sparkle(x, 2.2, z, GOLD);
        break;
      case Ev.Shield:
        fx.sparkle(x, 1.4, z, BLUE);
        if (this.clonkWait <= 0) { this.clonkWait = 0.8; this.labels.pop(t('shield'), 'quack', x + 1.3, y + 0.8, z, 0.6); }
        break;
      case Ev.Pearl:
        fx.sparkle(x, 0.8, z, PINK);
        if (e.a > 1) this.labels.pop(`+${e.a}`, 'pearl', x, y + 2, z, 1);
        break;
      case Ev.Avalanche:
        this.fx.trauma = Math.min(1, this.fx.trauma + 0.6);
        // The wave that unblocks the Clog shouts the name of the game instead.
        if (game.boss?.id === 'clog' && (game.boss.mood === 'cling' || game.boss.mood === 'dying')) this.labels.cry(t('clog.patalancha'), 2.4);
        else this.labels.pop(t('avalanche'), 'shout', x, y + 7, z - 12, 1.2);
        break;
      case Ev.Combo:
        this.labels.pop(t('chainBonus', { n: e.a }), 'shout', x, y + 4, z - 7, 1.2);
        break;
      case Ev.Bite:
        fx.splat(x, 0.6, z, DUCK_YELLOW, 0.8);
        this.fx.trauma = Math.min(0.5, this.fx.trauma + 0.05);
        break;
      case Ev.Wake:
        this.fx.trauma = Math.min(1, this.fx.trauma + 0.35);
        break;
      case Ev.ChargeFlip:
        for (let k = 0; k < 6; k++) fx.sparkle(x + (Math.random() - 0.5) * 3, 1.4, z, BLUE);
        break;
      case Ev.BossEnter:
        fx.trauma = Math.min(1, fx.trauma + 0.7);
        // Pelukraken greets with his face, so his name goes over his head.
        this.labels.pop(t(`boss.${game.boss!.id}`), 'shout boss', x + (game.boss!.id === 'clog' && this.stage.camera.aspect >= 0.9 ? 10 : 0), y + (game.boss!.id === 'hairkraken' ? 6 : game.boss!.id !== 'clog' ? 1 : this.stage.camera.aspect >= 0.9 ? 4 : 10), z + 7, 2.4);
        break;
      case Ev.BossStrike:
        if (e.b === 0) {
          // The chain comes down along the half that was painted.
          for (let k = 0; k < 18; k++) {
            const along = z + Math.random() * 14 - 2, across = o.x + e.a * (0.8 + Math.random() * 3.6);
            fx.spray(across, 0.3, along, 3);
            if (k % 3 === 0) { fx.splat(across, 0.4, along, WHITE, 1.3); this.stage.field.foam(across, along, 1.6, 0.9, 1); }
          }
          fx.trauma = Math.min(1, fx.trauma + 0.75);
          this.hitStop = 0.05;
        } else if (e.b === 2) {
          // The fork goes in.
          for (let k = 0; k < 12; k++) fx.spray(o.x + e.x + (Math.random() - 0.5) * 3, 0.3, z + (Math.random() - 0.5) * 6, 3);
          this.stage.field.foam(o.x + e.x, z, 2.2, 0.9, 1);
          fx.trauma = Math.min(1, fx.trauma + 0.75);
          this.hitStop = 0.05;
        } else if (e.b === 3) {
          for (const at of game.boss!.marks) for (let k = 0; k < 6; k++) fx.splat(o.x + at + (Math.random() - 0.5), 0.4, z + (Math.random() - 0.5) * 6, GOLD, 0.9);
        } else if (e.b === 1) fx.trauma = Math.min(1, fx.trauma + 0.3);
        else if (e.b === 9) fx.trauma = Math.min(1, fx.trauma + 0.75);
        break;
      case Ev.Junk:
      case Ev.JunkBack:
        this.boss?.event?.(e);
        // His cry at getting one of his own things in the mouth.
        if (e.type === Ev.Junk) this.cry(game, `clog.mine${e.b as 0 | 1 | 2}`, 1.3);
        break;
      case Ev.Patalancha:
        this.labels.cry(t('clog.patalancha'), 2.4);
        break;
      case Ev.BossBlock:
        if (this.clonkWait <= 0) {
          this.clonkWait = 0.5;
          this.labels.pop(t('clonk'), 'quack', x, y + 2.4, z + 3.6, 0.6);
          fx.sparkle(x, y + 1.6, z + 3.6, WHITE);
        }
        break;
      case Ev.Blackout:
        if (e.a) this.labels.pop(t('lights'), 'shout', x, y + 6, z - 14, 1.8);
        else {
          this.labels.pop(t('clonk'), 'shout', x, y + 6, z - 14, 1.3);
          this.labels.pop(t('uhoh'), 'quack', x + 1.4, y + 1.2, z, 1.6);
          this.hush = game.time + 1.6;
        }
        break;
      case Ev.BossGong:
        this.labels.pop(t('gong'), 'shout', x, y + 4, z + 3.6, 1.1);
        fx.trauma = Math.min(1, fx.trauma + 0.55);
        for (let k = 0; k < 10; k++) fx.sparkle(x + (Math.random() - 0.5) * 4, y + 1 + Math.random() * 3, z + 3.6, GOLD);
        break;
      case Ev.BossTurn:
        for (let k = 0; k < 10; k++) fx.bubble(x + (Math.random() - 0.5) * 6, 1 + Math.random() * 3, z + 3, 0.4 + Math.random() * 0.5);
        break;
      case Ev.BossHit:
        if (this.hitWait <= 0) {
          this.hitWait = e.a ? 0.07 : 0.14;
          // In front of its belly, or off the ring when the hit counts double.
          const ring = this.boss!.target;
          if (e.a) fx.sparkle(ring.x + (Math.random() - 0.5) * 2, ring.y + (Math.random() - 0.5) * 2, ring.z + 0.8, GOLD);
          else fx.sparkle(x + (Math.random() - 0.5) * 1.5, y + 1 + Math.random() * 2.5, z + 4, WHITE);
        }
        break;
      case Ev.BossRage:
        fx.trauma = Math.min(1, fx.trauma + 0.8);
        // Half as many round Pelukraken: his hairpins have to be seen popping out.
        for (let k = 0; k < (e.a === 1 ? 7 : 14); k++) fx.bubble(x + (Math.random() - 0.5) * 6, 1 + Math.random() * 5, z + 3, 0.4 + Math.random() * 0.6);
        break;
      case Ev.BossDie:
        if (!this.reducedMotion) this.slow = 0.6;
        fx.trauma = Math.min(1, fx.trauma + 0.6);
        break;
      case Ev.BossGone:
        this.boss!.depart();
        this.crown.start(x, y, z);
        this.stage.field.foam(x, z, 7, 1, 1);
        const last = game.boss?.id === 'clog';
        for (let k = 0; k < 40; k++) {
          fx.bathBomb(x + (Math.random() - 0.5) * 7, z + (Math.random() - 0.5) * 5, 1.6, last ? CLOG_OUT[k % CLOG_OUT.length]! : k % 2 ? [0xffd23c, 0xfff0a0] : [0xff5fd2, 0xffd1f2]);
          if (k > 5) break;
        }
        for (let k = 0; k < 24; k++) fx.sparkle(x + (Math.random() - 0.5) * 8, y + 1 + Math.random() * 5, z + (Math.random() - 0.5) * 8, k % 2 ? (last ? WHITE : GOLD) : last ? BLUE : PINK);
        fx.trauma = Math.min(1, fx.trauma + 0.9);
        break;
      case Ev.Win:
        this.rival.finish(game, fx, this.reducedMotion);
        if (!this.aside) this.cascade.start(game, this.stage.camera, this.look);
        break;
      case Ev.Soak:
        for (let k = 0; k < 2; k++) fx.bubble(x + (Math.random() - 0.5) * 3, 0.8 + Math.random(), z + (Math.random() - 0.5) * 3, 0.25 + Math.random() * 0.25);
        break;
      case Ev.Weapon:
        this.hop = 0.55;
        this.labels.change(t(`weapon_${WEAPONS[e.a]!}`) + (e.b === 2 ? ' ×2' : ''), 'toy');
        for (let k = 0; k < 10; k++) fx.sparkle(x + (Math.random() - 0.5) * 3, 1.4, z + (Math.random() - 0.5) * 3, e.b === 2 ? GOLD : VIOLET);
        break;
      case Ev.WeaponEnd:
        for (let k = 0; k < 8; k++) fx.bubble(x + (Math.random() - 0.5) * 2.5, 0.9, z + (Math.random() - 0.5) * 2.5, 0.3);
        break;
      case Ev.Burst:
        // e.a is the radius; e.b says what burst.
        if (e.b === 3) {
          for (let k = 0; k < 3; k++) fx.bubble(x + (Math.random() - 0.5) * e.a, 0.5 + Math.random(), z + (Math.random() - 0.5) * e.a, 0.2 + Math.random() * 0.2);
          if (this.splats++ < 8) fx.sparkle(x, 1, z, BLUE);
        } else if (e.b === 4) {
          fx.splat(x, 0.8, z, GOLD, 2);
          fx.sparkle(x, 1, z, VIOLET);
          this.stage.field.foam(x, z, e.a, 0.8, 1);
        } else {
          for (let k = 0; k < 5; k++) fx.splat(x + (Math.random() - 0.5) * e.a, 0.4, z + (Math.random() - 0.5) * e.a, BLUE, 1.5);
          for (let k = 0; k < 6; k++) fx.spray(x + (Math.random() - 0.5) * e.a * 1.4, 0.3, z + (Math.random() - 0.5) * e.a * 1.4, (Math.random() - 0.5) * 7);
          this.stage.field.foam(x, z, e.a * 0.8, 0.6, 1);
        }
        break;
      case Ev.Fork:
        this.forkedAt.set(e.id, game.flock.s);
        this.forks.choose(e.id, e.a);
        this.relay(game);
        break;
      case Ev.Leap:
        // A loaded leap saves the slow motion for the moment it lets go.
        if (!e.b && !this.reducedMotion) this.slow = SLOW_SECONDS;
        break;
      case Ev.Fling:
        if (!this.reducedMotion) {
          this.slow = SLOW_SECONDS;
          fx.trauma = Math.min(1, fx.trauma + 0.5);
        }
        for (let k = 0; k < 18; k++) fx.spray(x + (Math.random() - 0.5) * 8, 0.3, z + Math.random() * 4, 7);
        break;
      case Ev.Land: {
        this.crown.start(x, y, z - 0.5);
        this.hop = 0.55;
        const field = this.stage.field;
        field.foam(x, z, 6, 1, 1);
        field.foam(x, z, 3.5, 1);
        for (let k = 0; k < 26; k++) {
          const a = (k / 26) * 6.28, d = 1 + Math.random() * 2.5;
          fx.spray(x + Math.cos(a) * d, 0.4, z + Math.sin(a) * d, Math.sin(a) * 8);
          if (k % 2) fx.bubble(x + Math.cos(a) * d, 0.5, z + Math.sin(a) * d, 0.3 + Math.random() * 0.6, Math.random() * 0.15);
        }
        for (let k = 0; k < 6; k++) fx.splat(x + (Math.random() - 0.5) * 4, 0.5, z + (Math.random() - 0.5) * 3, WHITE, 1.6);
        if (!this.reducedMotion) {
          fx.trauma = Math.min(1, fx.trauma + 0.85);
          this.lens.splash();
        }
        break;
      }
    }
  }

  /** `alpha` interpolates between the last two sim steps; `dt` is real time for the show. */
  draw(game: Game, alpha: number, dt: number, render = true, showcase = false): void {
    this.time += dt;
    this.frameCount++;
    clock.value = this.time;
    const time = this.time, f = game.flock;
    const playing = game.phase === 'play';
    if (!playing) alpha = 1;
    const fx = f.px + (f.x - f.px) * alpha, s = f.ps + (f.s - f.ps) * alpha;
    this.quackWait -= dt;
    this.hitWait -= dt;
    this.clonkWait -= dt;
    this.blast.age += dt;
    this.hop = Math.max(0, this.hop - dt);
    if (this.lost && (this.lostWait -= dt) <= 0) {
      this.labels.change(`−${this.lost}`, 'loss');
      this.lost = 0;
      this.lostWait = 0.35;
    }
    this.debris.update(dt);

    const shownGhosts = this.shownGhosts(game);
    this.levels(s, dt);
    for (const h of this.herds()) h.begin();
    if (this.shown) this.drawModel(s);
    else {
      if (!this.cascade.active && !this.aside?.hidesFlock) this.drawFlock(game, alpha, s, dt);
      // In a lock the sim stands still: droplets in flight would hang in the air.
      if (!this.aside?.hidesFlock) this.drawDrops(game, alpha);
    }
    this.weapons.draw(game, alpha, time, this.at, !this.shown && !this.cascade.active && !this.aside?.hidesFlock);
    this.drawGrime(game, alpha, fx, s);
    this.drawGhosts(shownGhosts, s, game.air?.to ?? -1e9);
    this.drawDebris();
    this.rival.draw(game, s, time, dt, (at, route, out) => this.track!.offset(at, route, out));
    this.drawWave(game);
    this.cascade.update(game, dt, time, this.fx, this.ducks, this.mates, this.kings, this.guide);
    const aside = this.aside && !this.shown ? { game, s, time, dt, fx: this.fx, ducks: this.ducks, mates: this.mates, guide: this.guide, labels: this.labels, camera: this.stage.camera, at: this.at, calm: this.reducedMotion } : undefined;
    if (aside) {
      this.cascade.group.visible = false;
      this.aside!.draw(aside);
    }
    this.falls.update(s, dt, this.fx, this.seaY);
    // The full models only where they can be seen: a handful, the menu, or whatever stands huge on screen.
    const huge = pixelsPerUnit(this.stage.gl.domElement.height, this.stage.camera.fov, this.stage.camera.position.distanceTo(this.look)) > HUGE;
    this.ducks.light = this.mates.light = !showcase && !huge && crowded(this.ducks.light, this.ducks.size + this.mates.size, FEW_DUCKS);
    const grime = this.nearGrime.reduce((n, h) => n + h.size, 0), heavy = !huge && crowded(this.near[0]!.light, grime, FEW_GRIME);
    for (const h of [...this.near, ...this.nearGrime]) h.light = heavy;
    for (const h of this.herds()) {
      h.commit();
      h.mesh.visible = h.mesh.count > 0;
    }

    this.labels.begin(this.width, this.height);
    const portrait = this.stage.camera.aspect < 0.9;
    // A narrow screen leaves a flock that hugs one side without the far board of three.
    const aim = portrait ? fx * (1 - 0.85 * this.forks.crossroads(s)) : fx;
    this.camX += (aim - this.camX) * Math.min(1, dt * 6);
    const wide = Math.max(0, Math.min(0.28, (f.halfD - 1.4) / 9));
    this.zoom += (1 + wide - this.zoom) * Math.min(1, dt * 2);
    // Behind the menu the flock swims closer, in the part of the screen the panel leaves free.
    // Facing a boss, the camera steps forward so both sides of the fight are well in the picture.
    const fighting = !!game.boss && present(game.boss);
    this.facing += ((fighting ? 1 : 0) - this.facing) * Math.min(1, dt * 1.6);
    const wideFight = portrait ? 0 : this.facing * smooth((this.stage.camera.aspect - 0.9) / 0.6);
    const rel = showcase ? (portrait ? 0.6 : -1.6) : (portrait ? 0.4 : -1.2) + this.facing * (portrait ? 2 : 0.2) - wideFight * WIDE_BACK;
    this.fx.calm = this.reducedMotion;
    this.fx.update(dt);
    this.crown.update(dt);
    const trauma = this.reducedMotion ? 0 : this.fx.trauma;
    this.ride(game, s, this.at(s).y - this.track!.heave(s, game.choices) * 0.75, dt);
    // In a tube the camera follows the bends from a distance, or it would be seasickness.
    // It does lean after the flock up the wall, or a narrow screen would lose it.
    const climbed = this.scenes?.wall?.(s, game.flock.x);
    const centre = this.at(s).x - this.track!.sway(s, game.choices) * 0.5 + (climbed ? (climbed.x - game.flock.x) * 0.6 : 0);
    this.stage.frame(centre, this.camY, -s - rel, this.camX * (1 - this.facing * 0.6), trauma, time, showcase ? 0.72 : (this.zoom + this.facing * (portrait ? 0.05 : 0.08) - wideFight * WIDE_CLOSER) * (1 + (this.boss?.frame?.zoom ?? 0) * this.facing), this.dive > 0.002 ? this.shot : null, this.seaY, this.facing, (this.boss?.frame?.up ?? 0) * this.facing);
    this.look.set(centre + this.camX * 0.2, this.camY, -s - rel - (portrait ? 7 : 8.5));
    const camera = this.stage.camera;
    if (this.shown) this.closeUp(s);
    else this.clear();
    camera.updateMatrixWorld();
    if (this.cascade.active) this.cascade.aim(camera);
    camera.updateMatrixWorld();
    sight.setFromProjectionMatrix(this.seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));

    this.things.group.visible = !(this.cascade.active && this.cascade.time > 0.7);
    if (game.level.id === 0) this.things.group.visible = false;
    if (this.scenery.group.visible) this.scenery.update(s, time, this.aside ? Infinity : game.level.length - 4, this.seaY, (at) => this.at(at).x);
    this.scenes?.update(game, time, this.seaY, this.at, this.cascade.active, this.fx, { s, portrait, calm: this.reducedMotion, endless: !!this.aside });
    const span = game.level.blackout;
    this.forks.update(s, game.flock.x, time, dt, (at) => this.at(at).y, !!span && s >= span[0] && s < span[1], this.reducedMotion);
    this.things.draw(game, s, time, dt, this.labels, camera, this.at, shownGhosts);
    // The finish line would only clutter the stage behind a boss.
    if (fighting || aside) this.things.hideFinish();
    this.boss?.update(game, this.at(game.boss?.s ?? s), dt, time, this.fx, this.reducedMotion, !!this.aside);
    this.boss?.bigs?.(this.kings.mesh, game, dt);
    const under = this.at(s);
    this.telegraph.update(game.boss, s, under.x, under.y);
    if (!this.shown && !this.aside?.hidesFlock) this.tags(game, fx, s);
    if (aside) this.aside!.labels(aside);
    this.rival.tag(s, this.labels, camera);
    this.cascade.labels(game, this.labels, camera);
    this.labels.end(dt, camera);
    if (render) { this.stage.gl.info.reset(); this.stage.render(-s, dt); }
    else this.stage.update(-s, dt);
  }

  /** Where the Grime changes model, from how big it shows through the camera of the last frame. */
  private levels(s: number, dt: number): void {
    // The first count of a level is taken as it comes.
    if (this.afar >= 0) this.crush = crush(this.crush, this.afar, this.settled ? dt : 1);
    this.settled = this.afar >= 0;
    this.afar = 0;
    const camera = this.stage.camera, height = this.stage.gl.domElement.height;
    const up = camera.position.y - this.camY, back = camera.position.z + s;
    const few = !this.near[0]!.light;
    const far = aheadFor(few ? FAR_PX_FEW : FAR_PX, GRIME_TALL, height, camera.fov, up, back);
    this.farFrom = steady(this.farFrom, far);
    this.speckFrom = steady(this.speckFrom, Math.max(far + 8, aheadFor(SPECK_PX, GRIME_TALL, height, camera.fov, up, back)));
  }

  /** The model for a Grime of this kind that far ahead. */
  private grimeHerd(kind: number, ahead: number): Herd {
    return (ahead > this.speckFrom ? this.speckGrime : ahead > this.farFrom ? this.farGrime : this.nearGrime)[kind]!;
  }

  /** Words over the head of the boss. */
  private cry(game: Game, key: 'clog.mine0' | 'clog.mine1' | 'clog.mine2', seconds: number): void {
    const boss = game.boss!, o = this.at(boss.s);
    // On a wide screen the boss bar is where the words would go: they stand beside him instead.
    const wide = this.stage.camera.aspect >= 0.9;
    this.labels.pop(t(key), 'shout boss', o.x + boss.x + (wide ? 10 : 0), o.y + (wide ? 4 : 10), -boss.s + 3, seconds);
  }

  /** The camera, the sea and the clock during a leap. */
  private ride(game: Game, s: number, y: number, dt: number): void {
    const air = game.air, shot = this.shot;
    let amount = 0;
    // A tube or a pipe is watched from behind all the way through.
    if (air && !enclosed(air.item.kind)) {
      const u = (s - air.from) / (air.to - air.from);
      amount = smooth(u / 0.42) * smooth((1 - u) / 0.36);
      // While the spoon bends the camera is already on its way round, to watch it happen.
      const loaded = LEAP_LOAD[air.item.kind];
      if (loaded && u < 0.5) amount = Math.max(amount, 0.55 * smooth(1 - game.load / loaded) * smooth((0.5 - u) / 0.3));
      const lip = this.at(air.from);
      shot.lipY = lip.y;
      shot.lipZ = -air.from;
      // Swung to the outer side, away from the other branch of a fork.
      shot.side = (air.item.dx ?? 0) < 0 ? -1 : 1;
    }
    this.dive += (amount * (this.reducedMotion ? 0.3 : 1) - this.dive) * Math.min(1, dt * 8);
    this.camY += (y - this.camY) * Math.min(1, dt * 9);
    const here = this.at(s);
    shot.y = this.camY;
    shot.z = -s;
    shot.amount = this.dive;
    // A patosaurio needs room: the camera backs off a little and follows it closely, or the edge cuts it.
    shot.tall = game.bodies.tier.subarray(0, game.bodies.count).includes(1) ? 1 : 0;
    shot.x = here.x + game.flock.x * (shot.tall ? 0.95 : 0.6);
    // The sea stays put while the flock falls towards it, then sinks to its usual depth while nobody is looking.
    const leap = game.leaps[game.landed - 1], rest = (leap ? this.at(leap.to).y : 0) - 9;
    this.seaY += Math.max(-2.4 * dt, Math.min(2.4 * dt, rest - this.seaY));
    this.seaY = Math.min(this.seaY, this.camY - 2.5);
    this.slow = Math.max(0, this.slow - dt);
    this.timeScale += ((this.slow > 0 ? SLOW : 1) - this.timeScale) * Math.min(1, dt * 10);
  }

  private tags(game: Game, fx: number, s: number): void {
    const camera = this.stage.camera, f = game.flock, e = game.enemies;
    if (this.cascade.active || game.level.id === 0) return;
    const o = this.at(s);
    // Pelukraken has no weak spot to flag: what counts is the braids, and how much is left of each.
    if (game.boss?.id === 'hairkraken') {
      for (const [i, braid] of game.boss.braids.entries()) {
        const s = game.flock.s + BRAID_AHEAD, p = this.at(s);
        this.labels.tag(`braid${i}`, String(Math.ceil(braid.hp)), 'hp brute', braid.x + p.x, p.y + 2.2, -s, camera);
      }
    } else if (game.boss?.mood === 'open') {
      const at = this.boss!.target;
      // The Clog's weak spot is his open mouth, and the number stands in it, clear of his eyes.
      const above = game.boss.id === 'clog' ? -0.4 : 2.3 - 1.5 * smooth((camera.aspect - 0.9) / 0.6);
      this.labels.tag('weak', '×2', 'weak', at.x, at.y + above, at.z, camera);
    }
    // Ahead of the flock, except where it would cover a face: a patosaurio's, or a boss's on a wide screen.
    const bigs = game.bodies.tier.subarray(0, game.bodies.count).includes(1);
    // A long file would carry it off the bottom of the screen.
    const over = bigs || (this.facing > 0.5 && camera.aspect >= 0.9) ? Math.min(3.4, f.halfD + 0.4) : -f.halfD - (f.firemen.length ? 3 : 0.9);
    const wall = this.scenes?.wall?.(s, fx);
    if (f.n > 0) this.labels.count(f.n, this.lost > 0, this.hop, (wall?.x ?? fx) + o.x, o.y + (wall?.y ?? 0) + (f.n && game.bodies.role.subarray(0, game.bodies.count).includes(3) ? 3.1 : 1.6), -s + over, camera, this.forks.boards());
    this.labels.weapon(game.weapon);
    // What the soak has given, counting up over the pool.
    game.baths.forEach((bath, k) => {
      const mid = bath.s + bath.item.length / 2;
      if (!bath.gained || game.time < this.hush || mid - s < -bath.item.length / 2 - 2 || mid - s > 30) return;
      const at = this.at(mid);
      this.labels.tag(`bath${k}`, `+${bath.gained}`, 'count soak', bath.x + at.x + Math.sign(bath.x) * bath.item.w * 0.35, at.y + 2.6, -mid, camera);
    });
    for (const i of game.brutes) {
      const ahead = e.s[i]! - s;
      if (ahead > 48) continue;
      const scale = this.bruteShown.get(i) ?? bruteScale(e.hp[i]!);
      const at = this.at(e.s[i]!);
      this.labels.tag(`brute${i}`, String(Math.ceil(e.hp[i]!)), 'hp brute', e.x[i]! + at.x, at.y + scale * 1.25 + 0.5, -e.s[i]!, camera, 1 + e.flash[i]! * 0.12);
    }
  }

  private drawFlock(game: Game, alpha: number, s: number, dt: number): void {
    const b = game.bodies, f = game.flock, time = this.time, lean = Math.max(-0.35, Math.min(0.35, -f.vx * 0.04));
    const field = this.stage.field, moving = game.phase === 'play';
    let captain = -1, lead = -Infinity;
    // The guide takes the place of the duckling in the middle, so that there are as many as the counter says.
    let guide = -1, seat = 0, shown = false;
    const middle = f.px + (f.x - f.px) * alpha, pose = { x: this.at(s).x + middle, y: this.at(s).y, z: -s, yaw: 0, pitch: 0, roll: 0 };
    for (let i = 0; i < b.count && guide < 0; i++) if (!b.tier[i] && !b.role[i]) guide = i;
    for (let i = 0; i < b.count; i++) if (!b.tier[i] && !b.role[i] && b.os[i]! > lead) { lead = b.os[i]!; captain = i; }
    const air = game.air, kings = b.tier.subarray(0, b.count).includes(1);
    const through = air?.item.kind === 'pipes' ? (game.flock.s - air.from) / (air.to - air.from) : -1;
    this.popping(game, through);
    for (let i = 0; i < b.count; i++) {
      const tier = b.tier[i]!, id = b.id[i]!, role = b.role[i]!;
      const x = i === guide ? middle : b.px[i]! + (b.x[i]! - b.px[i]!) * alpha, bs = i === guide ? s : b.ps[i]! + (b.s[i]! - b.ps[i]!) * alpha, z = -bs;
      const bob = Math.sin(time * 6 + id * 2.4);
      const age = game.time - b.born[i]!;
      const pop = age < 0.35 ? (age < 0.05 ? 0.6 : 1 + Math.sin((age / 0.35) * Math.PI) * 0.4) : 1;
      const delay = Math.max(0, Math.min(1, (0.55 - this.hop) * 4 - Math.abs(z + s) * 0.25));
      let jump = this.hop > 0 ? Math.sin(Math.min(1, delay) * Math.PI) * 0.65 : 0;
      let flash = this.flashes.get(id) ?? 0;
      if (flash) { flash -= 0.09; if (flash <= 0) this.flashes.delete(id); else this.flashes.set(id, flash); }
      // Now and then one of them looks back at whoever is playing.
      const turn = Math.max(0, Math.sin(time * 0.55 + id * 1.7) - 0.93) / 0.07;
      const peek = id % 11 === 3 ? Math.min(1, turn * 2) * 2.7 : 0;
      let yaw = Math.sin(time * 1.7 + id) * 0.13 + lean * 0.7 + peek;
      let pitch = Math.cos(time * 5 + id) * 0.07, roll = lean + bob * 0.04, spread = 0, swell = 1;
      let o = this.at(bs), lift = o.y, drift = o.x;
      const born = tier && b.born[i]! > 0 ? hatch(game.time - b.born[i]!, this.reducedMotion) : null;
      if (born && !this.reducedMotion) this.hatching(game.time - b.born[i]!, id, x + drift, lift, z);
      if (air && !enclosed(air.item.kind) && bs > air.from) {
        // Each one leaves the lip a moment after the one before: a wave of ducks, not a slab.
        const span = air.to - air.from, lag = (id % 9) * 0.62 + (id % 4) * 0.2;
        const u = Math.max(0, Math.min(1, (bs - air.from - lag) / Math.max(1, span - lag)));
        o = this.at(air.from + u * span);
        lift = o.y;
        drift = o.x;
        const high = Math.sin(Math.PI * u);
        spread = tier ? 0 : (x - f.x) * high * 0.9 + Math.sin(id * 7.3) * high * 1.5;
        jump = high * (0.4 + (id % 7) * 0.45);
        swell = 1 + high * 0.3;
        // Flapping hard, a few going head over heels, most turning round to show their face.
        roll += Math.sin(time * 26 + id * 3) * 0.55 * high;
        if (tier) pitch -= high * 0.2;
        else if (id % 3 === 0) pitch += smooth((u - 0.15) / 0.7) * Math.PI * 2;
        else pitch -= high * 0.35;
        if (id % 4 !== 1) yaw += (Math.PI + SWING * this.shot.side) * smooth((u - 0.12) / 0.2) * (1 - smooth((u - 0.72) / 0.2)) + Math.sin(time * 9 + id) * 0.3 * high;
      }
      let size = DUCK_SCALE[tier]! * (role ? 1.4 : 1) * pop * swell, white = this.reducedMotion ? 0 : Math.max(0, flash) * 0.8;
      let squash = 1 + bob * 0.055 + jump * 0.2 + flash * -0.2;
      if (tier) {
        // Wounded it shrinks a little. It looks where it is going and waddles with all its weight.
        // Facing an enemy boss they make themselves a little smaller, or they would hide it.
        size = DUCK_SCALE[1]! * (0.82 + 0.18 * (b.hp[i]! / 100)) * swell * (born?.size ?? 1) * (1 - this.facing * 0.22);
        // Every few seconds it glances back over its shoulder, so its face is not a stranger.
        const glance = smooth((Math.sin(time * 0.8 + id * 1.7) - 0.8) / 0.15);
        yaw = lean * 0.9 + Math.sin(time * 1.3 + id) * 0.05 + glance * 2.5;
        roll = lean * 0.4 + Math.sin(time * 4.2 + id) * 0.085;
        pitch = air ? pitch : Math.sin(time * 8.4 + id) * 0.035;
        squash = 1 + Math.abs(Math.sin(time * 4.2 + id)) * 0.04 - flash * 0.1;
        white = Math.max(white * 0.4, born?.flash ?? 0);
        // Too heavy to fly high.
        jump = jump * (air ? 0.25 : 0.5) + (born?.lift ?? 0);
        if (born && !born.size) continue;
      }
      // A throw: head back, then the whole duck whips forward and hops.
      const since = role === 1 ? game.time - (this.threw.get(id) ?? -9) : 9;
      if (since < THROW_SECONDS) {
        const u = since / THROW_SECONDS, swing = Math.sin(u * Math.PI);
        pitch -= Math.sin(u * Math.PI * 2) * 0.7;
        jump += swing * 0.6;
        size *= 1 + swing * 0.3;
      }
      // Down the pipes: round and round on the way in, and out of the far mouth a third at a time.
      let whirled = 0, raised = 0;
      if (through >= 0) {
        if (through < SPUN) {
          const turn = smooth(through / SPUN) * Math.PI * 2, aside = x - f.x;
          whirled = aside * (Math.cos(turn) - 1);
          raised = Math.abs(aside) * Math.sin(turn / 2) * 1.2;
          roll += turn;
        } else if (through > GONE) {
          const out = (through - FIRST_POP - (id % 3) * POP_GAP) / POP;
          if (out < 0) continue;
          size *= 1 + Math.sin(Math.min(1, out) * Math.PI) * 0.6;
        }
      }
      // In the jacuzzi: eyes shut, head back, bobbing up and down with the bubbles.
      const soaking = b.bath[i] === 1;
      let float = 0;
      if (soaking) {
        float = Math.sin(time * 3.1 + id * 2.1) * 0.13 - 0.06;
        float += this.scenes?.soakLift?.value ?? 0;
        pitch = 0.2 + Math.sin(time * 2.3 + id) * 0.08;
        roll = Math.sin(time * 1.9 + id * 3) * 0.14;
      }
      const skinned = id % 5 === 4 || i === captain;
      const herd = tier ? this.kings : role ? this.roles[role - 1]! : soaking ? this.sleepers[skinned ? 1 : 0] : skinned ? this.mates : this.ducks;
      // Down a tube they ride its round wall.
      const wall = this.scenes?.wall?.(bs, x);
      if (wall) {
        roll += wall.roll;
        // Mostly the bend of the flock as a whole: each duck's own would draw it out into a string.
        const whole = this.at(game.flock.s).x;
        drift = whole + (drift - whole) * 0.25;
      }
      const px = (wall?.x ?? x) + drift + spread + whirled, py = lift + (wall?.y ?? 0) + bob * 0.045 + jump + float * (tier ? 2 : 1) + raised;
      if (i === guide) { Object.assign(pose, { x: px, y: py, z, yaw: yaw - peek, pitch, roll }); shown = true; continue; }
      // It rides on the back of a patosaurio that has taken the middle, or between two of them.
      if (tier && Math.abs(b.ox[i]!) < 1.6 && Math.abs(b.os[i]!) < 1.6) { seat = Math.max(seat, py - lift + size * 0.66); shown ||= guide < 0; }
      // The specialists swim further out when a patosaurio would stand between them and the player.
      herd.put(px, py, z - (role && kings ? 1.8 : 0), yaw, pitch, roll, size, size * squash, white);
      if (moving && !air && !soaking && (tier || (i + this.frameCount) % 3 === 0)) field.foam(px, z + size * 0.6, size * 0.55, tier ? 0.12 : 0.075);
      const dye = moving && !air && !soaking && (i + this.frameCount) % 12 === 0 ? wakeColor(this.trail, i, this.time) : null;
      if (dye) field.dye(px, z + size * 0.8, size * 0.7, dye, 0.35);
    }
    if (!shown) return;
    this.perch += ((seat || 0.45) - this.perch) * Math.min(1, dt * 9);
    this.guide.put(pose.x, pose.y + this.perch + Math.sin(time * 3.4) * 0.07, pose.z + (seat ? 0.9 : 0), pose.yaw * 0.6, pose.pitch - 0.08, pose.roll + Math.sin(time * 7) * 0.07, GUIDE_SCALE);
  }

  /** "Pop!" as each lot comes out of the far mouth of the pipes. */
  private popping(game: Game, through: number): void {
    const lots = through < FIRST_POP ? 0 : Math.min(3, Math.floor((through - FIRST_POP) / POP_GAP) + 1);
    if (lots > this.popped) {
      const x = game.flock.x + (lots - 2) * 2, at = this.at(game.flock.s), y = at.y + 2.2 + (lots % 2), z = -game.flock.s - 0.5;
      this.labels.pop(t('pop'), 'quack', at.x + x, y, z, 0.6);
      this.fx.lift = 0;
      this.fx.spray(at.x + x, at.y + 0.6, z, 24);
    }
    this.popped = lots;
  }

  /** Ducklings spiralling together and, once, the splash the patosaurio comes out of. */
  private hatching(age: number, id: number, x: number, y: number, z: number): void {
    if (age >= HATCH_SECONDS) return;
    const at = this.orbit;
    if (age < PLOP_AT) {
      for (let k = 0; k < SPIRAL_DUCKS; k++) {
        spiral(k, age, at);
        (k % 5 === 4 ? this.mates : this.ducks).put(x + at.x, y + at.y, z + at.z, at.yaw, 0, 0, DUCK_SCALE[0]!);
      }
      return;
    }
    if (this.plopped.has(id)) return;
    this.plopped.add(id);
    const fx = this.fx;
    fx.lift = y;
    this.crown.start(x, y, z);
    this.stage.field.foam(x, z, 4, 1, 1);
    for (let k = 0; k < 12; k++) fx.spray(x + Math.cos(k / 2) * 1.5, 0.4, z + Math.sin(k / 2) * 1.5, Math.sin(k / 2) * 6);
    for (let k = 0; k < 8; k++) fx.sparkle(x + (Math.random() - 0.5) * 4, y + 1 + Math.random() * 3, z + (Math.random() - 0.5) * 3, GOLD);
    fx.trauma = Math.min(1, fx.trauma + 0.45);
  }

  private drawGrime(game: Game, alpha: number, fx: number, s: number): void {
    const e = game.enemies, time = this.time, heard = game.bodies.role.subarray(0, game.bodies.count).includes(3), here = this.at(s);
    const middle = here.x;
    this.whistle.begin(heard, fx + here.x, here.y, -s, game.time, this.reducedMotion, fx, (ahead) => ({ x: this.at(s + ahead).x - middle, half: edgeAt(game.narrows, s + ahead) + 0.3 }));
    let biggest = Infinity;
    for (let i = 0; i < e.high; i++) {
      if (!e.alive[i]) continue;
      const es = e.ps[i]! + (e.s[i]! - e.ps[i]!) * alpha, ahead = es - s;
      // In the air the view is wide and the frame busy: the far crowd can wait for the landing.
      if (ahead < -12 || ahead > (game.air ? 55 : 80)) continue;
      const o = this.at(es), y = o.y, x = e.px[i]! + (e.x[i]! - e.px[i]!) * alpha + o.x, z = -es, p = e.phase[i]!, kind = e.kind[i]!;
      const moving = e.awake[i] && e.door[i]! < 0;
      const beat = time * (moving ? (kind === 1 ? 11 : 7) : 3) + p * 3;
      const hop = Math.abs(Math.sin(beat));
      // They look at the flock as it closes in: their faces carry the comedy.
      const yaw = Math.max(-0.8, Math.min(0.8, Math.atan2(fx + o.x - x, Math.max(2, ahead)))) + Math.sin(p) * 0.18;
      if (kind === K_BRUTE) {
        biggest = Math.min(biggest, ahead);
        const target = bruteScale(e.hp[i]!), shown = this.bruteShown.get(i) ?? target;
        const scale = shown + (target - shown) * 0.2;
        this.bruteShown.set(i, scale);
        const stomp = Math.abs(Math.sin(time * (moving ? 4 : 2)));
        this.brutes.put(x, y + stomp * 0.25, z, yaw, -e.flash[i]! * 0.08, Math.sin(time * 4) * 0.07, scale, scale * (0.92 + stomp * 0.13), e.flash[i]! * 0.045);
        if (moving && this.frameCount % 4 === 0) this.stage.field.foam(x, z, scale * 0.9, 0.12);
        continue;
      }
      const t = thinning(ahead), thin = thinned(t * this.crush, pickOf(p));
      if (t) this.afar++;
      if (!thin) continue;
      const size = GRIME_SCALE[kind]! * (0.9 + 0.2 * Math.abs(Math.sin(p * 5))) * thin;
      const herd = this.grimeHerd(kind, ahead);
      // Fluff is a ball that bounces: it flies high and lands flat.
      const ball = kind === K_FLUFF && moving && !this.reducedMotion;
      // Within reach of a whistle they skid: rocked back on their heels, shaking, hands over their ears.
      const scared = heard && moving && Math.hypot(e.x[i]! - game.flock.x, es - game.flock.s) < WHISTLE_REACH;
      const lean = scared ? -0.45 : 0, shake = scared && !this.reducedMotion ? Math.sin(time * 30 + p) * 0.14 : 0;
      const high = scared ? 0 : ball ? hop * 0.85 : hop * (moving ? 0.22 : 0.06), tall = scared ? 0.82 : ball ? 0.7 + hop * 0.42 : 0.9 + hop * 0.2;
      herd.put(x, y + high, z, yaw, lean, scared ? shake : Math.sin(beat) * (ball ? 0.3 : 0.12), size * (ball ? 1.16 - hop * 0.2 : 1), size * tall, e.flash[i]! * (this.reducedMotion ? 0 : 0.7));
      if (moving && ahead < WAKE && (i + this.frameCount) % 9 === 0) this.stage.field.foam(x, z, 0.45, 0.07);
      // Every other one wears the face: all of them would be a wall of eyes.
      if (scared && i % 2 === 0) this.whistle.scare(x, y + size * 0.52, z + size * 0.5, size * 1.15);
      // The wake of the skid, thrown up in front of the flock's side of it.
      if (scared && (i + this.frameCount) % 17 === 0) this.stage.field.foam(x, z - 0.4, 0.3, 0.09);
    }
    this.brutes.light = biggest > this.farFrom;
    this.whistle.commit();
  }

  /** The Grime waiting down a path that does not exist in the sim: it only stands there and bobs. */
  /** `gone`: whatever stands before this has been left behind by a leap. */
  private drawGhosts(shown: readonly (Ghost & Shown)[], s: number, gone: number): void {
    const time = this.time;
    for (const g of shown) {
      // Left behind for good, a path only needs to look busy: a third of its crowd, a size up.
      const chosen = this.game!.choices[g.fork] === undefined ? 0 : smooth((s - (this.forkedAt.get(g.fork) ?? -1e9)) / GHOST_FADE);
      for (const m of g.grime) {
        const ahead = m.s - s;
        if (ahead < -12 || ahead > 70 || m.s < gone) continue;
        // Scenery until it is real.
        const pick = pickOf(m.phase), t = thinning(ahead), real = thinned(t * this.crush, pick);
        if (t) this.afar++;
        const thin = real + (thinned(1, pick, GHOST_KEEP, GHOST_BIG) - real) * chosen;
        if (!thin) continue;
        const o = g.at(m.s), hop = Math.abs(Math.sin(time * 3 + m.phase * 3)), size = GRIME_SCALE[m.kind]! * (0.9 + 0.2 * Math.abs(Math.sin(m.phase * 5))) * thin;
        (ahead > this.speckFrom ? this.speckGrime : this.farGrime)[m.kind]!.put(m.x + o.x, o.y + hop * 0.06, -m.s, Math.sin(m.phase) * 0.18, 0, 0, size, size * (0.9 + hop * 0.2));
      }
      for (const b of g.brutes) {
        if (b.s - s < -12 || b.s - s > 70) continue;
        const o = g.at(b.s), scale = bruteScale(b.hp);
        this.brutes.put(b.x + o.x, o.y, -b.s, 0, 0, 0, scale, scale);
      }
    }
  }

  private drawDrops(game: Game, alpha: number): void {
    const u = game.bullets, size = 0.15 * Math.min(1.7, 1 + game.flock.damage * 0.3);
    for (let i = 0; i < u.alive.length; i++) {
      if (!u.alive[i]) continue;
      const at = u.ps[i]! + (u.s[i]! - u.ps[i]!) * alpha, o = this.at(at);
      // A ball of water shrinks as its droplets are spent.
      const ball = u.hits[i] ? size * (1 + 0.62 * Math.cbrt(u.hits[i]! / (u.pierce[i]! + 1))) : size;
      this.drops.put(u.x[i]! + o.x, o.y + (u.hits[i] ? 0.9 : 0.7), -at, 0, 0, 0, ball, ball);
      const c = dropColor(this.trail, i, this.time);
      this.drops.tint(c.r, c.g, c.b);
    }
  }

  private drawModel(s: number): void {
    const t = this.time, bob = Math.sin(t * 2.2), { trail } = this.shown!;
    this.model.put(0, 0.05 + bob * 0.06, -s, t * 0.9, Math.sin(t * 1.7) * 0.05, 0, 1.9, 1.9 * (1 + bob * 0.03));
    // A spray of the trail around it, so both can be judged together.
    for (let i = 0; i < 14; i++) {
      const u = (t * 0.55 + i / 14) % 1, a = i * 2.4 + t * 0.4, r = 1.2 + u * 1.3;
      this.drops.put(Math.cos(a) * r, 0.4 + Math.sin(u * Math.PI) * 1.1, -s + Math.sin(a) * r, 0, 0, 0, 0.16 * (1 - u * 0.5));
      const c = dropColor(trail, i, t);
      this.drops.tint(c.r, c.g, c.b);
    }
    const dye = wakeColor(trail, this.frameCount >> 3, t);
    if (dye && this.frameCount % 4 === 0) this.stage.field.dye(Math.cos(t * 2) * 1.4, -s + Math.sin(t * 2) * 1.4, 0.8, dye, 0.5);
  }

  private shifted = false;
  private clear(): void {
    const { x = 0, y = 0 } = this.aside?.shift ?? {}, camera = this.stage.camera, w = this.width, h = this.height;
    if (x || y) camera.setViewOffset(w, h, x * w, y * h, w, h);
    else if (this.shifted) camera.clearViewOffset();
    this.shifted = !!(x || y);
  }

  /** Camera on the wardrobe duck, shifted to the part of the screen the drawer leaves free. */
  private closeUp(s: number): void {
    const camera = this.stage.camera, portrait = camera.aspect < 0.9, w = this.width, h = this.height;
    camera.fov = 40;
    camera.position.set(0, 4.2, -s + (portrait ? 13 : 10));
    camera.lookAt(0, 0.9, -s);
    camera.setViewOffset(w, h, portrait ? 0 : w * 0.24, portrait ? h * 0.2 : 0, w, h);
  }

  private drawDebris(): void {
    // A crowd in the air gets the low poly model: it tumbles too fast to tell, and casts no shadow.
    const grime = this.debris.list.length > 60 ? this.far : this.near;
    for (const d of this.debris.list) {
      const shrink = d.scale * Math.min(1, (1 - d.age / d.life) * 2.5);
      if (d.y < d.floor - 1.5) continue;
      (d.kind === 4 ? this.ducks : grime[d.kind]!).put(d.x, d.y, d.z, d.yaw, d.pitch, 0, shrink);
    }
  }

  private drawWave(game: Game): void {
    this.wave.visible = game.wave > 0;
    if (!this.wave.visible) return;
    const front = -(game.waveFrom + game.wave);
    // Rises fast, sinks into the water at the end of its reach.
    const swell = Math.min(1, game.wave / 5) * Math.min(1, (AVALANCHE_REACH - game.wave) / 6);
    const o = this.at(-front);
    this.wave.position.set(o.x, o.y, front);
    this.fx.lift = o.y;
    (this.wave.material as ShaderMaterial).uniforms.uSwell!.value = swell;
    if (this.frameCount % 3 === 0) for (let x = -3.5; x <= 3.5; x += 1.75) this.stage.field.foam(o.x + x + Math.random() - 0.5, front + 3, 0.8, 0.25);
    if (swell < 0.2) return;
    for (let i = 0; i < 5; i++) this.fx.spray(this.wave.position.x + (Math.random() - 0.5) * 9, WAVE_HEIGHT * swell, front - 0.8, -AVALANCHE_SPEED * 0.6);
  }
}
