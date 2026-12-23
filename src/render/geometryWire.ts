/** A geometry as plain arrays, to cross from the sculpting worker without being copied. */
import { BufferAttribute, BufferGeometry } from 'three';

type Numbers = Float32Array | Uint16Array | Uint32Array;
export interface Wire {
  attributes: { name: string; array: Numbers; itemSize: number }[];
  index: Numbers | null;
}

export function pack(g: BufferGeometry): { wire: Wire; transfer: ArrayBuffer[] } {
  const attributes = Object.entries(g.attributes).map(([name, a]) => ({ name, array: (a as BufferAttribute).array as Numbers, itemSize: a.itemSize }));
  const index = (g.index?.array as Numbers | undefined) ?? null;
  const buffers = new Set<ArrayBuffer>(attributes.map((a) => a.array.buffer as ArrayBuffer));
  if (index) buffers.add(index.buffer as ArrayBuffer);
  return { wire: { attributes, index }, transfer: [...buffers] };
}

export function unpack(wire: Wire): BufferGeometry {
  const g = new BufferGeometry();
  for (const a of wire.attributes) g.setAttribute(a.name, new BufferAttribute(a.array, a.itemSize));
  if (wire.index) g.setIndex(new BufferAttribute(wire.index, 1));
  return g;
}
