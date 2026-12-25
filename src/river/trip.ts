/**
 * One sitting on the river: from the water to the lock and on to the next stretch, or to the end. Every
 * lock is saved the moment the flock arrives; what follows is only the show.
 */
import type { Sound } from '../audio/sound';
import { t } from '../i18n';
import { LEVELS } from '../levels';
import { arrived, choose, cross, newRun, offer, startStretch, stretchOf } from '../levels/river';
import { beatenBosses, endRiver, keepRiver, noteStretch } from '../progress/river';
import { award, type Medal, type RunStats } from '../progress';
import { toneOf } from '../render/materials';
import type { GameView } from '../render/game/view';
import type { Game } from '../sim/state';
import type { Level } from '../sim/types';
import { tacticBits, tacticSlots } from '../sim/tactics';
import type { Store } from '../store';
import type { Door, RiverRun } from '../store/river';
import type { Screens } from '../ui/screens';
import { createFoam } from './foam';
import { RiverShow } from './show';
import './river.css';

export interface Host {
  store: Store;
  view: () => GameView;
  screens: Screens;
  sound: Sound;
  say: (text: string) => void;
  setMode: (mode: 'play' | 'lock' | 'result' | 'menu') => void;
  /** Put this game in the water, without changing what the app is doing. */
  put: (game: Game) => void;
  /** Whether a level can go in the water at once; `fetch` gets it there, and says false if it cannot. */
  ready: (level: Level) => boolean;
  fetch: (level: Level) => Promise<boolean>;
}

type Phase = 'close' | 'bank' | 'wait' | 'rise' | 'open' | 'sea';
/** How long each part of the lock lasts: four seconds in all, not counting the choosing. */
const CLOSE = 0.5, BANK = 1.8, LANDED = 1.6, RISE = 0.95, FOAM = 0.4, OPEN = 0.9;

export class RiverTrip {
  private run?: RiverRun;
  private phase: Phase = 'close';
  private time = 0;
  private arrivedWith = 0;
  private plops = 0;
  private readonly medals: Medal[] = [];
  private readonly show = new RiverShow();
  private readonly foam = createFoam();
  /** There is a river in the water: what the app books goes here. */
  active = false;
  /** What the last change of stretch took, in milliseconds, under the foam. */
  stall = 0;

  constructor(private readonly host: Host) {
    document.body.append(this.foam.node);
  }

  private get profile() { return this.host.store.profile; }
  private bosses() { return beatenBosses(this.profile, LEVELS); }

  /** Take up the river left half way, or begin one; `fresh` closes and pays the old one first. */
  begin(fresh: boolean): void {
    const p = this.profile;
    if (fresh && p.river.run) {
      const paid = endRiver(p, p.river.run);
      this.host.say(t('river.paid', { p: paid.pearls, f: paid.feathers }));
    }
    const run = p.river.run ?? newRun(Math.floor(Math.random() * 0x100000000), p.difficulty, tacticBits(p.tactics.slice(0, tacticSlots(p.unlocked))), p.river.best.safe);
    this.medals.length = 0;
    this.keep(run);
    // Closed with the sea already reached, or with a door still to choose.
    if (arrived(run)) this.end();
    else if (run.choosing) this.ask();
    else this.sail();
  }

  private keep(run: RiverRun): void {
    this.run = run;
    keepRiver(this.profile, run);
    this.host.store.save();
  }

  /** The level of the stretch about to be swum. */
  private get ahead(): Level { return stretchOf(this.run!.seed, this.run!.stretch + 1, this.bosses()).level; }

  private sail(): void {
    const launch = () => {
      this.load();
      this.host.screens.hide();
      this.host.setMode('play');
    };
    const level = this.ahead;
    if (this.host.ready(level)) return launch();
    const visit = this.host.screens.wait();
    void this.host.fetch(level).then((ok) => {
      if (visit !== this.host.screens.visit) return;
      if (ok) launch();
      else this.host.screens.idle();
    });
  }

  private load(): void {
    const run = this.run!, started = performance.now();
    this.show.reset();
    this.host.view().setAside(this.show);
    this.host.put(startStretch(run, this.bosses()));
    this.active = true;
    this.stall = performance.now() - started;
    this.host.say(t('river.stretchN', { n: run.stretch + 1 }));
  }

  /** The run in the water is over, one way or the other. */
  finished(game: Game, stats: RunStats): void {
    this.medals.push(...noteStretch(this.profile, stats, LEVELS));
    if (game.phase !== 'won') return this.end(game);
    const next = cross(this.run!, game);
    this.arrivedWith = next.safe - this.run!.safe;
    this.keep(next);
    // The lock gives time to fetch what the next stretch needs.
    void this.host.fetch(this.ahead);
    this.show.arrive(game, this.arrivedWith);
    this.foam.fit();
    this.phase = 'close';
    this.time = this.plops = 0;
    this.host.setMode('lock');
    this.host.sound.play('splash');
  }

  private ask(): void {
    const run = this.run!, next = stretchOf(run.seed, run.stretch + 1, this.bosses()), last = stretchOf(run.seed, run.stretch, this.bosses());
    this.host.screens.lock({
      stretch: run.stretch, safe: run.safe, doors: offer(run), harder: toneOf(next.life) > toneOf(last.life),
      pick: (door: Door) => this.pick(door),
    });
  }

  private pick(door: Door): void {
    const chosen = choose(this.run!, door);
    if (chosen === this.run) return;
    this.keep(chosen);
    this.host.sound.play('pearl', 8);
    // Chosen from the menu, after closing the game in the lock: straight into the water.
    if (!this.active) return this.sail();
    this.host.screens.hide();
    this.foam.fit();
    this.to('rise');
  }

  private to(phase: Phase): void {
    this.phase = phase;
    this.time = 0;
    if (phase === 'rise') this.host.sound.play('fall');
  }

  /** While the app is in the lock, every frame. */
  frame(dt: number): void {
    const show = this.show, run = this.run!;
    this.time += dt;
    const time = this.time;
    this.clearPanel(dt);
    if (this.phase === 'close') {
      show.shut.back = time / CLOSE;
      if (time >= CLOSE) this.to('bank');
    } else if (this.phase === 'bank') {
      show.jump = Math.min(1, time / LANDED);
      const safe = run.safe - this.arrivedWith + Math.round(this.arrivedWith * show.jump);
      show.caption = t('river.safe', { n: safe });
      if (run.mark > 0 && safe > run.mark && run.safe - this.arrivedWith <= run.mark && show.record < 0) {
        show.record = 0;
        show.cheer = t('river.buoy');
        this.host.sound.play('quack', 4);
      }
      if (time < LANDED && time > (this.plops + 1) * 0.14) this.host.sound.play('plop', this.plops++ % 8);
      if (time < BANK) return;
      if (arrived(run)) this.end();
      else if (run.choosing) { this.to('wait'); this.ask(); } else this.to('rise');
    } else if (this.phase === 'rise') {
      show.rise = Math.min(1, time / 0.7);
      this.foam.node.classList.toggle('on', time >= FOAM);
      // Under the foam until the next stretch is ready.
      if (time < RISE || !this.host.ready(this.ahead)) return;
      // Hidden under the foam, which the browser keeps painting whatever this takes.
      this.load();
      show.opening = true;
      this.to('open');
    } else if (this.phase === 'open') {
      this.foam.node.classList.remove('on');
      show.shut.front = Math.max(0, 1 - Math.max(0, time - 0.2) / (OPEN - 0.3));
      if (time < OPEN) return;
      this.host.setMode('play');
    }
  }

  /** While the doors are up, move the lock into the part of the screen the panel leaves free. */
  private clearPanel(dt: number): void {
    const panel = this.phase === 'wait' ? document.querySelector<HTMLElement>('.screen.lock .panel') : null;
    let x = 0, y = 0;
    if (panel) {
      const wide = innerWidth / innerHeight >= 1.25, box = panel.getBoundingClientRect();
      if (wide) x = Math.max(0, (innerWidth - box.left) / innerWidth) * 0.45;
      else y = Math.max(0, (innerHeight - box.top) / innerHeight) * 0.45;
    }
    const s = this.show.shift, k = Math.min(1, dt * 6);
    s.x += (x - s.x) * k;
    s.y += (y - s.y) * k;
  }

  private end(game?: Game): void {
    const p = this.profile, run = this.run!, from = p.feathers, reached = arrived(run);
    const paid = endRiver(p, run, game);
    this.medals.push(...award(p, LEVELS));
    this.host.store.save();
    this.phase = 'sea';
    this.show.party = reached;
    this.active = false;
    this.host.setMode('result');
    this.host.screens.riverEnd({ ...paid, arrived: reached, picks: run.picks, from, to: p.feathers, medals: [...this.medals] });
    if (reached) this.host.sound.play('quack', 2);
  }

  /** Something else is going into the water. The run stays as the last lock left it. */
  leave(): void {
    if (!this.run) return;
    this.run = undefined;
    this.active = false;
    this.foam.node.classList.remove('on');
    this.host.view().setAside(undefined);
  }
}
