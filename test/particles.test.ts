import { Color, IcosahedronGeometry, ShaderMaterial, type InstancedBufferAttribute, type InstancedBufferGeometry } from 'three';
import { expect, test } from 'vitest';
import { Pool } from '../src/render/fx';
import { clock } from '../src/render/materials';

test('particles fill the lowest dead slots and only the stretch with living ones is drawn', () => {
  const pool = new Pool(new IcosahedronGeometry(1, 0), new ShaderMaterial(), 4);
  const geometry = pool.mesh.geometry as InstancedBufferGeometry;
  const add = (life: number, delay = 0) => pool.add([0, 0, 0], [0, 0, 0], new Color(), life, 1, 0, 0, delay);
  const lives = () => { const a = (geometry.getAttribute('iLife') as InstancedBufferAttribute).array; return [0, 1, 2, 3].map((i) => a[i * 4 + 1]); };
  const drawn = (at: number) => { clock.value = at; pool.flush(); return pool.mesh.visible ? geometry.instanceCount : 0; };
  clock.value = 10;
  expect(drawn(10)).toBe(0);
  add(1); add(5); add(1);
  expect(drawn(10)).toBe(3);
  // The first and the third are dead: the second still holds the stretch open.
  expect(drawn(12)).toBe(2);
  add(2); add(3); add(1, 2);
  expect(lives()).toEqual([2, 5, 3, 1]);
  // Not born yet counts as alive.
  expect(drawn(14.5)).toBe(4);
  // Full: the oldest is written over, as a ring.
  add(9); add(9); add(9); add(9);
  expect(lives()).toEqual([9, 9, 9, 1]);
  add(7); add(6);
  expect(lives()).toEqual([6, 9, 9, 7]);
  expect(drawn(30)).toBe(0);
});
