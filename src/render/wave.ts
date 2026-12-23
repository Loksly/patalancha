/** The avalanche: one curling wave of foam from rim to rim, rolling away from the camera. */
import { BufferAttribute, DoubleSide, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { clock } from './materials';

/** Cross section as (z, height), from the toe behind the wave to the tip of the curling lip. -z is forward. */
const PROFILE: [number, number][] = [[3.6, 0], [2.3, 0.3], [1.3, 1.0], [0.55, 2.05], [-0.15, 2.65], [-0.95, 2.7], [-1.6, 2.2], [-1.75, 1.5], [-1.4, 1.1]];
export const WAVE_HEIGHT = 3.5;

function catmull(t: number): [number, number] {
  const n = PROFILE.length - 1, i = Math.min(n - 1, Math.floor(t * n)), u = t * n - i;
  const p = (k: number) => PROFILE[Math.max(0, Math.min(n, k))]!;
  const mix = (axis: 0 | 1) => {
    const a = p(i - 1)[axis], b = p(i)[axis], c = p(i + 1)[axis], d = p(i + 2)[axis];
    return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  };
  return [mix(0), mix(1)];
}

export function waveMesh(width: number): Mesh {
  const g = new PlaneGeometry(width, 1, 90, 36), p = g.getAttribute('position'), uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const [z, y] = catmull(uv.getY(i));
    p.setXYZ(i, p.getX(i), y * (WAVE_HEIGHT / 2.7), z * 1.2);
  }
  g.setAttribute('position', p as BufferAttribute);
  const m = new Mesh(g, new ShaderMaterial({
    uniforms: { uTime: clock, uSwell: { value: 1 } }, transparent: true, side: DoubleSide, forceSinglePass: true, depthWrite: false,
    vertexShader: `uniform float uTime, uSwell; varying vec2 vUv; varying float vX;
      void main(){ vUv = uv; vX = position.x; vec3 p = position;
        float ripple = 1. + .2 * sin(p.x * 1.6 + uTime * 6.) + .12 * sin(p.x * 3.9 - uTime * 9.);
        float lip = smoothstep(.45, 1., uv.y);
        p.y *= uSwell * mix(1., ripple, smoothstep(.1, .6, uv.y));
        p.z += lip * (sin(p.x * 2.3 + uTime * 5.) * .28 + sin(p.x * 5.7 - uTime * 7.) * .12);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `uniform float uTime, uSwell; varying vec2 vUv; varying float vX;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
      void main(){ float v = vUv.y;
        float n = noise(vec2(vX * 2.2, v * 9. - uTime * 3.)) * .65 + noise(vec2(vX * 6., v * 22. - uTime * 6.)) * .35;
        float crest = smoothstep(.4, .47, v + (n - .5) * .3 + .05 * sin(vX * 2.7 - uTime * 4.));
        float streak = smoothstep(.62, .85, noise(vec2(vX * 3.4 + sin(v * 7.) * .6, v * 2.5 - uTime * 4.))) * smoothstep(.08, .4, v);
        vec3 body = mix(vec3(.0, .07, .42), vec3(.0, .42, .78), smoothstep(.02, .45, v));
        body = mix(body, vec3(.55, .9, .97), streak * .7);
        // Foam with its own shading so it reads as lumps instead of a white sheet.
        vec3 foam = mix(vec3(.55, .76, .93), vec3(.95, .98, 1.), smoothstep(.3, .66, n));
        vec3 c = mix(body, foam, crest);
        float toe = 1. - smoothstep(0., .09, v + (n - .5) * .08); c = mix(c, foam, toe * .8);
        float alpha = mix(.82 + .12 * smoothstep(.05, .45, v), .96, crest) * smoothstep(0., .04, v);
        if (v > .9 && n < (v - .9) * 7.) discard;
        gl_FragColor = vec4(c, alpha * min(1., uSwell * 1.4));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 4;
  m.frustumCulled = false;
  return m;
}
