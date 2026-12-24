/**
 * The jacuzzi as seen: a round pool of warm water with a white rim edged in ink, so it stands out on the
 * channel, and bubbles that never stop. Everything moves in the shaders: nothing to update each frame.
 */
import {
  CatmullRomCurve3, CircleGeometry, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, ShaderMaterial, SphereGeometry,
  TubeGeometry, Vector3, type MeshStandardMaterial,
} from 'three';
import { clock } from './materials';
import { fuse, tinted } from './sculpt';

const BUBBLES = 48;

const water = (w: number, length: number) => new ShaderMaterial({
  uniforms: { uTime: clock }, transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float uTime; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    void main(){ float r = length(vUv);
      vec2 p = vUv * vec2(${(w / 2).toFixed(2)}, ${(length / 2).toFixed(2)}) * 1.9;
      vec2 cell = floor(p), f = fract(p) - .5; float h = hash(cell);
      float beat = fract(uTime * (.7 + h) + h * 7.);
      float ring = smoothstep(.07, .0, abs(length(f - (vec2(hash(cell + 3.), hash(cell + 9.)) - .5) * .5) - beat * .42)) * (1. - beat);
      vec3 c = mix(vec3(.16, .86, .72), vec3(.45, .24, .85), smoothstep(.1, 1., r));
      c += .1 * sin(p.x * 2.1 + uTime * 3.) * sin(p.y * 1.7 - uTime * 2.4);
      c = mix(c, vec3(1.), clamp(ring + smoothstep(.78, .98, r) * (.6 + .4 * sin(atan(vUv.y, vUv.x) * 18. + uTime * 5.)), 0., 1.));
      gl_FragColor = vec4(c, .9);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** Little spheres that rise, swell and pop, each at its own pace. */
const froth = () => new ShaderMaterial({
  uniforms: { uTime: clock }, transparent: true, depthWrite: false,
  vertexShader: `uniform float uTime; attribute float aPhase; varying vec3 vN;
    void main(){ float beat = fract(uTime * (.6 + fract(aPhase * 7.) * .8) + aPhase);
      vec4 p = instanceMatrix * vec4(position * (.35 + beat * .9) * step(beat, .92), 1.);
      p.y += beat * 1.1;
      vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * p; }`,
  fragmentShader: `varying vec3 vN;
    void main(){ float rim = 1. - abs(normalize(vN).z);
      gl_FragColor = vec4(vec3(1.), .3 + rim * .7);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** A tube round an ellipse of half axes `a` by `b`. */
function hoop(a: number, b: number, thick: number, y: number): TubeGeometry {
  const points = Array.from({ length: 48 }, (_, i) => new Vector3(Math.cos((i / 48) * Math.PI * 2) * a, y, Math.sin((i / 48) * Math.PI * 2) * b));
  return new TubeGeometry(new CatmullRomCurve3(points, true), 96, thick, 7, true);
}

/** `w` across and `length` along, centred on its own origin. */
export function poolGroup(w: number, length: number, rubber: MeshStandardMaterial): Group {
  const a = w / 2, b = length / 2, g = new Group();
  const surface = new Mesh(new CircleGeometry(1, 56).rotateX(-Math.PI / 2).scale(a, 1, b), water(w, length));
  surface.position.y = 0.09;
  surface.renderOrder = 1;
  const rim = new Mesh(fuse(
    tinted(hoop(a + 0.04, b + 0.04, 0.2, 0.16), 0xffffff),
    tinted(hoop(a + 0.25, b + 0.25, 0.09, 0.08), 0x1b1440),
    tinted(hoop(a - 0.18, b - 0.18, 0.06, 0.13), 0x1b1440),
  ), rubber);
  const ball = new SphereGeometry(0.17, 8, 6), phase = new Float32Array(BUBBLES);
  const bubbles = new InstancedMesh(ball, froth(), BUBBLES);
  const m = new Matrix4();
  for (let i = 0; i < BUBBLES; i++) {
    // A sunflower spread: even, and never in rows.
    const r = Math.sqrt((i + 0.5) / BUBBLES) * 0.88, t = i * 2.399963;
    bubbles.setMatrixAt(i, m.makeTranslation(Math.cos(t) * r * a, 0.15, Math.sin(t) * r * b));
    phase[i] = (i * 0.618) % 1;
  }
  ball.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1));
  bubbles.frustumCulled = false;
  bubbles.renderOrder = 2;
  g.add(surface, rim, bubbles);
  return g;
}
