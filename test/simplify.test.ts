import { describe, expect, it } from 'vitest';
import { decimate, sculpt, sphere } from '../src/render/sculpt';

const ball = (tris?: number) => sculpt(sphere(0, 0, 0, 1), { bounds: [-1.2, -1.2, -1.2, 1.2, 1.2, 1.2], cell: 0.15, tris });

describe('thinning a sculpture out', () => {
  it('comes down to the triangles asked for and keeps the shape', () => {
    const g = ball(100), at = g.getAttribute('position');
    expect(g.index!.count / 3).toBeLessThanOrEqual(100);
    expect(g.index!.count / 3).toBeGreaterThan(80);
    for (let i = 0; i < at.count; i++) expect(Math.abs(Math.hypot(at.getX(i), at.getY(i), at.getZ(i)) - 1)).toBeLessThan(0.08);
  });

  it('leaves no tear: every edge still joins two faces', () => {
    const index = [...ball(60).index!.array], edges = new Map<string, number>();
    for (let f = 0; f < index.length; f += 3) for (let k = 0; k < 3; k++) {
      const a = index[f + k]!, b = index[f + ((k + 1) % 3)]!, key = `${Math.min(a, b)}-${Math.max(a, b)}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    expect([...edges.values()].every((n) => n === 2)).toBe(true);
  });

  it('leaves a mesh already small enough as it was', () => {
    const pos = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], index = [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3];
    decimate(pos, index, 1);
    expect(index.length).toBe(12);
  });
});
