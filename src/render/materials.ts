import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, BufferGeometry, DynamicDrawUsage, Color, Frustum, Sphere, Vector3, type IUniform, type Material, type WebGLProgramParametersWithUniforms } from 'three';

export const clock: IUniform<number> = { value: 0 };

/** The two latest explosions: where, and their colour times what is left of their strength. */
export const blasts = { at: { value: [new Vector3(), new Vector3()] }, light: { value: [new Color(0), new Color(0)] } };

// A point light's diffuse part and nothing else, with its reach of 26 and decay of 1.6. It costs nothing between blasts.
const BLAST_GLSL = `
  uniform vec3 uBlastAt[2], uBlastLight[2];
  vec3 blastLight(vec3 p, vec3 n) {
    vec3 sum = vec3(0.);
    if (dot(uBlastLight[0] + uBlastLight[1], vec3(1.)) < .01) return sum;
    for (int i = 0; i < 2; i++) {
      vec3 l = (viewMatrix * vec4(uBlastAt[i], 1.)).xyz - p; float d = max(length(l), .05), w = saturate(1. - pow(d / 26., 4.));
      sum += uBlastLight[i] * (w * w / pow(d, 1.6) * saturate(dot(n, l / d)));
    }
    return sum * RECIPROCAL_PI;
  }`;

/**
 * Lets a lit material glow with the explosions near it. By vertex, unless its mesh is too coarse for
 * that (the water, a tablecloth). Call it after any other change to the end of the fragment shader.
 */
export function flare(s: WebGLProgramParametersWithUniforms, perPixel = false): void {
  s.uniforms.uBlastAt = blasts.at;
  s.uniforms.uBlastLight = blasts.light;
  let glow = 'blastLight(-vViewPosition, normal)';
  if (!perPixel) {
    glow = 'vBlast';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vBlast;${BLAST_GLSL}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvBlast = blastLight(mvPosition.xyz, normalize(transformedNormal));');
  }
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${perPixel ? BLAST_GLSL : 'varying vec3 vBlast;'}`)
    .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * ${glow};\n#include <opaque_fragment>`);
}

/** `flare` for a material with no shader changes of its own. */
export function flared<M extends Material>(m: M): M {
  m.onBeforeCompile = (s) => flare(s);
  m.customProgramCacheKey = () => 'flared';
  return m;
}

/** What the camera sees this frame, for the herds that are `culled` by it. */
export const sight = new Frustum();
const ball = new Sphere();

/**
 * How the Grime is dressed for its toughness, by the life each one is born with: the violet of always,
 * then raspberry, then nearly black with a golden edge. More of the same look would be cheating.
 */
export const toneOf = (life: number): 0 | 1 | 2 => (life < 2.5 ? 0 : life < 10 ? 1 : 2);

/** Glossy moulded rubber: PBR plus a coloured rim and a bit of light bleeding through the plastic. */
export function toyMaterial(o: { roughness?: number; rim?: number; bleed?: number; metalness?: number; /** A uniform of `toneOf`, for the Grime. */ tone?: IUniform<number> } = {}): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: o.roughness ?? 0.26, metalness: o.metalness ?? 0 });
  const rim = (o.rim ?? 0.6).toFixed(3), bleed = (o.bleed ?? 0.26).toFixed(3);
  m.onBeforeCompile = (s) => {
    flare(s);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        #ifdef USE_INSTANCING
          attribute float aFlash;
        #endif
        varying float vFlash;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vFlash = aFlash;
        #else
          vFlash = 0.0;
        #endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFlash;')
      .replace('#include <opaque_fragment>', `
        float facing = saturate(dot(normalize(normal), normalize(vViewPosition)));
        outgoingLight += diffuseColor.rgb * (pow(1.0 - facing, 3.0) * ${rim} + ${bleed});
        outgoingLight = mix(outgoingLight, vec3(2.2), vFlash);
        #include <opaque_fragment>`);
    if (!o.tone) return;
    // Repainted by brightness, so the models keep their shading; the whites of the eyes are left to see.
    // Gold is only ever a thin edge: a golden body would pass for a duck.
    s.uniforms.uTone = o.tone;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTone;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float lum = dot(diffuseColor.rgb, vec3(.299, .587, .114)), eye = smoothstep(.8, .93, lum);
        if (uTone > 1.5) diffuseColor.rgb = mix(vec3(.03, .018, .04) * (.5 + 2.2 * lum), vec3(.8, .78, 1.), eye);
        else if (uTone > .5) diffuseColor.rgb = mix(vec3(.46, .013, .2) * (.4 + 2.2 * lum), diffuseColor.rgb, eye);`)
      .replace('#include <opaque_fragment>', `
        if (uTone > 1.5) outgoingLight += vec3(1.2, .72, .1) * pow(1.0 - facing, 5.0) * 1.1;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `toy-${rim}-${bleed}${o.tone ? '-tone' : ''}`;
  return m;
}

/**
 * A crowd drawn in one call. Write transforms with `put`, then `commit`.
 *
 * It can carry lighter versions of its model in the same buffers: `light` draws the whole crowd with
 * the middle one, and the shadow pass, which only needs an outline, always takes the lowest. Choosing
 * is a matter of which range of indices is drawn, so it costs no draw call.
 */
/** Writes the sixteen numbers of a placed instance into `a` from `i`. Euler order YXZ. */
export function writeMatrix(a: { [i: number]: number }, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s: number, sy: number): void {
  const cx = Math.cos(pitch), sx = Math.sin(pitch), cy = Math.cos(yaw), siny = Math.sin(yaw), cz = Math.cos(roll), sz = Math.sin(roll);
  a[i] = (cy * cz + siny * sx * sz) * s; a[i + 1] = cx * sz * s; a[i + 2] = (-siny * cz + cy * sx * sz) * s; a[i + 3] = 0;
  a[i + 4] = (-cy * sz + siny * sx * cz) * sy; a[i + 5] = cx * cz * sy; a[i + 6] = (siny * sz + cy * sx * cz) * sy; a[i + 7] = 0;
  a[i + 8] = siny * cx * s; a[i + 9] = -sx * s; a[i + 10] = cy * cx * s; a[i + 11] = 0;
  a[i + 12] = x; a[i + 13] = y; a[i + 14] = z; a[i + 15] = 1;
}

/** Something that can be put at places: a herd, or one shape of a batch. */
export interface Placed { put(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s: number, sy?: number, flash?: number, shade?: number): void }

export class Herd {
  readonly mesh: InstancedMesh;
  private readonly flash: InstancedBufferAttribute;
  private n = 0;
  private model: BufferGeometry;
  private mid?: BufferGeometry;
  private low?: BufferGeometry;
  private ranges: Record<'full' | 'mid' | 'low', [number, number]> = { full: [0, Infinity], mid: [0, Infinity], low: [0, Infinity] };
  private lightly = false;
  /** Leave out what the camera cannot see: for still things strewn around that cast no shadow. */
  culled = false;
  constructor(geometry: BufferGeometry, material: MeshStandardMaterial, readonly capacity: number, shadows = true) {
    this.flash = new InstancedBufferAttribute(new Float32Array(capacity), 1);
    this.flash.setUsage(DynamicDrawUsage);
    this.model = geometry;
    const g = geometry.clone();
    g.setAttribute('aFlash', this.flash);
    this.mesh = new InstancedMesh(g, material, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.setColorAt(0, new Color(1, 1, 1));
    this.mesh.instanceColor!.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = shadows;
    this.mesh.onBeforeShadow = () => this.draws('low');
    this.mesh.onAfterShadow = () => this.draws(this.lightly ? 'mid' : 'full');
  }
  /** Replace the model, for herds created before it was sculpted. */
  shape(geometry: BufferGeometry): void {
    this.model = geometry;
    this.mid = this.low = undefined;
    this.assemble();
  }
  /** Hand over a lighter version of the current model, whenever it is ready. */
  lighter(which: 'mid' | 'low', geometry: BufferGeometry): void {
    this[which] = geometry;
    this.assemble();
  }
  set light(on: boolean) {
    if (on === this.lightly) return;
    this.lightly = on;
    this.draws(on ? 'mid' : 'full');
  }
  get light(): boolean { return this.lightly; }
  private draws(which: 'full' | 'mid' | 'low'): void {
    this.mesh.geometry.setDrawRange(...this.ranges[which]);
  }
  private assemble(): void {
    const parts = [this.model, this.mid, this.low].filter((p): p is BufferGeometry => !!p);
    const g = parts.length > 1 ? mergeGeometries(parts, false)! : this.model.clone();
    let start = 0;
    const range = (part?: BufferGeometry): [number, number] | undefined => {
      if (!part) return undefined;
      const r: [number, number] = [start, part.index?.count ?? Infinity];
      start += r[1];
      return r;
    };
    const full = range(this.model) ?? [0, Infinity], mid = range(this.mid), low = range(this.low);
    this.ranges = { full, mid: mid ?? full, low: low ?? mid ?? full };
    g.setAttribute('aFlash', this.flash);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
    this.draws(this.lightly ? 'mid' : 'full');
  }
  begin(): void { this.n = 0; }
  /** How many have been put since `begin`. */
  get size(): number { return this.n; }
  /** Yaw/pitch/roll in radians; `sy` squashes or stretches vertically. */
  put(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s: number, sy = s, flash = 0, shade = 1): void {
    if (this.n >= this.capacity || (this.culled && !this.seen(x, y, z, Math.max(s, sy)))) return;
    writeMatrix(this.mesh.instanceMatrix.array, this.n * 16, x, y, z, yaw, pitch, roll, s, sy);
    (this.flash.array as Float32Array)[this.n] = flash;
    const c = this.mesh.instanceColor!.array as Float32Array;
    c[this.n * 3] = c[this.n * 3 + 1] = c[this.n * 3 + 2] = shade;
    this.n++;
  }
  /** Whether any of it, put there, would show: by a ball round the model that holds however it is turned. */
  private seen(x: number, y: number, z: number, s: number): boolean {
    const g = this.mesh.geometry, at = this.mesh.parent?.position;
    if (!g.boundingSphere) {
      if (!g.getAttribute('position')) return false;
      g.computeBoundingSphere();
    }
    ball.center.set(x + (at?.x ?? 0), y + (at?.y ?? 0), z + (at?.z ?? 0));
    ball.radius = (g.boundingSphere!.radius + g.boundingSphere!.center.length()) * s;
    return sight.intersectsSphere(ball);
  }
  /** Colour the instance just put (it multiplies the model's own colours). */
  tint(r: number, g: number, b: number): void {
    if (this.n) (this.mesh.instanceColor!.array as Float32Array).set([r, g, b], (this.n - 1) * 3);
  }
  commit(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.flash.needsUpdate = true;
  }
}
