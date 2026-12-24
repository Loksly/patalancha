/** The surfaces of the slide, painted by their place on it: no textures, no lights. */
import { AdditiveBlending, BackSide, Color, DoubleSide, ShaderMaterial } from 'three';
import { clock } from '../materials';
import { WATERLINE } from './course';

export const SKY_TOP = 0x2b1d78, SKY_LOW = 0xffa884;
const FOG = `
  uniform vec3 uFog;
  varying float vFar;
  vec3 fogged(vec3 c){ return mix(c, uFog, smoothstep(55.0, 140.0, vFar)); }`;
const END = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const fog = () => ({ uFog: { value: new Color(SKY_LOW) }, uTime: clock });

const pipeVertex = `
  attribute vec3 aPipe;
  varying vec3 vPipe;
  varying float vFar;
  void main(){
    vPipe = aPipe;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFar = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

export const troughMaterial = () => new ShaderMaterial({
  side: DoubleSide,
  uniforms: fog(),
  vertexShader: pipeVertex,
  fragmentShader: `
    uniform float uTime;
    varying vec3 vPipe;
    ${FOG}
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main(){
      float a = vPipe.x, s = vPipe.y, shut = vPipe.z, side = abs(a);
      vec3 c;
      float line = ${WATERLINE.toFixed(2)} + 0.05 * noise(vec2(s * 0.8 - uTime * 9.0, a * 3.0));
      if (side < line) {
        // Water: deep in the middle, with long streaks racing down it.
        c = mix(vec3(0.0, 0.24, 0.62), vec3(0.0, 0.55, 0.82), smoothstep(0.0, line, side));
        float streak = noise(vec2(a * 11.0, s * 0.22 - uTime * 4.0)) * noise(vec2(a * 23.0, s * 0.5 - uTime * 10.0));
        c += vec3(0.55, 0.85, 1.0) * smoothstep(0.36, 0.62, streak);
        c = mix(c, vec3(0.85, 0.97, 1.0), smoothstep(line - 0.07, line, side));
      } else {
        // Walls of glossy plastic in broad bands, with a white seam that shows the speed.
        float band = step(0.5, fract(s / 16.0));
        c = mix(vec3(0.16, 0.05, 0.55), vec3(0.46, 0.07, 0.56), band);
        c = mix(c * 0.6, c * 1.35, smoothstep(line, 1.4, side));
        c += vec3(0.55, 0.6, 1.0) * pow(max(0.0, 1.0 - abs(side - 1.12) * 5.0), 3.0) * 0.35;
        c = mix(c, vec3(0.95, 0.96, 1.0), step(0.955, fract(s / 8.0)));
      }
      if (shut > 0.5) {
        // Inside the tube: dark, with rings of light going by.
        float n = floor(s / 6.0);
        vec3 neon = 0.55 + 0.45 * cos(n * 1.9 + vec3(0.0, 2.1, 4.2));
        float d = abs(fract(s / 6.0) - 0.5) * 6.0;
        if (side >= line) c *= 0.3;
        else c *= 0.65;
        c += neon * (smoothstep(0.35, 0.05, d) * 1.5 + 0.18 * smoothstep(1.8, 0.0, d));
      }
      gl_FragColor = vec4(fogged(c), 1.0);
      ${END}
    }`,
});

export const roofMaterial = () => new ShaderMaterial({
  side: DoubleSide,
  transparent: true,
  depthWrite: false,
  uniforms: fog(),
  vertexShader: pipeVertex,
  fragmentShader: `
    uniform float uTime;
    varying vec3 vPipe;
    ${FOG}
    void main(){
      float s = vPipe.y, n = floor(s / 6.0);
      vec3 neon = 0.55 + 0.45 * cos(n * 1.9 + vec3(0.0, 2.1, 4.2));
      float d = abs(fract(s / 6.0) - 0.5) * 6.0;
      vec3 c = vec3(0.04, 0.02, 0.16) + neon * (smoothstep(0.35, 0.05, d) * 1.6 + 0.2 * smoothstep(1.8, 0.0, d));
      // Little lamps between the rings.
      float lamp = smoothstep(0.16, 0.02, length(vec2(fract(vPipe.x * 2.6) - 0.5, fract(s / 3.0) - 0.5)));
      c += vec3(1.0, 0.95, 0.7) * lamp;
      gl_FragColor = vec4(fogged(c), 0.9);
      ${END}
    }`,
});

export const jetMaterial = () => new ShaderMaterial({
  side: DoubleSide,
  transparent: true,
  depthWrite: false,
  uniforms: { uTime: clock },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float uTime;
    varying vec2 vUv;
    void main(){
      float run = fract(vUv.x * 3.0 - uTime * 2.6 + sin(vUv.y * 9.0) * 0.15);
      float edge = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
      float a = edge * (0.2 + 0.6 * smoothstep(0.35, 0.9, run)) * smoothstep(1.0, 0.65, vUv.x);
      // White with a dark fringe, or it would vanish over pale water.
      vec3 c = mix(vec3(0.05, 0.12, 0.4), vec3(1.0), smoothstep(0.08, 0.3, min(vUv.y, 1.0 - vUv.y)));
      gl_FragColor = vec4(c, a);
      ${END}
    }`,
});

export const poolMaterial = () => new ShaderMaterial({
  uniforms: fog(),
  vertexShader: 'varying vec2 vAt; varying float vFar; void main(){ vAt = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vFar = -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: `
    uniform float uTime;
    varying vec2 vAt;
    ${FOG}
    void main(){
      float r = length(vAt);
      vec3 c = mix(vec3(0.0, 0.62, 0.85), vec3(0.0, 0.2, 0.6), r / 17.0);
      c += vec3(0.5, 0.8, 0.9) * smoothstep(0.82, 1.0, sin(vAt.x * 1.3 + sin(vAt.y * 0.9 + uTime * 2.0) * 2.0) * sin(vAt.y * 1.1 + uTime * 1.4));
      gl_FragColor = vec4(fogged(c), 1.0);
      ${END}
    }`,
});

export const skyMaterial = () => new ShaderMaterial({
  side: BackSide,
  depthWrite: false,
  uniforms: { uTop: { value: new Color(SKY_TOP) }, uLow: { value: new Color(SKY_LOW) } },
  vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform vec3 uTop, uLow;
    varying vec3 vDir;
    void main(){
      float h = normalize(vDir).y;
      vec3 c = mix(uLow, vec3(0.9, 0.32, 0.55), smoothstep(-0.25, 0.12, h));
      c = mix(c, uTop, smoothstep(0.05, 0.6, h));
      c = mix(uLow, c, smoothstep(-0.45, -0.2, h));
      gl_FragColor = vec4(c, 1.0);
      ${END}
    }`,
});

/** Streaks of wind past the camera. */
export const windMaterial = () => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: AdditiveBlending,
  vertexShader: 'varying float vAlong; void main(){ vAlong = position.z + 0.5; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying float vAlong; void main(){ gl_FragColor = vec4(vec3(1.0), 0.35 * sin(vAlong * 3.14159)); ${END} }`,
});
