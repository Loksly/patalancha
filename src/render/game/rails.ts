/** Under every sliding gate, the stretch of water it sweeps: a dashed line with an arrowhead at each end. */
import { InstancedBufferAttribute, InstancedMesh, Matrix4, PlaneGeometry, ShaderMaterial } from 'three';
import type { Gate } from '../../sim/state';
import type { Offset } from './track';

const MANY = 8, DEEP = 1.5;

export function rails(): { mesh: InstancedMesh; update(gates: readonly Gate[], s: number, at: (s: number) => Offset): void } {
  const geometry = new PlaneGeometry(1, DEEP).rotateX(-Math.PI / 2), span = new InstancedBufferAttribute(new Float32Array(MANY), 1);
  geometry.setAttribute('span', span);
  const mesh = new InstancedMesh(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute float span; varying vec2 p; varying float reach;
      void main(){ reach = span * .5; p = vec2((uv.x - .5) * span, (uv.y - .5) * ${DEEP.toFixed(1)});
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 p; varying float reach;
      void main(){
        float left = reach - abs(p.x);
        float dash = step(abs(p.y), .12) * step(.45, fract(p.x * .9)) * step(.8, left);
        // Arrowheads pointing outwards.
        float head = step(left, .8) * step(abs(p.y), left * .85);
        float alpha = max(dash * .7, head * .95);
        if (alpha <= 0.) discard;
        gl_FragColor = vec4(.85, 1., 1., alpha);
      }`,
  }), MANY);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const m = new Matrix4();
  return {
    mesh,
    update(gates, s, at) {
      let n = 0;
      for (const gate of gates) {
        const move = gate.item.move;
        if (!move || gate.used || gate.passed || gate.s - s > 70 || n >= MANY) continue;
        const o = at(gate.s), width = Math.abs(move.amp) * 2;
        mesh.setMatrixAt(n, m.makeScale(width, 1, 1).setPosition(o.x + gate.item.x, o.y + 0.07, -gate.s));
        span.setX(n++, width);
      }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = span.needsUpdate = true;
    },
  };
}
