/**
 * Water. Two ideas make it special:
 *  - a tiny scrolling "field" texture remembers foam and dye, so wakes linger and bath bombs really colour the water;
 *  - caustics come from one tileable cell texture baked at start-up, cheap enough for phones.
 */
import {
  AddEquation, BufferAttribute, BufferGeometry, Color, CustomBlending, DataTexture, DynamicDrawUsage, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PlaneGeometry, Points, RGBAFormat, RepeatWrapping,
  Scene, ShaderMaterial, Texture, UnsignedByteType, Vector2, Vector4, WebGLRenderTarget, ZeroFactor, type WebGLRenderer,
} from 'three';
import { CHANNEL_GLSL, CHANNEL_VERTEX, channelUniforms, type ChannelUniforms } from './channel';
import { clock, flare } from './materials';

/** R: distance to cell borders, G: distance to cell centre, B and A: soft noise. Tiles seamlessly. */
export function bakeCells(size = 256, cells = 9): DataTexture {
  const hash = (x: number, y: number, s: number) => { const v = Math.sin(((x + cells) % cells) * 127.1 + ((y + cells) % cells) * 311.7 + s) * 43758.5453; return v - Math.floor(v); };
  // Tiling value noise over a lattice hashed once.
  const noise = (f: number, s: number) => {
    const lattice = new Float64Array(f * f);
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const q = Math.sin(i * 157.3 + j * 113.9 + s) * 43758.5; lattice[j * f + i] = q - Math.floor(q); }
    return (u: number, v: number): number => {
      const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
      const i1 = (i + 1) % f, row = (j % f) * f, next = ((j + 1) % f) * f;
      return (lattice[row + i]! * (1 - p) + lattice[row + i1]! * p) * (1 - q) + (lattice[next + i]! * (1 - p) + lattice[next + i1]! * p) * q;
    };
  };
  const n5 = noise(5, 1), n11 = noise(11, 2), n4 = noise(4, 5), n13 = noise(13, 7);
  // One point per cell, hashed once: the per pixel search below is what takes the time.
  const side = cells + 2, px = new Float64Array(side * side), py = new Float64Array(side * side);
  for (let j = -1; j <= cells; j++) for (let i = -1; i <= cells; i++) {
    px[(j + 1) * side + i + 1] = i + 0.1 + 0.8 * hash(i, j, 0);
    py[(j + 1) * side + i + 1] = j + 0.1 + 0.8 * hash(i, j, 9.2);
  }
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * cells, v = (y / size) * cells, iu = Math.floor(u), iv = Math.floor(v);
    let d1 = 9, d2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const at = (iv + j + 1) * side + iu + i + 1, dx = px[at]! - u, dy = py[at]! - v, d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const k = (y * size + x) * 4;
    data[k] = Math.min(255, (d2 - d1) * 255);
    data[k + 1] = Math.min(255, d1 * 220);
    data[k + 2] = 255 * (n5(x / size, y / size) * 0.6 + n11(x / size, y / size) * 0.4);
    data[k + 3] = 255 * (n4(x / size, y / size) * 0.6 + n13(x / size, y / size) * 0.4);
  }
  const t = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const FIELD_W = 12.8, FIELD_L = 83.2, TEXEL = 0.1, BACK = 14;

/** Foam (alpha) and dye (rgb, premultiplied) painted in world space around the camera. */
export class WaterField {
  readonly window = new Vector4(-FIELD_W / 2, 0, FIELD_W, FIELD_L);
  private a: WebGLRenderTarget; private b: WebGLRenderTarget;
  private readonly cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly copyScene = new Scene(); private readonly stampScene = new Scene();
  private readonly copyMat: ShaderMaterial;
  private readonly pools: { data: Float32Array; col: Float32Array; geo: BufferGeometry; n: number }[] = [];
  private originZ = NaN;
  private originX = 0;

  constructor(private readonly max = 512) {
    const make = () => new WebGLRenderTarget(FIELD_W / TEXEL, FIELD_L / TEXEL, { depthBuffer: false, magFilter: LinearFilter, minFilter: LinearFilter });
    this.a = make(); this.b = make();
    this.copyMat = new ShaderMaterial({
      uniforms: { uMap: { value: null }, uShift: { value: new Vector2() }, uFade: { value: new Vector2() } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `uniform sampler2D uMap; uniform vec2 uShift, uFade; varying vec2 vUv;
        void main(){ vec2 p = vUv + uShift; vec4 c = p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. ? vec4(0.) : texture2D(uMap, p);
          gl_FragColor = max(vec4(0.), vec4(c.rgb * uFade.x, c.a * uFade.y) - 1.2 / 255.); }`,
      depthTest: false, depthWrite: false, toneMapped: false,
    });
    const quad = new Mesh(new PlaneGeometry(2, 2), this.copyMat); quad.frustumCulled = false; this.copyScene.add(quad);
    for (const dye of [false, true]) {
      const data = new Float32Array(max * 4), col = new Float32Array(max * 4), geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(new Float32Array(max * 3), 3));
      geo.setAttribute('aStamp', new BufferAttribute(data, 4).setUsage(DynamicDrawUsage));
      geo.setAttribute('aCol', new BufferAttribute(col, 4).setUsage(DynamicDrawUsage));
      const mat = new ShaderMaterial({
        uniforms: { uWin: { value: this.window } },
        vertexShader: `attribute vec4 aStamp, aCol; uniform vec4 uWin; varying vec4 vCol; varying float vRing;
          void main(){ vCol = aCol; vRing = aStamp.w; vec2 p = (aStamp.xy - uWin.xy) / uWin.zw * 2. - 1.;
            gl_Position = vec4(p, 0., 1.); gl_PointSize = aStamp.z * ${(2 / TEXEL).toFixed(1)}; }`,
        fragmentShader: `varying vec4 vCol; varying float vRing;
          void main(){ float d = length(gl_PointCoord - .5) * 2.; float disc = smoothstep(1., .35, d);
            float ring = smoothstep(.25, .08, abs(d - .78)); float k = mix(disc, ring, vRing) * vCol.a;
            gl_FragColor = ${dye ? 'vec4(vCol.rgb * k, k)' : 'vec4(0., 0., 0., k)'}; }`,
        transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: CustomBlending, blendEquation: AddEquation,
        blendSrc: dye ? OneFactor : ZeroFactor, blendDst: dye ? OneMinusSrcAlphaFactor : OneFactor,
        blendSrcAlpha: dye ? ZeroFactor : OneFactor, blendDstAlpha: OneFactor,
      });
      const pts = new Points(geo, mat); pts.frustumCulled = false; this.stampScene.add(pts);
      this.pools.push({ data, col, geo, n: 0 });
    }
  }
  get texture(): Texture { return this.a.texture; }

  /** Forgets every wake and stain, for a new level. */
  clear(gl: WebGLRenderer): void {
    const prev = gl.getRenderTarget(), color = gl.getClearColor(new Color()), alpha = gl.getClearAlpha();
    gl.setClearColor(0x000000, 0);
    for (const target of [this.a, this.b]) { gl.setRenderTarget(target); gl.clear(); }
    gl.setClearColor(color, alpha);
    gl.setRenderTarget(prev);
    this.originZ = NaN;
    for (const p of this.pools) p.n = 0;
  }

  foam(x: number, z: number, r: number, strength: number, ring = 0): void { this.push(0, x, z, r, ring, 1, 1, 1, strength); }
  dye(x: number, z: number, r: number, c: Color, strength: number): void { this.push(1, x, z, r, 0, c.r, c.g, c.b, strength); }
  private push(k: 0 | 1, x: number, z: number, r: number, ring: number, cr: number, cg: number, cb: number, s: number): void {
    const p = this.pools[k]!;
    if (p.n >= this.max) return;
    p.data.set([x, z, r, ring], p.n * 4); p.col.set([cr, cg, cb, s], p.n * 4); p.n++;
  }

  /** `flockZ` decreases as the flock advances; the window keeps it near its back edge, centred on `centre`. */
  update(gl: WebGLRenderer, flockZ: number, dt: number, centre = 0): void {
    const z = Math.round((flockZ + BACK - FIELD_L) / TEXEL) * TEXEL, x = Math.round((centre - FIELD_W / 2) / TEXEL) * TEXEL;
    const fresh = Number.isNaN(this.originZ);
    const shift = fresh ? 0 : (z - this.originZ) / FIELD_L, slide = fresh ? 0 : (x - this.originX) / FIELD_W;
    this.originZ = z; this.window.y = z; this.originX = x; this.window.x = x;
    this.copyMat.uniforms.uMap!.value = this.a.texture;
    this.copyMat.uniforms.uShift!.value.set(slide, shift);
    this.copyMat.uniforms.uFade!.value.set(Math.exp(-dt * 0.22), Math.exp(-dt * 1.15));
    for (const p of this.pools) { p.geo.setDrawRange(0, p.n); p.geo.attributes.aStamp!.needsUpdate = true; p.geo.attributes.aCol!.needsUpdate = true; p.n = 0; }
    const prev = gl.getRenderTarget(), auto = gl.autoClear;
    gl.autoClear = false;
    gl.setRenderTarget(this.b); gl.render(this.copyScene, this.cam); gl.render(this.stampScene, this.cam);
    gl.setRenderTarget(prev); gl.autoClear = auto;
    [this.a, this.b] = [this.b, this.a];
  }
}

export interface WaterLook { shallow: number; deep: number; glow: number; flow: number; scale: number; halfWidth: number; /** Light of its own, for water at night. */ shine?: number; /** How brightly the lines of light show. */ lines?: number; /** How much dimmer they are ahead of the flock, where the shooting is. */ calm?: number; }

/** `channel` cuts and bends the surface; the sea is left alone. */
/** The flock's distance, as far as the water is concerned. */
export const waterFocus = { value: 0 };

export type WaterMaterial = MeshStandardMaterial & { sync?: () => void; repaint?: (look: WaterLook) => void };

export function waterMaterial(cells: Texture, look: WaterLook, field?: WaterField, channel: ChannelUniforms = channelUniforms()): WaterMaterial {
  const m: WaterMaterial = new MeshStandardMaterial({ roughness: 0.16, metalness: 0, envMapIntensity: 0.6 });
  const u = {
    uTime: clock, uCells: { value: cells }, uField: { value: field?.texture ?? null }, uWin: { value: field?.window ?? new Vector4() },
    uShallow: { value: new Color(look.shallow) }, uDeep: { value: new Color(look.deep) }, uGlow: { value: new Color(look.glow) },
    uShine: { value: look.shine ?? 0 }, uLines: { value: look.lines ?? 0.3 }, uCalm: { value: look.calm ?? 0 }, uFocus: waterFocus, uFlow: { value: look.flow }, uScale: { value: look.scale }, uHalf: { value: look.halfWidth },
  };
  m.repaint = (l) => { u.uShallow.value.set(l.shallow); u.uDeep.value.set(l.deep); u.uGlow.value.set(l.glow); u.uShine.value = l.shine ?? 0; u.uLines.value = l.lines ?? 0.3; u.uCalm.value = l.calm ?? 0; };
  if (field) m.sync = () => { u.uField.value = field.texture; };
  const bends = look.halfWidth > 0;
  m.defines = { ...m.defines, ...(field ? { FIELD: '' } : {}), ...(bends ? { CHANNEL: '' } : {}) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, bends ? channel : {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${bends ? CHANNEL_GLSL : ''}`)
      .replace('#include <begin_vertex>', bends ? CHANNEL_VERTEX : '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; uniform float uTime, uFlow, uScale, uHalf, uShine, uLines, uCalm, uFocus;
      #ifdef CHANNEL
      ${CHANNEL_GLSL}
      #endif
      uniform sampler2D uCells, uField; uniform vec4 uWin; uniform vec3 uShallow, uDeep, uGlow;
      vec2 wuv; vec4 wField; float wFoam, wLines;
      vec2 wNoise(vec2 p){ return texture2D(uCells, p).ba - .5; }`)
      .replace('#include <color_fragment>', `
        #ifdef CHANNEL
          if (vW.z < uEnd || vW.z > uStart) discard;
        #endif
        wuv = vW.xz * uScale; vec2 drift = vec2(0., uTime * uFlow * uScale);
        vec2 warp = wNoise(wuv * .045 - drift * .02) * .22;
        float l1 = texture2D(uCells, wuv * .085 + warp - drift * .085).r;
        float l2 = texture2D(uCells, wuv * .13 - warp.yx + vec2(.37, .11) - drift * .16).r;
        wLines = pow(1. - smoothstep(0., .34, l1), 2.) * .65 + pow(1. - smoothstep(0., .3, l2), 2.) * .5;
        wField = vec4(0.);
        #ifdef FIELD
          vec2 fuv = (vW.xz - uWin.xy) / uWin.zw;
          if (fuv.y > 0. && fuv.y < 1.) wField = texture2D(uField, fuv + warp * .012);
        #endif
        float edge = 99.;
        #ifdef CHANNEL
          // Where two branches share the water, both shade it as the union of the two.
          edge = max(uHalf - abs(vW.x - uBase - bendX(-vW.z)), uHalf - otherGap(vW.x, -vW.z));
        #endif
        float body = uHalf > 0. ? smoothstep(0., uHalf * .8, edge) : .5 + warp.x * 2.2;
        diffuseColor.rgb = mix(uShallow, uDeep, clamp(body, 0., 1.));
        float dye = max(wField.r, max(wField.g, wField.b));
        diffuseColor.rgb = diffuseColor.rgb * (1. - dye * .92) + wField.rgb * .92;
        float lip = 1. - smoothstep(.05, .5 + warp.y * 1.6, edge);
        // Capped so a slow crowd never fills whole cells and turns into blocky white patches.
        float cellFoam = smoothstep(l1 * .75 + .05, l1 * .75 + .3, min(wField.a, .64));
        wFoam = clamp(max(cellFoam, lip * smoothstep(.15, .5, lip + .4 - l2 * .5)), 0., 1.);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .9, .97), wFoam * .88);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .75, wFoam);')
      .replace('#include <normal_fragment_maps>', `
        vec2 n1 = wNoise(wuv * .16 - drift * .1) + wNoise(wuv * .31 + drift * .05 + .5) * .7;
        vec3 wn = normalize(vec3(n1.x * .5 * (1. - wFoam * .6), 1., n1.y * .5 * (1. - wFoam * .6)));
        normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(uGlow, wField.rgb + .15, clamp(dye * 1.2, 0., 1.)) * wLines * (1. - wFoam) * uLines * (1. - uCalm * smoothstep(-2., 5., -vW.z - uFocus));\ntotalEmissiveRadiance += diffuseColor.rgb * uShine;');
    flare(s, true);
  };
  m.customProgramCacheKey = () => `water-${field ? 1 : 0}${bends ? 1 : 0}`;
  return m;
}
