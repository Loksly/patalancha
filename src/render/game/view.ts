/** Draws the sim. Reads its state and events; never decides anything. */
import { Color, Vector3, BufferGeometry, type ShaderMaterial } from 'three';
import { bruteScale } from '../../sim/combat';
import { AVALANCHE_REACH, AVALANCHE_SPEED } from '../../sim/constants';
import { Cause, Ev, type GameEvent } from '../../sim/events';
import { K_BRUTE, KINDS } from '../../sim/pools';
import type { Game } from '../../sim/state';
import { t } from '../../i18n';
import { Fx } from '../fx';
import { clock, Herd, toyMaterial } from '../materials';
import { bathBombGeometry, crownGeometry, duckGeometry, grimeGeometry, roleGeometry, type SkinId } from '../models';
import { BATHROOM, Stage, type Quality } from '../stage';
import { WAVE_HEIGHT, waveMesh } from '../wave';
import { Cascade } from './cascade';
import { Debris } from './debris';
import { Forge } from '../forge';
import { Labels } from './labels';
import { Scenery } from './scenery';
import type { TrailId } from '../../store/catalog';
import { dropColor, wakeColor } from '../trails';
import { bombPalette, Things } from './things';

const GRIME_COLOR = [new Color(0xc24bff), new Color(0xaab3c2), new Color(0xc9803f), new Color(0x57d98a), new Color(0xc24bff)];
const DUCK_YELLOW = new Color(0xffd60a), GOLD = new Color(0xffd23c), WHITE = new Color(1, 1, 1), PINK = new Color(0xff9ee0), BLUE = new Color(0x4fd0ff);
const GRIME_SCALE = [0.8, 0.74, 1.02, 0.95];
const DUCK_SCALE = [0.6, 1.02, 1.72];
/** Beyond this distance ahead of the flock, the Grime switches to its low-poly model. */
const FAR = 25;

export class GameView {
  readonly stage: Stage;
  private readonly fx: Fx;
  private readonly labels: Labels;
  private readonly rubber = toyMaterial();
  private readonly ducks: Herd;
  private readonly mates: Herd;
  private readonly crowns: Herd;
  private readonly roles: Herd[];
  private readonly near: Herd[];
  private readonly far: Herd[];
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
  private readonly things: Things;
  private readonly cascade: Cascade;
  private readonly debris = new Debris();
  private readonly forge = new Forge();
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
  private width = 1;
  private height = 1;
  /** Seconds of hit-stop requested by what just happened. */
  hitStop = 0;
  reducedMotion = false;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLElement, quality: Quality, mate: SkinId = 'classic') {
    this.stage = new Stage(canvas, BATHROOM, quality);
    this.stage.gl.info.autoReset = false;
    this.labels = new Labels(overlay);
    this.fx = new Fx(this.stage.field, quality === 'low' ? 0.5 : 1);
    const herd = (g: BufferGeometry, cap: number, shadows = true) => new Herd(g, this.rubber, cap, shadows);
    // What the menu does not show is sculpted afterwards.
    const later = (make: () => BufferGeometry, cap: number, shadows = true) => this.forge.later(herd(new BufferGeometry(), cap, shadows), make);
    this.ducks = herd(duckGeometry('classic'), 460);
    this.skin = mate;
    this.mates = herd(this.duck(mate), 140);
    this.model = herd(this.duck('classic'), 1);
    this.crowns = new Herd(crownGeometry(), toyMaterial({ metalness: 0.55, roughness: 0.2, rim: 0.35, bleed: 0.08 }), 110, false);
    this.roles = (['fireman', 'umbrella', 'whistle'] as const).map((r) => later(() => roleGeometry(r), 3));
    this.near = KINDS.map((k, i) => later(() => grimeGeometry(k, 'game'), i ? 320 : 900));
    this.far = KINDS.map((k, i) => later(() => grimeGeometry(k, 'far'), i ? 420 : 1500, false));
    this.brutes = later(() => grimeGeometry('gunk', 'hero'), 6);
    this.drops = new Herd(bathBombGeometry(0xffffff, 0xbff4ff, 'far'), toyMaterial({ bleed: 0.9 }), 600, false);
    this.wave.visible = false;
    this.scenery = new Scenery(this.rubber, this.forge);
    this.things = new Things(this.rubber);
    this.cascade = new Cascade(this.rubber, this.forge);
    this.stage.scene.add(
      this.scenery.group, this.things.group, this.cascade.group, this.fx.group, this.wave,
      ...this.herds().map((h) => h.mesh),
    );
  }

  private herds(): Herd[] {
    return [this.ducks, this.mates, this.crowns, ...this.roles, ...this.near, ...this.far, this.brutes, this.drops, this.model];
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
      return new Promise((done) => this.forge.work(() => void this.stage.compile().then(() => this.stage.warmGently()).then(done)));
    });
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
    this.things.load(game);
    this.cascade.load(game);
    this.stage.end.value = -(game.level.length + 2.5);
    this.camX = 0;
    this.zoom = 1;
    this.hop = this.lost = this.hitStop = 0;
    this.blast.age = 9;
    this.fx.trauma = 0;
    this.stage.field.clear(this.stage.gl);
    // Gate textures and buffers reach the GPU now, not on the first frame of play.
    if (this.warmUp) this.stage.warm();
    this.warmUp = true;
  }

  get cascadeDone(): boolean { return this.cascade.done; }
  get splashes(): number { return this.cascade.splashes; }
  get cascading(): boolean { return this.cascade.active; }
  skipCascade(): void { if (this.cascade.time > 0.4) this.cascade.skip(); }
  get drawCalls(): number { return this.stage.gl.info.render.calls; }
  get triangles(): number { return this.stage.gl.info.render.triangles; }

  /** To be called after every sim step, while its events are still there. */
  consume(game: Game): void {
    this.splats = Math.max(0, this.splats - 1.4);
    for (let i = 0; i < game.events.length; i++) this.react(game, game.events.list[i]!);
  }

  private react(game: Game, e: GameEvent): void {
    const x = e.x, z = -e.s, fx = this.fx;
    switch (e.type) {
      case Ev.Kill: {
        const kind = e.id, color = GRIME_COLOR[kind]!, cause = e.b as Cause;
        if (kind === K_BRUTE) {
          for (let k = 0; k < 5; k++) fx.bathBomb(x + (Math.random() - 0.5) * 3, z + (Math.random() - 0.5) * 3, 2.2, [0xc24bff, 0xff7ae0]);
          for (let k = 0; k < 22; k++) this.debris.throw(0, x + (Math.random() - 0.5) * 2, z + (Math.random() - 0.5) * 2, x, z, 8, 0.6);
          this.hitStop = 0.07;
        } else if (cause === Cause.Blast && this.blast.age < 0.3) {
          this.debris.throw(kind, x, z, this.blast.x, this.blast.z, 5 + this.blast.radius * 1.4, GRIME_SCALE[kind]!);
          if (this.splats++ < 14) fx.splat(x, 0.5, z, color);
        } else if (cause === Cause.Avalanche) {
          this.debris.carry(kind, x, z, AVALANCHE_SPEED, GRIME_SCALE[kind]! * 1.5);
          if (this.splats++ < 14) fx.splat(x, 0.5, z, color);
        } else if (this.splats++ < 10) fx.splat(x, 0.55, z, color, cause === Cause.Contact ? 1.15 : 0.95);
        break;
      }
      case Ev.Hit:
        if (e.b === Cause.Shot && e.id < 0) this.things.onHit(-e.id - 1);
        else if (e.b === Cause.Shot) { if (this.splats++ < 6) fx.sparkle(x, 1, z, WHITE); }
        else this.flashes.set(e.id, 1);
        break;
      case Ev.Blast: {
        // A kamikaze duck is a small pop, not a bath bomb: dozens can go off at once.
        if (e.a < 1.5) { fx.splat(x, 0.8, z, DUCK_YELLOW, 2.4); fx.sparkle(x, 0.8, z, GOLD); break; }
        let palette: [number, number] = [0x12c8ff, 0xb8f4ff];
        const block = game.blocks.findIndex((b) => b.type === 'bomb' && b.x === e.x && Math.abs(b.s - e.s) < 0.01);
        if (block >= 0) palette = bombPalette(block);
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
        if (this.debris.list.length < 200) this.debris.throw(4, x, z, game.flock.x, -game.flock.s + 2, 4, DUCK_SCALE[e.a]!);
        if (this.quackWait <= 0) { this.quackWait = 0.7; this.labels.pop(t('quack'), 'quack', x + (x < game.flock.x ? -1.3 : 1.3), 0.6, z, 0.7); }
        break;
      case Ev.DuckGain:
        this.labels.change(`+${e.a}`, 'gain');
        for (let k = 0; k < 10; k++) fx.bubble(x + (Math.random() - 0.5) * 2, 0.5, z + (Math.random() - 0.5) * 2, 0.35);
        break;
      case Ev.Merge:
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
        this.labels.pop(name, 'prize', x, 3, z - 10, 1.4);
        for (let k = 0; k < 6; k++) fx.sparkle(x + (Math.random() - 0.5) * 2, 1.4, z + (Math.random() - 0.5) * 2, GOLD);
        break;
      }
      case Ev.Shield:
        fx.sparkle(x, 1.4, z, BLUE);
        if (this.clonkWait <= 0) { this.clonkWait = 0.8; this.labels.pop(t('shield'), 'quack', x + 1.3, 0.8, z, 0.6); }
        break;
      case Ev.Pearl:
        fx.sparkle(x, 0.8, z, PINK);
        if (e.a > 1) this.labels.pop(`+${e.a}`, 'pearl', x, 2, z, 1);
        break;
      case Ev.Avalanche:
        this.fx.trauma = Math.min(1, this.fx.trauma + 0.6);
        this.labels.pop(t('avalanche'), 'shout', x, 7, z - 12, 1.2);
        break;
      case Ev.Combo:
        this.labels.pop(t('chainBonus', { n: e.a }), 'shout', x, 4, z - 7, 1.2);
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
      case Ev.Win:
        this.cascade.start(game, this.stage.camera, this.look);
        break;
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
    this.clonkWait -= dt;
    this.blast.age += dt;
    this.hop = Math.max(0, this.hop - dt);
    if (this.lost && (this.lostWait -= dt) <= 0) {
      this.labels.change(`−${this.lost}`, 'loss');
      this.lost = 0;
      this.lostWait = 0.35;
    }
    this.debris.update(dt);

    for (const h of this.herds()) h.begin();
    if (this.shown) this.drawModel(s);
    else {
      if (!this.cascade.active) this.drawFlock(game, alpha, s);
      this.drawDrops(game, alpha);
    }
    this.drawGrime(game, alpha, fx, s);
    this.drawDebris();
    this.drawWave(game);
    this.cascade.update(game, dt, time, this.fx, this.ducks, this.mates);
    for (const h of this.herds()) {
      h.commit();
      h.mesh.visible = h.mesh.count > 0;
    }

    this.labels.begin(this.width, this.height);
    const portrait = this.stage.camera.aspect < 0.9;
    this.camX += (fx - this.camX) * Math.min(1, dt * 6);
    const wide = Math.max(0, Math.min(0.28, (f.halfD - 1.4) / 9));
    this.zoom += (1 + wide - this.zoom) * Math.min(1, dt * 2);
    // Behind the menu the flock swims closer, in the part of the screen the panel leaves free.
    const rel = showcase ? (portrait ? 0.6 : -1.6) : portrait ? 0.4 : -1.2;
    this.fx.update(dt);
    const trauma = this.reducedMotion ? 0 : this.fx.trauma;
    this.stage.frame(-s - rel, this.camX, trauma, time, showcase ? 0.72 : this.zoom);
    this.look.set(this.camX * 0.2, 0, -s - rel - (portrait ? 7 : 8.5));
    const camera = this.stage.camera;
    if (this.shown) this.closeUp(s);
    camera.updateMatrixWorld();
    if (this.cascade.active) this.cascade.aim(camera);

    this.things.group.visible = !(this.cascade.active && this.cascade.time > 0.7);
    if (game.level.id === 0) this.things.group.visible = false;
    this.scenery.update(s, time, game.level.length - 4);
    this.things.draw(game, s, time, dt, this.labels, camera);
    if (!this.shown) this.tags(game, fx, s);
    this.cascade.labels(game, this.labels, camera);
    this.labels.end(dt, camera);
    if (render) { this.stage.gl.info.reset(); this.stage.render(-s, dt); }
    else this.stage.field.update(this.stage.gl, -s, dt);
  }

  private tags(game: Game, fx: number, s: number): void {
    const camera = this.stage.camera, f = game.flock, e = game.enemies;
    if (this.cascade.active || game.level.id === 0) return;
    if (f.n > 0) this.labels.count(f.n, this.lost > 0, this.hop, fx, 1.6, -s - f.halfD - 0.9, camera);
    for (const i of game.brutes) {
      const ahead = e.s[i]! - s;
      if (ahead > 48) continue;
      const scale = this.bruteShown.get(i) ?? bruteScale(e.hp[i]!);
      this.labels.tag(`brute${i}`, String(Math.ceil(e.hp[i]!)), 'hp brute', e.x[i]!, scale * 1.25 + 0.5, -e.s[i]!, camera, 1 + e.flash[i]! * 0.12);
    }
  }

  private drawFlock(game: Game, alpha: number, s: number): void {
    const b = game.bodies, f = game.flock, time = this.time, lean = Math.max(-0.35, Math.min(0.35, -f.vx * 0.04));
    const field = this.stage.field, moving = game.phase === 'play';
    let captain = -1, lead = -Infinity;
    for (let i = 0; i < b.count; i++) if (!b.tier[i] && !b.role[i] && b.os[i]! > lead) { lead = b.os[i]!; captain = i; }
    for (let i = 0; i < b.count; i++) {
      const tier = b.tier[i]!, id = b.id[i]!, role = b.role[i]!;
      const x = b.px[i]! + (b.x[i]! - b.px[i]!) * alpha, z = -(b.ps[i]! + (b.s[i]! - b.ps[i]!) * alpha);
      const bob = Math.sin(time * 6 + id * 2.4);
      const age = game.time - b.born[i]!;
      const pop = age < 0.35 ? (age < 0.05 ? 0.6 : 1 + Math.sin((age / 0.35) * Math.PI) * 0.4) : 1;
      const delay = Math.max(0, Math.min(1, (0.55 - this.hop) * 4 - Math.abs(z + s) * 0.25));
      const jump = this.hop > 0 ? Math.sin(Math.min(1, delay) * Math.PI) * 0.65 : 0;
      let flash = this.flashes.get(id) ?? 0;
      if (flash) { flash -= 0.09; if (flash <= 0) this.flashes.delete(id); else this.flashes.set(id, flash); }
      // Now and then one of them looks back at whoever is playing.
      const turn = Math.max(0, Math.sin(time * 0.55 + id * 1.7) - 0.93) / 0.07;
      const peek = id % 11 === 3 ? Math.min(1, turn * 2) * 2.7 : 0;
      const yaw = Math.sin(time * 1.7 + id) * 0.13 + lean * 0.7 + peek;
      const size = DUCK_SCALE[tier]! * (role ? 1.4 : 1) * pop;
      const squash = 1 + bob * 0.055 + jump * 0.2 + flash * -0.2;
      const herd = role ? this.roles[role - 1]! : !tier && (id % 5 === 4 || i === captain) ? this.mates : this.ducks;
      herd.put(x, bob * 0.045 + jump, z, yaw, Math.cos(time * 5 + id) * 0.07, lean + bob * 0.04, size, size * squash, this.reducedMotion ? 0 : Math.max(0, flash) * 0.8);
      if (tier === 2) this.crowns.put(x, bob * 0.045 + jump, z, yaw, 0, lean, size, size * squash);
      if (moving && (i + this.frameCount) % 3 === 0) field.foam(x, z + size * 0.6, size * 0.55, 0.075);
      const dye = moving && (i + this.frameCount) % 12 === 0 ? wakeColor(this.trail, i, this.time) : null;
      if (dye) field.dye(x, z + size * 0.8, size * 0.7, dye, 0.35);
    }
  }

  private drawGrime(game: Game, alpha: number, fx: number, s: number): void {
    const e = game.enemies, time = this.time;
    for (let i = 0; i < e.high; i++) {
      if (!e.alive[i]) continue;
      const es = e.ps[i]! + (e.s[i]! - e.ps[i]!) * alpha, ahead = es - s;
      if (ahead < -12 || ahead > 80) continue;
      const x = e.px[i]! + (e.x[i]! - e.px[i]!) * alpha, z = -es, p = e.phase[i]!, kind = e.kind[i]!;
      const moving = e.awake[i] && e.door[i]! < 0;
      const beat = time * (moving ? (kind === 1 ? 11 : 7) : 3) + p * 3;
      const hop = Math.abs(Math.sin(beat));
      // They look at the flock as it closes in: their faces carry the comedy.
      const yaw = Math.max(-0.8, Math.min(0.8, Math.atan2(fx - x, Math.max(2, ahead)))) + Math.sin(p) * 0.18;
      if (kind === K_BRUTE) {
        const target = bruteScale(e.hp[i]!), shown = this.bruteShown.get(i) ?? target;
        const scale = shown + (target - shown) * 0.2;
        this.bruteShown.set(i, scale);
        const stomp = Math.abs(Math.sin(time * (moving ? 4 : 2)));
        this.brutes.put(x, stomp * 0.25, z, yaw, -e.flash[i]! * 0.08, Math.sin(time * 4) * 0.07, scale, scale * (0.92 + stomp * 0.13), e.flash[i]! * 0.045);
        if (moving && this.frameCount % 4 === 0) this.stage.field.foam(x, z, scale * 0.9, 0.12);
        continue;
      }
      const size = GRIME_SCALE[kind]! * (0.9 + 0.2 * Math.abs(Math.sin(p * 5)));
      const herd = ahead > FAR ? this.far[kind]! : this.near[kind]!;
      herd.put(x, hop * (moving ? 0.22 : 0.06), z, yaw, 0, Math.sin(beat) * 0.12, size, size * (0.9 + hop * 0.2), e.flash[i]! * (this.reducedMotion ? 0 : 0.7));
      if (moving && ahead < FAR && (i + this.frameCount) % 9 === 0) this.stage.field.foam(x, z, 0.45, 0.07);
    }
  }

  private drawDrops(game: Game, alpha: number): void {
    const u = game.bullets, size = 0.15 * Math.min(1.7, 1 + game.flock.damage * 0.3);
    for (let i = 0; i < u.alive.length; i++) {
      if (!u.alive[i]) continue;
      this.drops.put(u.x[i]!, 0.7, -(u.ps[i]! + (u.s[i]! - u.ps[i]!) * alpha), 0, 0, 0, size, size);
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
      if (d.y < -1.5) continue;
      (d.kind === 4 ? this.ducks : grime[d.kind]!).put(d.x, d.y, d.z, d.yaw, d.pitch, 0, shrink);
    }
  }

  private drawWave(game: Game): void {
    this.wave.visible = game.wave > 0;
    if (!this.wave.visible) return;
    const front = -(game.waveFrom + game.wave);
    // Rises fast, sinks into the water at the end of its reach.
    const swell = Math.min(1, game.wave / 5) * Math.min(1, (AVALANCHE_REACH - game.wave) / 6);
    this.wave.position.z = front;
    (this.wave.material as ShaderMaterial).uniforms.uSwell!.value = swell;
    if (this.frameCount % 3 === 0) for (let x = -3.5; x <= 3.5; x += 1.75) this.stage.field.foam(x + Math.random() - 0.5, front + 3, 0.8, 0.25);
    if (swell < 0.2) return;
    for (let i = 0; i < 5; i++) this.fx.spray((Math.random() - 0.5) * 9, WAVE_HEIGHT * swell, front - 0.8, -AVALANCHE_SPEED * 0.6);
  }
}
