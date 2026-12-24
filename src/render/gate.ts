/** Gates are soap films stretched between two candy poles. Crossing one pops it. */
import { CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, NormalBlending, Object3D, PlaneGeometry, SRGBColorSpace, ShaderMaterial, SphereGeometry, type MeshStandardMaterial } from 'three';
import { clock } from './materials';
import { fuse, tinted } from './sculpt';
import { place } from './models';
import { drawWeaponIcon } from './weapon-icons';
import { WEAPONS, type WeaponId } from '../sim';

export type GateTone = 'good' | 'bad' | 'power' | 'weapon';
export const TONES: Record<GateTone, [number, number, string]> = { good: [0x18b4ff, 0x0a63e8, '#0b3f9e'], bad: [0xff4a5e, 0xd01238, '#8a0b26'], power: [0xd98600, 0xa63e00, '#4a1800'], weapon: [0x9d4dff, 0x5a16c9, '#2a0764'] };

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
// Shared by single and instanced gates: instanced ones carry their size per instance.
const film = (tone: GateTone, instanced = false) => new ShaderMaterial({
  uniforms: { uTime: clock, a: { value: new Color(TONES[tone][0]) }, b: { value: new Color(TONES[tone][1]) }, uSize: { value: [1, 1] } },
  defines: instanced ? { PER_GATE: '' } : {},
  vertexShader: `uniform float uTime; uniform vec2 uSize; varying vec2 vUv, vSize;
    #ifdef PER_GATE
      attribute vec2 aSize;
    #endif
    void main(){ vUv = uv; vec3 p = position; vec2 e = uv * (1. - uv) * 4.; vSize = uSize; float wobble = sin(uv.x * 5. + uTime * 2.6) * sin(uv.y * 4. - uTime * 2.) * .12 * e.x * e.y;
    #ifdef PER_GATE
      vSize = aSize; p = (instanceMatrix * vec4(p, 1.)).xyz;
    #endif
      p.z += wobble; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
  fragmentShader: `uniform float uTime; uniform vec3 a, b; varying vec2 vUv, vSize;
    void main(){ vec2 p = vUv; vec2 d = min(p, 1. - p) * vSize; float edge = min(d.x, d.y); float t = uTime * .35;
      float swirl = sin(p.x * 5. + sin(p.y * 6. + t * 3.) * 1.4 + t) + sin(p.y * 7. - p.x * 3. - t * 2.); vec3 irid = .5 + .5 * cos(swirl * 1.7 + vec3(0., 2.1, 4.2));
      vec3 c = mix(b, a, p.y * .8 + .2) * 1.0 + irid * .09; float glow = smoothstep(.28, .0, edge); c = mix(c, a * 1.3 + .45, glow * .8);
      c += smoothstep(.06, .0, abs(p.x * .8 + p.y * .5 - .42)) * .16 + smoothstep(.02, .0, abs(p.x * .8 + p.y * .5 - .54)) * .14;
      gl_FragColor = vec4(c, mix(.86, .97, glow));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, transparent: true, side: DoubleSide, forceSinglePass: true, depthWrite: false, blending: NormalBlending });

const HEIGHT = 1.9;
/** One candy pole with its knob, standing on the water at `x`. */
function pole(tone: GateTone, height: number, x: number) {
  const [c0, c1] = TONES[tone], n = 7, parts = [];
  for (let i = 0; i < n; i++) parts.push(tinted(new CylinderGeometry(0.13, 0.13, height / n, 10), i % 2 ? c1 : 0xffffff, place(x, 0.15 + (height / n) * (i + 0.5), 0)));
  parts.push(tinted(new SphereGeometry(0.23, 12, 9), c0, place(x, height + 0.25, 0)));
  return parts;
}

export function gateMesh(text: string, tone: GateTone, width: number, rubber: MeshStandardMaterial, height = HEIGHT): Group {
  const g = new Group(), stroke = TONES[tone][2];
  const parts = [...pole(tone, height, -width / 2), ...pole(tone, height, width / 2)];
  parts.push(tinted(new CylinderGeometry(0.07, 0.07, width, 8), 0xffffff, place(0, height + 0.12, 0, 0, 0, Math.PI / 2)));
  const poles = new Mesh(fuse(...parts), rubber); poles.castShadow = true;
  const mat = film(tone); mat.uniforms.uSize!.value = [width, height];
  const sheet = new Mesh(new PlaneGeometry(width - 0.2, height - 0.1, 14, 8), mat); sheet.position.y = height / 2 + 0.12; sheet.renderOrder = 2;
  const label = new Mesh(new PlaneGeometry(2.6, 1.3), labelMaterial(labelTexture(text, stroke))); label.position.set(0, height / 2 + 0.14, 0.16); label.renderOrder = 3;
  if (width < 2.8) label.scale.setScalar(width / 2.8);
  g.add(poles, sheet, label); g.rotation.x = -0.16; return g;
}
const labelMaterial = (map: CanvasTexture) => new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });

export type GateIcon = 'rate' | 'range' | 'damage' | 'pierce' | 'fireman' | 'umbrella' | 'whistle' | WeaponId;
/** A gate label with a hand-drawn icon on top of a short word. */
export function iconTexture(icon: GateIcon, text: string, stroke: string): CanvasTexture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.minFilter = LinearFilter; t.generateMipmaps = false;
  const g = c.getContext('2d')!;
  g.font = '128px "Lilita One", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  // Long names shrink instead of touching the ones on the gate next door.
  g.font = `${Math.floor(128 * Math.min(1, 390 / g.measureText(text).width))}px "Lilita One", system-ui, sans-serif`;
  g.lineWidth = 34; g.strokeStyle = stroke; g.strokeText(text, 256, 188, 480); g.fillStyle = '#fff'; g.fillText(text, 256, 188, 480);
  g.translate(256, 64); g.scale(0.9, 0.9); g.lineCap = 'round';
  const shape = (draw: () => void) => { g.beginPath(); draw(); g.strokeStyle = stroke; g.lineWidth = 28; g.stroke(); g.fillStyle = '#fff'; g.fill(); };
  const dot = (x: number, y: number, r: number, color: string) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = color; g.fill(); };
  if ((WEAPONS as readonly string[]).includes(icon)) drawWeaponIcon(g, icon as WeaponId, stroke);
  else if (icon === 'rate') for (const [x, y] of [[-70, 18], [0, -8], [70, 18]] as const) shape(() => { g.moveTo(x, y - 55); g.bezierCurveTo(x + 14, y - 30, x + 30, y - 12, x + 30, y + 8); g.arc(x, y + 8, 30, 0, Math.PI); g.bezierCurveTo(x - 30, y - 12, x - 14, y - 30, x, y - 55); });
  else if (icon === 'range') { dot(0, 0, 70, stroke); dot(0, 0, 60, '#fff'); dot(0, 0, 40, stroke); dot(0, 0, 19, '#fff'); }
  else if (icon === 'damage') shape(() => { for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 30 : 68; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); });
  else if (icon === 'pierce') shape(() => { g.moveTo(-90, -13); g.lineTo(30, -13); g.lineTo(30, -48); g.lineTo(95, 0); g.lineTo(30, 48); g.lineTo(30, 13); g.lineTo(-90, 13); g.closePath(); });
  else if (icon === 'fireman') { shape(() => { g.arc(0, 22, 58, Math.PI, 0); g.lineTo(86, 36); g.lineTo(86, 52); g.lineTo(-86, 52); g.lineTo(-86, 36); g.closePath(); }); dot(0, 4, 17, stroke); }
  else if (icon === 'umbrella') { shape(() => { g.arc(0, 8, 72, Math.PI, 0); for (let x = 72; x > -72; x -= 48) g.quadraticCurveTo(x - 24, -18, x - 48, 8); }); g.strokeStyle = '#fff'; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 44); g.arc(-15, 44, 15, 0, Math.PI); g.stroke(); }
  else { shape(() => g.arc(-14, 16, 46, 0, 7)); shape(() => g.rect(-12, -32, 96, 30)); dot(-14, 16, 17, stroke); }
  return t;
}

export interface GateDraw {
  x: number; y: number; z: number; width: number; tone: GateTone;
  /** 1 standing, 0 collapsed. */
  grow: number;
  /** Labels are shared by `key`; `paint` makes the texture the first time. */
  key: string; paint: () => CanvasTexture;
  labelScale?: number;
}

interface ToneSet { poles: InstancedMesh; bar: InstancedMesh; sheet: InstancedMesh; size: InstancedBufferAttribute; n: number }
const LABELS = 24;

/** Every gate of a level in a handful of draw calls: poles, bars and films instanced per tone, labels per text. */
export class GateSet {
  readonly group = new Group();
  private readonly tones = {} as Record<GateTone, ToneSet>;
  private readonly labels = new Map<string, { mesh: InstancedMesh; n: number; used: number }>();
  private readonly dummy = new Object3D();
  private readonly tilt = new Matrix4().makeRotationX(-0.16);
  private frame = 0;
  constructor(rubber: MeshStandardMaterial, private readonly capacity = 40) {
    for (const tone of ['good', 'bad', 'power', 'weapon'] as const) {
      const poles = new InstancedMesh(fuse(...pole(tone, HEIGHT, 0)), rubber, capacity * 2);
      const bar = new InstancedMesh(fuse(tinted(new CylinderGeometry(0.07, 0.07, 1, 8), 0xffffff, place(0, HEIGHT + 0.12, 0, 0, 0, Math.PI / 2))), rubber, capacity);
      const geo = new PlaneGeometry(1, 1, 14, 8), size = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
      geo.setAttribute('aSize', size);
      const sheet = new InstancedMesh(geo, film(tone, true), capacity);
      sheet.renderOrder = 2;
      poles.castShadow = true;
      for (const m of [poles, bar, sheet]) { m.frustumCulled = false; this.group.add(m); }
      this.tones[tone] = { poles, bar, sheet, size, n: 0 };
    }
  }
  begin(): void {
    this.frame++;
    for (const t of Object.values(this.tones)) t.n = 0;
    for (const l of this.labels.values()) l.n = 0;
  }
  private set(mesh: InstancedMesh, i: number, o: GateDraw, x: number, y: number, z: number, sx: number, sy: number): void {
    const d = this.dummy;
    d.position.set(x, y, z); d.scale.set(sx, sy, 1); d.updateMatrix();
    d.matrix.premultiply(this.tilt);
    d.matrix.elements[12]! += o.x; d.matrix.elements[13]! += o.y; d.matrix.elements[14]! += o.z;
    mesh.setMatrixAt(i, d.matrix);
  }
  put(o: GateDraw): void {
    const t = this.tones[o.tone], h = o.grow;
    if (t.n >= this.capacity || h <= 0.02) return;
    this.set(t.poles, t.n * 2, o, -o.width / 2, 0, 0, 1, h);
    this.set(t.poles, t.n * 2 + 1, o, o.width / 2, 0, 0, 1, h);
    this.set(t.bar, t.n, o, 0, (HEIGHT + 0.12) * (h - 1), 0, o.width, 1);
    this.set(t.sheet, t.n, o, 0, (HEIGHT / 2 + 0.12) * h, 0, o.width - 0.2, (HEIGHT - 0.1) * h);
    t.size.array[t.n * 2] = o.width; t.size.array[t.n * 2 + 1] = HEIGHT;
    t.n++;
    let l = this.labels.get(o.key);
    if (!l) {
      const mesh = new InstancedMesh(new PlaneGeometry(2.6, 1.3), labelMaterial(o.paint()), LABELS);
      mesh.renderOrder = 3; mesh.frustumCulled = false; this.group.add(mesh);
      this.labels.set(o.key, (l = { mesh, n: 0, used: 0 }));
    }
    if (l.n >= LABELS) return;
    const scale = Math.min(1.12, o.width / 2.8) * (o.labelScale ?? 1);
    this.set(l.mesh, l.n++, o, 0, (HEIGHT / 2 + 0.14) * h, 0.18, scale, scale * h);
    l.used = this.frame;
  }
  commit(): void {
    for (const t of Object.values(this.tones)) {
      t.poles.count = t.n * 2; t.bar.count = t.n; t.sheet.count = t.n; t.size.needsUpdate = true;
      for (const m of [t.poles, t.bar, t.sheet]) { m.instanceMatrix.needsUpdate = true; m.visible = t.n > 0; }
    }
    for (const [key, l] of this.labels) {
      l.mesh.count = l.n; l.mesh.visible = l.n > 0; l.mesh.instanceMatrix.needsUpdate = true;
      if (this.frame - l.used > 600) this.drop(key);
    }
  }
  private drop(key: string): void {
    const l = this.labels.get(key)!;
    this.group.remove(l.mesh);
    const m = l.mesh.material as MeshBasicMaterial;
    m.map?.dispose(); m.dispose(); l.mesh.geometry.dispose(); l.mesh.dispose();
    this.labels.delete(key);
  }
  clear(): void { for (const key of [...this.labels.keys()]) this.drop(key); this.begin(); this.commit(); }
}
