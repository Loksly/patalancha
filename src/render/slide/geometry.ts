/** Everything about a slide that never moves, built once when it is loaded. */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ExtrudeGeometry, Matrix4, Shape, TorusGeometry, Vector3,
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
    for (const side of [-1, 1] as const) {
      const gold = split.gold === side, place = basis(course, split.s, 0, 0).multiply(new Matrix4().makeTranslation(side * 1.9, 0, 0));
      for (const [r, tube, color] of [[1.7, 0.2, gold ? GOLD : PLAIN], [1.93, 0.09, DARK]] as const) {
        const arch = new TorusGeometry(r, tube, 8, 28, Math.PI).translate(0, 0.9, 0);
        parts.push(painted(arch, color).applyMatrix4(place));
      }
      for (const x of [-1.7, 1.7]) parts.push(painted(new BoxGeometry(0.4, 1.4, 0.4).translate(x, 0.3, 0), gold ? GOLD : PLAIN).applyMatrix4(place));
      if (gold) {
        parts.push(painted(star(1), DARK).translate(0, 3.4, -0.15).applyMatrix4(place));
        parts.push(painted(star(0.72), GOLD).translate(0, 3.4, 0.05).applyMatrix4(place));
      }
    }
  }
  return parts.length ? mergeGeometries(parts.map((g) => { if (!g.getAttribute('normal')) g.computeVertexNormals(); return g; })) : null;
}

/** Sheets of water shot across the trough from the wall each jet comes out of. */
export function jets(course: Course, def: SlideDef): BufferGeometry | null {
  const parts: BufferGeometry[] = [], f = frame(), v = new Vector3();
  const STEPS = 10;
  for (const jet of def.jets) {
    for (let s = jet.s + 1; s < jet.s + jet.length; s += 2.6) {
      const position: number[] = [], uv: number[] = [], index: number[] = [];
      for (let i = 0; i <= STEPS; i++) {
        const u = i / STEPS, angle = -jet.push * (1.2 - 1.5 * u), h = 0.3 + 1.1 * Math.sin(u * Math.PI);
        for (const [edge, width] of [[0, -0.4], [1, 0.4]] as const) {
          course.frame(s + width * (0.4 + u), f);
          course.point(f, angle, h, v);
          position.push(v.x, v.y, v.z);
          uv.push(u, edge);
        }
        if (i) { const q = i * 2; index.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); }
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
      g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
      g.setIndex(index);
      parts.push(g);
    }
  }
  return parts.length ? mergeGeometries(parts) : null;
}

/** Giant swim rings round the trough every so often: something to hurtle through. */
export function hoops(course: Course, def: SlideDef): BufferGeometry {
  const colors = [0xff4f8b, 0xffa62b, 0x37e0c2, 0x9d6bff];
  const parts: BufferGeometry[] = [];
  for (let i = 0, s = 30; s < def.lip - 20; i++, s += 37) {
    if (inside(def.tubes, s) || inside(def.tubes, s + 6) || inside(def.splits, s)) continue;
    parts.push(painted(new TorusGeometry(RADIUS + 2.4, 0.55, 10, 44), colors[i % colors.length]!).translate(0, RADIUS - 0.6, 0).applyMatrix4(basis(course, s, 0, 0)));
  }
  return mergeGeometries(parts)!;
}
