/** The glass bathtub at the end of every level: clear walls, a chunky white rim, gold feet, and water that rises. */
import { BoxGeometry, BufferGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { place } from './models';
import { carve, fuse, roundBox, sculpt, tinted } from './sculpt';

export const TUB = { width: 9, depth: 6, height: 6.4 };
const { width: w, depth: d, height: h } = TUB;

export function tubGlassGeometry(): BufferGeometry {
  const hollow = carve(roundBox(0, h / 2, 0, w / 2 + 0.25, h / 2, d / 2 + 0.25, 1.1), roundBox(0, h / 2 + 0.5, 0, w / 2 - 0.05, h / 2, d / 2 - 0.05, 0.9), 0.1);
  return sculpt(hollow, { bounds: [-w / 2 - 0.5, -0.2, -d / 2 - 0.5, w / 2 + 0.5, h + 0.3, d / 2 + 0.5], cell: 0.2, color: 0xbfeaff, ao: 0 });
}

export function tubRimGeometry(): BufferGeometry {
  const lip = carve(roundBox(0, h, 0, w / 2 + 0.55, 0.3, d / 2 + 0.55, 0.3), roundBox(0, h, 0, w / 2 - 0.1, 1, d / 2 - 0.1, 0.9), 0.12);
  return fuse(
    sculpt(lip, { bounds: [-w / 2 - 0.8, h - 0.5, -d / 2 - 0.8, w / 2 + 0.8, h + 0.5, d / 2 + 0.8], cell: 0.17, color: 0xffffff, ao: 0.3 }),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => tinted(new SphereGeometry(0.62, 18, 14), 0xffc21a, place(sx * (w / 2 - 0.5), -0.1, sz * (d / 2 - 0.4), 0, 0, 0, 1, 0.8, 1)))),
  );
}

/** The two shells arrive as they are sculpted; the water is there from the start. */
export function bathtub(rubber: MeshStandardMaterial): { group: Group; water: Mesh; glass: (g: BufferGeometry) => void; rim: (g: BufferGeometry) => void } {
  const group = new Group();
  const water = new Mesh(new BoxGeometry(w - 0.3, 1, d - 0.3).translate(0, 0.5, 0),
    new MeshStandardMaterial({ color: 0x3fe6ff, transparent: true, opacity: 0.8, roughness: 0.08, depthWrite: false, emissive: 0x12a8d8, emissiveIntensity: 0.55 }));
  water.renderOrder = 2;
  group.add(water);
  return {
    group, water,
    glass: (g) => {
      const glass = new Mesh(g, new MeshStandardMaterial({ color: 0xcdefff, transparent: true, opacity: 0.2, roughness: 0.04, depthWrite: false, envMapIntensity: 2.2 }));
      glass.renderOrder = 4;
      group.add(glass);
    },
    rim: (g) => { group.add(new Mesh(g, rubber)); },
  };
}
