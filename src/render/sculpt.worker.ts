/** Sculpts models away from the frame loop. */
import { pack, type Wire } from './geometryWire';
import { build, type Recipe } from './recipes';
import { SHAPE_FILES } from './shapes';

export interface Order { id: number; recipe: Recipe }
/** No `wire`: the code for it could not be fetched, and whoever asked makes it. */
export interface Delivery { id: number; wire?: Wire }

const scope = self as unknown as { onmessage: (e: MessageEvent<Order>) => void; postMessage(d: Delivery, transfer: ArrayBuffer[]): void };

scope.onmessage = async (e) => {
  const { id, recipe } = e.data;
  try {
    await SHAPE_FILES[recipe[0]]?.();
  } catch {
    scope.postMessage({ id }, []);
    return;
  }
  const { wire, transfer } = pack(build(recipe));
  scope.postMessage({ id, wire }, transfer);
};
