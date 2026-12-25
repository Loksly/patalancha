/** Where the lane floats close in: they are seen closing from far off, under amber arrows that say so. */
import { BufferAttribute, DoubleSide, InstancedMesh, Matrix4, MeshBasicMaterial, Color, Shape, ShapeGeometry, Vector3, Quaternion, Euler } from 'three';
import { pinch } from '../channel';
import { EDGE, NARROW_TAPER } from '../../sim/constants';
import type { Game } from '../../sim/state';
import type { Offset } from './track';

/** How far ahead of the flock they start to close, and the distance that takes. */
const WARN = 62, CLOSE = 22;
const MANY = 2 * 2 * 8;

/** An arrow head pointing along +x, one unit across. */
export function chevron(): ShapeGeometry {
  const points: [number, number][] = [[-0.45, 0.55], [0.2, 0], [-0.45, -0.55], [0, -0.55], [0.65, 0], [0, 0.55]];
  const shape = new Shape();
  points.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  return new ShapeGeometry(shape);
}

export function narrows(): { mesh: InstancedMesh; update(game: Game, at: (s: number) => Offset, time: number, on: boolean): void } {
  const material = new MeshBasicMaterial({ color: new Color(0xffc21a).multiplyScalar(1.15), side: DoubleSide, toneMapped: false });
  const geometry = chevron();
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2));
  const mesh = new InstancedMesh(geometry, material, MANY);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const m = new Matrix4(), p = new Vector3(), q = new Quaternion(), size = new Vector3(), turn = new Euler();
  return {
    mesh,
    update(game, at, time, on) {
      const list = on ? game.narrows : [];
      let n = 0;
      pinch.value.forEach((v, i) => {
        const item = list[i];
        if (!item) return v.set(0, 0, 0, 1);
        const closed = Math.max(0, Math.min(1, (game.flock.s - (item.s - WARN)) / CLOSE)), shift = EDGE - item.half;
        v.set(item.s, item.s + item.length, shift * closed, NARROW_TAPER);
        if (item.s - game.flock.s > 90 || item.s + NARROW_TAPER < game.flock.s) return;
        for (const side of [-1, 1]) {
          const put = (s: number, x: number, y: number, scale: number, flat: boolean): void => {
            const o = at(s);
            // Facing the flock when upright, laid on the water when flat; always pointing inwards.
            q.setFromEuler(turn.set(flat ? -Math.PI / 2 : 0, 0, side > 0 ? Math.PI : 0));
            mesh.setMatrixAt(n++, m.compose(p.set(o.x + x, o.y + y, -s), q, size.setScalar(scale)));
          };
          // Two tall ones at the mouth of the funnel, seen from far off, and a trail of them on the water.
          const beat = 1 + Math.sin(time * 3) * 0.07;
          put(item.s - 2, side * 5.3, 2.1, 2 * beat, false);
          put(item.s - 2, side * 6.4, 2.1, 1.6 * beat, false);
          for (let k = 0; k < 4; k++) put(item.s - 3 + k * 4, side * (EDGE - 0.6 - shift * closed * Math.min(1, k * 0.33)), 0.09, 0.9, true);
        }
      });
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
