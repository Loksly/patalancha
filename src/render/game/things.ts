/** Gates, blocks, hazards, doors, pearls and the finish arch, read from the sim state each frame. */
import { Group, InstancedMesh, Matrix4, Mesh, type BufferGeometry, type Material, type MeshStandardMaterial, type Object3D, type PerspectiveCamera, type Texture } from 'three';
import { Batch } from '../batch';
import type { Stock } from '../../sim';
import type { Block, Game, Gate } from '../../sim/state';
import type { HordeItem, JacuzziItem } from '../../sim/types';
import { lang, t } from '../../i18n';
import { decorGeometry } from '../decor';
import { POWDER } from '../fx';
import type { Forge } from '../forge';
import type { Recipe } from '../recipes';
import { GateSet, iconTexture, TONES, type GateDraw, type GateIcon, type GateTone, type Picture } from '../gate';
import { Herd } from '../materials';
import { bathBombGeometry } from '../models';
import { brushGeometry, doorGeometry, drainParts, finishGroup, pearlGeometry, toyBoxGeometry } from '../props';
import { poolGroup } from '../pool';
import { Shelf } from '../shelf';
import type { Labels } from './labels';
import type { Offset } from './track';

/** By place, so a bomb keeps its colour when a path stops being a preview. */
export const bombPalette = (s: number): [number, number] => POWDER[Math.floor(s) % POWDER.length]!;

export type Place = (s: number) => Offset;
const HERE: Offset = { x: 0, y: 0 };
/** How far ahead a gate starts to say whether it is the one. */
const AIM_FROM = 30;
const SOAP = 0xff9ccf;
/** How many blocks, brushes and drains may be on screen at once. */
const LOOSE = 128, DRAINS = 24;
/** A stock that is only there to be seen, and where to put it. */
export interface Shown { stock: Stock; at: Place }

export class Things {
  readonly group = new Group();
  private readonly gates: GateSet;
  private readonly pearls: Herd;
  /** The doors and jacuzzis of the level, by item: a path shares them with its preview. */
  private readonly nodes = new Map<HordeItem | JacuzziItem, Object3D>();
  private readonly doors = new Shelf<Mesh>();
  private readonly pools = new Shelf<Group>();
  /** Every gate of the level, in order, and the first whose picture may not be painted yet. */
  private coming: Gate[] = [];
  private next = 0;
  private readonly drain = drainParts();
  private readonly swirls = loose(...this.drain.swirl);
  private readonly arrows = loose(...this.drain.arrows);
  /** Blocks, brushes and drain rings, each lot drawn at once: the real ones, which cast shadows, and the previewed. */
  private batches: Batch[] = [];
  private shapes: BufferGeometry[] = [];
  private finish?: Group;
  /** Arches already made, by what they say. */
  private readonly arches = new Map<string, Group>();
  private readonly props = new Group();
  /** Seconds since a gate was used or a block was hit. */
  private readonly collapsed = new Map<Gate, number>();
  private readonly hit = new Map<Block, number>();
  /** How much each gate near is shown as the one that would be crossed, or as the one that would not. */
  private readonly aims = new Map<Gate, number>();
  private readonly geometry = new Map<string, BufferGeometry>();
  /** Set where the lane is not flat: where something `x` across it at `s` really sits. */
  wrap?: (s: number, x: number) => { x: number; y: number } | null;
  /** The world's own pool, if it has one. */
  bath?: (w: number, length: number) => Group;

  /** `upload` sends a texture to the GPU at once. */
  constructor(private readonly rubber: MeshStandardMaterial, upload: (t: Texture) => void) {
    this.gates = new GateSet(rubber, upload);
    this.pearls = new Herd(pearlGeometry(), rubber, 160, false);
    this.swirls.renderOrder = 1;
    this.group.add(this.gates.group, this.pearls.mesh, this.swirls, this.arrows, this.props);
  }

  private shape(key: string, make: () => BufferGeometry): BufferGeometry {
    let g = this.geometry.get(key);
    if (!g) this.geometry.set(key, (g = make()));
    return g;
  }

  /** Has everything a level may hold sculpted ahead of the first that does. */
  order(forge: Forge): void {
    const later = (key: string, recipe: Recipe) => forge.order(recipe, (g) => { if (this.geometry.has(key)) g.dispose(); else this.geometry.set(key, g); }, false);
    later('box', ['toybox']);
    later('brush', ['brush']);
    later('soap', ['decor', 'soap', SOAP]);
    for (const palette of POWDER) later(`bomb${palette[0]}`, ['bathbomb', ...palette]);
  }

  /** One jacuzzi put by: all share its shaders, so the first level with one does not build them. */
  prepare(): void { this.dig({ t: 'jacuzzi', s: 0, x: 0, w: 4.6, length: 12 }).visible = false; }

  load(game: Game, ghosts: readonly Stock[]): void {
    // What stands in a level is put away, not thrown away.
    for (const o of this.props.children) o.visible = false;
    this.doors.reset();
    this.pools.reset();
    this.nodes.clear();
    this.gates.clear();
    this.collapsed.clear();
    this.hit.clear();
    this.aims.clear();
    this.charged.clear();
    this.world = game.level.world;
    // Built now, so nothing is sculpted in the middle of play.
    const wanted = new Set<BufferGeometry>();
    for (const stock of [game, ...ghosts]) {
      for (const b of stock.blocks) wanted.add(this.shapeOf(b));
      for (const h of stock.hazards) wanted.add(h.type === 'drain' ? this.drain.ring : this.shape('brush', brushGeometry));
      for (const item of stock.pending) if (item.t === 'horde' && item.door) this.hang(item).visible = false;
      for (const { item } of stock.baths) this.dig(item).visible = false;
    }
    this.coming = [game, ...ghosts].flatMap((stock) => stock.gates).sort((a, b) => a.s - b.s);
    this.next = 0;
    // The same again needs nothing new.
    if (wanted.size !== this.shapes.length || this.shapes.some((g) => !wanted.has(g))) this.batch([...wanted]);
    const text = t('finish');
    this.finish = this.arches.get(text) ?? finishGroup(this.rubber, text);
    this.finish.visible = true;
    this.arches.set(text, this.finish);
    this.props.add(this.finish);
  }

  private batch(shapes: BufferGeometry[]): void {
    for (const b of this.batches) { this.group.remove(b.mesh); b.dispose(); }
    this.shapes = shapes;
    this.batches = shapes.length === 0 ? [] : [true, false].map((real) => new Batch(shapes, this.rubber, LOOSE, real));
    for (const b of this.batches) {
      b.mesh.receiveShadow = true;
      this.group.add(b.mesh);
    }
  }

  /** Puts one of the shapes among the real or the previewed; a shape not seen at load remakes the batches. */
  private put(shape: BufferGeometry, real: boolean, x: number, y: number, z: number, yaw: number, roll: number, s: number, sy = s): void {
    let i = this.shapes.indexOf(shape);
    if (i < 0) this.batch([...this.shapes, shape]), (i = this.shapes.length - 1);
    this.batches[real ? 0 : 1]!.part(i).put(x, y, z, yaw, 0, roll, s, sy);
  }

  private world = 1;
  /** Last value seen on each charge gate, and how long ago it went up. */
  private readonly charged = new Map<Gate, { value: number; since: number }>();

  /** A charge gate kicks every time its number goes up. */
  private kick(gate: Gate, dt: number): number {
    let c = this.charged.get(gate);
    if (!c) this.charged.set(gate, (c = { value: gate.value, since: 1 }));
    if (gate.value !== c.value) {
      // Not restarted while the last kick is still swelling, or a stream of droplets would freeze it at the top.
      if (c.since > 0.16) c.since = 0;
      c.value = gate.value;
    }
    c.since += dt;
    return c.since < 0.16 ? Math.sin((c.since / 0.16) * Math.PI) * 0.16 : 0;
  }

  hideFinish(): void { if (this.finish) this.finish.visible = false; }

  onHit(block: Block): void { this.hit.set(block, 0); }

  private shapeOf(b: Block): BufferGeometry {
    if (b.type === 'box') return this.shape('box', toyBoxGeometry);
    if (b.type === 'soap') return this.shape('soap', () => decorGeometry('soap', SOAP));
    const palette = bombPalette(b.s);
    return this.shape(`bomb${palette[0]}`, () => bathBombGeometry(...palette, 'game'));
  }

  private gateDraw(gate: Gate, grow: number, at: Offset): GateDraw {
    const op = gate.item.op;
    let tone: GateTone = 'good', label: string | Picture;
    if (op.k === 'upgrade' || op.k === 'role') {
      tone = 'power';
      const icon: GateIcon = op.k === 'upgrade' ? op.up : op.role;
      const word = t(op.k === 'upgrade' ? `up_${op.up}` : `role_${op.role}`);
      label = { key: `${lang}:${icon}`, paint: () => iconTexture(icon, word, TONES.power[2]) };
    } else if (op.k === 'weapon') {
      tone = 'weapon';
      const icon = op.weapon, word = t(`weapon_${op.weapon}`);
      label = { key: `${lang}:${icon}`, paint: () => iconTexture(icon, word, TONES.weapon[2]) };
    } else {
      const value = op.k === 'add' ? gate.value : op.v;
      label = op.k === 'mul' ? `×${value}` : op.k === 'div' ? `÷${value}` : value < 0 ? `−${-value}` : `+${value}`;
      if (op.k === 'div' || (op.k === 'add' && value < 0)) tone = 'bad';
    }
    return { x: gate.x + at.x, y: at.y, z: -gate.s, width: gate.item.w - 0.18, tone, grow, label };
  }

  /** `at` places what exists in the sim; `ghosts` are the paths shown but not (or not yet) taken. */
  draw(game: Game, s: number, time: number, dt: number, labels: Labels, camera: PerspectiveCamera, at: Place, ghosts: readonly Shown[]): void {
    this.gates.begin();
    this.pearls.begin();
    for (const node of this.nodes.values()) node.visible = false;
    for (const b of this.batches) b.begin();
    this.swirls.count = this.arrows.count = 0;
    this.aim(game, dt);
    this.stock(game, at, s, time, dt, labels, camera, game);
    for (const g of ghosts) this.stock(g.stock, g.at, s, time, dt, labels, camera);
    this.paintAhead(s);
    this.gates.commit();
    for (const b of this.batches) b.commit();
    for (const m of [this.swirls, this.arrows]) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
    }

    for (const horde of game.hordes) {
      const item = horde.item;
      if (!item.door) continue;
      const mesh = this.door(item, at, horde.open ? dt : 0);
      mesh.visible = mesh.position.y > at(item.s).y - 2.1 && item.s - s > -10;
    }
    for (const g of ghosts) {
      for (const item of g.stock.pending) if (item.t === 'horde' && item.door) this.door(item, g.at, 0).visible = item.s - s < 70 && item.s - s > -10;
    }

    this.pearls.commit();
    this.pearls.mesh.visible = this.pearls.mesh.count > 0;
    if (this.finish) {
      const o = at(game.level.length + 1);
      this.finish.position.set(o.x, o.y, -game.level.length - 1);
      this.finish.visible = game.level.length - s < 80;
    }
  }

  /** The door of a horde, made at load. */
  private hang(item: HordeItem): Object3D {
    const door = this.doors.take(0, () => {
      const m = new Mesh(this.shape('door', doorGeometry), this.rubber);
      m.castShadow = true;
      this.props.add(m);
      return m;
    });
    door.scale.set(Math.min(item.w + 0.6, 9), 1.15, 1.2);
    door.userData.depth = 0;
    this.nodes.set(item, door);
    return door;
  }

  /** The jacuzzi of an item, made at load: it has shaders of its own. */
  private dig(item: JacuzziItem): Object3D {
    const { w, length } = item, pool = this.pools.take(`${this.world} ${w} ${length}`, () => {
      const g = this.bath?.(w, length) ?? poolGroup(w, length, this.rubber, this.world === 2);
      this.props.add(g);
      return g;
    });
    this.nodes.set(item, pool);
    return pool;
  }

  /** Sinks under the water once `sinking`. */
  private door(item: HordeItem, at: Place, sinking: number): Object3D {
    const mesh = this.nodes.get(item) ?? this.hang(item), o = at(item.s - 0.8);
    mesh.userData.depth = Math.max(-2.2, (mesh.userData.depth as number) - sinking * 5);
    mesh.position.set(item.x + o.x, o.y + (mesh.userData.depth as number), -(item.s - 0.8));
    return mesh;
  }

  /** Which of the next gates the middle of the flock is heading for: that one lights up and the rest go dim. */
  private aim(game: Game, dt: number): void {
    const { x, s } = game.flock, ease = Math.min(1, dt * 14);
    let row = s + AIM_FROM;
    for (const gate of game.gates) if (!gate.used && gate.s > s && gate.s < row) row = gate.s;
    const inside = (gate: Gate) => Math.abs(x - gate.x) <= gate.item.w / 2, next = game.gates.filter((gate) => !gate.used && gate.s === row);
    const any = next.some(inside);
    for (const gate of next) this.aims.set(gate, this.aims.get(gate) ?? 0);
    for (const [gate, was] of this.aims) {
      const to = gate.s !== row || gate.used ? 0 : inside(gate) ? 1 : any ? -1 : 0;
      this.aims.set(gate, was + (to - was) * ease);
    }
  }

  /** Paints the pictures of the gates on their way, one a frame, before they are seen. */
  private paintAhead(s: number): void {
    for (; this.next < this.coming.length; this.next++) {
      const gate = this.coming[this.next]!;
      if (gate.s > s + 130) return;
      const { label } = this.gateDraw(gate, 1, HERE);
      if (typeof label !== 'string' && this.gates.ready(label)) { this.next++; return; }
    }
  }

  /** `game` is given for the real stock only: it alone is used up, hit and labelled. */
  private stock(stock: Stock, at: Place, s: number, time: number, dt: number, labels: Labels, camera: PerspectiveCamera, game?: Game): void {
    for (const gate of stock.gates) {
      const ahead = gate.s - s;
      if (ahead < -9 || ahead > 62) continue;
      let grow = 1;
      if (gate.used && game) {
        // The one that was crossed pops at once; its twin folds away.
        const since = (this.collapsed.get(gate) ?? (Math.abs(game.flock.x - gate.x) <= gate.item.w / 2 && ahead > -1 ? 1 : 0)) + dt;
        this.collapsed.set(gate, since);
        grow = Math.max(0, 1 - since * 4);
      }
      const o = at(gate.s);
      if (game && gate.item.charge && !gate.used) grow += this.kick(gate, dt);
      if (grow > 0) this.gates.put({ ...this.gateDraw(gate, grow, o), aim: game && this.aims.get(gate) });
      if (game && gate.item.charge && !gate.used && ahead < 40) labels.tag(`charge${gate.item.s}:${gate.item.x}`, '▲', 'charge', gate.x + o.x, o.y + 2.75 + Math.sin(time * 6) * 0.12, -gate.s, camera);
    }

    for (const b of stock.blocks) {
      const ahead = b.s - s;
      if (!b.alive || ahead < -10 || ahead > 70) continue;
      const o = at(b.s), i = b.s;
      const since = this.hit.get(b) ?? 1;
      this.hit.set(b, since + dt);
      const wobble = since < 0.2 ? Math.sin(since * 50) * (0.2 - since) : 0;
      const fuse = b.fuse > 0 ? 0.25 : 0;
      let y = o.y, yaw = 0, roll = 0, scale = 1 + wobble * 0.7, high = scale;
      if (b.type === 'bomb') {
        scale = high = 1 + wobble * 0.8 + fuse;
        y += Math.sin(time * 2.4 + i) * 0.07;
        yaw = time * 0.5 + i;
      } else if (b.type === 'soap') {
        scale = 0.37 * (1 + wobble * 0.5);
        high = 0.5 * (1 - wobble * 0.6);
        y += 0.2 + Math.sin(time * 1.8 + i) * 0.04;
      } else roll = Math.sin(time * 2 + i) * 0.04;
      this.put(this.shapeOf(b), !!game, b.x + o.x, y, -b.s, yaw, roll, scale, high);
      if (game && ahead < 45) labels.tag(`block${b.s}:${b.x}`, String(Math.ceil(b.hp)), `hp ${b.type}`, b.x + o.x, o.y + (b.type === 'soap' ? 1.3 : 2.15), -b.s, camera, since < 0.2 ? 1.25 - since : 1);
    }

    for (const bath of stock.baths) {
      const { length } = bath.item, mid = bath.s + length / 2;
      if (mid - s < -length - 6 || bath.s - s > 70) continue;
      const node = this.nodes.get(bath.item) ?? this.dig(bath.item), o = at(mid);
      node.visible = true;
      node.position.set(bath.x + o.x, o.y, -mid);
    }

    for (const h of stock.hazards) {
      if (h.s - s < -10 || h.s - s > 65) continue;
      const o = at(h.s), x = h.x + o.x;
      if (h.type === 'brush') {
        this.put(this.shape('brush', brushGeometry), !!game, x, o.y + 0.05 + Math.sin(time * 18) * 0.02, -h.s, -time * 9, 0, 1);
        continue;
      }
      this.put(this.drain.ring, !!game, x, o.y, -h.s, time * 2.5, 0, 1);
      const spin = h.item.spin;
      add(this.swirls, spin ?? 1, x, o.y + 0.04, -h.s);
      if (spin) add(this.arrows, spin, x, o.y + 0.12, -h.s + h.r * 0.75);
    }

    for (const p of stock.pearls) {
      const ahead = p.s - s;
      if (p.taken || ahead < -8 || ahead > 60) continue;
      const o = at(p.s), wall = this.wrap?.(p.s, p.x);
      this.pearls.put((wall?.x ?? p.x) + o.x, o.y + (wall?.y ?? 0) + 0.55 + Math.sin(time * 4 + p.s) * 0.12, -p.s, time * 2 + p.s, 0, 0, 1.05);
    }
  }
}

/** An instanced mesh that is filled afresh each frame. */
function loose(geometry: BufferGeometry, material: Material): InstancedMesh {
  const m = new InstancedMesh(geometry, material, DRAINS);
  m.count = 0;
  m.frustumCulled = false;
  return m;
}

const placed = new Matrix4();
/** One more instance at a place, mirrored across for a `flip` of -1. */
function add(m: InstancedMesh, flip: number, x: number, y: number, z: number): void {
  if (m.count < DRAINS) m.setMatrixAt(m.count++, placed.makeScale(flip, 1, 1).setPosition(x, y, z));
}
