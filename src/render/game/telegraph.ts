/**
 * What is about to hit, drawn on the water while there is still time to get out: a striped half of the
 * channel for a sweep, a spiral for a whirlpool. The paint fills up as the moment comes.
 */
import { Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { SWEEP_FROM } from '../../sim/boss';
import { CHARGE_HALF, CHARGE_TELL, FLOOD_HALF, JUNK_HALF } from '../../sim/boss/clog';
import { FORK_HALF } from '../../sim/boss/grease';
import { BRAID_HALF, YARN_RADIUS } from '../../sim/boss/hair';
import { DURATIONS, type Boss } from '../../sim/boss/state';
import { HALF } from '../../sim/constants';
import { clock } from '../materials';

const MARKS = 2;
/** How far behind the flock the sweep zone is painted. */
const BEHIND = 7, DRAIN = 2.5;

function mark(): { mesh: Mesh; fill: { value: number }; round: { value: number }; size: { value: [number, number] } } {
  const fill = { value: 0 }, round = { value: 0 }, size = { value: [1, 1] as [number, number] };
  const mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: { uTime: clock, uFill: fill, uRound: round, uSize: size }, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime, uFill, uRound; uniform vec2 uSize; varying vec2 vUv;
      void main(){
        vec2 p = (vUv - .5) * uSize;
        float alpha, hot;
        if (uRound > .5) {
          float r = length(p) / (uSize.x * .5); if (r > 1.) discard;
          float a = atan(p.y, p.x);
          float arm = smoothstep(.2, .75, sin(a * 3. + r * 10. + uTime * 7.));
          float ring = smoothstep(.84, .9, r);
          alpha = .34 + arm * .5 + ring; hot = step(r, uFill);
        } else {
          // Distance to the edge, in units, for a border that is the same width all round.
          vec2 d = uSize * .5 - abs(p);
          float edge = 1. - smoothstep(.22, .3, min(d.x, d.y));
          float stripe = step(.5, fract((p.x + p.y) * .55 - uTime * 1.6));
          alpha = .24 + stripe * .28 + edge * .68; hot = step(1. - vUv.y, uFill);
        }
        vec3 c = mix(vec3(1., .78, .1), vec3(1., .16, .1), hot);
        float beat = .82 + .18 * sin(uTime * 18.);
        // Over the ducks too: they are what is about to be hit, and yellow hides a faint orange.
        gl_FragColor = vec4(c, clamp(alpha * beat * (.8 + hot * .2), 0., 1.) * .86);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return { mesh, fill, round, size };
}

export class Telegraph {
  readonly group = new Group();
  private readonly marks = Array.from({ length: MARKS }, mark);

  constructor() { this.group.add(...this.marks.map((m) => m.mesh)); }

  /** El Gran Atasco: where a thing will land, the lane of its stream, or all but the way clear of a charge. */
  private clog(boss: Boss | null, s: number, x: number, y: number): void {
    const long = boss ? boss.s - s + BEHIND : 0, at = boss?.marks[0] ?? 0;
    const lane = (from: number, to: number): [number, number] => [(from + to) / 2, Math.max(0, to - from)];
    const zones = boss?.move === 'charge' ? [lane(-HALF, at - CHARGE_HALF), lane(at + CHARGE_HALF, HALF)] : boss?.move === 'flood' ? [lane(at - FLOOD_HALF, at + FLOOD_HALF)] : [];
    this.marks.forEach((m, i) => {
      const zone = zones[i], round = boss?.move === 'junk' && i === 0;
      m.mesh.visible = !!boss && (round || (!!zone && zone[1] > 0.3));
      if (!boss || !m.mesh.visible) return;
      m.fill.value = Math.min(1, boss.time / ((boss.move === 'charge' ? CHARGE_TELL : DURATIONS.tell) * 0.92));
      m.round.value = round ? 1 : 0;
      // On the water only: it is big enough to stand in its own warning.
      (m.mesh.material as ShaderMaterial).depthTest = true;
      // The three kinds come down at their own distances; the sim puts them there.
      const wide = round ? JUNK_HALF.brush * 2.4 : zone![1], deep = round ? wide : long;
      m.size.value = [wide, deep];
      m.mesh.scale.set(wide, 1, deep);
      m.mesh.position.set(x + (round ? at : zone![0]), y + 0.17, -(round ? boss.s - 6 : s - BEHIND + long / 2));
    });
  }

  /** `s` is the flock distance; (x, y) is where the channel is there. */
  update(boss: Boss | null, s: number, x: number, y: number): void {
    // A lid changing sides shows itself with its own shade, and falling oil is drawn by who spills it.
    const telling = boss?.mood === 'tell' && boss.move !== 'swap' && boss.move !== 'oil';
    if (boss?.id === 'clog') return this.clog(telling ? boss : null, s, x, y);
    this.marks.forEach((m, i) => {
      const at = telling ? boss.marks[i] : undefined;
      m.mesh.visible = at !== undefined;
      if (at === undefined || !boss) return;
      m.fill.value = Math.min(1, boss.time / (DURATIONS.tell * 0.92));
      const hair = boss.id === 'hairkraken';
      // A fork and a braid come down on a strip; a ball of yarn on a circle.
      const sweep = boss.move === 'chain', strip = boss.move === 'fork' || (hair && boss.move !== 'tangle');
      m.round.value = sweep || strip ? 0 : 1;
      if (strip) {
        const long = boss.s - s + BEHIND, wide = (hair ? BRAID_HALF : FORK_HALF) * 2;
        m.size.value = [wide, long];
        m.mesh.scale.set(wide, 1, long);
        m.mesh.position.set(x + at, y + 0.18, -(s - BEHIND + long / 2));
      } else if (sweep) {
        const wide = HALF - SWEEP_FROM, long = boss.s - s + BEHIND;
        m.size.value = [wide, long];
        m.mesh.scale.set(wide, 1, long);
        m.mesh.position.set(x + boss.side * (SWEEP_FROM + wide / 2), y + 0.16, -(s - BEHIND + long / 2));
      } else {
        const round = (hair ? YARN_RADIUS : DRAIN) * 2;
        m.size.value = [round, round];
        m.mesh.scale.set(round, 1, round);
        m.mesh.position.set(x + at, y + 0.16 + i * 0.01, -s);
      }
    });
  }
}
