/** Everything about a slide that never moves, built once when it is loaded. */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry, Matrix4, Quaternion, Shape, TorusGeometry, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SlideDef, Span } from '../../sim/slide';
import { frame, RADIUS, WALL, type Course } from './course';

const inside = (spans: readonly Span[], s: number): number => {
  for (const p of spans) if (s >= p.s && s <= p.s + p.length) return 1;
  return 0;
};

/** A sheet swept along the course: `aPipe` is the angle, the distance and how enclosed it is. */
function sweep(course: Course, from: number, to: number, a0: number, a1: number, across: number, extra: (s: number) => number, lift = 0): BufferGeometry {
  const rows = Math.max(2, Math.ceil(to - from) + 1), position = new Float32Array(rows * (across + 1) * 3), pipe = new Float32Array(rows * (across + 1) * 3), index: number[] = [];
  const f = frame(), v = new Vector3();
  for (let i = 0; i < rows; i++) {
    const s = from + ((to - from) * i) / (rows - 1);
    course.frame(s, f);
    for (let j = 0; j <= across; j++) {
      const a = a0 + ((a1 - a0) * j) / across, k = (i * (across + 1) + j) * 3;
      course.point(f, a, lift, v).toArray(position, k);
      pipe[k] = a; pipe[k + 1] = s; pipe[k + 2] = extra(s);
      if (i && j) { const q = i * (across + 1) + j; index.push(q - across - 2, q - across - 1, q, q - across - 2, q, q - 1); }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('aPipe', new BufferAttribute(pipe, 3));
  g.setIndex(index);
  return g;
}

export const trough = (course: Course, def: SlideDef): BufferGeometry =>
  sweep(course, -24, def.lip, -WALL, WALL, 28, (s) => inside(def.tubes, s));

export const roofs = (course: Course, def: SlideDef): BufferGeometry | null =>
  def.tubes.length ? mergeGeometries(def.tubes.map((t) => sweep(course, t.s, t.s + t.length, WALL, Math.PI * 2 - WALL, 22, () => 2))) : null;

/** The fat candy rims along the top of both walls. */
export function rims(course: Course, def: SlideDef): BufferGeometry {
  const red = new Color(0xff3f6c), white = new Color(0xffffff), dark = new Color(0x1a1650);
  const parts: BufferGeometry[] = [], f = frame(), v = new Vector3(), centre = new Vector3();
  const SIDES = 8, rows = Math.ceil(def.lip + 24) + 1;
  for (const side of [-1, 1]) {
    const position = new Float32Array(rows * (SIDES + 1) * 3), color = new Float32Array(rows * (SIDES + 1) * 3), index: number[] = [];
    for (let i = 0; i < rows; i++) {
      const s = -24 + i;
      course.frame(Math.min(s, def.lip), f);
      course.point(f, side * WALL, 0, centre);
      for (let j = 0; j <= SIDES; j++) {
        const t = (j / SIDES) * Math.PI * 2, k = (i * (SIDES + 1) + j) * 3;
        v.copy(centre).addScaledVector(f.right, Math.cos(t) * 0.36).addScaledVector(f.up, Math.sin(t) * 0.36).toArray(position, k);
        // Candy stripes, and a dark underside so it reads against the sky.
        const c = Math.sin(t) < -0.6 ? dark : Math.floor((s + 24) / 3) % 2 ? red : white;
        c.toArray(color, k);
        if (i && j) { const q = i * (SIDES + 1) + j; index.push(q - SIDES - 2, q - 1, q, q - SIDES - 2, q, q - SIDES - 1); }
      }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('color', new BufferAttribute(color, 3));
    g.setIndex(index);
    parts.push(g);
  }
  return mergeGeometries(parts)!;
}

const painted = (g: BufferGeometry, color: number): BufferGeometry => {
  const c = new Color(color), n = g.getAttribute('position').count, data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(data, i * 3);
  g.setAttribute('color', new BufferAttribute(data, 3));
  g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
};

/** A ring: a bright band between two dark ones, so it stands out over water, wall and sky alike. */
export function ringGeometry(color: number): BufferGeometry {
  return mergeGeometries([
    painted(new TorusGeometry(1, 0.13, 8, 36), color),
    painted(new TorusGeometry(1.17, 0.065, 6, 36), 0x14104a),
    painted(new TorusGeometry(0.83, 0.065, 6, 36), 0x14104a),
  ])!;
}

const star = (r: number): BufferGeometry => {
  const shape = new Shape();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, k = i % 2 ? r * 0.45 : r;
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k);
  }
  return new ExtrudeGeometry(shape, { depth: r * 0.3, bevelEnabled: false });
};

const basis = (course: Course, s: number, angle: number, h: number): Matrix4 => {
  const f = course.frame(s, frame()), at = course.point(f, angle, h, new Vector3());
  const x = f.right.clone().applyAxisAngle(f.ahead, angle), y = f.up.clone().applyAxisAngle(f.ahead, angle);
  return new Matrix4().makeBasis(x, y, f.ahead.clone().negate()).setPosition(at);
};

/** The wall down the middle of each split, and an arch over each mouth: gold with a star, and white. */
export function splits(course: Course, def: SlideDef): BufferGeometry | null {
  const parts: BufferGeometry[] = [], f = frame(), a = new Vector3();
  const GOLD = 0xffb81f, PLAIN = 0xf2f6ff, DARK = 0x1a1650;
  for (const split of def.splits) {
    const rows = Math.ceil(split.length) + 1;
    // Two faces and a cap, each its own colour.
    for (const [from, to, color] of [[-0.5, -0.3, split.gold < 0 ? GOLD : PLAIN], [0.5, 0.3, split.gold > 0 ? GOLD : PLAIN], [-0.3, 0.3, DARK]] as const) {
      const position: number[] = [], index: number[] = [];
      for (let i = 0; i < rows; i++) {
        const s = split.s + (split.length * i) / (rows - 1), end = Math.min(s - split.s, split.s + split.length - s);
        const height = 0.35 + 1.5 * Math.min(1, end / 5);
        course.frame(s, f);
        const face = Math.abs(from) > 0.4;
        for (const [x, top] of [[from, face ? 0 : height], [to, height]] as const) {
          a.copy(f.at).addScaledVector(f.right, x).addScaledVector(f.up, top);
          position.push(a.x, a.y, a.z);
        }
        if (i) { const q = i * 2; index.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); }
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
      g.setIndex(index);
      g.computeVertexNormals();
      parts.push(painted(g, color));
    }
    // Arches that each take in half the slide: a great star over the hard mouth, a great ring over the easy.
    for (const side of [-1, 1] as const) {
      const gold = split.gold === side, color = gold ? GOLD : PLAIN;
      const place = basis(course, split.s, 0, 0).multiply(new Matrix4().makeTranslation(side * 2.35, 0, 0));
      for (const [r, tube, paint] of [[2.15, 0.3, color], [2.47, 0.1, DARK], [1.83, 0.1, DARK]] as const) {
        parts.push(painted(new TorusGeometry(r, tube, 8, 32, Math.PI).translate(0, 1.5, 0), paint).applyMatrix4(place));
      }
      for (const x of [-2.15, 2.15]) parts.push(painted(new BoxGeometry(0.55, 1.6, 0.55).translate(x, 0.8, 0), color).applyMatrix4(place));
      if (gold) {
        parts.push(painted(star(1.75), DARK).translate(0, 5.1, -0.6).applyMatrix4(place));
        parts.push(painted(star(1.35), GOLD).translate(0, 5.1, -0.05).applyMatrix4(place));
      } else parts.push(ringGeometry(0xffffff).scale(1.15, 1.15, 1.6).translate(0, 5, 0).applyMatrix4(place));
    }
  }
  return parts.length ? mergeGeometries(parts.map((g) => { if (!g.getAttribute('normal')) g.computeVertexNormals(); return g; })) : null;
}

export interface Jets { water: BufferGeometry; edge: BufferGeometry; nozzles: BufferGeometry; /** Where each stream leaves the wall, and how far down the slide. */ mouths: { s: number; at: Vector3; towards: Vector3 }[] }

/** Thick streams shot across the trough, each from a nozzle on the wall it comes out of. */
export function jets(course: Course, def: SlideDef): Jets | null {
  const water: BufferGeometry[] = [], edge: BufferGeometry[] = [], nozzles: BufferGeometry[] = [], mouths: Jets['mouths'] = [];
  const f = frame(), v = new Vector3(), up = new Vector3(0, 1, 0);
  const SEGMENTS = 20, SIDES = 8, RADIUS_OUT = 0.34;
  for (const jet of def.jets) {
    for (let s = jet.s + 1.5; s < jet.s + jet.length; s += 3) {
      const path: Vector3[] = [];
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        course.frame(s + u * 1.6, f);
        path.push(course.point(f, -jet.push * (1.12 - 1.45 * u), 0.55 + 1.15 * Math.sin(u * Math.PI) - 0.4 * u, new Vector3()));
      }
      const curve = new CatmullRomCurve3(path);
      // The same tube twice: the dark one a little fatter and seen from inside, as an outline.
      for (const [list, fat] of [[water, 1], [edge, 1.45]] as const) {
        const g = new TubeGeometry(curve, SEGMENTS, RADIUS_OUT, SIDES);
        const p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const u = Math.floor(i / (SIDES + 1)) / SEGMENTS;
          curve.getPointAt(u, v);
          const k = (0.65 + 0.75 * u * u) * fat;
          p.setXYZ(i, v.x + (p.getX(i) - v.x) * k, v.y + (p.getY(i) - v.y) * k, v.z + (p.getZ(i) - v.z) * k);
        }
        list.push(g);
      }
      const towards = curve.getTangentAt(0), place = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(up, towards)).setPosition(path[0]!);
      for (const [geometry, color] of [
        [new CylinderGeometry(0.46, 0.62, 0.9, 14), 0xffc61a], [new TorusGeometry(0.5, 0.15, 8, 20).rotateX(Math.PI / 2).translate(0, 0.45, 0), 0x14104a],
        [new TorusGeometry(0.66, 0.15, 8, 20).rotateX(Math.PI / 2).translate(0, -0.35, 0), 0x14104a],
      ] as const) nozzles.push(painted(geometry, color).applyMatrix4(place));
      mouths.push({ s, at: path[0]!.clone().addScaledVector(towards, 0.55), towards });
    }
  }
  return water.length ? { water: mergeGeometries(water)!, edge: mergeGeometries(edge)!, nozzles: mergeGeometries(nozzles)!, mouths } : null;
}

/** The inflatable edge of the pool, striped like the rims of the slide. */
export function poolRim(radius: number): BufferGeometry {
  const g = new TorusGeometry(radius, 1.25, 12, 96).rotateX(-Math.PI / 2), p = g.getAttribute('position');
  const red = new Color(0xff3f6c), white = new Color(0xffffff), colors = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const stripe = Math.floor((Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI * 2) + 0.5) * 24) % 2;
    const under = p.getY(i) < -0.6 ? 0.55 : 1;
    (stripe ? red : white).toArray(colors, i * 3);
    for (let k = 0; k < 3; k++) colors[i * 3 + k]! *= under;
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}

/** Giant swim rings round the trough every so often: something to hurtle through. */
export function hoops(course: Course, def: SlideDef): BufferGeometry {
  const colors = [0xff4f8b, 0xffa62b, 0x37e0c2, 0x9d6bff];
  const parts: BufferGeometry[] = [];
  for (let i = 0, s = 30; s < def.lip - 20; i++, s += 37) {
    if (inside(def.tubes, s) || inside(def.tubes, s + 6) || def.splits.some((p) => s > p.s - 40 && s < p.s + p.length)) continue;
    parts.push(painted(new TorusGeometry(RADIUS + 2.4, 0.55, 10, 44), colors[i % colors.length]!).translate(0, RADIUS - 0.6, 0).applyMatrix4(basis(course, s, 0, 0)));
  }
  return mergeGeometries(parts)!;
}
