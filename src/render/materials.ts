import { InstancedBufferAttribute, InstancedMesh, MeshStandardMaterial, BufferGeometry, DynamicDrawUsage, Color, type IUniform } from 'three';

export const clock: IUniform<number> = { value: 0 };

/** Glossy moulded rubber: PBR plus a coloured rim and a bit of light bleeding through the plastic. */
export function toyMaterial(o: { roughness?: number; rim?: number; bleed?: number; metalness?: number } = {}): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: o.roughness ?? 0.26, metalness: o.metalness ?? 0 });
  const rim = (o.rim ?? 0.6).toFixed(3), bleed = (o.bleed ?? 0.26).toFixed(3);
  m.onBeforeCompile = (s) => {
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
  };
  m.customProgramCacheKey = () => `toy-${rim}-${bleed}`;
  return m;
}

/** A crowd drawn in one call. Write transforms with `put`, then `commit`. */
export class Herd {
  readonly mesh: InstancedMesh;
  private readonly flash: InstancedBufferAttribute;
  private n = 0;
  constructor(geometry: BufferGeometry, material: MeshStandardMaterial, readonly capacity: number, shadows = true) {
    this.flash = new InstancedBufferAttribute(new Float32Array(capacity), 1);
    this.flash.setUsage(DynamicDrawUsage);
    const g = geometry.clone();
    g.setAttribute('aFlash', this.flash);
    this.mesh = new InstancedMesh(g, material, capacity);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.setColorAt(0, new Color(1, 1, 1));
    this.mesh.instanceColor!.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.receiveShadow = shadows;
  }
  /** Replace the model, for herds created before it was sculpted. */
  shape(geometry: BufferGeometry): void {
    const g = geometry.clone();
    g.setAttribute('aFlash', this.flash);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
  }
  begin(): void { this.n = 0; }
  /** Yaw/pitch/roll in radians; `sy` squashes or stretches vertically. */
  put(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, s: number, sy = s, flash = 0, shade = 1): void {
    if (this.n >= this.capacity) return;
    const a = this.mesh.instanceMatrix.array as Float32Array, i = this.n * 16;
    const cx = Math.cos(pitch), sx = Math.sin(pitch), cy = Math.cos(yaw), siny = Math.sin(yaw), cz = Math.cos(roll), sz = Math.sin(roll);
    // Euler order YXZ.
    a[i] = (cy * cz + siny * sx * sz) * s; a[i + 1] = cx * sz * s; a[i + 2] = (-siny * cz + cy * sx * sz) * s; a[i + 3] = 0;
    a[i + 4] = (-cy * sz + siny * sx * cz) * sy; a[i + 5] = cx * cz * sy; a[i + 6] = (siny * sz + cy * sx * cz) * sy; a[i + 7] = 0;
    a[i + 8] = siny * cx * s; a[i + 9] = -sx * s; a[i + 10] = cy * cx * s; a[i + 11] = 0;
    a[i + 12] = x; a[i + 13] = y; a[i + 14] = z; a[i + 15] = 1;
    (this.flash.array as Float32Array)[this.n] = flash;
    const c = this.mesh.instanceColor!.array as Float32Array;
    c[this.n * 3] = c[this.n * 3 + 1] = c[this.n * 3 + 2] = shade;
    this.n++;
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
