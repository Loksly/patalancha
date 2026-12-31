/** Ties it all together: screens, the fixed-step loop and what the view shows. */
import { vibration } from './audio/haptics';
import { Sound } from './audio/sound';
import { AutoQuality, deviceQuality } from './game/quality';
import { Controls } from './game/controls';
import { LEVELS, levelById } from './levels';
import { levelOf, readChallenge, targetOf } from './ghost/challenge';
import { built, courseOf } from './levels/courses';
import { beats, ghostKey, levelPrint, Recorder } from './ghost/recording';
import { chosenRival, rivals, type Rival } from './ghost/rival';
import { setLang, t, lang } from './i18n';
import { dayKey, liveMedals, nextRun, RunTracker, waveOf, type RunKind } from './progress';
import { GameView } from './render/game/view';
import { Portraits } from './render/portraits';
import type { Quality } from './render/stage';
import { slideFor } from './levels/slide';
import { createSlide, ringShare, slideBot, stepSlide, type Slide, type SlideBot } from './sim/slide';
import type { Finale } from './render/slide/finale';
import type { SlideShow } from './render/slide/show';
import { homeDue } from './progress/slides';
import type { SlideHud } from './ui/slideHud';
import type { RiverTrip } from './river/trip';
import { ALL_PARTS, EVERY_PART, parts, WORLD_PARTS, worldNeeded, type PartName, type World } from './parts';
import { recover } from './pwa/recover';
import { tacticBits, tacticModifiers, tacticsOf, tacticSlots, type TacticId } from './sim/tactics';
import { keepStorage, Store, type SkinId, type TrailId } from './store';
import { EDGE } from './sim/constants';
import { createBot, createGame, DT, earnedPearls, finalScore, step, type Bot, type BotKind, type Difficulty, type Game, type Level } from './sim';
import { h } from './ui/dom';
import { Hud } from './ui/hud';
import { move, press } from './ui/nav';
import { Screens } from './ui/screens';
import { troubleCard } from './ui/trouble';
import type { Dare } from './ui/screens/kit';

/** How hard the wind blows on the slide, 0 to 1: it picks up from the gate and peaks in the air. */
const rush = (run: Slide): number => (run.phase === 'air' ? 1 : run.phase !== 'slide' ? 0 : 0.25 + 0.55 * Math.min(1, run.s / 90));

const SHOWCASE: Level = { id: 0, world: 1, start: 46, length: 1e7, seed: 3, stars: [1, 2], items: [] };
type Mode = 'menu' | 'play' | 'pause' | 'result' | 'lock';

/** Reading the property itself can throw where storage is blocked. */
const storage = (): Storage | null => { try { return localStorage; } catch { return null; } };

export class App {
  private mode: Mode = 'menu';
  private game: Game;
  /** The last page's scene, while it is up. */
  private ending?: { show: Finale; words: HTMLElement; head: HTMLElement };
  /** The words of the last page whose scene is being made. */
  private staging?: HTMLElement;
  /** The slide being ridden, if the run in the water is one. */
  private ride?: { run: Slide; show: SlideShow; bot?: SlideBot; rank: number; n: number; home?: boolean };
  private slideHud?: SlideHud;
  /** Set once the river has been entered. */
  private trip?: RiverTrip;
  private bot?: Bot;
  private tracker = new RunTracker();
  private recorder = new Recorder();
  /** Whose ghost to race on each level this session: a profile, or nobody. Unset is one's own. */
  private readonly picks = new Map<number, string>();
  private rival?: Rival;
  /** The challenge last received, and the one the run in the water answers. */
  private incoming?: Dare;
  private against?: Dare;
  /** The day whose wave the run in the water is: the one it started on, whatever the clock says later. */
  private wave?: string;
  private tactics: readonly TacticId[] = [];
  /** Badges already announced in this run, by name and tier. */
  private readonly told = new Set<string>();
  private steps = 0;
  /** What kind each run that `next` handed out is; levels picked from the list are not in it. */
  private readonly kinds = new WeakMap<Level, RunKind>();
  /** What Play handed out last, until it is won. */
  private offered?: Level;
  private view!: GameView;
  private readonly controls: Controls;
  private hud!: Hud;
  private readonly screens: Screens;
  private quality!: AutoQuality;
  private qualityPref = '';
  /** Settings changed on their own, to be put in place just before a frame is drawn. */
  private regrade = false;
  /** Whether a change of size has left the canvas empty: the next frame has to be drawn. */
  private wiped = false;
  private hudLang = '';
  private readonly skip = h('div', { class: 'skip', hidden: '' });
  private readonly toast = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite', hidden: '' });
  readonly store = new Store(storage());
  private readonly motion = matchMedia('(prefers-reduced-motion: reduce)');
  private acc = 0;
  private hold = 0;
  private last = 0;
  private endWait = 0;
  readonly sound = new Sound();
  private tense = 0;
  private splashes = 0;

  /** Resolves once the 3D view exists. The menu is on screen before that. */
  readonly booted: Promise<void>;
  /** Resolves once every model is sculpted and on the GPU. */
  prepared: Promise<void> = Promise.resolve();

  constructor(canvas: HTMLCanvasElement, overlay: HTMLElement, private readonly forced?: Quality) {
    this.controls = new Controls(canvas);
    this.screens = new Screens({
      store: this.store,
      levels: LEVELS,
      portraits: new Portraits(() => this.view?.stage.gl),
      picks: this.picks,
      actions: {
        next: () => this.next(),
        choose: (level) => this.choose(level),
        play: (level) => this.play(level),
        ride: () => this.ridden(),
        showFinale: (words, head) => this.stageFinale(words, head),
        leaveFinale: (to) => this.leaveFinale(to),
        finale: () => this.screens.show('finale'),
        surf: () => this.surf(),
        resume: () => this.resume(),
        river: (fresh) => this.river(fresh),
        riding: () => !!this.trip?.active,
        retry: () => this.retry(),
        accept: () => { if (this.incoming) this.play(this.incoming.level, this.incoming); },
        menu: () => this.menu(),
        apply: () => this.apply(),
        preview: (look) => this.preview(look),
      },
    }, (part) => this.need(part));
    document.body.append(this.skip, this.screens.root, this.toast);
    this.controls.onPause = () => (this.mode === 'play' ? this.pause() : this.mode === 'pause' ? this.resume() : this.screens.back());
    this.controls.onAny = () => { if (this.mode === 'play' && this.view.cascading) this.view.skipCascade(); };
    this.controls.onMove = move;
    this.controls.onConfirm = () => { this.sound.unlock(); press(); };
    // Audio may only start from a gesture, and iOS wants the end of the touch.
    for (const type of ['pointerdown', 'pointerup', 'keydown'] as const) addEventListener(type, () => this.sound.unlock(), { capture: true, passive: true });
    addEventListener('click', (e) => { if ((e.target as Element).closest?.('button')) this.sound.play('tap'); });
    this.controls.onBack = () => this.screens.back();
    addEventListener('resize', () => this.resize());
    this.motion.addEventListener('change', () => this.apply());
    document.addEventListener('visibilitychange', () => {
      this.sound.hidden(document.hidden);
      if (!document.hidden || this.mode !== 'play') return;
      const boss = this.game.boss?.mood, decided = boss === 'dying' || boss === 'beaten';
      if (this.ride || (this.game.phase === 'play' && !decided)) return void this.pause();
      // The run is decided and only the celebration is left: book it now, whoever leaves may not be back.
      // With the boss down nothing can be lost any more: what is left of the swim is played out at once.
      for (let i = 0; i < 60 * 30 && this.game.phase === 'play'; i++) this.tick();
      this.view.skipCascade();
      this.skip.hidden = true;
      this.hud.show(false);
      this.finish();
    });
    this.game = createGame(LEVELS[0]!);
    this.apply();
    this.setMode('menu');
    this.screens.show(this.store.data.profiles.length > 1 ? 'who' : 'home');
    if (this.store.recovered) this.say(t('recovered'));
    this.readLink();
    // A link opened while the game is up.
    addEventListener('hashchange', () => this.readLink());
    // Building the view blocks for a while: let the menu reach the screen first.
    this.booted = new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
      try {
        this.view = new GameView(canvas, overlay, this.quality.level, this.store.profile.skin);
        this.view.busy = () => this.mode === 'play';
      } catch (e) {
        // Nothing else can run without it, so nothing else is told that the view is there.
        console.error(e);
        this.trouble('none');
        return;
      }
      // What was painted on the GPU is gone for good, and only starting again brings all of it back.
      canvas.addEventListener('webglcontextlost', () => this.trouble('lost'));
      this.apply();
      this.resize();
      this.loadShowcase();
      // Put the flock in place without drawing, so the first pictures already have everyone in them.
      this.frame(0, false);
      this.prepared = this.view.prepare();
      void this.prepared.then(() => this.prefetch());
      if (this.screens.name === 'wardrobe') this.screens.refresh();
      done();
    }, 0))));
  }

  private trouble(kind: 'none' | 'lost'): void {
    if (document.querySelector('.trouble')) return;
    this.pause();
    for (const el of document.body.querySelectorAll<HTMLElement>(':scope > div')) el.inert = true;
    document.body.append(troubleCard(kind));
  }

  /** A challenge in the address: taken out at once, so reloading does not bring it back. */
  private readLink(): void {
    const got = readChallenge(location.hash);
    if (got === null) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    const level = typeof got === 'string' ? undefined : levelOf(got.target, LEVELS);
    // Home first: it is where a bad link ends, and it takes the run in the water off.
    if (this.view) this.menu();
    if (typeof got === 'string' || !level) {
      this.say(t(got === 'broken' ? 'dare.broken' : 'dare.newer'));
      return;
    }
    const show = (made: Level) => {
      this.incoming = { level: made, run: got.run, nick: got.nick, stale: got.run.h !== levelPrint(made) };
      this.screens.challenge(this.incoming);
    };
    // Whether it has changed since can only be told once it is built.
    if (built(level)) show(level);
    else this.afterPart(WORLD_PARTS[level.world as World], () => show(levelOf(got.target, LEVELS)!));
  }

  /** Ask for a part that is wanted now. False if it cannot be had, and then the player is told. */
  private async need(part: PartName): Promise<boolean> {
    try {
      await parts.load(part);
      return true;
    } catch {
      this.lost();
      return false;
    }
  }

  private lost(): void {
    if (!recover()) this.say(t('loadFailed'));
  }

  /** Everything the first run did not need, one part per quiet moment. */
  private async prefetch(): Promise<void> {
    for (const part of ALL_PARTS) {
      await new Promise<void>((done) => ('requestIdleCallback' in window ? requestIdleCallback(() => done(), { timeout: 500 }) : setTimeout(done, 200)));
      // Nobody is waiting yet: a failure here is dealt with when the part is wanted.
      await parts.load(part).catch(() => {});
      // A slide already due is wanted before the worlds are.
      if (part === 'slide') void this.readyNext();
    }
    await this.settleWorlds();
  }

  /** Make the slide that is due while nobody is in a hurry: its start is then only a change of picture. */
  private async readyNext(): Promise<void> {
    await this.prepared;
    const run = nextRun(this.store.profile, LEVELS);
    if (run.kind !== 'slide' || !this.view || this.ride) return;
    // As with the other parts fetched ahead, a failure is dealt with when it is wanted.
    if (!await parts.load('slide').then(() => true, () => false)) return;
    this.view.slideScene = parts.get('slide')!.SlideShow;
    // Not while a level is being swum: its frames are all spoken for.
    await this.view.readySlide(createSlide(slideFor(run.rank, run.n)), homeDue(this.store.profile, LEVELS), () => this.mode === 'play' && !this.ride);
  }

  /** Stage the worlds that have arrived while nobody is playing: compiling must not cost a frame of play. */
  private async settleWorlds(bosses = false): Promise<void> {
    for (const world of [1, 2, 3, 4] as const) {
      const got = parts.get(WORLD_PARTS[world]);
      if (got && this.mode === 'menu') await this.view.mount(world, got.part, bosses);
    }
  }

  private async stage(world: World, boss = false): Promise<boolean> {
    await this.booted;
    await this.prepared;
    if (!await this.need(WORLD_PARTS[world])) return false;
    await this.view.mount(world, parts.get(WORLD_PARTS[world])!.part, boss);
    return true;
  }

  /** Development only: have everything at hand before jumping anywhere. */
  async loadAll(): Promise<void> {
    await Promise.all(EVERY_PART.map((part) => parts.load(part)));
    await this.settleWorlds(true);
  }

  /** A newer version is waiting. It is only ever offered on the home screen, so no run is cut short. */
  offerUpdate(apply: () => void): void {
    this.screens.update = apply;
    if (this.mode === 'menu' && this.screens.name === 'home') this.screens.refresh();
  }

  say(text: string): void {
    this.toast.textContent = text;
    this.toast.hidden = false;
    setTimeout(() => { this.toast.hidden = true; }, 6000);
  }

  /** Put the active profile's settings and look into effect. */
  private apply(): void {
    const p = this.store.profile, s = p.settings;
    setLang(s.lang);
    document.documentElement.lang = lang;
    if (this.hudLang !== lang) {
      this.hudLang = lang;
      const shown = this.hud && !this.hud.root.hidden;
      this.hud?.root.remove();
      this.hud = new Hud({ formation: (f) => this.controls.choose(f), avalanche: () => this.controls.fire(), pause: () => this.pause() });
      this.hud.show(shown);
      this.screens.root.before(this.hud.root);
      this.slideHud?.root.remove();
      this.slideHud = undefined;
      this.skip.textContent = t('skip');
    }
    const reduced = s.motion === 'reduced' || (s.motion === 'auto' && this.motion.matches);
    document.body.classList.toggle('calm', reduced);
    this.sound.settings(s);
    const pref = this.forced ?? s.quality;
    if (pref !== this.qualityPref) {
      this.qualityPref = pref;
      this.quality = new AutoQuality(() => { this.regrade = true; }, pref === 'auto' ? deviceQuality() : pref, pref !== 'auto', devicePixelRatio || 1);
      if (this.view) this.applyQuality();
    }
    if (!this.view) return;
    this.view.reducedMotion = reduced;
    this.view.setLook(p.skin, p.trail);
  }

  private preview(look: { skin: SkinId; trail: TrailId } | null): void {
    this.view?.preview(look);
    if (!look) this.view?.setLook(this.store.profile.skin, this.store.profile.trail);
  }

  private applyQuality(): void {
    if (!this.view) return;
    this.regrade = false;
    this.view.setQuality(this.quality.level);
    this.resize();
  }

  private resize(): void {
    if (!this.view) return;
    const w = innerWidth, height = innerHeight;
    this.view.resize(w, height, this.quality.ratio);
    this.wiped = true;
    // A swipe across most of the narrow side covers the whole channel.
    this.controls.unitsPerPixel = 9 / Math.max(280, Math.min(w, height * 0.6));
  }

  /** `built` is a game made elsewhere, as the stretches of the river are. */
  private load(level: number | Level, against?: Dare, wave?: string, built?: Game): void {
    const p = this.store.profile, showcase = level === SHOWCASE;
    // A challenge is played as it was sent: same difficulty and same tactics, one's own or not. The wave
    // of the day imposes its own too.
    // Anything loaded here takes the slide off.
    this.ride = undefined;
    if (!built) this.trip?.leave();
    const imposed = against ? { difficulty: against.run.d, tactics: tacticsOf(against.run.t ?? 0) }
      : wave ? { difficulty: 'normal' as const, tactics: waveOf(wave).tactics } : undefined;
    this.tactics = showcase ? [] : imposed?.tactics ?? p.tactics.slice(0, tacticSlots(p.unlocked));
    this.game = built ?? createGame(typeof level === 'number' ? levelById(level) ?? LEVELS[0]! : level,
      { difficulty: showcase ? 'normal' : imposed?.difficulty ?? p.difficulty, modifiers: tacticModifiers(this.tactics) });
    // A level load is where settings can change unnoticed.
    this.quality.calm();
    this.view.load(this.game);
    this.controls.reset();
    this.hud.reset();
    this.acc = this.hold = this.endWait = this.tense = this.splashes = 0;
    this.bot = undefined;
    this.tracker = new RunTracker();
    this.recorder = new Recorder();
    this.against = against;
    this.wave = wave;
    const today = wave && p.wave?.date === wave ? p.wave.run : undefined;
    this.rival = against ? { id: 'link', own: false, run: against.run, stale: against.stale }
      : wave ? today && { id: 'wave', own: true, run: today, stale: today.h !== levelPrint(this.game.level) }
      : showcase || built ? undefined : chosenRival(rivals(this.store.data, this.game.level, LEVELS.includes(this.game.level)), this.picks.get(this.game.level.id));
    // A changed level leaves only the number to beat: there is no path to follow.
    this.view.rival.race(this.rival && !this.rival.stale ? this.rival.run : null);
    this.told.clear();
    this.steps = 0;
  }

  private loadShowcase(): void { this.load(SHOWCASE); }

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.controls.enabled = mode === 'play';
    const running = mode === 'play' || mode === 'pause';
    this.hud.show(running && !this.ride);
    this.slideHud?.show(running && !!this.ride);
    if (mode === 'play') this.screens.hide();
    if (mode !== 'play') this.skip.hidden = true;
    document.body.dataset.mode = mode;
  }

  menu(): void {
    this.loadShowcase();
    this.setMode('menu');
    this.screens.show('home');
    // A part that arrived during a run could not be staged then.
    void this.settleWorlds();
    void this.readyNext();
  }

  private next(): void {
    const run = nextRun(this.store.profile, LEVELS);
    if (run.kind === 'slide') {
      // The first time, a line says why the water is running away.
      if (!this.store.profile.rides) {
        this.screens.show('drain');
        // Made while the line is read.
        void this.readyNext();
      }
      else this.slide(run.rank, run.n);
      return;
    }
    // A course of a later world is made by that world's part, which may not have arrived.
    if (!built(run.level)) return this.afterPart(WORLD_PARTS[run.level.world as World], () => this.next());
    this.offered = run.level;
    this.kinds.set(run.level, run.kind);
    this.choose(run.level);
  }

  /** Wait for a part where the player is, and carry on unless they have gone elsewhere. */
  private afterPart(part: PartName, then: () => void): void {
    const visit = this.screens.wait();
    void this.need(part).then((ok) => {
      if (visit !== this.screens.visit) return;
      if (ok) then();
      else this.screens.idle();
    });
  }

  /** Before tactics exist there is nothing to prepare: straight into the water. */
  choose(level: Level): void {
    // Somebody else's ghost has to be asked for, so there is something to prepare even before tactics.
    const others = rivals(this.store.data, level, LEVELS.includes(level)).some((r) => !r.own);
    if (others || tacticSlots(this.store.profile.unlocked)) this.screens.show('prep', level);
    else this.play(level);
  }

  /** Into the water; if the level's world has not arrived yet, after waiting for it where one prepares. */
  play(level: Level, against?: Dare, wave?: string): void {
    if (!this.view) return;
    const world = worldNeeded(level);
    if (!world || this.view.mounted(world, !!level.boss)) { this.start(level, against, wave); return; }
    if (this.screens.name !== 'prep') this.screens.show('prep', level);
    const visit = this.screens.wait();
    void this.stage(world, !!level.boss).then((ok) => {
      if (visit !== this.screens.visit) return;
      if (ok) this.start(level, against, wave);
      else this.screens.idle();
    });
  }

  private start(level: Level, against?: Dare, wave?: string): void {
    (document.activeElement as HTMLElement | null)?.blur();
    this.load(level, against, wave);
    this.setMode('play');
  }

  /** Ride today's wave. */
  private surf(): void {
    const { rank, seed, date } = waveOf(dayKey(new Date()));
    this.play(courseOf(rank, seed), undefined, date);
  }

  private retry(): void {
    if (this.ride) this.slide(this.ride.rank, this.ride.n, this.ride.home);
    else if (!this.wave) this.play(this.game.level, this.against);
    else if (this.wave === dayKey(new Date())) this.surf();
    // Midnight has gone by: a new run belongs to the new day, which says first what it brings.
    else { this.menu(); this.screens.show('wave'); }
  }

  private ridden(): void {
    const run = nextRun(this.store.profile, LEVELS);
    if (run.kind === 'slide') this.slide(run.rank, run.n);
  }

  /** Down the slide of this rank; `home`, up it, after the last boss. */
  slide(rank: number, n: number, home = homeDue(this.store.profile, LEVELS)): void {
    if (!this.view) return;
    const got = parts.get('slide');
    if (!got) {
      const visit = this.screens.wait();
      void this.need('slide').then((ok) => {
        if (visit !== this.screens.visit) return;
        if (ok) this.slide(rank, n, home);
        else this.screens.idle();
      });
      return;
    }
    this.view.slideScene = got.SlideShow;
    if (!this.view.slideReady(home)) {
      const visit = this.screens.wait();
      void this.view.readySlide(createSlide(slideFor(rank, n)), home).then(() => {
        if (visit === this.screens.visit) this.slide(rank, n, home);
      });
      this.view.hurry();
      return;
    }
    if (!this.slideHud) {
      this.slideHud = new got.SlideHud(() => this.pause());
      this.screens.root.before(this.slideHud.root);
    }
    (document.activeElement as HTMLElement | null)?.blur();
    this.quality.calm();
    this.controls.reset();
    const run = createSlide(slideFor(rank, n));
    this.ride = { run, show: this.view.slide(run, home), rank, n, home };
    this.acc = this.tense = 0;
    this.slideHud!.reset();
    this.setMode('play');
    this.sound.play('fall');
    // The end of the story is made on the way up, so that it opens at once.
    if (home) void this.view.readyFinale(got.Finale, () => !!this.ride);
  }

  private slideTick(): void {
    const { run, show, bot } = this.ride!;
    stepSlide(run, bot ? bot(run) : this.controls.read().x);
    show.consume(run);
    this.slideHud!.hear(run);
    for (const e of run.events) {
      if (e.type === 'ring') this.sound.play('pearl', Math.min(14, e.chain - 1), e.gold ? 1.3 : 1);
      else if (e.type === 'miss') this.sound.play('tick');
      else if (e.type === 'splash') { this.sound.play('splash', 0, 1.3); this.sound.buzz(120); }
      else if (e.type === 'jump') this.sound.play('fall');
    }
  }

  private slideFrame(dt: number, render: boolean): void {
    const { run } = this.ride!;
    let alpha = 1;
    if (this.mode === 'play' && run.phase !== 'done') {
      this.acc = Math.min(this.acc + dt, DT * 5);
      while (this.acc >= DT) { this.slideTick(); this.acc -= DT; }
      alpha = this.acc / DT;
    }
    this.view.drawSlide(alpha, this.mode === 'pause' ? 0 : dt, render);
    this.slideHud!.update(run);
    if (this.mode === 'play' && run.phase === 'done') this.finishSlide();
  }

  private finishSlide(): void {
    const { run } = this.ride!;
    const { from, to, medals } = this.store.finish({ kind: 'slide', rings: ringShare(run), level: 0, won: true, stars: 0, score: 0, pearls: run.pearls });
    this.setMode('result');
    // The first time home, the story ends before anything is counted on screen.
    if (this.ride!.home) return this.screens.show('finale');
    this.screens.slideResult({ rings: run.caught, of: run.passed, best: run.best, pearls: run.pearls, ducks: run.ducks, from, to, medals });
  }

  /** The clean tub behind the last page, in whatever part of the screen the words leave free. */
  private stageFinale(words: HTMLElement | null, head?: HTMLElement): void {
    const got = parts.get('slide');
    if (!words || !this.view || !got) { this.ending = this.staging = undefined; return; }
    // Asked once on opening, with the title, and again when the words come out.
    if (this.ending || this.staging === words) return;
    this.staging = words;
    void this.view.readyFinale(got.Finale, () => !!this.ride).then(() => {
      if (this.staging !== words) return;
      // Until now the end of the ride stayed on screen.
      this.ride = undefined;
      this.ending = { show: this.view.finale(got.Finale), words, head: head! };
    });
    this.view.hurry();
  }

  private frameFinale(): void {
    const { show, words, head } = this.ending!, w = innerWidth, h = innerHeight;
    // The words hold their place before they show, so the picture does not jump when they come.
    const top = head.offsetTop + head.offsetHeight;
    if (w > h) show.frame(0, 0, words.offsetLeft / w, 1);
    else show.frame(0, top / h, 1, (words.offsetTop - top) / h);
  }

  private leaveFinale(to: 'journey' | 'river'): void {
    this.menu();
    this.screens.show(to);
  }

  /** Development only: the end of the story at once. */
  home(): void {
    if (!import.meta.env.DEV) return;
    this.setMode('result');
    this.screens.show('finale');
  }

  /** Development only: ride slide `n` of `rank` with a bot up to second `seconds`. */
  async slideForward(rank: number, n: number, kind: 'expert' | 'clumsy', seconds: number, home = false): Promise<void> {
    // Guarded so that the bots, which only tests and development use, stay out of the download.
    if (!import.meta.env.DEV) return;
    await parts.load('slide');
    this.view.slideScene = parts.get('slide')!.SlideShow;
    await this.view.readySlide(createSlide(slideFor(rank, n)), home);
    this.slide(rank, n, home);
    this.ride!.bot = slideBot(kind);
    const frames = Math.round(seconds * 60);
    for (let i = 0; i < frames; i++) {
      if (i < frames - 90 && this.ride) { this.slideTick(); continue; }
      this.frame(DT, false);
    }
    this.frame(DT);
  }

  pause(): void {
    if (this.mode !== 'play' || (this.ride ? this.ride.run.phase !== 'slide' : this.game.phase !== 'play')) return;
    this.setMode('pause');
    this.screens.show('pause');
  }

  resume(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    this.setMode('play');
  }

  /** Into the river, after waiting for both worlds: any stretch may be of either. */
  river(fresh: boolean): void {
    if (!this.view) return;
    const visit = this.screens.wait();
    void Promise.all([this.stage(1), this.stage(2), this.need('river')]).then((ok) => {
      if (visit !== this.screens.visit) return;
      if (!ok.every(Boolean)) return this.screens.idle();
      (document.activeElement as HTMLElement | null)?.blur();
      this.trip ??= new (parts.get('river')!.RiverTrip)({
        store: this.store, view: () => this.view, screens: this.screens, sound: this.sound, say: (text) => this.say(text),
        setMode: (mode) => this.setMode(mode), put: (game) => this.load(game.level, undefined, undefined, game),
        ready: (level) => { const world = worldNeeded(level); return !world || this.view.mounted(world, !!level.boss); },
        fetch: async (level) => { const world = worldNeeded(level); return !world || this.stage(world, !!level.boss); },
      });
      this.trip.begin(fresh);
    });
  }

  private finish(): void {
    if (this.trip?.active) return this.trip.finished(this.game, this.tracker.run);
    const g = this.game, won = g.phase === 'won', id = g.level.id, p = this.store.profile;
    const first = !Object.keys(p.stars).length;
    const closed = !!this.against && LEVELS.includes(g.level) && id > p.unlocked;
    // The stars of a level not yet open are paid when it opens: until then nobody remembers they were won.
    const pearls = earnedPearls(g, closed ? 3 : p.stars[String(id)] ?? 0), score = finalScore(g);
    const paths = g.choices.reduce((mask, path) => mask | (1 << path), 0);
    const { record, from, to, medals, prize } = this.store.finish({
      day: this.wave,
      kind: g.level.course ? 'course' : this.kinds.get(g.level) ?? 'level', offered: !this.against && g.level === this.offered, difficulty: g.difficulty, closed, splash: g.difficulty === 'splash', level: id, won, stars: g.stars, score, pearls, paths, choices: g.choices, pastHalf: g.flock.s > g.level.length / 2, run: this.tracker.run,
    });
    if (won && !this.against) this.offered = undefined;
    // Only a run that reached the end is worth racing.
    const run = won ? this.recorder.finish(g.level, g.difficulty, g, score, tacticBits(this.tactics)) : undefined;
    // The wave keeps a ghost of its own: run with other tactics, it is no rival for the course.
    if (run && this.wave) this.store.keepWave(this.wave, run);
    else if (run) this.store.keepGhost(ghostKey(g.level, LEVELS.includes(g.level)), run);
    if (won && first) keepStorage();
    this.setMode('result');
    const r = this.rival;
    // There is nothing to send back until the run received has been matched.
    const answers = !this.against || !beats(this.against.run, { n: g.flock.n, s: score });
    this.screens.result({ level: id, won, stars: g.stars, score, pearls, ducks: g.flock.n, record, from, to, medals, rival: r && { id: r.id, own: r.own, name: this.against ? this.against.nick || t('dare.mystery') : this.wave && t('wave.mine'), ducks: r.run.n, score: r.run.s, stale: r.stale },
      wave: this.wave ? { prize: !!prize } : undefined,
      send: run && answers && (g.level.course || LEVELS.includes(g.level)) ? { target: targetOf(g.level), run, back: !!this.against } : undefined });
    // While the result is read.
    void this.readyNext();
  }

  private tick(): void {
    const input = this.bot ? this.bot(this.game) : this.controls.read();
    step(this.game, input);
    this.tracker.watch(this.game);
    this.recorder.watch(this.game);
    // Twice a second is soon enough to say that a badge is yours.
    if (++this.steps % 30 === 0) this.announce();
    this.view.consume(this.game);
    const { events, combo } = this.game;
    this.sound.hear(events.list, events.length, combo);
    const buzz = vibration(events.list, events.length);
    if (buzz !== null) this.sound.buzz(buzz);
  }

  private announce(): void {
    for (const m of liveMedals(this.store.profile, this.tracker.run, LEVELS)) {
      const key = `${m.id}:${m.tier}`;
      if (this.told.has(key)) continue;
      this.told.add(key);
      this.hud.medal(m.id, m.tier);
    }
  }

  /** What the band should be playing, and the splashes of the closing bath. */
  private score(dt: number): void {
    const g = this.game, playing = this.mode === 'play' || this.mode === 'pause' || this.mode === 'lock';
    this.sound.wind(this.mode === 'play' && this.ride ? rush(this.ride.run) : 0);
    if (this.ride) { this.sound.scene(2, playing ? 2 : 1, this.mode === 'pause'); return; }
    if (this.mode === 'play' && g.phase === 'play') {
      let near = 0;
      const e = g.enemies;
      for (let i = 0; i < e.high; i++) if (e.alive[i] && e.s[i]! < g.flock.s + 35) near++;
      // Heat stays for a few seconds, so the drums do not stutter in and out.
      if (near > 60 || g.brutes.length || (g.boss && g.boss.mood !== 'waiting' && g.boss.mood !== 'beaten')) this.tense = 4;
      else this.tense -= dt;
    }
    this.sound.scene(g.level.world, !playing ? 0 : this.tense > 0 && g.phase === 'play' ? 2 : 1, this.mode === 'pause');
    const landed = this.view.splashes;
    if (landed > this.splashes) {
      this.sound.play('plop', landed % 8);
      if (landed % 7 === 0) this.sound.play('quack', landed % 5, 0.6);
    }
    this.splashes = landed;
  }

  /** One frame. `render: false` advances the show without paying for pixels (fast-forward). */
  frame(dt: number, render = true): void {
    if (this.ending) {
      this.frameFinale();
      if (render) this.view.drawFinale(dt);
      return;
    }
    if (this.ride && this.mode !== 'menu') {
      // Under the result the pool keeps bobbing.
      this.slideFrame(dt, render);
      return;
    }
    if (this.mode === 'menu') {
      // The flock keeps swimming behind the menu, weaving a little.
      this.acc = Math.min(this.acc + dt, DT * 5);
      while (this.acc >= DT) { step(this.game, { x: Math.sin(this.game.time * 0.5) * 1.6, formation: -1, avalanche: false }); this.view.consume(this.game); this.acc -= DT; }
      this.view.draw(this.game, this.acc / DT, dt, render, true);
      return;
    }
    if (this.mode === 'pause') { this.view.draw(this.game, 1, 0, render); return; }
    if (this.mode === 'lock') {
      this.trip!.frame(dt);
      this.view.draw(this.game, 1, dt, render);
      return;
    }
    let alpha = 1;
    if (this.mode === 'play' && this.game.phase === 'play') {
      // Hit-stop and slow motion change how many steps run, never the step.
      if (this.view.hitStop > 0) { this.hold = this.view.reducedMotion ? 0 : this.view.hitStop; this.view.hitStop = 0; }
      if (this.hold > 0) this.hold -= dt;
      else {
        this.acc = Math.min(this.acc + dt * this.view.timeScale, DT * 5);
        while (this.acc >= DT && this.game.phase === 'play') { this.tick(); this.acc -= DT; }
      }
      alpha = this.acc / DT;
    }
    this.view.draw(this.game, alpha, dt, render);
    this.hud.update(this.game);
    if (this.mode !== 'play') return;
    const phase = this.game.phase;
    this.skip.hidden = !(this.view.cascading && !this.view.cascadeDone);
    if (phase === 'won') {
      this.hud.show(false);
      if (this.trip?.active) { if ((this.endWait += dt) > 0.3) this.finish(); }
      else if (this.view.cascadeDone && (this.endWait += dt) > 0.5) this.finish();
    } else if (phase === 'lost' && (this.endWait += dt) > 1.1) this.finish();
  }

  /** The journey and the list of levels cover everything: drawing under them would only cost them frames. */
  private hidden3d(): boolean {
    return this.mode !== 'play' && (this.screens.name === 'journey' || this.screens.name === 'levels');
  }

  /** A panel hides most of the scene: half the frames are plenty, and the phone stays cool. */
  private covered(): boolean {
    return this.mode !== 'play' && this.screens.name !== 'finale' && this.screens.name !== 'home' && this.screens.name !== 'wardrobe';
  }

  run(): void {
    let owed = 0, rest = false;
    const loop = (now: number) => {
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : DT;
      this.last = now;
      this.controls.poll(this.mode === 'play' && !this.ride ? this.game : null, dt, this.mode === 'play' && this.ride ? EDGE : 0);
      // Before drawing and never after, or the player would see the emptied canvas flash.
      if (this.regrade) this.applyQuality();
      // Nothing is drawn or simulated behind the menu until its shaders are built.
      rest = this.covered() && !rest && !this.wiped;
      this.wiped = false;
      owed += dt;
      if (!rest && !this.hidden3d()) {
        if (this.view.ready || this.mode !== 'menu') this.frame(Math.min(0.1, owed));
        owed = 0;
      }
      this.score(dt);
      if (this.mode === 'play') this.quality.sample(dt, !this.ride && this.quiet(), this.view.gpuMs);
      else if (this.mode === 'result') this.quality.calm();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /** Nothing is close: a hitch from changing settings would cost the player nothing. */
  private quiet(): boolean {
    const { enemies, flock } = this.game;
    for (let i = 0; i < enemies.alive.length; i++) if (enemies.alive[i] && enemies.s[i]! < flock.s + 25) return false;
    return true;
  }

  /** Development only: play `level` with a bot up to second `seconds`, deterministically. */
  fastForward(level: number | Level, kind: BotKind, seconds: number, extra = 0, difficulty: Difficulty = 'normal'): void {
    if (!import.meta.env.DEV) return;
    this.store.profile.difficulty = difficulty;
    this.play(typeof level === 'number' ? levelById(level) ?? LEVELS[0]! : level);
    this.bot = createBot(kind);
    const frames = Math.round((seconds + extra) * 60);
    for (let i = 0; i < frames; i++) {
      // Only the last stretch needs to be seen; earlier frames just keep the sim and the effects going.
      if (i < frames - 180 && this.game.phase === 'play' && i < seconds * 60 - 180) { this.tick(); continue; }
      this.frame(DT, false);
    }
    this.frame(DT);
  }

  info(): Record<string, unknown> {
    const g = this.game;
    return { calls: this.view.drawCalls, triangles: this.view.triangles, ducks: g.flock.n, enemies: g.enemies.count, s: Math.round(g.flock.s), phase: g.phase, mode: this.mode, quality: this.quality.level };
  }
}
