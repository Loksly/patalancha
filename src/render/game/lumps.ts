/** El Gran Atasco before it has a body: plain lumps that show where everything is, enough to play it. */
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { flooding, junkSeconds } from '../../sim/boss/clog';
import { BOSS_RADIUS, type Boss, type JunkKind } from '../../sim/boss/state';
import type { Game } from '../../sim/state';
import type { Fx } from '../fx';
import type { BossStage } from './worlds';
import type { Offset } from './track';

const flat = (color: number): MeshStandardMaterial => new MeshStandardMaterial({ color, roughness: 0.6 });

export class Lumps implements BossStage {
  readonly group = new Group();
  readonly target = new Vector3();
  private readonly body = new Mesh(new SphereGeometry(BOSS_RADIUS.clog, 24, 18), flat(0x8a3fb8));
  private readonly mouth = new Mesh(new SphereGeometry(1.1, 16, 12), flat(0x22062e));
  private readonly pipe = new Mesh(new TorusGeometry(3.4, 0.6, 10, 32), flat(0xc8783c));
  private readonly worn: Mesh[];
  private readonly junk: Record<JunkKind, Mesh> = {
    can: new Mesh(new CylinderGeometry(0.8, 0.8, 2.4, 20).rotateZ(Math.PI / 2), flat(0xd8dce6)),
    sock: new Mesh(new BoxGeometry(4.3, 0.5, 1.4), flat(0xff8a3d)),
    brush: new Mesh(new TorusGeometry(0.75, 0.3, 8, 7).rotateX(Math.PI / 2), flat(0x2fd3ff)),
  };

  constructor() {
    this.worn = Array.from({ length: 5 }, (_, i) => new Mesh(new BoxGeometry(0.8, 0.8, 0.8), flat([0xd8dce6, 0xff8a3d, 0x2fd3ff][i % 3]!)));
    this.group.add(this.body, this.mouth, this.pipe, ...this.worn, ...Object.values(this.junk));
    // Over the ducks: a tall one in the lead would otherwise hide what has to be shot.
    for (const m of Object.values(this.junk)) {
      const material = m.material as MeshStandardMaterial;
      material.depthTest = false;
      material.transparent = true;
      material.opacity = 0.9;
      m.renderOrder = 6;
    }
    this.group.visible = false;
  }

  load(_game: Game): void { this.group.visible = false; }

  update(game: Game, at: Offset, _dt: number, time: number, _fx: Fx, calm: boolean): void {
    const b: Boss | null = game.boss;
    this.group.visible = !!b && b.id === 'clog' && b.mood !== 'waiting' && b.mood !== 'beaten';
    if (!b || !this.group.visible) return;
    // A charge brings it down the channel and back.
    const run = b.move === 'charge' && b.mood === 'strike' ? Math.sin(Math.min(1, b.time / 0.45) * Math.PI) * (b.s - game.flock.s) : 0;
    const x = b.x + at.x + (b.move === 'charge' && b.mood === 'strike' ? b.marks[0]! > 0 ? -1.8 : b.marks[0]! < 0 ? 1.8 : 0 : 0), z = -(b.s - run);
    const shake = !calm && (b.mood === 'cling' || b.mood === 'rage') ? Math.sin(time * 37) * 0.12 : 0;
    this.body.position.set(x + shake, at.y + 2.2, z);
    (this.body.material as MeshStandardMaterial).color.setHex(b.phase === 2 ? 0xd0246e : 0x8a3fb8);
    const open = b.mood === 'open' || b.mood === 'cling';
    this.mouth.position.set(x, at.y + 1.8, z + BOSS_RADIUS.clog - 0.5);
    this.mouth.scale.setScalar(open ? 1.4 : b.mood === 'tell' && b.move === 'flood' ? 1.2 : 0.6);
    this.pipe.position.set(b.x + at.x, at.y + 2.4, -b.s - 1.2);
    this.worn.forEach((m, i) => {
      m.visible = i < b.worn;
      const a = -1.2 + i * 0.6;
      m.position.set(x + Math.sin(a) * 2.6, at.y + 2.2 + Math.cos(a) * 2.6, z + 1);
    });
    const life = junkSeconds(game);
    for (const [kind, mesh] of Object.entries(this.junk) as [JunkKind, Mesh][]) {
      const j = b.junk.find((q) => q.kind === kind);
      mesh.visible = !!j;
      if (!j) continue;
      // It sinks as its time runs out.
      mesh.position.set(j.x + at.x, at.y + 1.3 - Math.max(0, j.age - life + 1) * 0.8, -j.s);
      mesh.rotation.set(kind === 'can' ? time * 4 : 0, kind === 'brush' ? time * 7 : 0, 0);
    }
    this.target.set(x, at.y + 3, z + 2.5);
    // The stream shows as the mouth stretching down its lane.
    if (flooding(b) !== undefined) this.mouth.position.x += b.marks[0]! * 0.6;
  }

  depart(): void { this.group.visible = false; }
}
