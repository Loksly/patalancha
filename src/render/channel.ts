/** One stretch of inflatable channel: water and two rims, cut to a range of `s` and bent along a fork. */
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Group, Matrix4, Mesh, MeshDepthMaterial, MeshStandardMaterial, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial, Vector4, type IUniform, type Texture } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BEND, BRANCH3, type Piece } from './game/track';
import { flare } from './materials';
import { waterMaterial, type WaterField, type WaterLook, type WaterMaterial } from './water';

export interface ChannelUniforms {
  /** World z where this stretch starts and stops. */
  uStart: IUniform<number>; uEnd: IUniform<number>;
  /** Centre of the trunk, and the sideways bend: amount, s0, s1, length. */
  uBase: IUniform<number>; uBend: IUniform<Vector4>;
  /** Non-zero while another branch shares the water. */
  uSibling: IUniform<number>;
  uPinch: IUniform<Vector4[]>;
}

/** Where the floats close in, for every stretch: from, to, how far each side moves in and over what distance. */
export const pinch = { value: [new Vector4(0, 0, 0, 1), new Vector4(0, 0, 0, 1)] };

/** How far the sides have moved in at `s`. */
const PINCH_GLSL = `
  uniform vec4 uPinch[2];
  float pinched(float s){ float w = 0.; for (int i = 0; i < 2; i++) { vec4 p = uPinch[i]; w = max(w, p.z * clamp((s - p.x) / p.w, 0., 1.) * clamp((p.y - s) / p.w, 0., 1.)); } return w; }`;

export const channelUniforms = (): ChannelUniforms => ({
  uStart: { value: 1e7 }, uEnd: { value: -1e7 }, uBase: { value: 0 }, uBend: { value: new Vector4(0, 0, 1e7, BEND) }, uSibling: { value: 0 }, uPinch: pinch,
});

/** GLSL shared by the water and the rims. `s` is -z. */
export const CHANNEL_GLSL = `
  uniform float uStart, uEnd, uBase, uSibling; uniform vec4 uBend;
  float bendT(float s){ return smoothstep(0., 1., (s - uBend.y) / uBend.w) * (1. - smoothstep(0., 1., (s - (uBend.z - uBend.w)) / uBend.w)); }
  float bendX(float s){ return uBend.x * bendT(s); }
  // How far 'x' is from the middle of the nearest other branch that shares the water: one in a fork of two, two in a fork of three.
  float otherGap(float x, float s){
    if (uSibling == 0. || s <= uBend.y || s >= uBend.z) return 1e6;
    if (uSibling < 500.) return abs(x - uBase + bendX(s));
    float gap = 1e6;
    for (int k = -1; k < 2; k++) {
      float way = float(k) * ${BRANCH3.toFixed(2)};
      if (abs(way - uBend.x) > 1.) gap = min(gap, abs(x - uBase - way * bendT(s)));
    }
    return gap;
  }${PINCH_GLSL}`;

/** Bends a vertex and leaves its world position in `vW`. */
export const CHANNEL_VERTEX = `#include <begin_vertex>
  float along = -(modelMatrix * vec4(transformed, 1.)).z;
  transformed.x += bendX(along) - sign(transformed.x) * pinched(along);
  vW = (modelMatrix * vec4(transformed, 1.)).xyz;`;

/** A rim stops where its stretch does, and where it would run over the other branch. */
const trim = (half: string) => `if (vW.z < uEnd || vW.z > uStart || otherGap(vW.x, -vW.z) < ${half} - .15) discard;`;

export interface ChannelLook { water: WaterLook; rim: [number, number]; /** The rims are lanes of cork floats that light up as they are reached. */ lanes?: boolean; /** The rims are a copper pipe. */ copper?: boolean }

/** How far down the channel the lane floats have been reached; one for every stretch. */
export const laneFront = { value: 0 };

export class Channel {
  readonly group = new Group();
  readonly uniforms = channelUniforms();
  readonly water: WaterMaterial;
  private readonly stripes = { cA: { value: new Color() }, cB: { value: new Color() }, uLanes: { value: 0 }, uCopper: { value: 0 }, uFront: laneFront };
  private readonly rims: Mesh;
  /** The rows of the rims that this stretch is made of. */
  private rows: [number, number] = [0, ROWS];

  constructor(look: ChannelLook, shapes: { surface: BufferGeometry; rims: BufferGeometry }, cells: Texture, field: WaterField) {
    this.water = waterMaterial(cells, look.water, field, this.uniforms);
    this.stripes.cA.value.set(look.rim[0]);
    this.stripes.cB.value.set(look.rim[1]);
    this.stripes.uLanes.value = look.lanes ? 1 : 0;
    this.stripes.uCopper.value = look.copper ? 1 : 0;
    const surface = new Mesh(shapes.surface, this.water);
    surface.receiveShadow = true;
    surface.frustumCulled = false;
    this.rims = new Mesh(shapes.rims, this.rimMaterial(look));
    this.rims.castShadow = this.rims.receiveShadow = true;
    this.rims.customDepthMaterial = this.rimShadow(look.water.halfWidth.toFixed(2));
    this.rims.frustumCulled = false;
    // The geometry is shared: each stretch asks for its own share just before it is drawn.
    this.rims.onBeforeRender = this.rims.onBeforeShadow = () => shapes.rims.setDrawRange(this.rows[0] * ROW, (this.rows[1] - this.rows[0]) * ROW);
    this.group.add(surface, this.rims);
    this.group.visible = false;
  }

  repaint(look: ChannelLook): void {
    this.water.repaint!(look.water);
    this.stripes.cA.value.set(look.rim[0]);
    this.stripes.cB.value.set(look.rim[1]);
    this.stripes.uLanes.value = look.lanes ? 1 : 0;
    this.stripes.uCopper.value = look.copper ? 1 : 0;
  }

  set(p: Piece, s: number): void {
    const u = this.uniforms;
    u.uStart.value = -p.from;
    u.uEnd.value = -p.to;
    u.uBase.value = p.x;
    u.uBend.value.set(p.bend, p.s0, p.s1, BEND);
    u.uSibling.value = p.sibling;
    this.group.position.set(p.x, p.y, this.group.position.z);
    // Its ends, counted in rows from the near end of the geometry, which lies `BEHIND` the flock at `s`.
    const row = (at: number) => Math.max(0, Math.min(ROWS, ((at - s + BEHIND) * ROWS) / LENGTH));
    this.rows = [Math.floor(row(p.from)), Math.ceil(row(p.to))];
    // A branch casts none, as it has always been; nor does a stretch beyond the reach of the shadow map need to pay for the pass.
    this.rims.castShadow = !p.bend && !p.sibling && p.from < s + 24;
  }

  /** The shadow of a rim is cut like the rim: whole, it runs on past the end as long stripes on the sea. */
  private rimShadow(half: string): MeshDepthMaterial {
    const m = new MeshDepthMaterial();
    m.onBeforeCompile = (p) => {
      Object.assign(p.uniforms, this.uniforms);
      p.vertexShader = p.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vW;${CHANNEL_GLSL}`)
        .replace('#include <begin_vertex>', CHANNEL_VERTEX);
      p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${CHANNEL_GLSL}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${trim(half)}`);
    };
    m.customProgramCacheKey = () => 'rim-shadow';
    return m;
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
      p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform vec3 cA, cB; uniform float uLanes, uCopper, uFront; vec3 laneLight; float laneCore;${CHANNEL_GLSL}`)
        .replace('#include <color_fragment>', `${trim(half)}
          float seg = vW.z / 3.2; float f = fract(seg), aa = fwidth(seg) * 1.5; float st = smoothstep(.5 - aa, .5 + aa, f) * (1. - smoothstep(1. - aa, 1., f));
          diffuseColor.rgb = mix(cA, cB, st); float seam = min(min(abs(f - .5), f), 1. - f); diffuseColor.rgb *= mix(.72, 1., smoothstep(0., .05, seam));
          // Pipe: no stripes, a soft joint every so often.
          if (uCopper > .5) diffuseColor.rgb = mix(cA, cB, .5 + .5 * sin(vW.z * .55 + sin(vW.z * 1.3))) * mix(.62, 1., smoothstep(0., .06, abs(fract(seg) - .5)));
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
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (uCopper > .5) metalnessFactor = .6;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += laneLight;\nif (laneCore > 0.) totalEmissiveRadiance += mix(diffuseColor.rgb * 6., vec3(1.), .8) * laneCore * smoothstep(.62, .97, saturate(dot(normal, normalize(vViewPosition)))) * 1.15;')
        .replace('#include <normal_fragment_maps>', 'float sg = fract(vW.z / 1.6) - .5; normal = normalize(normal + (viewMatrix * vec4(0., 0., sg * abs(sg) * 1.5, 0.)).xyz);');
      flare(p);
    };
    m.customProgramCacheKey = () => 'rim';
    return m;
  }
}

/** The varyings, or attributes, that stand in for one stretch's uniforms when all of them are drawn at once. */
export const perStretch = (from: string): string => CHANNEL_GLSL.replace(/uniform (?!vec4 uPinch)[^;]*;/g, '')
  .replace('float bendT', `#define uStart ${from}Span.x\n  #define uEnd ${from}Span.y\n  #define uBase ${from}Span.z\n  #define uSibling ${from}Span.w\n  #define uBend ${from}Bend\n  float bendT`);

/**
 * Added light round the lane floats: a reflection on the water beside them and a halo on the far side.
 * Every stretch of channel in one draw.
 */
export class LaneHalos {
  readonly mesh: InstancedMesh;
  private readonly span: InstancedBufferAttribute;
  private readonly bend: InstancedBufferAttribute;
  private readonly at = new Matrix4();

  constructor(halfWidth: number, rim: [number, number], count: number) {
    const geometry = mergeGeometries([-1, 1].map((side) => new PlaneGeometry(4, 150, 1, 150).rotateX(-Math.PI / 2).translate(side * (halfWidth + 0.5), 0.04, -55)))!;
    this.span = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.bend = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    geometry.setAttribute('aSpan', this.span);
    geometry.setAttribute('aBend', this.bend);
    const half = halfWidth.toFixed(2);
    this.mesh = new InstancedMesh(geometry, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { cA: { value: new Color(rim[0]) }, cB: { value: new Color(rim[1]) }, uFront: laneFront, uPinch: pinch },
      vertexShader: `attribute vec4 aSpan, aBend; varying vec4 vSpan, vBend; varying vec3 vW;${perStretch('a')}
        void main(){ vSpan = aSpan; vBend = aBend; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); w.x += bendX(-w.z) - sign(position.x) * pinched(-w.z);
          vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec4 vSpan, vBend; varying vec3 vW; uniform vec3 cA, cB; uniform float uFront;${perStretch('v')}
        void main(){
          if (vW.z < uEnd || vW.z > uStart || otherGap(vW.x, -vW.z) < ${half} + 1.1) discard;
          float section = floor(-vW.z / 6.3), on = clamp((uFront + 14. - section * 6.3) / 3., 0., 1.);
          vec3 tone = mod(section, 2.) < 1. ? cA : cB;
          float d = abs(vW.x - uBase - bendX(-vW.z)) + pinched(-vW.z);
          // Broken along the water, smooth in the air.
          float inner = exp(-max(0., ${half} - d) * 2.3) * (.45 + .18 * sin(vW.z * 4.1 + d * 5.) * sin(vW.z * 1.7));
          float outer = exp(-max(0., d - ${half} - 1.1) * 2.4) * .5;
          gl_FragColor = vec4(tone * (d < ${half} + .5 ? inner : outer) * on, 1.);
          #include <colorspace_fragment>
        }`,
    }), count);
    this.mesh.frustumCulled = false;
  }

  set(channels: readonly Channel[]): void {
    let n = 0;
    for (const c of channels) {
      if (!c.group.visible) continue;
      const u = c.uniforms, b = u.uBend.value;
      this.span.setXYZW(n, u.uStart.value, u.uEnd.value, u.uBase.value, u.uSibling.value);
      this.bend.setXYZW(n, b.x, b.y, b.z, b.w);
      this.mesh.setMatrixAt(n++, this.at.setPosition(c.group.position));
    }
    this.mesh.count = n;
    this.span.needsUpdate = this.bend.needsUpdate = this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Every stretch is as long as this, from `BEHIND` the place where it is put to 130 ahead. */
const LENGTH = 150, BEHIND = 20;
/** Rims are cut in this many rows along, and this many sides round. */
const ROWS = 100, SIDES = 14;
/** Indices of one row of both rims. */
const ROW = 2 * SIDES * 6;

/** Both inflatable edges as round tubes, stored row by row so that a stretch can draw only its own. */
function rimShapes(halfWidth: number): BufferGeometry {
  const position: number[] = [], normal: number[] = [], index: number[] = [];
  for (let i = 0; i <= ROWS; i++) for (const side of [1, -1]) for (let j = 0; j < SIDES; j++) {
    const a = (j / SIDES) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
    position.push(side * (halfWidth + 0.52) + x * 0.62, 0.12 + y * 0.62, BEHIND - (i * LENGTH) / ROWS);
    normal.push(x, y, 0);
  }
  for (let i = 0; i < ROWS; i++) for (let side = 0; side < 2; side++) for (let j = 0; j < SIDES; j++) {
    const at = (row: number, k: number) => (row * 2 + side) * SIDES + (k % SIDES);
    index.push(at(i, j), at(i + 1, j), at(i, j + 1), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/** Geometry shared by every stretch. */
export function channelShapes(halfWidth: number): { surface: BufferGeometry; rims: BufferGeometry } {
  const surface = new PlaneGeometry(halfWidth * 2 + 0.3, LENGTH, 1, LENGTH).rotateX(-Math.PI / 2).translate(0, 0, BEHIND - LENGTH / 2);
  return { surface, rims: rimShapes(halfWidth) };
}
