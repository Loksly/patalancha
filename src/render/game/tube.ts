/**
 * El Tubo: the pool's leap is a ride down a see-through slide. Neon rings light up as they are passed
 * and in the bends the flock climbs the walls. The sim knows nothing of it: it is an ordinary leap.
 */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, ShaderMaterial, TorusGeometry } from 'three';
import type { Lip, Offset } from './track';
import type { Wall } from './worlds';

/** Radius of the tube, and how much higher up the wall a bend throws the flock, in radians. */
const R = 6.2, BANK = 0.7, CALM_BANK = 0.2;
/** Stretches of the flight over which the flock takes to the round floor, and leaves it. */
const EASE = 0.14;
const ALONG = 80, AROUND = 40, POOL = 2;
/** Half the width of the flat mouth, which meets the water of the channel, and the radius of the arch over it. */
const MOUTH = 5.1, ARCH = 5.6;

const ramp = (v: number): number => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); };

function material(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { uFront: { value: 0 }, uFlow: { value: 0 }, uCyan: { value: new Color(0x10e8ff) }, uPink: { value: new Color(0xff28c8) }, uGlass: { value: new Color(0x6a50e8) }, uWater: { value: new Color(0x1668e0) } },
    vertexShader: `attribute vec2 wall; varying vec2 w; varying float away;
      void main(){ w = wall; vec4 mv = modelViewMatrix * vec4(position, 1.); away = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
    // w.x is the angle from the floor, w.y the distance from the mouth; a negative w.y counts back from the far one.
    fragmentShader: `uniform float uFront, uFlow; uniform vec3 uCyan, uPink, uGlass, uWater; varying vec2 w; varying float away;
      void main(){
        float a = abs(w.x), floorWater = 1. - smoothstep(.75, 1.05, a);
        float streak = pow(max(0., sin(w.x * 17. + sin(w.y * .35)) * sin(w.y * .9 - uFlow * 11. + w.x * 5.)), 6.);
        vec3 c = mix(uGlass, uWater, floorWater);
        float alpha = mix(.14, .86, floorWater) * (1. - .75 * smoothstep(1.9, 2.4, a));
        c += vec3(.55, .95, 1.) * streak * floorWater * .7;
        // Light caught along the sides of the glass.
        float gloss = smoothstep(.09, 0., abs(a - 1.45)) + .6 * smoothstep(.05, 0., abs(a - 1.75));
        c = mix(c, vec3(.85, .92, 1.), gloss * .75); alpha += gloss * .28;
        // Rings every few strides, lit as the flock comes to them.
        float at = w.y / 4., nth = floor(at + .5), d = abs(at - nth) * 4.;
        vec3 tone = mod(nth, 2.) < 1. ? uCyan : uPink;
        float on = clamp((uFront + 6. - nth * 4.) / 2., 0., 1.);
        float band = smoothstep(.36, .2, d), halo = exp(-d * 2.6);
        // Overhead they thin out, so the flock is never looked at through a fence.
        float over = 1. - .93 * smoothstep(1.7, 2.3, a);
        c = mix(c, tone * mix(.35, 1.25, on) + vec3(1.) * on * smoothstep(.13, 0., d) * .9, band * over);
        c += tone * halo * on * .6 * over;
        alpha = max(alpha, max(band * .95, halo * on * .5) * over);
        // Never between the camera and the game.
        alpha *= smoothstep(9., 17., away);
        gl_FragColor = vec4(c, alpha);
        #include <colorspace_fragment>
      }`,
  });
}

/** The arches melt away before they get between the camera and the flock, as the strings of lights do. */
function archGlow(): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: new Color(0x30f0ff).multiplyScalar(1.3), transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.vertexShader = `varying float away;\n${s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\naway = length(mvPosition.xyz);')}`;
    s.fragmentShader = `varying float away;\n${s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= smoothstep(17., 25., away);')}`;
  };
  return m;
}

interface Set_ { mesh: Mesh; glass: ShaderMaterial; lip?: Lip }

export class Tubes {
  readonly group = new Group();
  private readonly sets: Set_[];
  private lips: readonly Lip[] = [];
  private calm = false;
  private front = 0;
  /** An arch at each mouth, its feet on the rims: it also hides where the water changes shape. */
  private readonly arches = new InstancedMesh(new TorusGeometry(ARCH, 0.24, 8, 40, Math.PI), archGlow(), POOL * 2);

  constructor() {
    this.sets = Array.from({ length: POOL }, () => {
      const glass = material(), mesh = new Mesh(new BufferGeometry(), glass);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      mesh.visible = false;
      this.group.add(mesh);
      return { mesh, glass };
    });
    this.arches.frustumCulled = false;
    this.arches.count = 0;
    this.group.add(this.arches);
  }

  /** `at` is where the lane runs; the tubes are bent to follow it. */
  set(lips: readonly Lip[], at: (s: number) => Offset, calm: boolean): void {
    this.lips = lips.filter((l) => l.kind === 'tube').slice(0, POOL);
    this.calm = calm;
    const to = new Matrix4();
    this.lips.forEach((lip, n) => {
      for (const [end, d] of [0, lip.span].entries()) {
        const o = at(lip.s + d);
        this.arches.setMatrixAt(n * 2 + end, to.makeTranslation(o.x, o.y, -(lip.s + d)));
      }
    });
    this.arches.count = this.lips.length * 2;
    this.arches.instanceMatrix.needsUpdate = true;
    this.sets.forEach((set, n) => {
      const lip = this.lips[n];
      set.lip = lip;
      set.mesh.visible = false;
      if (!lip) return;
      const position = new Float32Array((ALONG + 1) * (AROUND + 1) * 3), wall = new Float32Array((ALONG + 1) * (AROUND + 1) * 2), index: number[] = [];
      for (let i = 0, v = 0; i <= ALONG; i++) {
        const d = -1 + (i / ALONG) * (lip.span + 2), o = at(lip.s + d);
        // Flat as the channel at the mouths, round a little way in: the same easing as the flock's.
        const round = ramp(d / lip.span / EASE) * ramp((1 - d / lip.span) / EASE);
        for (let j = 0; j <= AROUND; j++, v++) {
          const a = (j / AROUND) * Math.PI * 2 - Math.PI;
          const flat = Math.max(-MOUTH, Math.min(MOUTH, a * R)), edge = Math.max(0, Math.abs(a * R) - MOUTH) * 0.12;
          const x = flat + (Math.sin(a) * (R + 0.12) - flat) * round, y = 0.02 + edge + ((R + 0.12) * (1 - Math.cos(a)) - 0.14 - edge) * round;
          position.set([o.x + x, o.y + y, -(lip.s + d)], v * 3);
          wall.set([a, d], v * 2);
          if (i < ALONG && j < AROUND) index.push(v, v + AROUND + 1, v + 1, v + 1, v + AROUND + 1, v + AROUND + 2);
        }
      }
      set.mesh.geometry.dispose();
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(position, 3));
      g.setAttribute('wall', new BufferAttribute(wall, 2));
      g.setIndex(index);
      set.mesh.geometry = g;
    });
  }

  update(s: number, time: number): void {
    this.front = s;
    for (const set of this.sets) {
      const lip = set.lip;
      if (!lip) continue;
      set.mesh.visible = lip.s - s < 80 && s - lip.s < lip.span + 20;
      set.glass.uniforms.uFront!.value = s - lip.s;
      set.glass.uniforms.uFlow!.value = this.calm ? 0 : time;
    }
  }

  private readonly out: Wall = { x: 0, y: 0, roll: 0 };
  /** Null outside a tube. The result is only good until the next call. */
  wrap(s: number, x: number): Wall | null {
    for (const lip of this.lips) {
      const u = (s - lip.s) / lip.span;
      if (u <= 0 || u >= 1) continue;
      const w = ramp(u / EASE) * ramp((1 - u) / EASE);
      // Thrown up the outer wall of each bend: the flock as one, or the bend would shear it into a string.
      const bend = Math.max(0, Math.min(1, (this.front - lip.s) / lip.span));
      const a = x / R + Math.sin(bend * Math.PI * 2) * (this.calm ? CALM_BANK : BANK);
      this.out.x = x + (Math.sin(a) * R - x) * w;
      this.out.y = (1 - Math.cos(a)) * R * w;
      this.out.roll = a * w;
      return this.out;
    }
    return null;
  }
}
