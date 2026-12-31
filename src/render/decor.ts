/** Giant bathroom things drifting in the sea below the channel. */
import { BufferGeometry, Color, CylinderGeometry, TorusGeometry } from 'three';
import { place } from './models';
import { blend, carve, ellipsoid, fuse, roundBox, sculpt, sphere, tinted } from './sculpt';
const SUDS = new Color(0xf6fdff);
export type DecorKind = 'foam' | 'soap' | 'sponge' | 'bottle' | 'ring';
/** `far`: for things that only ever stand off in the sea, below the channel. */
export function decorGeometry(kind: DecorKind, color = 0xffffff, far = false): BufferGeometry {
  if (kind === 'foam') { const b = [...Array(13)].map((_, i) => { const a = i * 2.4, r = Math.sqrt(i) * 0.95; return sphere(Math.cos(a) * r, 0.1 + Math.max(0, 0.9 - r * 0.25), Math.sin(a) * r, 1.25 - r * 0.17); }); return sculpt(blend(0.12, ...b), { bounds: [-4.6, -0.6, -4.6, 4.6, 2.6, 4.6], cell: far ? 0.52 : 0.28, ao: 0.16, aoDistance: 0.5,
    // Suds pick up the blue of the sea in their folds; plain grey occlusion made them look like rocks.
    color: (_x, y, _z, out) => out.setRGB(0.5, 0.78, 1).lerp(SUDS, Math.max(0, Math.min(1, (y + 0.1) / 1.3))) }); }
  if (kind === 'soap') return sculpt(carve(roundBox(0, 0.6, 0, 3, 0.9, 1.9, 0.7), ellipsoid(0, 1.62, 0, 2, 0.35, 1.1), 0.2), { bounds: [-3.4, -0.6, -2.4, 3.4, 2, 2.4], cell: far ? 0.38 : 0.24, color, ao: 0.5, aoDistance: 0.5 });
  if (kind === 'sponge') { const holes = [...Array(16)].map((_, i) => sphere(((i * 53) % 50) / 10 - 2.5, 1.55 - (i % 3) * 0.35, ((i * 31) % 32) / 10 - 1.6, 0.26 + (i % 4) * 0.07)); const box = roundBox(0, 0.7, 0, 2.9, 1, 1.9, 0.35); return sculpt((x, y, z) => { let d = box(x, y, z); for (const h of holes) d = Math.max(d, -h(x, y, z)); return d; }, { bounds: [-3.3, -0.6, -2.3, 3.3, 2.1, 2.3], cell: far ? 0.28 : 0.17, color, ao: 0.8, aoDistance: 0.4 }); }
  if (kind === 'bottle') return fuse(
    sculpt(blend(0.5, roundBox(0, 3.2, 0, 1.7, 3.2, 1.1, 0.8), ellipsoid(0, 6.4, 0, 0.8, 0.7, 0.7)), { bounds: [-2.2, -0.6, -1.7, 2.2, 7.6, 1.7], cell: far ? 0.4 : 0.26, color, ao: 0.4, aoDistance: 0.5 }),
    tinted(new CylinderGeometry(0.62, 0.7, 1.1, far ? 12 : 20), 0xffffff, place(0, 7.4, 0)), tinted(new CylinderGeometry(1.25, 1.25, 0.12, far ? 16 : 24), 0xffffff, place(0, 3.5, 1.05, Math.PI / 2)), tinted(new CylinderGeometry(0.8, 0.8, 0.14, far ? 14 : 24), 0x2fd3ff, place(0, 3.5, 1.09, Math.PI / 2)));
  return fuse(...[...Array(12)].map((_, i) => tinted(new TorusGeometry(2.6, 0.95, far ? 9 : 14, far ? 4 : 6, Math.PI / 6 + 0.01), i % 2 ? 0xffffff : color, place(0, 0.4, 0, Math.PI / 2, 0, 0).multiply(place(0, 0, 0, 0, 0, (i * Math.PI) / 6)))));
}
