/** Things in the channel that the look-dev did not need: toy box, door, whirlpool, brush, finish arch and the bathtub. */
import {
  BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry,
} from 'three';
import { labelTexture } from './gate';
import { clock } from './materials';
import { place } from './models';
import { blend, carve, fuse, roundBox, sculpt, sphere, tinted } from './sculpt';

export function toyBoxGeometry(): BufferGeometry {
  const body = sculpt(roundBox(0, 0.65, 0, 0.82, 0.65, 0.72, 0.22), { bounds: [-1, -0.1, -0.9, 1, 1.45, 0.9], cell: 0.09, color: 0xff7a1a, ao: 0.4, aoDistance: 0.3 });
  const lid = sculpt(roundBox(0, 1.38, 0, 0.9, 0.17, 0.8, 0.14), { bounds: [-1, 1.1, -0.9, 1, 1.65, 0.9], cell: 0.08, color: 0x7b4bff, ao: 0.3 });
  const star = [0, 1, 2, 3, 4].map((i) => tinted(new ConeGeometry(0.13, 0.34, 4), 0xffe04a, place(Math.sin((i * Math.PI * 2) / 5) * 0.2, 0.7 + Math.cos((i * Math.PI * 2) / 5) * 0.2, 0.74, 0, 0, (-i * Math.PI * 2) / 5, 1, 1, 0.35)));
  return fuse(body, lid, ...star,
    tinted(new SphereGeometry(0.15, 14, 10), 0xffe04a, place(0, 0.7, 0.73, 0, 0, 0, 1, 1, 0.45)),
    tinted(new SphereGeometry(0.19, 14, 10), 0x2fd3ff, place(0, 1.66, 0)));
}

/** A floating gate of toy planks that keeps a horde waiting. Authored 1 u wide; scale x to fit. */
export function doorGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) parts.push(tinted(new CylinderGeometry(0.052, 0.052, 1.35, 10), i % 2 ? 0xffc21a : 0x3a2d55, place(-0.44 + i * 0.126, 0.68, 0)));
  parts.push(tinted(new BoxGeometry(1, 0.2, 0.26), 0xff5d3c, place(0, 0.3, 0)), tinted(new BoxGeometry(1, 0.2, 0.26), 0xff5d3c, place(0, 1.2, 0)));
  for (const s of [-1, 1]) parts.push(tinted(new SphereGeometry(0.07, 12, 10), 0xffffff, place(s * 0.48, 1.42, 0, 0, 0, 0, 1, 3, 3)));
  return fuse(...parts);
}

export function brushGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [
    tinted(new CylinderGeometry(0.38, 0.45, 1.0, 20), 0x2fd3ff, place(0, 0.5, 0)),
    tinted(new SphereGeometry(0.36, 18, 12), 0xff4f6e, place(0, 1.05, 0, 0, 0, 0, 1, 0.75, 1)),
    tinted(new TorusGeometry(0.44, 0.09, 8, 24), 0xffffff, place(0, 0.1, 0, Math.PI / 2)),
  ];
  for (let ring = 0; ring < 4; ring++) for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + ring * 0.23;
    parts.push(tinted(new ConeGeometry(0.075, 0.72, 5), (i + ring) % 2 ? 0xffffff : 0xffd23c,
      place(Math.cos(a) * 0.72, 0.22 + ring * 0.23, Math.sin(a) * 0.72, 0, -a, -Math.PI / 2)));
  }
  return fuse(...parts);
}

export function pearlGeometry(): BufferGeometry {
  return sculpt(blend(0.04, sphere(0, 0, 0, 0.24)), {
    bounds: [-0.3, -0.3, -0.3, 0.3, 0.3, 0.3], cell: 0.07, ao: 0,
    color: (x, y, _z, out) => { out.set(0xfff4ff).lerp(new Color(x > 0 ? 0xff9ee0 : 0x8fe8ff), Math.min(1, Math.abs(x + y) * 2.4)); },
  });
}

/** The whirlpool: a dark spiralling disk on the water with a chrome drain ring in its eye. */
export function drainGroup(rubber: MeshStandardMaterial): Group {
  const swirl = new Mesh(new PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: { uTime: clock }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main(){ float r = length(vUv); if (r > 1.) discard; float a = atan(vUv.y, vUv.x);
        float arm = smoothstep(.35, .95, sin(a * 3. + r * 11. + uTime * 6.));
        vec3 c = mix(vec3(.0, .02, .12), vec3(.02, .28, .62), smoothstep(.1, .8, r)); c = mix(c, vec3(.92, .99, 1.), arm * smoothstep(.12, .45, r));
        float alpha = smoothstep(1., .45, r) * (.55 + arm * .4) + smoothstep(.34, .16, r);
        gl_FragColor = vec4(c, clamp(alpha, 0., 1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  swirl.position.y = 0.04; swirl.renderOrder = 1;
  const ring = new Mesh(fuse(
    tinted(new TorusGeometry(0.72, 0.13, 10, 28), 0xdfe8f5, place(0, 0.08, 0, Math.PI / 2)),
    tinted(new BoxGeometry(1.35, 0.09, 0.12), 0xaab8cc, place(0, 0.06, 0)), tinted(new BoxGeometry(0.12, 0.09, 1.35), 0xaab8cc, place(0, 0.06, 0)),
  ), rubber);
  const g = new Group(); g.add(swirl, ring); return g;
}

export function finishGroup(rubber: MeshStandardMaterial, text: string): Group {
  const parts: BufferGeometry[] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) parts.push(tinted(new CylinderGeometry(0.32, 0.32, 0.45, 16), i % 2 ? 0xff4f6e : 0xffffff, place(s * 5.3, 0.2 + i * 0.45, 0)));
  for (const s of [-1, 1]) parts.push(tinted(new SphereGeometry(0.52, 18, 14), 0xffc21a, place(s * 5.3, 4.85, 0)));
  for (let i = 0; i < 26; i++) for (let j = 0; j < 2; j++) parts.push(tinted(new BoxGeometry(0.4, 0.32, 0.12), (i + j) % 2 ? 0x2a2440 : 0xffffff, place(-5 + i * 0.4, 4.45 - j * 0.32, 0)));
  const poles = new Mesh(fuse(...parts), rubber); poles.castShadow = true;
  const sign = new Mesh(new PlaneGeometry(4.4, 2.2), new MeshBasicMaterial({ map: labelTexture(text, '#0b3f9e', '#ffe04a'), transparent: true, depthWrite: false, toneMapped: false }));
  sign.position.set(0, 3.2, 0.1); sign.renderOrder = 3;
  const g = new Group(); g.add(poles, sign); return g;
}

/** The finish: water pouring off the end of the channel. Spans from y = 0 down to `drop`. */
export function waterfallMesh(width: number, drop: number, reach: number): Mesh {
  const g = new PlaneGeometry(width, 1, 12, 24), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const u = 0.5 - p.getY(i);
    p.setXYZ(i, p.getX(i) * (1 - u * 0.25), -drop * u * u, -reach * u);
  }
  const m = new Mesh(g, new ShaderMaterial({
    uniforms: { uTime: clock }, transparent: true, side: DoubleSide, forceSinglePass: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main(){ float fall = 1. - vUv.y; float s = sin(vUv.x * 43. + sin(vUv.x * 17.) * 3.) * .5 + .5;
        float streak = smoothstep(.55, 1., sin(fall * 17. - uTime * 11. + s * 6.)) * s;
        vec3 c = mix(vec3(.10, .68, .90), vec3(.02, .42, .82), fall); c = mix(c, vec3(1.), clamp(streak * .8 + smoothstep(.82, 1., fall) + smoothstep(.04, 0., fall), 0., 1.));
        gl_FragColor = vec4(c, .93 - fall * .15);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.renderOrder = 1;
  return m;
}

export const TUB = { width: 9, depth: 6, height: 6.4 };
/** A glass bathtub: clear walls, a chunky white rim, gold feet, and a water block that rises. */
export function bathtub(rubber: MeshStandardMaterial): { group: Group; water: Mesh } {
  const { width: w, depth: d, height: h } = TUB;
  const hollow = carve(roundBox(0, h / 2, 0, w / 2 + 0.25, h / 2, d / 2 + 0.25, 1.1), roundBox(0, h / 2 + 0.5, 0, w / 2 - 0.05, h / 2, d / 2 - 0.05, 0.9), 0.1);
  const glass = new Mesh(sculpt(hollow, { bounds: [-w / 2 - 0.5, -0.2, -d / 2 - 0.5, w / 2 + 0.5, h + 0.3, d / 2 + 0.5], cell: 0.2, color: 0xbfeaff, ao: 0 }),
    new MeshStandardMaterial({ color: 0xcdefff, transparent: true, opacity: 0.2, roughness: 0.04, depthWrite: false, envMapIntensity: 2.2 }));
  glass.renderOrder = 4;
  const lip = carve(roundBox(0, h, 0, w / 2 + 0.55, 0.3, d / 2 + 0.55, 0.3), roundBox(0, h, 0, w / 2 - 0.1, 1, d / 2 - 0.1, 0.9), 0.12);
  const rim = new Mesh(fuse(
    sculpt(lip, { bounds: [-w / 2 - 0.8, h - 0.5, -d / 2 - 0.8, w / 2 + 0.8, h + 0.5, d / 2 + 0.8], cell: 0.17, color: 0xffffff, ao: 0.3 }),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => tinted(new SphereGeometry(0.62, 18, 14), 0xffc21a, place(sx * (w / 2 - 0.5), -0.1, sz * (d / 2 - 0.4), 0, 0, 0, 1, 0.8, 1)))),
  ), rubber);
  const water = new Mesh(new BoxGeometry(w - 0.3, 1, d - 0.3).translate(0, 0.5, 0),
    new MeshStandardMaterial({ color: 0x3fe6ff, transparent: true, opacity: 0.8, roughness: 0.08, depthWrite: false, emissive: 0x12a8d8, emissiveIntensity: 0.55 }));
  water.renderOrder = 2;
  const g = new Group(); g.add(water, glass, rim);
  return { group: g, water };
}
