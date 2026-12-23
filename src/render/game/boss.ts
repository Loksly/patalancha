/**
 * The boss on stage: it breathes, watches the flock, winds up before it strikes, flinches when hit,
 * shows its weak point, loses its temper and goes out in style. It reads the fight from the sim.
 */
import { Group, InstancedMesh, Mesh, Quaternion, Vector3, Matrix4, type BufferGeometry, type MeshStandardMaterial } from 'three';
import { type Boss } from '../../sim/boss/state';
import type { Game } from '../../sim/state';
import { chainLink, chainRest, chainWeight, PLUG, plugPupils, plugRing, type PlugPiece } from '../bosses';
import type { Forge } from '../forge';
import type { Fx } from '../fx';
import { toyMaterial } from '../materials';
import type { WaterField } from '../water';
import { smooth, type Offset } from './track';

const MAX_LINKS = 34, LINK_STEP = 0.46, LEAVING = 1.4;
/** How much bigger than modelled it stands, and how far it leans back to show its face to the camera above. */
const SIZE = 1.95, LEAN = -0.3;
const ALONG = new Vector3(1, 0, 0);

/** Eased pose of the whole body; `chain` is 0 at rest and 1 when the chain does what `end` says. */
interface Pose { y: number; pitch: number; roll: number; yaw: number; squash: number; chain: number; brow: number; blink: number; ring: number }
const rest = (): Pose => ({ y: 0, pitch: 0, roll: 0, yaw: 0, squash: 1, chain: 0, brow: 0, blink: 1, ring: 1 });

export class BossShow {
  readonly group = new Group();
  private readonly body = new Group();
  private readonly skin: MeshStandardMaterial = toyMaterial();
  private readonly gold: MeshStandardMaterial = toyMaterial({ metalness: 0.5, roughness: 0.2 });
  private readonly pieces = new Map<PlugPiece, Group>();
  private readonly pupils: Mesh;
  private readonly ring: Mesh;
  private readonly links: InstancedMesh;
  private readonly weight: Mesh;
  private readonly pose = rest();
  private readonly end = new Vector3();
  private readonly aim = new Vector3();
  private readonly point = new Vector3();
  private readonly ahead = new Vector3();
  private readonly turn = new Quaternion();
  private readonly flip = new Quaternion().setFromAxisAngle(ALONG, Math.PI / 2);
  private readonly matrix = new Matrix4();
  private readonly one = new Vector3(1, 1, 1);
  private leaving = 0;
  private steam = 0;
  /** Where the ring is in the world, for the sign that says it counts double. */
  readonly target = new Vector3();

  constructor(forge: Forge, private readonly water: WaterField) {
    const piece = (name: PlugPiece, pivot: [number, number, number]) => {
      // Turned about its own middle, not about the feet of the boss.
      const holder = new Group();
      holder.position.set(...pivot);
      this.pieces.set(name, holder);
      this.body.add(holder);
      forge.order(['plug', name], (g: BufferGeometry) => {
        const mesh = new Mesh(g, this.skin);
        mesh.position.set(-pivot[0], -pivot[1], -pivot[2]);
        mesh.castShadow = mesh.receiveShadow = name === 'body';
        holder.add(mesh);
      }, false);
    };
    const { eyeY, eyeZ } = PLUG;
    piece('body', [0, 0, 0]);
    piece('browLeft', [-0.45, eyeY + 0.45, eyeZ]);
    piece('browRight', [0.45, eyeY + 0.45, eyeZ]);
    piece('stacheLeft', [-0.1, 1.15, 1.85]);
    piece('stacheRight', [0.1, 1.15, 1.85]);
    this.pupils = new Mesh(plugPupils(), this.skin);
    this.ring = new Mesh(plugRing(), this.gold);
    this.links = new InstancedMesh(chainLink(), this.skin, MAX_LINKS);
    this.links.frustumCulled = false;
    this.links.castShadow = true;
    this.weight = new Mesh(chainWeight(), this.skin);
    this.weight.castShadow = true;
    this.body.add(this.pupils, this.ring);
    this.group.add(this.body, this.links, this.weight);
    this.group.scale.setScalar(SIZE);
    this.group.visible = false;
  }

  load(): void {
    Object.assign(this.pose, rest());
    this.leaving = this.steam = 0;
    this.end.set(0, 0, 0);
    this.group.visible = false;
  }

  /** The show goes on for a moment after the fight is over. */
  depart(): void { this.leaving = LEAVING; }

  update(game: Game, at: Offset, dt: number, time: number, fx: Fx, calm: boolean): void {
    const boss = game.boss;
    if (!boss || boss.mood === 'waiting' || (boss.mood === 'beaten' && this.leaving <= 0)) { this.group.visible = false; return; }
    this.group.visible = true;
    this.group.position.set(boss.x + at.x, at.y, -boss.s);
    const want = rest();
    // In the boss's own units.
    const ahead = (boss.s - game.flock.s) / SIZE;
    const chain = this.pose.chain;
    this.aim.set(0, 4, 1);
    this.act(boss, want, time, ahead, calm);
    const ease = 1 - Math.exp(-dt * (boss.mood === 'strike' ? 24 : 10));
    for (const key of Object.keys(want) as (keyof Pose)[]) this.pose[key] += (want[key] - this.pose[key]) * ease;
    if (boss.mood === 'entering' || boss.mood === 'dying') this.pose.y = want.y;
    if (boss.mood === 'dying') this.pose.yaw = want.yaw;
    if (chain < 0.02) this.end.copy(this.aim);
    else this.end.lerp(this.aim, ease);

    const p = this.pose;
    let lift = p.y, spin = p.yaw, scale = 1, sink = 0;
    if (boss.mood === 'beaten') {
      // Flung up, then down the plughole it came from.
      this.leaving -= dt;
      const u = 1 - Math.max(0, this.leaving) / LEAVING;
      sink = Math.sin(Math.PI * u) * 4 - u * u * 9;
      spin += u * 14;
      scale = 1 - u * 0.5;
    }
    this.body.position.set(0, lift + sink, 0);
    this.body.rotation.set(LEAN + p.pitch, spin, p.roll);
    this.body.scale.set(scale / Math.sqrt(p.squash), scale * p.squash, scale / Math.sqrt(p.squash));
    const flinch = calm ? 0 : boss.flash * 0.025;
    this.body.scale.x *= 1 + flinch;
    this.body.scale.y *= 1 - flinch;

    for (const [name, side] of [['browLeft', -1], ['browRight', 1]] as const) this.pieces.get(name)!.rotation.z = side * p.brow;
    const twitch = Math.sin(time * 3.1) * 0.05 + (Math.sin(time * 1.3) > 0.9 ? Math.sin(time * 30) * 0.12 : 0);
    this.pieces.get('stacheLeft')!.rotation.z = twitch + p.brow * 0.3;
    this.pieces.get('stacheRight')!.rotation.z = -twitch - p.brow * 0.3;
    // It keeps an eye on the flock; dazed, its eyes go round.
    const dazed = boss.mood === 'open';
    const lookX = dazed ? Math.cos(time * 9) * 0.1 : Math.max(-1, Math.min(1, (game.flock.x - boss.x) / 3.5)) * 0.13;
    this.pupils.position.set(lookX, dazed ? Math.sin(time * 9) * 0.1 : -0.02, 0);
    this.pupils.scale.set(1, 1, 1);
    if (p.blink < 0.6 || Math.sin(time * 0.9) > 0.985) this.pupils.position.y = -0.1;

    const weak = dazed ? 1 : 0;
    this.ring.position.set(0, PLUG.ringY + weak * (0.45 + Math.sin(time * 10) * 0.12), weak * 0.4);
    this.ring.scale.setScalar(p.ring);
    this.ring.rotation.y = weak ? time * 4 : Math.sin(time * 1.4) * 0.3;
    this.gold.color.setHex(weak ? 0xffd23c : 0xffffff);
    this.gold.emissive.setHex(0xffa200);
    this.gold.emissiveIntensity = weak ? 0.9 + Math.sin(time * 12) * 0.5 : 0;

    const hot = boss.phase === 2 ? 1 : 0;
    this.skin.color.setRGB(1, 1 - hot * 0.22, 1 - hot * 0.26);
    const blink = boss.mood === 'dying' && Math.sin(boss.time * (14 + boss.time * 16)) > 0 ? 0.5 : 0;
    this.skin.emissive.setHex(0xffffff);
    // Under steady fire a plain flash would never go out and wash the colour away: it flickers instead.
    this.skin.emissiveIntensity = calm ? 0 : Math.max(boss.flash * Math.max(0, Math.sin(time * 40)) * 0.022, blink * 0.2);

    this.drawChain(lift + sink, time, boss.mood === 'beaten');
    this.body.updateMatrixWorld();
    this.ring.getWorldPosition(this.target);

    if (boss.mood === 'entering') {
      const x = boss.x + at.x, z = -boss.s;
      this.water.foam(x, z, 5.5, 0.35);
      if (boss.time < 1.2 && Math.random() < 0.7) { fx.lift = at.y; fx.spray(x + (Math.random() - 0.5) * 6, 0.4, z + (Math.random() - 0.5) * 3, 6); }
    }
    if ((boss.phase === 2 || boss.mood === 'dying') && boss.mood !== 'beaten' && (this.steam -= dt) <= 0) {
      this.steam = boss.mood === 'rage' ? 0.05 : 0.22;
      fx.lift = at.y;
      for (const side of [-1, 1]) fx.bubble(boss.x + at.x + side * 2, 3.4 + Math.random(), -boss.s + 0.6, 0.35 + Math.random() * 0.4);
    }
  }

  /** What the body is trying to do, mood by mood. */
  private act(boss: Boss, want: Pose, time: number, ahead: number, calm: boolean): void {
    const t = boss.time, breathe = Math.sin(time * 2.2);
    want.squash = 1 + breathe * 0.025;
    want.yaw = Math.sin(time * 0.7) * 0.09;
    want.brow = boss.phase === 2 ? 0.22 : 0;
    switch (boss.mood) {
      case 'entering': {
        // Up out of the water with a bounce, then a good look at whoever dares.
        const u = Math.min(1, t / 1.2), back = 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;
        want.y = -6 * (1 - back);
        if (t > 1.2 && !calm) { want.roll = Math.sin(t * 34) * 0.07; want.brow = 0.3; want.squash = 1 + Math.sin(t * 17) * 0.06; }
        break;
      }
      case 'tell':
        if (boss.move === 'chain') {
          want.roll = boss.side * 0.17;
          want.pitch = -0.18;
          want.chain = 1;
          want.squash = 1.08;
          this.aim.set(boss.side * 3.1, 5 + Math.sin(time * 20) * 0.25, 1.5);
        } else {
          want.y = Math.abs(Math.sin(t * 11)) * 0.7;
          want.squash = 1 - Math.max(0, Math.cos(t * 22)) * 0.12;
        }
        want.brow = 0.32;
        break;
      case 'strike':
        want.roll = -boss.side * 0.22;
        want.pitch = 0.3;
        want.chain = 1;
        want.brow = 0.32;
        this.aim.set(boss.side * 2.7, 0.4, ahead + 2);
        break;
      case 'open':
        // Bowed with the effort: the ring comes forward, ready to be shot.
        want.pitch = 0.45;
        want.squash = 0.94;
        want.brow = -0.3;
        want.ring = 1.5;
        want.blink = 0;
        want.chain = t < 0.5 ? 1 : 0;
        this.aim.set(boss.side * 2.7, 0.4, ahead * (1 - smooth(t / 0.5)) + 2);
        break;
      case 'rage':
        want.roll = calm ? 0 : Math.sin(t * 42) * 0.11;
        want.squash = 1 + Math.sin(t * 20) * 0.09;
        want.brow = 0.45;
        want.ring = 1.2;
        break;
      case 'dying':
        want.yaw = t * t * 2.6;
        want.y = Math.min(1.6, t * 0.6);
        want.squash = 1 + Math.sin(t * 24) * 0.05 * t;
        want.brow = -0.4;
        break;
    }
    if (boss.mood === 'idle' || boss.mood === 'rest') want.pitch = 0.04 + Math.sin(time * 1.1) * 0.04;
  }

  /** From the ring to the weight: hanging at rest, or wherever the fight throws it. */
  private drawChain(lift: number, time: number, loose: boolean): void {
    const p = this.pose, w = smooth(p.chain);
    const length = Math.max(12 * LINK_STEP, this.end.length() * 1.15);
    const n = Math.min(MAX_LINKS, Math.round(13 + w * (length / LINK_STEP - 13)));
    const point = (u: number, out: Vector3): Vector3 => {
      const [x, y, z] = chainRest(u);
      const sway = Math.sin(time * 2 + u * 3) * 0.14 * u;
      // Thrown: a long arc from the ring to the end.
      const tx = this.end.x * u, ty = PLUG.ringY + (this.end.y - PLUG.ringY) * u + Math.sin(Math.PI * u) * 2.2, tz = this.end.z * u * u;
      return out.set(x + sway + (tx - x - sway) * w, y + lift + (ty - y - lift) * w, z + (tz - z) * w);
    };
    for (let i = 0; i < n; i++) {
      const u = i / Math.max(1, n - 1);
      point(u, this.point);
      point(Math.min(1, u + 0.02), this.ahead).sub(point(Math.max(0, u - 0.02), this.aim));
      this.turn.setFromUnitVectors(ALONG, this.ahead.normalize());
      if (i % 2) this.turn.multiply(this.flip);
      this.links.setMatrixAt(i, this.matrix.compose(this.point, this.turn, this.one));
    }
    this.links.count = n;
    this.links.instanceMatrix.needsUpdate = true;
    point(1, this.weight.position);
    this.links.visible = this.weight.visible = !loose;
  }
}

