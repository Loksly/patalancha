/**
 * Procedural sculpting: models are described as signed distance fields, so shapes melt into each other
 * like moulded rubber instead of looking like stuck-together spheres. The same sculpture can be meshed
 * at any resolution (hero, game, far away) and gets ambient occlusion baked into its vertex colours.
 */
import { BufferAttribute, BufferGeometry, Color, Matrix4 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Sdf = (x: number, y: number, z: number) => number;
export type Paint = (x: number, y: number, z: number, out: Color) => void;

export const smin = (a: number, b: number, k: number): number => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

export const sphere = (cx: number, cy: number, cz: number, r: number): Sdf => (x, y, z) =>
  Math.hypot(x - cx, y - cy, z - cz) - r;

/** Ellipsoid, optionally tilted around X (pitch) and Z (roll). */
export const ellipsoid = (
  cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, pitch = 0, roll = 0,
): Sdf => {
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  return (x, y, z) => {
    let px = x - cx, py = y - cy, pz = z - cz;
    let t = py * cp + pz * sp; pz = -py * sp + pz * cp; py = t;
    t = px * cr + py * sr; py = -px * sr + py * cr; px = t;
    const k0 = Math.hypot(px / rx, py / ry, pz / rz);
    const k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
    return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  };
};

/** Tapered capsule from a (radius ra) to b (radius rb). */
export const capsule = (
  a: [number, number, number], b: [number, number, number], ra: number, rb = ra,
): Sdf => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const h = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / len2));
    return Math.hypot(x - a[0] - dx * h, y - a[1] - dy * h, z - a[2] - dz * h) - (ra + (rb - ra) * h);
  };
};

export const roundBox = (
  cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, r: number,
): Sdf => (x, y, z) => {
  const qx = Math.abs(x - cx) - hx + r, qy = Math.abs(y - cy) - hy + r, qz = Math.abs(z - cz) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
};

export const blend = (k: number, ...parts: Sdf[]): Sdf => (x, y, z) => {
  let d = parts[0]!(x, y, z);
  for (let i = 1; i < parts.length; i++) d = smin(d, parts[i]!(x, y, z), k);
  return d;
};
/** Melts `b` into `a` with its own softness: small k leaves a crease, large k a smooth neck. */
export const join = (a: Sdf, b: Sdf, k: number): Sdf => (x, y, z) => smin(a(x, y, z), b(x, y, z), k);
export const carve = (a: Sdf, b: Sdf, k: number): Sdf => (x, y, z) => smax(a(x, y, z), -b(x, y, z), k);
export const flatBottom = (a: Sdf, y0: number, k: number): Sdf => (x, y, z) => smax(a(x, y, z), y0 - y, k);
export const mirrorX = (a: Sdf): Sdf => (x, y, z) => a(Math.abs(x), y, z);

export interface SculptOptions {
  /** Half extents box to search: [minX, minY, minZ, maxX, maxY, maxZ]. */
  bounds: [number, number, number, number, number, number];
  /** Cell size: smaller means more triangles. */
  cell: number;
  color?: number | Paint;
  /** Strength of the baked ambient occlusion, 0..1. */
  ao?: number;
  /** Occlusion sampling distance. */
  aoDistance?: number;
  /** Never more triangles than this: thins the mesh out where it curves least. */
  tris?: number;
}

/** Meshes an SDF with surface nets, then snaps every vertex to the true surface for clean curves. */
/** The twelve edges of a cell, x first, then y, then z. */
const EDGES = [0, 1, 4, 5, 2, 3, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 2, 6, 1, 5, 3, 7];

export function sculpt(sdf: Sdf, o: SculptOptions): BufferGeometry {
  const [x0, y0, z0, x1, y1, z1] = o.bounds;
  const c = o.cell;
  const nx = Math.ceil((x1 - x0) / c) + 1, ny = Math.ceil((y1 - y0) / c) + 1, nz = Math.ceil((z1 - z0) / c) + 1;
  const field = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    field[at(i, j, k)] = sdf(x0 + i * c, y0 + j * c, z0 + k * c);

  const vert = new Int32Array(field.length).fill(-1);
  const pos: number[] = [];
  const g = [0, 0, 0];
  const grad = (x: number, y: number, z: number) => {
    const e = 0.004;
    g[0] = sdf(x + e, y, z) - sdf(x - e, y, z);
    g[1] = sdf(x, y + e, z) - sdf(x, y - e, z);
    g[2] = sdf(x, y, z + e) - sdf(x, y, z - e);
    const l = Math.hypot(g[0]!, g[1]!, g[2]!) || 1;
    g[0]! /= l; g[1]! /= l; g[2]! /= l;
  };
  // Most cells have no surface, so their corners (bit 0 = x, 1 = y, 2 = z) are tested first and
  // nothing is allocated in this loop.
  const corner = new Int32Array(8), value = new Float32Array(8);
  for (let q = 0; q < 8; q++) corner[q] = (q & 1) + nx * (((q >> 1) & 1) + ny * ((q >> 2) & 1));
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const base = at(i, j, k);
    let below = 0;
    for (let q = 0; q < 8; q++) if ((value[q] = field[base + corner[q]!]!) < 0) below++;
    if (below === 0 || below === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 24; e += 2) {
      const a = EDGES[e]!, b = EDGES[e + 1]!, da = value[a]!, db = value[b]!;
      if (da < 0 === db < 0) continue;
      const t = da / (da - db);
      sx += i + (a & 1) + ((b & 1) - (a & 1)) * t;
      sy += j + ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      sz += k + (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      n++;
    }
    let x = x0 + (sx / n) * c, y = y0 + (sy / n) * c, z = z0 + (sz / n) * c;
    for (let s = 0; s < 3; s++) {
      const d = Math.max(-c, Math.min(c, sdf(x, y, z)));
      grad(x, y, z);
      x -= g[0]! * d * 0.8; y -= g[1]! * d * 0.8; z -= g[2]! * d * 0.8;
    }
    vert[at(i, j, k)] = pos.length / 3;
    pos.push(x, y, z);
  }

  const index: number[] = [];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const inside = field[at(i, j, k)]! < 0;
    const quad = (a: number, b: number, d: number, e: number, flip: boolean) => {
      if (a < 0 || b < 0 || d < 0 || e < 0) return;
      if (flip) index.push(a, d, b, a, e, d); else index.push(a, b, d, a, d, e);
    };
    if (inside !== field[at(i + 1, j, k)]! < 0)
      quad(vert[at(i, j - 1, k - 1)]!, vert[at(i, j, k - 1)]!, vert[at(i, j, k)]!, vert[at(i, j - 1, k)]!, !inside);
    if (inside !== field[at(i, j + 1, k)]! < 0)
      quad(vert[at(i - 1, j, k - 1)]!, vert[at(i - 1, j, k)]!, vert[at(i, j, k)]!, vert[at(i, j, k - 1)]!, !inside);
    if (inside !== field[at(i, j, k + 1)]! < 0)
      quad(vert[at(i - 1, j - 1, k)]!, vert[at(i, j - 1, k)]!, vert[at(i, j, k)]!, vert[at(i - 1, j, k)]!, !inside);
  }

  if (o.tris && index.length > o.tris * 3) decimate(pos, index, o.tris);

  const n = pos.length / 3;
  const normal = new Float32Array(n * 3), color = new Float32Array(n * 3);
  const paint: Paint = typeof o.color === 'function' ? o.color : (_x, _y, _z, out) => out.set((o.color as number) ?? 0xffffff);
  const ao = o.ao ?? 0.55, reach = o.aoDistance ?? 0.16;
  const col = new Color();
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!;
    grad(x, y, z);
    normal[i * 3] = g[0]!; normal[i * 3 + 1] = g[1]!; normal[i * 3 + 2] = g[2]!;
    let occ = 0;
    for (let s = 1; s <= 4; s++) {
      const h = (reach * s) / 2;
      occ += Math.max(0, h - sdf(x + g[0]! * h, y + g[1]! * h, z + g[2]! * h)) / h / s;
    }
    const shade = 1 - ao * Math.min(1, occ);
    paint(x, y, z, col);
    // Occluded rubber shifts towards its own hue instead of going grey.
    color[i * 3] = col.r * Math.pow(shade, 0.8);
    color[i * 3 + 1] = col.g * shade;
    color[i * 3 + 2] = col.b * Math.pow(shade, 1.1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new BufferAttribute(normal, 3));
  geo.setAttribute('color', new BufferAttribute(color, 3));
  geo.setIndex(index);
  return geo;
}

/**
 * Collapses, cheapest first, the edges that move the surface least (quadric error) until `target`
 * triangles are left. Rewrites both arrays. It never tears the surface open or folds it over.
 */
export function decimate(pos: number[], index: number[], target: number): void {
  const n = pos.length / 3, quadric = new Float64Array(n * 10), version = new Int32Array(n);
  const faces: Set<number>[] = Array.from({ length: n }, () => new Set());
  const normalOf = (a: number[], b: number[], c: number[]): number[] => {
    const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!, vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, vz = c[2]! - a[2]!;
    return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  };
  const point = (v: number): number[] => [pos[v * 3]!, pos[v * 3 + 1]!, pos[v * 3 + 2]!];
  const corners = (f: number): number[] => [index[f * 3]!, index[f * 3 + 1]!, index[f * 3 + 2]!];
  for (let f = 0; f < index.length / 3; f++) {
    const [a, b, c] = corners(f).map(point) as [number[], number[], number[]], m = normalOf(a, b, c), l = Math.hypot(m[0]!, m[1]!, m[2]!);
    if (!l) continue;
    // The plane of the face, weighted by its area.
    const x = m[0]! / l, y = m[1]! / l, z = m[2]! / l, d = -(x * a[0]! + y * a[1]! + z * a[2]!), w = l / 2;
    const q = [x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d];
    for (const v of corners(f)) { faces[v]!.add(f); for (let k = 0; k < 10; k++) quadric[v * 10 + k]! += q[k]! * w; }
  }

  interface Edge { cost: number; a: number; b: number; va: number; vb: number; at: number[] }
  const heap: Edge[] = [];
  const push = (e: Edge): void => {
    let i = heap.push(e) - 1;
    for (; i && heap[(i - 1) >> 1]!.cost > e.cost; i = (i - 1) >> 1) heap[i] = heap[(i - 1) >> 1]!;
    heap[i] = e;
  };
  const pop = (): Edge => {
    const top = heap[0]!, last = heap.pop()!;
    if (!heap.length) return top;
    let i = 0;
    for (let c = 1; c < heap.length; c = i * 2 + 1) {
      if (c + 1 < heap.length && heap[c + 1]!.cost < heap[c]!.cost) c++;
      if (heap[c]!.cost >= last.cost) break;
      heap[i] = heap[c]!;
      i = c;
    }
    heap[i] = last;
    return top;
  };
  const consider = (a: number, b: number): void => {
    const q = (k: number) => quadric[a * 10 + k]! + quadric[b * 10 + k]!;
    const [xx, xy, xz, xd, yy, yz, yd, zz, zd, dd] = [q(0), q(1), q(2), q(3), q(4), q(5), q(6), q(7), q(8), q(9)];
    const error = ([x, y, z]: number[]) => x! * (xx * x! + 2 * (xy * y! + xz * z! + xd)) + y! * (yy * y! + 2 * (yz * z! + yd)) + z! * (zz * z! + 2 * zd) + dd;
    const p = point(a), r = point(b), mid = p.map((v, k) => (v + r[k]!) / 2), tries = [mid, p, r];
    // The best point of all, unless the faces are too nearly flat to say where that is.
    const i = yy * zz - yz * yz, j = xz * yz - xy * zz, k = xy * yz - xz * yy, det = xx * i + xy * j + xz * k;
    if (Math.abs(det) > 1e-12) {
      const best = [-(i * xd + j * yd + k * zd), -(j * xd + (xx * zz - xz * xz) * yd + (xy * xz - xx * yz) * zd), -(k * xd + (xy * xz - xx * yz) * yd + (xx * yy - xy * xy) * zd)].map((v) => v / det);
      if (Math.hypot(best[0]! - mid[0]!, best[1]! - mid[1]!, best[2]! - mid[2]!) < Math.hypot(p[0]! - r[0]!, p[1]! - r[1]!, p[2]! - r[2]!)) tries.push(best);
    }
    let at = mid, cost = Infinity;
    for (const t of tries) { const c = error(t); if (c < cost) { cost = c; at = t; } }
    // Among equals, the short edge goes first: it keeps the triangles even.
    const long = (p[0]! - r[0]!) ** 2 + (p[1]! - r[1]!) ** 2 + (p[2]! - r[2]!) ** 2;
    push({ cost: cost + long * long * 0.01, a, b, va: version[a]!, vb: version[b]!, at });
  };
  const around = (v: number): Set<number> => {
    const out = new Set<number>();
    for (const f of faces[v]!) for (const u of corners(f)) if (u !== v) out.add(u);
    return out;
  };
  for (let a = 0; a < n; a++) for (const b of around(a)) if (b > a) consider(a, b);

  let left = index.length / 3;
  while (left > target && heap.length) {
    const { a, b, va, vb, at } = pop();
    if (va !== version[a] || vb !== version[b]) continue;
    const shared = [...faces[a]!].filter((f) => faces[b]!.has(f)), near = around(b);
    // Neighbours in common beyond those of the faces that go would pinch the surface.
    const mine = around(a);
    if ([...mine].filter((v) => near.has(v)).length !== shared.length) continue;
    // A tetrahedron is as small as a closed surface gets.
    if (mine.size === 3 && near.size === 3) continue;
    const folds = [a, b].some((v) => [...faces[v]!].some((f) => {
      if (shared.includes(f)) return false;
      const was = corners(f).map(point), is = corners(f).map((u) => (u === v ? at : point(u)));
      const m = normalOf(was[0]!, was[1]!, was[2]!), k = normalOf(is[0]!, is[1]!, is[2]!);
      return m[0]! * k[0]! + m[1]! * k[1]! + m[2]! * k[2]! <= 0.2 * Math.hypot(...m) * Math.hypot(...k);
    }));
    if (folds) continue;
    for (const f of shared) { for (const v of corners(f)) faces[v]!.delete(f); index[f * 3] = -1; left--; }
    for (const f of faces[b]!) { index[index.indexOf(b, f * 3)] = a; faces[a]!.add(f); }
    faces[b]!.clear();
    for (let k = 0; k < 3; k++) pos[a * 3 + k] = at[k]!;
    for (let k = 0; k < 10; k++) quadric[a * 10 + k]! += quadric[b * 10 + k]!;
    version[a]!++;
    version[b]!++;
    for (const v of around(a)) consider(a, v);
  }

  const slot = new Int32Array(n).fill(-1), verts: number[] = [], tris: number[] = [];
  for (let f = 0; f < index.length / 3; f++) {
    if (index[f * 3]! < 0) continue;
    for (const v of corners(f)) {
      if (slot[v]! < 0) { slot[v] = verts.length / 3; verts.push(...point(v)); }
      tris.push(slot[v]!);
    }
  }
  pos.length = index.length = 0;
  for (const v of verts) pos.push(v);
  for (const v of tris) index.push(v);
}

/** Gives any three.js primitive a flat vertex colour so it can be merged into a sculpture. */
export function tinted(geo: BufferGeometry, color: number, m?: Matrix4): BufferGeometry {
  const c = new Color(color);
  const n = geo.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new BufferAttribute(arr, 3));
  geo.deleteAttribute('uv');
  if (!geo.index) geo.setIndex([...Array(n).keys()]);
  if (m) geo.applyMatrix4(m);
  return geo;
}

export function fuse(...parts: BufferGeometry[]): BufferGeometry {
  const out = mergeGeometries(parts, false);
  if (!out) throw new Error('sculpt parts have different attributes');
  for (const p of parts) p.dispose();
  return out;
}
