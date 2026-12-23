/** Gates are soap films stretched between two candy poles. Crossing one pops it. */
import { CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, LinearFilter, Mesh, MeshBasicMaterial, NormalBlending, PlaneGeometry, SRGBColorSpace, ShaderMaterial, SphereGeometry, type MeshStandardMaterial } from 'three';
import { clock } from './materials';
import { fuse, tinted } from './sculpt';
import { place } from './models';

export type GateTone = 'good' | 'bad' | 'power';
const TONES: Record<GateTone, [number, number, string]> = { good: [0x18b4ff, 0x0a63e8, '#0b3f9e'], bad: [0xff4a5e, 0xd01238, '#8a0b26'], power: [0xffc21a, 0xff7a00, '#9a4300'] };

export function labelTexture(text: string, stroke: string, fill = '#ffffff', w = 512, h = 256): CanvasTexture {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.minFilter = LinearFilter; t.generateMipmaps = false; drawLabel(t, text, stroke, fill); return t;
}
export function drawLabel(t: CanvasTexture, text: string, stroke: string, fill = '#ffffff'): void {
  const c = t.image as HTMLCanvasElement, g = c.getContext('2d')!; g.clearRect(0, 0, c.width, c.height);
  let size = c.height * 0.8; g.font = `${size}px "Lilita One", system-ui, sans-serif`; const m = g.measureText(text).width; if (m > c.width * 0.86) { size *= (c.width * 0.86) / m; g.font = `${size}px "Lilita One", system-ui, sans-serif`; }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const x = c.width / 2, y = c.height * 0.53;
  g.lineWidth = size * 0.2; g.strokeStyle = stroke; g.strokeText(text, x, y + size * 0.05); g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y); t.needsUpdate = true;
}
const film = (tone: GateTone, w: number, h: number) => new ShaderMaterial({
  uniforms: { uTime: clock, a: { value: new Color(TONES[tone][0]) }, b: { value: new Color(TONES[tone][1]) }, uSize: { value: [w, h] } },
  vertexShader: `uniform float uTime; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; vec2 e = uv * (1. - uv) * 4.; p.z += sin(uv.x * 5. + uTime * 2.6) * sin(uv.y * 4. - uTime * 2.) * .12 * e.x * e.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
  fragmentShader: `uniform float uTime; uniform vec3 a, b; uniform vec2 uSize; varying vec2 vUv;
    void main(){ vec2 p = vUv; vec2 d = min(p, 1. - p) * uSize; float edge = min(d.x, d.y); float t = uTime * .35;
      float swirl = sin(p.x * 5. + sin(p.y * 6. + t * 3.) * 1.4 + t) + sin(p.y * 7. - p.x * 3. - t * 2.); vec3 irid = .5 + .5 * cos(swirl * 1.7 + vec3(0., 2.1, 4.2));
      vec3 c = mix(b, a, p.y * .8 + .2) * 1.0 + irid * .09; float glow = smoothstep(.28, .0, edge); c = mix(c, a * 1.3 + .45, glow * .8);
      c += smoothstep(.06, .0, abs(p.x * .8 + p.y * .5 - .42)) * .16 + smoothstep(.02, .0, abs(p.x * .8 + p.y * .5 - .54)) * .14;
      gl_FragColor = vec4(c, mix(.86, .97, glow));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, transparent: true, side: DoubleSide, depthWrite: false, blending: NormalBlending });

export function gateMesh(text: string, tone: GateTone, width: number, rubber: MeshStandardMaterial, height = 1.9): Group {
  const g = new Group(), [c0, c1, stroke] = TONES[tone];
  const parts = []; for (const s of [-1, 1]) { const n = 7; for (let i = 0; i < n; i++) parts.push(tinted(new CylinderGeometry(0.13, 0.13, height / n, 12), i % 2 ? c1 : 0xffffff, place((s * width) / 2, 0.15 + (height / n) * (i + 0.5), 0))); parts.push(tinted(new SphereGeometry(0.23, 14, 10), c0, place((s * width) / 2, height + 0.25, 0))); }
  parts.push(tinted(new CylinderGeometry(0.07, 0.07, width, 8), 0xffffff, place(0, height + 0.12, 0, 0, 0, Math.PI / 2)));
  const poles = new Mesh(fuse(...parts), rubber); poles.castShadow = true;
  const sheet = new Mesh(new PlaneGeometry(width - 0.2, height - 0.1, 14, 8), film(tone, width, height)); sheet.position.y = height / 2 + 0.12; sheet.renderOrder = 2;
  const label = new Mesh(new PlaneGeometry(2.6, 1.3), new MeshBasicMaterial({ map: labelTexture(text, stroke), transparent: true, depthWrite: false, toneMapped: false })); label.position.set(0, height / 2 + 0.14, 0.16); label.renderOrder = 3;
  if (width < 2.8) label.scale.setScalar(width / 2.8);
  g.add(poles, sheet, label); g.rotation.x = -0.16; return g;
}
