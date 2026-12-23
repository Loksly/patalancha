/** Gates, blocks, hazards, doors, pearls and the finish arch, read from the sim state each frame. */
import { Group, Mesh, type BufferGeometry, type MeshStandardMaterial, type PerspectiveCamera } from 'three';
import type { Game, Gate } from '../../sim/state';
import { t } from '../../i18n';
import { decorGeometry } from '../decor';
import { POWDER } from '../fx';
import { GateSet, iconTexture, labelTexture, TONES, type GateDraw, type GateIcon, type GateTone } from '../gate';
import { Herd } from '../materials';
import { bathBombGeometry } from '../models';
import { brushGeometry, doorGeometry, drainGroup, finishGroup, pearlGeometry, toyBoxGeometry } from '../props';
import type { Labels } from './labels';

export const bombPalette = (index: number): [number, number] => POWDER[index % POWDER.length]!;

export class Things {
  readonly group = new Group();
  private readonly gates: GateSet;
  private readonly pearls: Herd;
  private blocks: (Mesh | undefined)[] = [];
  private hazards: (Group | Mesh)[] = [];
  private doors: Mesh[] = [];
  private finish?: Group;
  private readonly props = new Group();
  /** Seconds since a gate was used or a block was hit. */
  private readonly collapsed = new Map<number, number>();
  private readonly hit = new Map<number, number>();
  private readonly geometry = new Map<string, BufferGeometry>();

  constructor(private readonly rubber: MeshStandardMaterial) {
    this.gates = new GateSet(rubber);
    this.pearls = new Herd(pearlGeometry(), rubber, 160, false);
    this.group.add(this.gates.group, this.pearls.mesh, this.props);
  }

  private shape(key: string, make: () => BufferGeometry): BufferGeometry {
    let g = this.geometry.get(key);
    if (!g) this.geometry.set(key, (g = make()));
    return g;
  }

  load(game: Game): void {
    this.props.clear();
    this.gates.clear();
    this.collapsed.clear();
    this.hit.clear();
    this.doors = [];
    this.blocks = game.blocks.map((b, i) => {
      const geo = b.type === 'bomb' ? this.shape(`bomb${i % POWDER.length}`, () => bathBombGeometry(...bombPalette(i), 'game'))
        : b.type === 'box' ? this.shape('box', toyBoxGeometry)
          : this.shape('soap', () => decorGeometry('soap', 0xff9ccf));
      const mesh = new Mesh(geo, this.rubber);
      mesh.position.set(b.x, 0, -b.s);
      mesh.castShadow = mesh.receiveShadow = true;
      this.props.add(mesh);
      return mesh;
    });
    this.hazards = game.hazards.map((h) => {
      const node = h.type === 'drain' ? drainGroup(this.rubber) : new Mesh(this.shape('brush', brushGeometry), this.rubber);
      node.position.set(h.x, 0, -h.s);
      if (node instanceof Mesh) node.castShadow = true;
      this.props.add(node);
      return node;
    });
    this.finish = finishGroup(this.rubber, t('finish'));
    this.finish.position.z = -game.level.length - 1;
    this.props.add(this.finish);
  }

  onHit(block: number): void { this.hit.set(block, 0); }

  private gateDraw(gate: Gate, grow: number): GateDraw {
    const op = gate.item.op;
    let tone: GateTone = 'good', key = '', paint: (() => ReturnType<typeof labelTexture>) | undefined;
    if (op.k === 'upgrade' || op.k === 'role') {
      tone = 'power';
      const icon: GateIcon = op.k === 'upgrade' ? op.up : op.role;
      const word = t(op.k === 'upgrade' ? `up_${op.up}` : `role_${op.role}`);
      key = `icon:${icon}`;
      paint = () => iconTexture(icon, word, TONES.power[2]);
    } else {
      const value = op.k === 'add' ? gate.value : op.v;
      const text = op.k === 'mul' ? `×${value}` : op.k === 'div' ? `÷${value}` : value < 0 ? `−${-value}` : `+${value}`;
      if (op.k === 'div' || (op.k === 'add' && value < 0)) tone = 'bad';
      key = `${tone}:${text}`;
      paint = () => labelTexture(text, TONES[tone][2]);
    }
    return { x: gate.x, z: -gate.item.s, width: gate.item.w - 0.18, tone, grow, key, paint: paint!, labelScale: tone === 'power' ? 1.65 : 1 };
  }

  draw(game: Game, s: number, time: number, dt: number, labels: Labels, camera: PerspectiveCamera): void {
    this.gates.begin();
    for (let i = 0; i < game.gates.length; i++) {
      const gate = game.gates[i]!, ahead = gate.item.s - s;
      if (ahead < -9 || ahead > 62) continue;
      let grow = 1;
      if (gate.used) {
        // The one that was crossed pops at once; its twin folds away.
        const since = (this.collapsed.get(i) ?? (Math.abs(game.flock.x - gate.x) <= gate.item.w / 2 && ahead > -1 ? 1 : 0)) + dt;
        this.collapsed.set(i, since);
        grow = Math.max(0, 1 - since * 4);
      }
      if (grow > 0) this.gates.put(this.gateDraw(gate, grow));
      if (gate.item.charge && !gate.used && ahead < 40) labels.tag(`charge${i}`, '▲', 'charge', gate.x, 2.75 + Math.sin(time * 6) * 0.12, -gate.item.s, camera);
    }
    this.gates.commit();

    for (let i = 0; i < game.blocks.length; i++) {
      const b = game.blocks[i]!, mesh = this.blocks[i]!, ahead = b.s - s;
      mesh.visible = b.alive && ahead > -10 && ahead < 70;
      if (!mesh.visible) continue;
      const since = this.hit.get(i) ?? 1;
      this.hit.set(i, since + dt);
      const wobble = since < 0.2 ? Math.sin(since * 50) * (0.2 - since) : 0;
      const fuse = b.fuse > 0 ? 0.25 : 0;
      if (b.type === 'bomb') {
        mesh.scale.setScalar(1 + wobble * 0.8 + fuse);
        mesh.position.y = Math.sin(time * 2.4 + i) * 0.07;
        mesh.rotation.y = time * 0.5 + i;
      } else if (b.type === 'soap') {
        mesh.scale.set(0.37 * (1 + wobble * 0.5), 0.5 * (1 - wobble * 0.6), 0.37 * (1 + wobble * 0.5));
        mesh.position.y = 0.2 + Math.sin(time * 1.8 + i) * 0.04;
      } else {
        mesh.scale.setScalar(1 + wobble * 0.7);
        mesh.rotation.z = Math.sin(time * 2 + i) * 0.04;
      }
      if (ahead < 45) labels.tag(`block${i}`, String(Math.ceil(b.hp)), `hp ${b.type}`, b.x, b.type === 'soap' ? 1.3 : 2.15, -b.s, camera, since < 0.2 ? 1.25 - since : 1);
    }

    for (let i = 0; i < game.hazards.length; i++) {
      const h = game.hazards[i]!, node = this.hazards[i]!;
      node.visible = h.s - s > -10 && h.s - s < 65;
      if (!node.visible) continue;
      if (h.type === 'brush') { node.rotation.y = -time * 9; node.position.y = 0.05 + Math.sin(time * 18) * 0.02; }
      else node.children[1]!.rotation.y = time * 2.5;
    }

    for (let i = this.doors.length; i < game.hordes.length; i++) {
      const horde = game.hordes[i]!;
      const mesh = new Mesh(this.shape('door', doorGeometry), this.rubber);
      mesh.visible = !!horde.item.door;
      mesh.position.set(horde.item.x, 0, -(horde.item.s - 0.8));
      mesh.scale.set(Math.min(horde.item.w + 0.6, 9), 1.15, 1.2);
      mesh.castShadow = true;
      this.doors.push(mesh);
      this.props.add(mesh);
    }
    for (let i = 0; i < this.doors.length; i++) {
      const horde = game.hordes[i]!, mesh = this.doors[i]!;
      if (!horde.item.door) continue;
      // Sinks under the water once open.
      if (horde.open) mesh.position.y = Math.max(-2.2, mesh.position.y - dt * 5);
      mesh.visible = mesh.position.y > -2.1 && horde.item.s - s > -10;
    }

    this.pearls.begin();
    for (const p of game.pearls) {
      const ahead = p.s - s;
      if (!p.taken && ahead > -8 && ahead < 60) this.pearls.put(p.x, 0.55 + Math.sin(time * 4 + p.s) * 0.12, -p.s, time * 2 + p.s, 0, 0, 1.05);
    }
    this.pearls.commit();
    this.pearls.mesh.visible = this.pearls.mesh.count > 0;
    if (this.finish) this.finish.visible = game.level.length - s < 80;
  }

}
