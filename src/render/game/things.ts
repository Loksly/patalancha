/** Gates, blocks, hazards, doors, pearls and the finish arch, read from the sim state each frame. */
import { Group, InstancedMesh, Matrix4, Mesh, type BufferGeometry, type Material, type MeshBasicMaterial, type MeshStandardMaterial, type Object3D, type PerspectiveCamera } from 'three';
import { Batch } from '../batch';
import type { Stock } from '../../sim';
import type { Block, Game, Gate } from '../../sim/state';
import type { HordeItem } from '../../sim/types';
import { t } from '../../i18n';
import { decorGeometry } from '../decor';
import { POWDER } from '../fx';
import type { Forge } from '../forge';
import type { Recipe } from '../recipes';
import { GateSet, iconTexture, labelTexture, TONES, type GateDraw, type GateIcon, type GateTone } from '../gate';
import { Herd } from '../materials';
import { bathBombGeometry } from '../models';
import { brushGeometry, doorGeometry, drainParts, finishGroup, pearlGeometry, toyBoxGeometry } from '../props';
import { poolGroup } from '../pool';
import type { Bath } from '../../sim/jacuzzi';
import type { Labels } from './labels';
import type { Offset } from './track';

/** By place, so a bomb keeps its colour when a path stops being a preview. */
export const bombPalette = (s: number): [number, number] => POWDER[Math.floor(s) % POWDER.length]!;

export type Place = (s: number) => Offset;
const SOAP = 0xff9ccf;
/** How many blocks, brushes and drains may be on screen at once. */
const LOOSE = 128, DRAINS = 24;
/** A stock that is only there to be seen, and where to put it. */
export interface Shown { stock: Stock; at: Place }

export class Things {
  readonly group = new Group();
  private readonly gates: GateSet;
  private readonly pearls: Herd;
  private readonly nodes = new Map<HordeItem | Bath, Object3D>();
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
  private readonly geometry = new Map<string, BufferGeometry>();
  private readonly seen = new Set<Object3D>();
  /** Set where the lane is not flat: where something `x` across it at `s` really sits. */
  wrap?: (s: number, x: number) => { x: number; y: number } | null;
  /** The world's own pool, if it has one. */
  bath?: (w: number, length: number) => Group;

  constructor(private readonly rubber: MeshStandardMaterial) {
    this.gates = new GateSet(rubber);
    this.pearls = new Herd(pearlGeometry(), rubber, 160, false);
    this.swirls.renderOrder = 1;
    this.group.add(this.gates.group, this.pearls.mesh, this.swirls, this.arrows, this.props);
  }

  private shape(key: string, make: () => BufferGeometry): BufferGeometry {
    let g = this.geometry.get(key);
    if (!g) this.geometry.set(key, (g = make()));
    return g;
  }

  /** Frees from the GPU what was made for `gone` alone; the shapes kept for reuse stay. */
  private release(gone: Object3D): void {
    const kept = new Set(this.geometry.values());
    gone.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      if (!kept.has(o.geometry)) o.geometry.dispose();
      if (o instanceof InstancedMesh) o.dispose();
      (o.material as Partial<MeshBasicMaterial>).map?.dispose();
    });
  }

  /** Has everything a level may hold sculpted ahead of the first that does. */
  order(forge: Forge): void {
    const later = (key: string, recipe: Recipe) => forge.order(recipe, (g) => { if (this.geometry.has(key)) g.dispose(); else this.geometry.set(key, g); }, false);
    later('box', ['toybox']);
    later('brush', ['brush']);
    later('soap', ['decor', 'soap', SOAP]);
    for (const palette of POWDER) later(`bomb${palette[0]}`, ['bathbomb', ...palette]);
  }

  load(game: Game, ghosts: readonly Stock[]): void {
    if (this.finish) this.props.remove(this.finish);
    this.release(this.props);
    this.props.clear();
    this.nodes.clear();
    this.gates.clear();
    this.collapsed.clear();
    this.hit.clear();
    this.charged.clear();
    this.kitchen = game.level.world === 2;
    // Built now, so nothing is sculpted in the middle of play.
    const wanted = new Set<BufferGeometry>();
    for (const stock of [game, ...ghosts]) {
      for (const b of stock.blocks) wanted.add(this.shapeOf(b));
      for (const h of stock.hazards) wanted.add(h.type === 'drain' ? this.drain.ring : this.shape('brush', brushGeometry));
    }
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

  private kitchen = false;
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

  private node<K extends HordeItem | Bath>(key: K, make: () => Object3D): Object3D {
    let node = this.nodes.get(key);
    if (!node) {
      this.nodes.set(key, (node = make()));
      this.props.add(node);
    }
    this.seen.add(node);
    return node;
  }

  private gateDraw(gate: Gate, grow: number, at: Offset): GateDraw {
    const op = gate.item.op;
    let tone: GateTone = 'good', key = '', paint: (() => ReturnType<typeof labelTexture>) | undefined;
    if (op.k === 'upgrade' || op.k === 'role') {
      tone = 'power';
      const icon: GateIcon = op.k === 'upgrade' ? op.up : op.role;
      const word = t(op.k === 'upgrade' ? `up_${op.up}` : `role_${op.role}`);
      key = `icon:${icon}`;
      paint = () => iconTexture(icon, word, TONES.power[2]);
    } else if (op.k === 'weapon') {
      tone = 'weapon';
      const icon = op.weapon, word = t(`weapon_${op.weapon}`);
      key = `icon:${icon}`;
      paint = () => iconTexture(icon, word, TONES.weapon[2]);
    } else {
      const value = op.k === 'add' ? gate.value : op.v;
      const text = op.k === 'mul' ? `×${value}` : op.k === 'div' ? `÷${value}` : value < 0 ? `−${-value}` : `+${value}`;
      if (op.k === 'div' || (op.k === 'add' && value < 0)) tone = 'bad';
      key = `${tone}:${text}`;
      paint = () => labelTexture(text, TONES[tone][2]);
    }
    return { x: gate.x + at.x, y: at.y, z: -gate.s, width: gate.item.w - 0.18, tone, grow, key, paint: paint!, labelScale: tone === 'power' || tone === 'weapon' ? 1.65 : 1 };
  }

  /** `at` places what exists in the sim; `ghosts` are the paths shown but not (or not yet) taken. */
  draw(game: Game, s: number, time: number, dt: number, labels: Labels, camera: PerspectiveCamera, at: Place, ghosts: readonly Shown[]): void {
    this.gates.begin();
    this.pearls.begin();
    this.seen.clear();
    for (const b of this.batches) b.begin();
    this.swirls.count = this.arrows.count = 0;
    this.stock(game, at, s, time, dt, labels, camera, game);
    for (const g of ghosts) this.stock(g.stock, g.at, s, time, dt, labels, camera);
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
    for (const [key, node] of this.nodes) if (!this.seen.has(node)) { this.release(node); this.props.remove(node); this.nodes.delete(key); }

    this.pearls.commit();
    this.pearls.mesh.visible = this.pearls.mesh.count > 0;
    if (this.finish) {
      const o = at(game.level.length + 1);
      this.finish.position.set(o.x, o.y, -game.level.length - 1);
      this.finish.visible = game.level.length - s < 80;
    }
  }

  /** Sinks under the water once `sinking`. */
  private door(item: HordeItem, at: Place, sinking: number): Object3D {
    let fresh = false;
    const mesh = this.node(item, () => {
      const m = new Mesh(this.shape('door', doorGeometry), this.rubber);
      m.scale.set(Math.min(item.w + 0.6, 9), 1.15, 1.2);
      m.castShadow = true;
      fresh = true;
      return m;
    });
    const o = at(item.s - 0.8);
    const depth = fresh ? 0 : Math.min(0, mesh.userData.depth as number);
    mesh.userData.depth = Math.max(-2.2, depth - sinking * 5);
    mesh.position.set(item.x + o.x, o.y + (mesh.userData.depth as number), -(item.s - 0.8));
    return mesh;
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
      if (grow > 0) this.gates.put(this.gateDraw(gate, grow, o));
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
      const { w, length } = bath.item, mid = bath.s + length / 2;
      if (mid - s < -length - 6 || bath.s - s > 70) continue;
      const node = this.node(bath, () => this.bath?.(w, length) ?? poolGroup(w, length, this.rubber, this.kitchen)), o = at(mid);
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
