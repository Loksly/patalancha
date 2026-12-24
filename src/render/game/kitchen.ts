/** La Cocina below the channel: a checked tablecloth with giant crockery and fruit standing on it. */
import { BufferGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry } from 'three';
import type { Forge } from '../forge';
import type { KitchenKind } from '../kitchenDecor';
import { Herd } from '../materials';

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Standing things, and how big each is drawn. */
const BIG: readonly (readonly [KitchenKind, number, number])[] = [
  ['plates', 0x2fa8a0, 1.15], ['cup', 0xe8523f, 1.1], ['lemon', 0xffffff, 1.2], ['plates', 0xe8523f, 0.95],
  ['pot', 0xd97a3c, 1.1], ['ladle', 0xd5dde6, 0.9], ['cup', 0x3f7fd0, 0.95], ['scourer', 0xffffff, 1],
];
const SMALL: readonly (readonly [KitchenKind, number, number])[] = [['slice', 0xffffff, 0.8], ['cube', 0xffffff, 1], ['lemon', 0xffffff, 0.55]];
const STEP = 6.5, CRUMB = 4;

/** Gingham painted in world space, so the cloth can follow the camera and still stand still. */
function cloth(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.92, envMapIntensity: 0.5 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = (modelMatrix * vec4(transformed, 1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vCloth;
      float stripe(float v){ float f = fract(v), aa = fwidth(v) * 1.2; return smoothstep(.5 - aa, .5 + aa, f) * (1. - smoothstep(1. - aa, 1., f)); }`)
      .replace('#include <color_fragment>', `
        float check = (stripe(vCloth.x / 7.) + stripe(vCloth.y / 7.)) * .5;
        // Linear colours: cream linen and terracotta thread.
        diffuseColor.rgb = mix(vec3(.66, .43, .24), vec3(.30, .045, .025), check);
        float weave = sin(vCloth.x * 9.) * sin(vCloth.y * 9.);
        diffuseColor.rgb *= 1. + weave * .05 * (1. - min(1., fwidth(vCloth.x) * 4.));`);
  };
  m.customProgramCacheKey = () => 'cloth';
  return m;
}

export class Kitchen {
  readonly group = new Group();
  private readonly table: Mesh;
  private readonly big: Herd[];
  private readonly small: Herd[];

  constructor(rubber: MeshStandardMaterial, forge: Forge) {
    const later = ([kind, color]: readonly [KitchenKind, number, number], capacity: number) => forge.later(new Herd(new BufferGeometry(), rubber, capacity, false), ['kitchen', kind, color]);
    this.table = new Mesh(new PlaneGeometry(520, 420).rotateX(-Math.PI / 2), cloth());
    this.table.receiveShadow = true;
    this.big = BIG.map((b) => later(b, 8));
    this.small = SMALL.map((b) => later(b, 24));
    this.group.add(this.table, ...[...this.big, ...this.small].map((h) => h.mesh));
    this.group.visible = false;
  }

  /** As Scenery.update: `near` is the flock distance, nothing stands past `until`. */
  update(near: number, until: number, seaY: number, centre: (s: number) => number): void {
    if (!this.group.visible) return;
    this.table.position.set(centre(near), seaY, -near - 80);
    for (const h of [...this.big, ...this.small]) h.begin();
    for (let k = Math.floor((near - 30) / STEP); k < (near + 105) / STEP; k++) {
      for (const side of [-1, 1]) {
        const s = k * STEP + hash(k, side) * 3 + (side > 0 ? STEP / 2 : 0);
        if (s > until) continue;
        // Cycled, not drawn by lot: two of a kind side by side look like a mistake.
        const type = (((k * 3 + (side > 0 ? 4 : 0)) % BIG.length) + BIG.length) % BIG.length;
        const size = BIG[type]![2] * (0.85 + hash(side, k) * 0.3);
        const x = centre(s) + side * (10.5 + hash(k + 9, side) * 4.5);
        this.big[type]!.put(x, seaY, -s, (hash(k, side + 5) - 0.5) * 1.4 + (side > 0 ? 0 : Math.PI), 0, 0, size);
      }
    }
    for (let k = Math.floor((near - 25) / CRUMB); k < (near + 105) / CRUMB; k++) {
      for (const side of [-1, 1]) {
        const s = k * CRUMB + hash(k + 2, side) * 3;
        if (s > until) continue;
        const type = Math.floor(hash(side + 3, k) * SMALL.length);
        const x = centre(s) + side * (7 + hash(k, side + 11) * 20);
        this.small[type]!.put(x, seaY + 0.05, -s, hash(k, 13) * 6, 0, 0, SMALL[type]![2]);
      }
    }
    for (const h of [...this.big, ...this.small]) { h.commit(); h.mesh.visible = h.mesh.count > 0 && !!h.mesh.geometry.getAttribute('position'); }
  }
}
