/**
 * The ghost beside the flock: a few dozen of the simplest duck, outlined in white and clear inside,
 * drawn in one call without shadows. It reads a recording and the game, and touches neither.
 */
import {
  BufferAttribute, BufferGeometry, Color, InstancedMesh, ShaderMaterial, Vector3, type PerspectiveCamera,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { beats, decode, routeOf, sampleAt, type Recording, type Sample } from '../../ghost/recording';
import { present } from '../../sim/boss/state';
import { BOSS_RUNOUT, EDGE, MERGE_AT } from '../../sim/constants';
import { finalScore } from '../../sim/step';
import type { Game } from '../../sim/state';
import { Herd } from '../materials';
import type { Forge } from '../forge';
import type { Fx } from '../fx';
import type { Offset } from './track';
import type { Labels } from './labels';

/** Fewer than the real ones may be, and spaced out: packed outlines read as foam. */
const BYE = 1.8;
const CAP = 30;
/** Size of a duckling, and of the one that stands in for a patosaurio. */
const SMALL = 0.95, KING = 2.2;
/** Turned this far towards the player, in radians: in profile a duck is a duck. */
const TURN = 1.15;
/** Width of the white outline, in the duck's own units. */
const OUTLINE = 0.07;
/** Spread of each formation, across and along, as the flock's own. */
const SHAPE = [[0.82, 1.1], [1.56, 0.55], [0.37, 2.2]] as const;
const GOLDEN = 2.399963, WIDEST = [3.1, 3.95, 3.1] as const;
const BUBBLE = new Color(0xffffff);

/**
 * The duck twice over in one buffer: itself, and a swollen copy turned inside out. Drawn in that order,
 * the copy only shows where it sticks out past the duck, which is the outline, at no extra draw call.
 */
function outlined(duck: BufferGeometry): BufferGeometry {
  const shell = (swell: number): BufferGeometry => {
    const g = duck.clone(), at = g.getAttribute('position'), n = g.getAttribute('normal');
    const edge = new Float32Array(at.count).fill(swell ? 1 : 0);
    if (swell) {
      for (let i = 0; i < at.count; i++) at.setXYZ(i, at.getX(i) + n.getX(i) * swell, at.getY(i) + n.getY(i) * swell, at.getZ(i) + n.getZ(i) * swell);
      const index = g.index!.array;
      for (let i = 0; i < index.length; i += 3) { const t = index[i]!; index[i] = index[i + 1]!; index[i + 1] = t; }
    }
    g.setAttribute('aEdge', new BufferAttribute(edge, 1));
    return g;
  };
  return mergeGeometries([shell(0), shell(OUTLINE)])!;
}

const material = (): ShaderMaterial => new ShaderMaterial({
  transparent: true,
  vertexColors: true,
  // Only the nearest duck shows at each pixel, or see-through bodies pile up into a white blot.
  depthWrite: true,
  uniforms: { uFade: { value: 1 } },
  vertexShader: `
    attribute float aEdge;
    varying float vEdge;
    varying float vBeak;
    void main() {
      vEdge = aEdge;
      // The one touch of colour: an orange beak says these are ducks. By hue, since the shading baked
      // into the body darkens it without turning it orange.
      vBeak = step(color.g, color.r * 0.36) * step(color.b, color.r * 0.2) * step(0.3, color.r);
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform float uFade;
    varying float vEdge;
    varying float vBeak;
    void main() {
      vec4 pale = vec4(0.86, 0.9, 1.0, 0.34);
      vec4 toy = mix(pale, vec4(1.0, 0.33, 0.02, 0.85), vBeak);
      gl_FragColor = mix(toy, vec4(1.0, 1.0, 1.0, 0.95), step(0.5, vEdge));
      gl_FragColor.a *= uFade;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export class GhostFlock {
  private readonly herd: Herd;
  private readonly fade: { value: number };
  private samples: Sample[] = [];
  private route: number[] = [];
  private run?: Recording;
  /** Where it is across the channel, eased so formations do not jump. */
  private x = 0;
  private spread: [number, number] = [1, 1];
  private gone = false;
  /** From 0 to 1 as it fades away before a boss. */
  private leaving = 0;
  /** Seconds left of its goodbye. */
  private bye = 0;
  private fx?: Fx;
  /** How far the goodbye still has to drift, across and along the channel. */
  private readonly drift = { x: 0, z: 0 };
  private readonly order: number[] = [];
  private readonly head = new Vector3();
  private readonly scratch: Offset = { x: 0, y: 0 };

  constructor(forge: Forge) {
    const shader = material();
    // A herd for its instancing; its own shader instead of the rubber.
    this.herd = new Herd(new BufferGeometry(), shader as never, CAP, false);
    this.fade = shader.uniforms.uFade as { value: number };
    forge.order(['duck', 'classic', 'far'], (g) => this.herd.shape(outlined(g)));
    this.herd.mesh.visible = false;
    // After the other see-through things: what it writes in depth must not cut holes in them.
    this.herd.mesh.renderOrder = 2;
  }

  get mesh(): InstancedMesh { return this.herd.mesh; }

  /** Nothing to race: null. */
  race(run: Recording | null): void {
    this.run = run ?? undefined;
    this.samples = run ? decode(run.k) : [];
    this.route = run ? routeOf(run) : [];
    this.restart();
  }

  restart(): void {
    this.x = this.samples[0]?.x ?? 0;
    this.gone = false;
    this.leaving = 0;
    this.bye = 0;
    this.herd.mesh.visible = false;
  }

  /** The run is over. A beaten ghost hops a goodbye and goes up in bubbles; `calm` skips the hop. */
  finish(game: Game, fx: Fx, calm: boolean): void {
    if (!this.run || this.gone || !beats({ n: game.flock.n, s: finalScore(game) }, this.run) || !this.herd.mesh.visible) return;
    this.gone = true;
    this.fx = fx;
    if (calm) this.burst();
    else {
      // The camera leaves for the bathtub: it draws back to one side of the lip, where it stays in view.
      this.drift.x = this.x < 0 ? -1.5 : 1.5;
      this.drift.z = 7;
      this.fade.value = 1;
      this.bye = BYE;
    }
  }

  private burst(): void {
    const at = this.herd.mesh.instanceMatrix.array, fx = this.fx!;
    for (let i = 0; i < this.herd.mesh.count; i++) {
      const x = at[i * 16 + 12]!, y = at[i * 16 + 13]!, z = at[i * 16 + 14]!;
      fx.bubble(x, y + 0.5, z, 0.35 + (i % 3) * 0.12, (i % 8) * 0.04);
      if (i % 5 === 0) fx.sparkle(x, y + 1, z, BUBBLE);
    }
    this.herd.mesh.visible = false;
  }

  /** Hopping where it stands until the goodbye is over. */
  private wave(dt: number): void {
    this.bye -= dt;
    const at = this.herd.mesh.instanceMatrix.array as Float32Array;
    const step = Math.min(1, dt * 3), x = this.drift.x * step, z = this.drift.z * step;
    this.drift.x -= x;
    this.drift.z -= z;
    for (let i = 0; i < this.herd.mesh.count; i++) {
      at[i * 16 + 12]! += x;
      at[i * 16 + 13]! += Math.cos((BYE - this.bye) * 11 + i * 0.3) * dt * 4;
      at[i * 16 + 14]! += z;
    }
    this.herd.mesh.instanceMatrix.needsUpdate = true;
    this.herd.mesh.visible = true;
    if (this.bye <= 0) this.burst();
  }

  draw(game: Game, s: number, time: number, dt: number, offset: (s: number, route: readonly number[], out: Offset) => Offset): void {
    const mesh = this.herd.mesh;
    mesh.visible = false;
    if (this.bye > 0) { this.wave(dt); return; }
    // Out of sight while the flock is in the air: the two would fly through each other.
    if (!this.samples.length || this.gone || game.phase !== 'play' || (game.air && s > game.air.from)) return;
    const seen = sampleAt(this.samples, s);
    // At a boss it leaves the stage, which is crowded enough; only the ducks at the end are compared.
    const aside = !!game.boss && (present(game.boss) || s > game.level.length - BOSS_RUNOUT - 6);
    this.leaving = aside ? Math.min(1, this.leaving + dt * 1.6) : 0;
    if (this.leaving >= 1) return;
    const ease = Math.min(1, dt * 8);
    this.x += (seen.x - this.x) * ease;
    const kings = seen.n >= MERGE_AT ? Math.min(2, Math.floor((seen.n - 50) / 100)) : 0;
    const ducks = Math.min(CAP - kings, seen.n - kings * 100);
    const [kx, ks] = SHAPE[seen.formation]!;
    // Looser than a real flock of this size, so each outline reads as a duck.
    const room = Math.sqrt(Math.max(1, Math.min(90, seen.n)) * 0.17);
    this.spread[0] += (Math.min(WIDEST[seen.formation]!, room * kx) - this.spread[0]) * ease;
    this.spread[1] += (room * ks - this.spread[1]) * ease;
    const [wide, deep] = this.spread;
    const mine = offset(s, game.choices, this.scratch).x + game.flock.x;
    // Its own path at a fork: where it chose differently, it is seen drawing away.
    const o = offset(s, this.route, this.scratch), cx = o.x, y = o.y;

    this.herd.begin();
    const look = cx + this.x > mine ? TURN : -TURN;
    for (let i = 0; i < kings; i++) this.herd.put(cx + this.x + (i - (kings - 1) / 2) * 1.4, y, -s, look, 0, Math.sin(time * 4.2 + i) * 0.08, KING);
    // Nearest the camera first, so that each hides what is behind it.
    for (let i = 0; i < ducks; i++) this.order[i] = i;
    const along = (i: number) => Math.sin(i * GOLDEN) * Math.sqrt((i + 0.5) / Math.max(1, ducks));
    this.order.length = ducks;
    this.order.sort((a, b) => along(a) - along(b));
    for (const i of this.order) {
      const r = Math.sqrt((i + 0.5) / Math.max(1, ducks)), a = i * GOLDEN;
      const x = Math.max(-EDGE, Math.min(EDGE, this.x + Math.cos(a) * r * wide));
      const bob = Math.sin(time * 6 + i * 2.4);
      this.herd.put(cx + x, y + 0.04 + bob * 0.05, -(s + Math.sin(a) * r * deep), look + Math.sin(time * 1.7 + i) * 0.2, 0, bob * 0.05, SMALL);
    }
    this.herd.commit();
    mesh.visible = mesh.count > 0;
    this.head.set(cx + this.x, y + (kings ? 4 : 1.7), -(s + deep * 0.6));
    // Over the player's own flock it fades back, so neither count nor ducks are hard to read.
    const near = Math.abs(cx + this.x - mine);
    this.fade.value = (0.16 + 0.84 * Math.min(1, near / 2.6)) * (1 - this.leaving);
  }

  /** Its number, over it. Call once the camera is set and the player's own count is placed. */
  tag(s: number, labels: Labels, camera: PerspectiveCamera): void {
    if (!this.herd.mesh.visible || !this.run) return;
    labels.ghost(sampleAt(this.samples, s).n, this.head, camera);
  }
}
