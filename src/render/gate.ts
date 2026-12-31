/** Gates are soap films stretched between two candy poles. Crossing one pops it. */
import { CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, NormalBlending, Object3D, PlaneGeometry, SRGBColorSpace, ShaderMaterial, SphereGeometry, type MeshStandardMaterial } from 'three';
import { Batch } from './batch';
import { clock } from './materials';
import { fuse, tinted } from './sculpt';
import { place } from './models';
import { Numbers } from './numbers';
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
// Shared by single and instanced gates: instanced ones carry their size and colours per instance.
const film = (tone: GateTone, instanced = false) => new ShaderMaterial({
  uniforms: { uTime: clock, a: { value: new Color(TONES[tone][0]) }, b: { value: new Color(TONES[tone][1]) }, uSize: { value: [1, 1] } },
  defines: instanced ? { PER_GATE: '' } : {},
  vertexShader: `uniform float uTime; uniform vec2 uSize; uniform vec3 a, b; varying vec2 vUv, vSize; varying vec3 ca, cb;
    #ifdef PER_GATE
      attribute vec2 aSize; attribute vec3 aLight, aDeep;
    #endif
    void main(){ vUv = uv; ca = a; cb = b; vec3 p = position; vec2 e = uv * (1. - uv) * 4.; vSize = uSize; float wobble = sin(uv.x * 5. + uTime * 2.6) * sin(uv.y * 4. - uTime * 2.) * .12 * e.x * e.y;
    #ifdef PER_GATE
      vSize = aSize; ca = aLight; cb = aDeep; p = (instanceMatrix * vec4(p, 1.)).xyz;
    #endif
      p.z += wobble; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
  fragmentShader: `uniform float uTime; varying vec2 vUv, vSize; varying vec3 ca, cb;
    void main(){ vec2 p = vUv; vec2 d = min(p, 1. - p) * vSize; float edge = min(d.x, d.y); float t = uTime * .35;
      float swirl = sin(p.x * 5. + sin(p.y * 6. + t * 3.) * 1.4 + t) + sin(p.y * 7. - p.x * 3. - t * 2.); vec3 irid = .5 + .5 * cos(swirl * 1.7 + vec3(0., 2.1, 4.2));
      vec3 c = mix(cb, ca, p.y * .8 + .2) * 1.0 + irid * .09; float glow = smoothstep(.28, .0, edge); c = mix(c, ca * 1.3 + .45, glow * .8);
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

export interface Picture { key: string; paint: () => CanvasTexture }
export interface GateDraw {
  x: number; y: number; z: number; width: number; tone: GateTone;
  /** 1 standing, 0 collapsed. */
  grow: number;
  /** 1 if it is the one that would be crossed now, down to -1 if another is; 0 while it is too soon to say. */
  aim?: number;
  /** A number, or a picture shared by `key` that `paint` makes the first time. */
  label: string | Picture;
}

const LABELS = 24;
type Label = InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
const tint = new Color();
const ORDER: readonly GateTone[] = ['good', 'bad', 'power', 'weapon'];
/** The shape of the bar among those of the frames: after one pair of poles per tone. */
const BAR = ORDER.length;

/** Every gate of a level in a handful of draw calls: all poles and bars at once, all films at once, all numbers at once, and each picture. */
export class GateSet {
  readonly group = new Group();
  private readonly sheet: InstancedMesh;
  private readonly size: InstancedBufferAttribute;
  private readonly light: InstancedBufferAttribute;
  private readonly deep: InstancedBufferAttribute;
  private sheets = 0;
  private readonly count: Record<GateTone, number> = { good: 0, bad: 0, power: 0, weapon: 0 };
  private readonly numbers = new Numbers();
  /** The pictures painted so far. There are few, one per thing a gate may give, and they stay. */
  private readonly labels = new Map<string, Label>();
  private readonly dummy = new Object3D();
  private readonly tilt = new Matrix4().makeRotationX(-0.16);
  private readonly frames: Batch;
  constructor(rubber: MeshStandardMaterial, private readonly upload: (t: CanvasTexture) => void = () => {}, private readonly capacity = 40) {
    const frames = [...ORDER.map((tone) => fuse(...pole(tone, HEIGHT, 0))), fuse(tinted(new CylinderGeometry(0.07, 0.07, 1, 8), 0xffffff, place(0, HEIGHT + 0.12, 0, 0, 0, Math.PI / 2)))];
    this.frames = new Batch(frames, rubber, capacity * 6, true);
    this.frames.mesh.receiveShadow = false;
    this.group.add(this.frames.mesh);
    const all = capacity * ORDER.length, geo = new PlaneGeometry(1, 1, 14, 8);
    this.size = new InstancedBufferAttribute(new Float32Array(all * 2), 2);
    this.light = new InstancedBufferAttribute(new Float32Array(all * 3), 3);
    this.deep = new InstancedBufferAttribute(new Float32Array(all * 3), 3);
    geo.setAttribute('aSize', this.size);
    geo.setAttribute('aLight', this.light);
    geo.setAttribute('aDeep', this.deep);
    this.sheet = new InstancedMesh(geo, film('good', true), all);
    this.sheet.renderOrder = 2;
    this.sheet.frustumCulled = false;
    this.group.add(this.sheet);
    this.group.add(this.numbers.mesh);
    // One from the start, so that its shader is built with the rest.
    this.label(labelTexture('', '#000', '#fff', 4, 4));
  }
  private label(map: CanvasTexture): Label {
    const mesh = new InstancedMesh(new PlaneGeometry(2.6, 1.3), labelMaterial(map), LABELS);
    mesh.count = 0; mesh.renderOrder = 3; mesh.frustumCulled = false; this.group.add(mesh);
    return mesh;
  }
  begin(): void {
    this.frames.begin();
    this.numbers.begin();
    this.sheets = 0;
    for (const tone of ORDER) this.count[tone] = 0;
    for (const l of this.labels.values()) l.count = 0;
  }
  private set(o: GateDraw, x: number, y: number, z: number, sx: number, sy: number): Matrix4 {
    const d = this.dummy;
    d.position.set(x, y, z); d.scale.set(sx, sy, 1); d.updateMatrix();
    d.matrix.premultiply(this.tilt);
    d.matrix.elements[12]! += o.x; d.matrix.elements[13]! += o.y; d.matrix.elements[14]! += o.z;
    return d.matrix;
  }
  put(o: GateDraw): void {
    const h = o.grow;
    if (this.count[o.tone] >= this.capacity || h <= 0.02) return;
    const shape = ORDER.indexOf(o.tone);
    for (const side of [-1, 1]) this.frames.add(shape, this.set(o, side * o.width / 2, 0, 0, 1, h));
    this.frames.add(BAR, this.set(o, 0, (HEIGHT + 0.12) * (h - 1), 0, o.width, 1));
    this.sheet.setMatrixAt(this.sheets, this.set(o, 0, (HEIGHT / 2 + 0.12) * h, 0, o.width - 0.2, (HEIGHT - 0.1) * h));
    this.size.setXY(this.sheets, o.width, HEIGHT);
    const [light, deep] = TONES[o.tone];
    const aim = o.aim ?? 0, lit = Math.max(0, aim), dim = 1 + Math.min(0, aim) * 0.5;
    for (const [into, hex] of [[this.light, light], [this.deep, deep]] as const) {
      tint.set(hex).multiplyScalar((1 + lit * 0.5) * dim);
      into.setXYZ(this.sheets, tint.r, tint.g, tint.b);
    }
    this.sheets++;
    this.count[o.tone]++;
    const picture = typeof o.label !== 'string', scale = Math.min(1.12, o.width / 2.8) * (picture ? 1.65 : 1) * (1 + aim * (aim > 0 ? 0.2 : 0.12));
    const at = this.set(o, 0, (HEIGHT / 2 + 0.14) * h, 0.18, scale, scale * h);
    if (typeof o.label === 'string') { this.numbers.put(o.label, TONES[o.tone][2], at, dim); return; }
    const l = this.labels.get(o.label.key) ?? this.paint(o.label);
    if (l.count < LABELS) l.setMatrixAt(l.count++, at);
  }
  /** Paints a picture before its gate is seen. True if it was not there yet. */
  ready(picture: Picture): boolean {
    if (this.labels.has(picture.key)) return false;
    this.paint(picture);
    return true;
  }
  private paint({ key, paint }: Picture): Label {
    const map = paint(), l = this.label(map);
    this.upload(map);
    this.labels.set(key, l);
    return l;
  }
  commit(): void {
    this.frames.commit();
    this.sheet.count = this.sheets;
    this.sheet.visible = this.sheets > 0;
    for (const a of [this.sheet.instanceMatrix, this.size, this.light, this.deep]) a.needsUpdate = true;
    this.numbers.commit();
    for (const l of this.labels.values()) { l.visible = l.count > 0; if (l.count) l.instanceMatrix.needsUpdate = true; }
  }
  /** Nothing standing. The pictures stay: the next level has much the same ones. */
  clear(): void { this.begin(); this.commit(); }
}
