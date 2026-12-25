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
const vec = (hex: number): string => { const c = new Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
/**
 * On the slide home the sewer is left behind and morning comes: `uHome` says it is that one, `uMorning`
 * how far up it has got.
 */
export const homeward = { uHome: { value: 0 }, uMorning: { value: 0 }, uRush: { value: 1 } };
/** The sky as seen at height `h` of a direction: one gradient, wherever it is looked at from. */
const SKY = `
  uniform float uHome, uMorning;
  vec3 sky(float h){
    vec3 low = ${vec(SKY_LOW)};
    vec3 c = mix(low, vec3(0.9, 0.32, 0.55), smoothstep(-0.12, 0.3, h));
    c = mix(c, ${vec(SKY_TOP)}, smoothstep(0.1, 0.75, h));
    if (uHome < 0.5) return c;
    vec3 sewer = mix(${vec(0x4a2b7a)}, ${vec(0x170b33)}, smoothstep(-0.1, 0.6, h));
    vec3 day = mix(${vec(0xfff0c4)}, ${vec(0x3fbdf5)}, smoothstep(-0.05, 0.6, h));
    return mix(sewer, day, uMorning);
  }`;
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
  uniforms: { ...fog(), ...homeward, uLip: { value: 1 } },
  vertexShader: pipeVertex,
  fragmentShader: `
    uniform float uTime, uHome, uLip, uRush;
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
        if (uHome > 0.5) {
          // Lime out of the geyser, and clearer all the way up to the turquoise of the bathtub.
          vec3 lime = mix(vec3(0.12, 0.32, 0.0), vec3(0.42, 0.78, 0.02), smoothstep(0.0, line, side)) + vec3(0.5, 0.75, 0.15) * smoothstep(0.36, 0.62, streak);
          vec3 clear = mix(vec3(0.0, 0.5, 0.66), vec3(0.04, 0.82, 0.86), smoothstep(0.0, line, side)) + vec3(0.6, 0.9, 1.0) * smoothstep(0.36, 0.62, streak);
          c = mix(lime, clear, smoothstep(0.1, 0.8, s / uLip));
          // Arrowheads and streaks tearing up the climb, far faster than the flock: the water is going up.
          float arrow = smoothstep(0.7, 0.98, fract((s + side * 7.0 - uTime * 30.0 * uRush) / 9.0));
          float dart = smoothstep(0.55, 0.8, noise(vec2(a * 14.0, s * 0.13 - uTime * 5.5 * uRush)));
          c += vec3(0.5, 0.6, 0.45) * (arrow * 0.55 + dart * 0.6 * uRush);
          c = mix(c, vec3(0.9, 1.0, 0.95), smoothstep(line - 0.07, line, side));
        }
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
  // `uGone`: how far it has faded out, once the flock has jumped and the camera goes up through it.
  uniforms: { ...fog(), uGone: { value: 0 } },
  vertexShader: pipeVertex,
  fragmentShader: `
    uniform float uTime, uGone;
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
      gl_FragColor = vec4(fogged(c), 0.9 * (1.0 - uGone));
      ${END}
    }`,
});

/** White water with bands racing out of the nozzle, edged dark so it reads over pale water. */
export const jetMaterial = () => new ShaderMaterial({
  side: DoubleSide,
  uniforms: { uTime: clock },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform float uTime;
    varying vec2 vUv;
    void main(){
      float run = fract(vUv.x * 4.0 - uTime * 3.2 + sin(vUv.y * 12.566) * 0.14);
      vec3 c = mix(vec3(1.0), vec3(0.45, 0.82, 1.0), smoothstep(0.45, 0.95, run));
      float edge = min(vUv.y, 1.0 - vUv.y);
      // It breaks into tongues at the far end.
      if (vUv.x > 0.78 + 0.2 * sin(vUv.y * 25.0)) discard;
      gl_FragColor = vec4(mix(vec3(0.05, 0.1, 0.38), c, smoothstep(0.05, 0.09, edge)), 1.0);
      ${END}
    }`,
});

/** Cells of light on the floor of the water, as in the channel. */
const CAUSTICS = `
  uniform float uTime;
  vec2 hash2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
  float caustic(vec2 p){
    p += 0.35 * sin(p.yx * 1.7 + uTime * 0.9);
    vec2 i = floor(p), f = fract(p);
    float near = 8.0, next = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y), o = 0.5 + 0.4 * sin(uTime * 1.2 + 6.2832 * hash2(i + g));
      float d = length(g + o - f);
      if (d < near) { next = near; near = d; } else if (d < next) next = d;
    }
    return smoothstep(0.2, 0.0, next - near);
  }`;
const flatVertex = 'varying vec2 vAt; varying float vFar; void main(){ vAt = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vFar = -mv.z; gl_Position = projectionMatrix * mv; }';

/** Deep in the middle, turquoise at the edge; `uSplash` is the seconds since the flock landed. */
export const poolMaterial = (radius: number) => {
  const splash = { value: -1 };
  const material = new ShaderMaterial({
    uniforms: { ...fog(), uSplash: splash },
    vertexShader: flatVertex,
    fragmentShader: `
      uniform float uSplash;
      varying vec2 vAt;
      ${FOG}
      ${CAUSTICS}
      void main(){
        float r = length(vAt), k = r / ${radius.toFixed(1)};
        vec3 c = mix(vec3(0.0, 0.16, 0.5), vec3(0.0, 0.66, 0.84), smoothstep(0.15, 0.95, k));
        c += vec3(0.45, 0.9, 1.0) * caustic(vAt * 0.42) * (0.22 + 0.5 * k);
        // The shadow of the inflatable edge.
        c *= 1.0 - 0.45 * smoothstep(0.8, 0.93, k);
        if (uSplash >= 0.0) {
          for (int i = 0; i < 4; i++) {
            float age = uSplash - float(i) * 0.28;
            if (age < 0.0) continue;
            float d = r - age * 8.5, fade = max(0.0, 1.0 - age * 0.6);
            c = mix(c, vec3(0.02, 0.1, 0.35), smoothstep(1.0, 0.0, abs(d + 0.7)) * fade * 0.6);
            c = mix(c, vec3(0.95, 1.0, 1.0), smoothstep(0.65, 0.1, abs(d)) * fade);
          }
          c = mix(c, vec3(1.0), smoothstep(6.0, 0.0, r) * max(0.0, 1.0 - uSplash * 0.9));
        }
        gl_FragColor = vec4(fogged(c), 1.0);
        ${END}
      }`,
  });
  return { material, splash };
};

/** The open sea, far below everything. It fades into the very colour of the sky behind, so no line parts them. */
export const seaMaterial = () => new ShaderMaterial({
  uniforms: { uTime: clock, ...homeward },
  vertexShader: 'varying vec3 vWorld; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `
    varying vec3 vWorld;
    ${SKY}
    ${CAUSTICS}
    void main(){
      vec2 at = vWorld.xz;
      float swell = sin(at.x * 0.11 + uTime * 0.7) * sin(at.y * 0.09 - uTime * 0.5);
      vec3 c = vec3(0.02, 0.27, 0.6) + vec3(0.0, 0.1, 0.12) * swell;
      c += vec3(0.25, 0.65, 0.85) * caustic(at * 0.16) * 0.45;
      // Going home, what lies below is the sewer, and morning washes it out.
      if (uHome > 0.5) c = mix(vec3(0.05, 0.02, 0.12) + vec3(0.12, 0.3, 0.0) * caustic(at * 0.12), c, uMorning);
      vec3 view = vWorld - cameraPosition;
      c = mix(c, sky(normalize(view).y), smoothstep(60.0, 320.0, length(view)));
      gl_FragColor = vec4(c, 1.0);
      ${END}
    }`,
});

export const skyMaterial = () => new ShaderMaterial({
  side: BackSide,
  depthWrite: false,
  uniforms: homeward,
  vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    ${SKY}
    varying vec3 vDir;
    void main(){
      gl_FragColor = vec4(sky(normalize(vDir).y), 1.0);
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
