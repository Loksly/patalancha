import type { InstancedBufferAttribute, Mesh } from 'three';
import { expect, test } from 'vitest';
import { Fx, POWDER } from '../src/render/fx';
import { blasts } from '../src/render/materials';
import type { WaterField } from '../src/render/water';

const FLASH = 5;
function blast(calm: boolean): { flashes: number; bits: number; light: number } {
  const fx = new Fx({ dye() {}, foam() {} } as unknown as WaterField);
  fx.calm = calm;
  fx.bathBomb(0, -10, 4, POWDER[0]!);
  const [, bits] = fx.group.children as [Mesh, Mesh];
  const kinds = [...(bits.geometry.getAttribute('iKind') as InstancedBufferAttribute).array];
  return { flashes: kinds.filter((k) => k === FLASH).length, bits: kinds.filter((k) => k > 0).length, light: Math.max(...blasts.light.value.map((c) => c.r + c.g + c.b)) };
}

test('a bath bomb flashes, unless less motion is asked for', () => {
  const loud = blast(false), calm = blast(true);
  expect(loud.flashes).toBe(1);
  expect(loud.light).toBeGreaterThan(0);
  expect(calm.flashes).toBe(0);
  expect(calm.light).toBe(0);
  // The show goes on: powder, sparks, bubbles and the ring on the water are still there.
  expect(calm.bits).toBe(loud.bits - 1);
});
