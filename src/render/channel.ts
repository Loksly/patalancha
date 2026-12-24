/** One stretch of inflatable channel: water and two rims, cut to a range of `s` and bent along a fork. */
import { AdditiveBlending, Color, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Shape, Vector4, type BufferGeometry, type IUniform, type Texture } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BEND, type Piece } from './game/track';
import { waterMaterial, type WaterField, type WaterLook, type WaterMaterial } from './water';

export interface ChannelUniforms {
  /** World z where this stretch starts and stops. */
  uStart: IUniform<number>; uEnd: IUniform<number>;
  /** Centre of the trunk, and the sideways bend: amount, s0, s1, length. */
  uBase: IUniform<number>; uBend: IUniform<Vector4>;
  /** Non-zero while another branch shares the water. */
  uSibling: IUniform<number>;
}

export const channelUniforms = (): ChannelUniforms => ({
  uStart: { value: 1e7 }, uEnd: { value: -1e7 }, uBase: { value: 0 }, uBend: { value: new Vector4(0, 0, 1e7, BEND) }, uSibling: { value: 0 },
});

/** GLSL shared by the water and the rims. `s` is -z. */
export const CHANNEL_GLSL = `
  uniform float uStart, uEnd, uBase, uSibling; uniform vec4 uBend;
  float bendX(float s){ return uBend.x * smoothstep(0., 1., (s - uBend.y) / uBend.w) * (1. - smoothstep(0., 1., (s - (uBend.z - uBend.w)) / uBend.w)); }
  float otherX(float s){ return uSibling != 0. && s > uBend.y && s < uBend.z ? uBase - bendX(s) : 1e6; }`;

/** Bends a vertex and leaves its world position in `vW`. */
export const CHANNEL_VERTEX = `#include <begin_vertex>
  transformed.x += bendX(-(modelMatrix * vec4(transformed, 1.)).z);
  vW = (modelMatrix * vec4(transformed, 1.)).xyz;`;

export interface ChannelLook { water: WaterLook; rim: [number, number]; /** The rims are lanes of cork floats that light up as they are reached. */ lanes?: boolean }

/** How far down the channel the lane floats have been reached; one for every stretch. */
export const laneFront = { value: 0 };

export class Channel {
  readonly group = new Group();
  readonly uniforms = channelUniforms();
  readonly water: WaterMaterial;
  private readonly stripes = { cA: { value: new Color() }, cB: { value: new Color() }, uLanes: { value: 0 }, uFront: laneFront };
  private readonly rims: Mesh;
  /** The light the lane floats throw around them: only made for a world that has them. */
  private halo?: Mesh;
  private readonly half: number;

  constructor(look: ChannelLook, shapes: { surface: BufferGeometry; rims: BufferGeometry }, cells: Texture, field: WaterField) {
    this.water = waterMaterial(cells, look.water, field, this.uniforms);
    this.stripes.cA.value.set(look.rim[0]);
    this.stripes.cB.value.set(look.rim[1]);
    this.stripes.uLanes.value = look.lanes ? 1 : 0;
    const surface = new Mesh(shapes.surface, this.water);
    surface.receiveShadow = true;
    surface.frustumCulled = false;
    this.rims = new Mesh(shapes.rims, this.rimMaterial(look));
    this.rims.castShadow = this.rims.receiveShadow = true;
    this.rims.frustumCulled = false;
    this.group.add(surface, this.rims);
    this.group.visible = false;
    this.half = look.water.halfWidth;
    this.glow(!!look.lanes);
  }

  repaint(look: ChannelLook): void {
    this.water.repaint!(look.water);
    this.stripes.cA.value.set(look.rim[0]);
    this.stripes.cB.value.set(look.rim[1]);
    this.stripes.uLanes.value = look.lanes ? 1 : 0;
    this.glow(!!look.lanes);
  }

  private glow(on: boolean): void {
    if (on && !this.halo) {
      this.halo = new Mesh(haloShape(this.half), haloMaterial(this.half, { ...this.uniforms, ...this.stripes }));
      this.halo.frustumCulled = false;
      this.group.add(this.halo);
    }
    if (this.halo) this.halo.visible = on;
  }

  set(p: Piece, s: number): void {
    const u = this.uniforms;
    u.uStart.value = -p.from;
    u.uEnd.value = -p.to;
    u.uBase.value = p.x;
    u.uBend.value.set(p.bend, p.s0, p.s1, BEND);
    u.uSibling.value = p.sibling;
    this.group.position.set(p.x, p.y, this.group.position.z);
    // The shadow pass does not bend, so a branch would cast its rims in the wrong place.
    // Nor does a stretch beyond the reach of the shadow map need to pay for the pass.
    this.rims.castShadow = !p.bend && p.from < s + 24;
  }

  /** Inflatable candy-striped edge. Stripes are painted in world space, so it can follow the camera for ever. */
  private rimMaterial(look: ChannelLook): MeshStandardMaterial {
    const m = new MeshStandardMaterial({ roughness: 0.22 }), half = look.water.halfWidth.toFixed(2);
    m.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, this.uniforms);
      Object.assign(p.uniforms, this.stripes);
      p.vertexShader = p.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vW;${CHANNEL_GLSL}`)
        .replace('#include <begin_vertex>', CHANNEL_VERTEX);
      p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform vec3 cA, cB; uniform float uLanes, uFront; vec3 laneLight; float laneCore;${CHANNEL_GLSL}`)
        .replace('#include <color_fragment>', `if (vW.z < uEnd || vW.z > uStart || abs(vW.x - otherX(-vW.z)) < ${half} - .15) discard;
          float seg = vW.z / 3.2; float f = fract(seg), aa = fwidth(seg) * 1.5; float st = smoothstep(.5 - aa, .5 + aa, f) * (1. - smoothstep(1. - aa, 1., f));
          diffuseColor.rgb = mix(cA, cB, st); float seam = min(min(abs(f - .5), f), 1. - f); diffuseColor.rgb *= mix(.72, 1., smoothstep(0., .05, seam));
          laneLight = vec3(0.);
          laneCore = 0.;
          if (uLanes > .5) {
            // Floats threaded on a rope, in sections of one colour that switch on as the flock gets near.
            float cork = -vW.z / .9, section = floor(-vW.z / 6.3), c = fract(cork), ca = fwidth(cork) * 1.2;
            float body = smoothstep(.08 - ca, .08 + ca, c) * (1. - smoothstep(.92 - ca, .92 + ca, c));
            vec3 tone = mod(section, 2.) < 1. ? cA : cB;
            diffuseColor.rgb = tone * mix(.02, .13, body);
            float on = clamp((uFront + 14. - section * 6.3) / 3., 0., 1.);
            laneLight = tone * body * mix(.08, .95, on);
            laneCore = body * on;
          }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += laneLight;\nif (laneCore > 0.) totalEmissiveRadiance += mix(diffuseColor.rgb * 6., vec3(1.), .8) * laneCore * smoothstep(.62, .97, saturate(dot(normal, normalize(vViewPosition)))) * 1.15;')
        .replace('#include <normal_fragment_maps>', 'float sg = fract(vW.z / 1.6) - .5; normal = normalize(normal + (viewMatrix * vec4(0., 0., sg * abs(sg) * 1.5, 0.)).xyz);');
    };
    m.customProgramCacheKey = () => 'rim';
    return m;
  }
}

const haloShapes = new Map<number, BufferGeometry>();
/** Two flat bands, one along each rim, just above the water. */
function haloShape(halfWidth: number): BufferGeometry {
  let g = haloShapes.get(halfWidth);
  if (!g) haloShapes.set(halfWidth, g = mergeGeometries([-1, 1].map((side) => new PlaneGeometry(4, 150, 1, 150).rotateX(-Math.PI / 2).translate(side * (halfWidth + 0.5), 0.04, -55)))!);
  return g;
}

/** Added light: a reflection of the floats on the water beside them, and a halo on the far side. */
function haloMaterial(halfWidth: number, uniforms: Record<string, IUniform>): ShaderMaterial {
  const half = halfWidth.toFixed(2);
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms,
    vertexShader: `varying vec3 vW;${CHANNEL_GLSL}
      void main(){ vec3 transformed = position; transformed.x += bendX(-(modelMatrix * vec4(transformed, 1.)).z);
        vec4 w = modelMatrix * vec4(transformed, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform vec3 cA, cB; uniform float uFront;${CHANNEL_GLSL}
      void main(){
        if (vW.z < uEnd || vW.z > uStart || abs(vW.x - otherX(-vW.z)) < ${half} + 1.1) discard;
        float section = floor(-vW.z / 6.3), on = clamp((uFront + 14. - section * 6.3) / 3., 0., 1.);
        vec3 tone = mod(section, 2.) < 1. ? cA : cB;
        float d = abs(vW.x - uBase - bendX(-vW.z));
        // Broken along the water, smooth in the air.
        float inner = exp(-max(0., ${half} - d) * 2.3) * (.45 + .18 * sin(vW.z * 4.1 + d * 5.) * sin(vW.z * 1.7));
        float outer = exp(-max(0., d - ${half} - 1.1) * 2.4) * .5;
        gl_FragColor = vec4(tone * (d < ${half} + .5 ? inner : outer) * on, 1.);
        #include <colorspace_fragment>
      }`,
  });
}

/** Geometry shared by every stretch: 150 long, from 130 ahead of where it is placed to 20 behind. */
export function channelShapes(halfWidth: number): { surface: BufferGeometry; rims: BufferGeometry } {
  const surface = new PlaneGeometry(halfWidth * 2 + 0.3, 150, 1, 150).rotateX(-Math.PI / 2).translate(0, 0, -55);
  const sides = [1, -1].map((side) => {
    const s = new Shape();
    s.absarc(halfWidth + 0.52, 0.12, 0.62, 0, Math.PI * 2, false);
    const g = new ExtrudeGeometry(s, { depth: 150, steps: 100, bevelEnabled: false, curveSegments: 16 });
    g.translate(0, 0, -130);
    if (side < 0) g.rotateZ(Math.PI).translate(0, 0.24, 0);
    return g;
  });
  return { surface, rims: mergeGeometries(sides)! };
}
