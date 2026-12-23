/** Sculpts models away from the frame loop. */
import { pack, type Wire } from './geometryWire';
import { build, type Recipe } from './recipes';

export interface Order { id: number; recipe: Recipe }
export interface Delivery { id: number; wire: Wire }

const scope = self as unknown as { onmessage: (e: MessageEvent<Order>) => void; postMessage(d: Delivery, transfer: ArrayBuffer[]): void };

scope.onmessage = (e) => {
  const { wire, transfer } = pack(build(e.data.recipe));
  scope.postMessage({ id: e.data.id, wire }, transfer);
};
