/**
 * What is about to hit, drawn on the water while there is still time to get out: a striped half of the
 * channel for a sweep, a spiral for a whirlpool. The paint fills up as the moment comes.
 */
import { Group, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { SWEEP_FROM } from '../../sim/boss';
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
          alpha = .22 + arm * .45 + ring * .7; hot = step(r, uFill);
        } else {
          // Distance to the edge, in units, for a border that is the same width all round.
          vec2 d = uSize * .5 - abs(p);
          float edge = 1. - smoothstep(.22, .3, min(d.x, d.y));
          float stripe = step(.5, fract((p.x + p.y) * .55 - uTime * 1.6));
          alpha = .24 + stripe * .28 + edge * .68; hot = step(1. - vUv.y, uFill);
        }
        vec3 c = mix(vec3(1., .78, .1), vec3(1., .16, .1), hot);
        float beat = .82 + .18 * sin(uTime * 18.);
        // Over the ducks too, faintly enough to count them: they are what is about to be hit.
        gl_FragColor = vec4(c, clamp(alpha * beat * (.75 + hot * .25), 0., .92) * .72);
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

  /** `s` is the flock distance; (x, y) is where the channel is there. */
  update(boss: Boss | null, s: number, x: number, y: number): void {
    const telling = boss?.mood === 'tell';
    this.marks.forEach((m, i) => {
      const at = telling ? boss.marks[i] : undefined;
      m.mesh.visible = at !== undefined;
      if (at === undefined || !boss) return;
      m.fill.value = Math.min(1, boss.time / (DURATIONS.tell * 0.92));
      const sweep = boss.move === 'chain';
      m.round.value = sweep ? 0 : 1;
      if (sweep) {
        const wide = HALF - SWEEP_FROM, long = boss.s - s + BEHIND;
        m.size.value = [wide, long];
        m.mesh.scale.set(wide, 1, long);
        m.mesh.position.set(x + boss.side * (SWEEP_FROM + wide / 2), y + 0.16, -(s - BEHIND + long / 2));
      } else {
        m.size.value = [DRAIN * 2, DRAIN * 2];
        m.mesh.scale.set(DRAIN * 2, 1, DRAIN * 2);
        m.mesh.position.set(x + at, y + 0.16 + i * 0.01, -s);
      }
    });
  }
}
