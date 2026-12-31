/** Giant bathroom things in the sea, recycled along the channel for ever from a hash of their slot. */
import { BufferGeometry, Group, type MeshStandardMaterial } from 'three';
import type { Forge } from '../forge';
import type { Recipe } from '../recipes';
import { Herd, toyMaterial } from '../materials';

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

export class Scenery {
  readonly group = new Group();
  private readonly foam: Herd;
  private readonly props: Herd[];
  constructor(rubber: MeshStandardMaterial, forge: Forge) {
    const later = (recipe: Recipe, material: MeshStandardMaterial, capacity: number) => {
      const herd = forge.later(new Herd(new BufferGeometry(), material, capacity, false), recipe);
      herd.culled = true;
      return herd;
    };
    // The mounds are matte and dimmed: ducks and Grime must own the contrast.
    this.foam = later(['decor', 'foam', 0xffffff, 'far'], toyMaterial({ roughness: 0.75, rim: 0.1, bleed: 0.08 }), 70);
    this.props = ([['soap', 0xff9ccf], ['sponge', 0xffd23c], ['bottle', 0xff7a3d], ['ring', 0xff4f6e], ['bottle', 0x7b6cff], ['soap', 0x9be36a]] as const)
      .map(([kind, color]) => later(['decor', kind, color, 'far'], rubber, 8));
    this.group.add(this.foam.mesh, ...this.props.map((p) => p.mesh));
  }

  /** `near` is the flock distance; things past `until` (the finish) are left out. */
  update(near: number, time: number, until: number, seaY: number, centre: (s: number) => number): void {
    this.group.position.y = seaY + 9;
    this.foam.begin();
    for (const p of this.props) p.begin();
    for (let k = Math.floor((near - 25) / 5); k < (near + 105) / 5; k++) {
      for (const side of [-1, 1]) {
        const h = hash(k, side), s = k * 5 + hash(side, k) * 4;
        if (s > until) continue;
        const x = centre(s) + side * (9.5 + h * 17 + (side > 0 ? 0.6 : 0));
        const size = 0.4 + hash(k + 3, side) * 0.85;
        this.foam.put(x, -9.2 + Math.sin(time * 0.8 + k) * 0.15, -s, h * 6, 0, 0, size, size, 0, 0.86);
      }
    }
    for (let k = Math.floor((near - 30) / 13); k < (near + 105) / 13; k++) {
      const side = k % 2 ? 1 : -1, type = ((k % 6) + 6) % 6, s = k * 13 + hash(k, 7) * 6;
      if (s > until - 4) continue;
      const x = centre(s) + side * (13 + hash(k, 2) * 7);
      this.props[type]!.put(x, -9 + Math.sin(time + k) * 0.25, -s, (hash(k, 5) - 0.5) * 1.6, Math.sin(time * 0.7 + k) * 0.03, Math.sin(time * 0.9 + k * 2) * 0.05, 1);
    }
    this.foam.commit();
    for (const p of this.props) { p.commit(); p.mesh.visible = p.mesh.count > 0 && !!p.mesh.geometry.getAttribute('position'); }
  }
}
