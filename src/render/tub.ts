/** The glass bathtub at the end of every level: clear walls, a chunky white rim, gold feet, and water that rises. */
import { BoxGeometry, BufferGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three';
import { place } from './models';
import { blend, carve, fuse, roundBox, sculpt, tinted } from './sculpt';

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

/** The thick glass lip of an oven dish, with a handle standing out at each side. */
export function dishRimGeometry(): BufferGeometry {
  const lip = carve(roundBox(0, h, 0, w / 2 + 0.75, 0.42, d / 2 + 0.75, 0.4), roundBox(0, h, 0, w / 2 - 0.1, 1, d / 2 - 0.1, 0.9), 0.15);
  const handle = (side: number) => carve(roundBox(side * (w / 2 + 1.2), h - 0.15, 0, 1.1, 0.34, 1.9, 0.34), roundBox(side * (w / 2 + 1.25), h, 0, 0.45, 1, 1.15, 0.4), 0.15);
  return sculpt(blend(0.3, lip, handle(-1), handle(1)), { bounds: [-w / 2 - 2.6, h - 0.8, -d / 2 - 1.1, w / 2 + 2.6, h + 0.7, d / 2 + 1.1], cell: 0.16, color: 0xe4f8ff, ao: 0.2 });
}

/** The two shells arrive as they are sculpted; the water is there from the start. */
export interface Tub {
  group: Group; water: Mesh;
  glass: (g: BufferGeometry) => void; rim: (g: BufferGeometry) => void; dishRim: (g: BufferGeometry) => void;
  /** A bathtub, or the oven dish of La Cocina with its slices of lemon afloat. */
  serve: (dish: boolean) => void;
  /** Keeps the slices on a surface this high above the floor of the tub. */
  float: (height: number, time: number) => void;
  lemon: (g: BufferGeometry) => void;
}

export function bathtub(rubber: MeshStandardMaterial): Tub {
  const group = new Group();
  const water = new Mesh(new BoxGeometry(w - 0.3, 1, d - 0.3).translate(0, 0.5, 0),
    new MeshStandardMaterial({ color: 0x3fe6ff, transparent: true, opacity: 0.8, roughness: 0.08, depthWrite: false, emissive: 0x12a8d8, emissiveIntensity: 0.55 }));
  water.renderOrder = 2;
  group.add(water);
  let dish = false;
  const bath = new Group(), oven = new Group(), slices = new Group();
  group.add(bath, oven);
  oven.add(slices);
  oven.visible = false;
  return {
    group, water,
    glass: (g) => {
      const glass = new Mesh(g, new MeshStandardMaterial({ color: 0xcdefff, transparent: true, opacity: 0.2, roughness: 0.04, depthWrite: false, envMapIntensity: 2.2 }));
      glass.renderOrder = 4;
      group.add(glass);
    },
    rim: (g) => { bath.add(new Mesh(g, rubber)); },
    dishRim: (g) => {
      const rim = new Mesh(g, new MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.66, roughness: 0.05, envMapIntensity: 2.4, emissive: 0x3a5560, emissiveIntensity: 0.35 }));
      rim.renderOrder = 4;
      oven.add(rim);
    },
    lemon: (g) => {
      for (const [x, z, turn] of [[-2.7, -1.5, 0.3], [2.4, 0.4, 2.1], [-0.6, 1.7, 4]] as const) {
        const slice = new Mesh(g, rubber);
        slice.scale.setScalar(0.42);
        slice.position.set(x, 0, z);
        slice.rotation.y = turn;
        slice.renderOrder = 3;
        slices.add(slice);
      }
    },
    serve: (on) => {
      dish = on;
      bath.visible = !on;
      oven.visible = on;
      const m = water.material as MeshStandardMaterial;
      m.color.set(on ? 0x6ff2b8 : 0x3fe6ff);
      m.emissive.set(on ? 0x12a878 : 0x12a8d8);
    },
    float: (height, time) => {
      if (!dish) return;
      slices.children.forEach((s, i) => {
        s.position.y = height + 0.06 + Math.sin(time * 1.8 + i * 2) * 0.08;
        s.rotation.z = Math.sin(time * 1.3 + i) * 0.06;
      });
    },
  };
}
