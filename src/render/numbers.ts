/**
 * The numbers on the gates. Every digit is painted once and a number is put together out of them, so one
 * that changes as fast as it is shot at costs nothing: painting it anew each time took half a frame.
 */
import {
  CanvasTexture, Color, InstancedBufferAttribute, InstancedMesh, LinearFilter, Matrix4, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three';

export const FONT = '"Lilita One", system-ui, sans-serif';
const GLYPHS = '+−×÷0123456789';
/** Height of the letters in the picture, room round each for its outline, and the height of a row. */
const SIZE = 104, PAD = 16, ROW = 160;
/** How tall the letters are where they stand, and how wide a number may get before it shrinks. */
const TALL = 1.04, WIDEST = 2.236;
/** Glyphs drawn at once: an outline and a filling each. */
const ROOM = 256;

/** Where a glyph is in the picture, from 0 to 1, and its width there without the padding, in letter heights. */
interface Glyph { u: number; w: number; wide: number }
interface Line { glyphs: { glyph: Glyph; x: number }[]; scale: number }
interface Written { line: Line; ink: Color; at: Matrix4; shade: number }

const WHITE = new Color(1, 1, 1);

export class Numbers {
  readonly mesh: InstancedMesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly cell = new InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly glyphs = new Map<string, Glyph>();
  private readonly lines = new Map<string, Line>();
  private readonly pen: CanvasRenderingContext2D;
  private readonly written: Written[] = [];
  private n = 0;
  private readonly matrix = new Matrix4();
  private readonly inks = new Map<string, Color>();
  private readonly shaded = new Color();

  constructor() {
    const canvas = document.createElement('canvas'), g = (this.pen = canvas.getContext('2d')!);
    g.font = `${SIZE}px ${FONT}`;
    const wide = [...GLYPHS].map((c) => g.measureText(c).width);
    canvas.width = Math.ceil(wide.reduce((a, b) => a + b + PAD * 2, 0));
    canvas.height = ROW * 2;
    // Changing its size forgets the rest.
    Object.assign(g, { font: `${SIZE}px ${FONT}`, textBaseline: 'middle', lineJoin: 'round', lineWidth: SIZE * 0.2, strokeStyle: '#fff', fillStyle: '#fff' });
    let x = 0;
    [...GLYPHS].forEach((c, i) => {
      const w = wide[i]!;
      for (const drop of [SIZE * 0.05, 0]) g.strokeText(c, x + PAD, ROW / 2 + drop);
      g.fillText(c, x + PAD, ROW * 1.5);
      this.glyphs.set(c, { u: x / canvas.width, w: (w + PAD * 2) / canvas.width, wide: w / SIZE });
      x += w + PAD * 2;
    });
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.minFilter = LinearFilter;
    map.generateMipmaps = false;
    const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
    material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aCell;')
        .replace('#include <uv_vertex>', 'vMapUv = aCell.xy + uv * aCell.zw;');
      // Only its shape is taken from the picture: the edges of white on nothing are grey.
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= texture2D(map, vMapUv).a;');
    };
    material.customProgramCacheKey = () => 'numbers';
    const plane = new PlaneGeometry(1, 1);
    plane.setAttribute('aCell', this.cell);
    this.mesh = new InstancedMesh(plane, material, ROOM);
    // From the start: the first colour would have the shader built again.
    this.mesh.setColorAt(0, WHITE);
    this.mesh.count = 0;
    this.mesh.renderOrder = 3;
    this.mesh.frustumCulled = false;
  }

  begin(): void { this.written.length = 0; }

  /** `at` is where the middle of it goes; `shade` darkens it. */
  put(text: string, ink: string, at: Matrix4, shade = 1): void {
    let color = this.inks.get(ink);
    if (!color) this.inks.set(ink, (color = new Color(ink)));
    this.written.push({ line: this.lay(text), ink: color, at: at.clone(), shade });
  }

  commit(): void {
    this.n = 0;
    // The far ones first, or they would show through the near.
    this.written.sort((a, b) => a.at.elements[14]! - b.at.elements[14]!);
    for (const { line, ink, at, shade } of this.written) {
      if (this.n + line.glyphs.length * 2 > ROOM) break;
      // All the outlines under all the fillings: letters stand closer than their outlines are wide.
      for (const filling of [0, 1]) for (const { glyph, x } of line.glyphs) this.stamp(at, line.scale, glyph, x, filling, this.shaded.copy(filling ? WHITE : ink).multiplyScalar(shade));
    }
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = this.cell.needsUpdate = true;
  }

  private stamp(at: Matrix4, scale: number, glyph: Glyph, x: number, filling: number, ink: Color): void {
    const k = TALL * scale, m = this.matrix.copy(at), e = m.elements;
    const w = (glyph.wide + (PAD * 2) / SIZE) * k, h = (ROW / SIZE) * k, dx = x * k, dy = -0.039;
    for (let i = 0; i < 3; i++) {
      e[12 + i]! += e[i]! * dx + e[4 + i]! * dy;
      e[i]! *= w;
      e[4 + i]! *= h;
    }
    this.mesh.setMatrixAt(this.n, m);
    this.mesh.setColorAt(this.n, ink);
    // The picture is upside down for the GPU: outlines, the upper row, are the upper half.
    this.cell.setXYZW(this.n++, glyph.u, filling ? 0 : 0.5, glyph.w, 0.5);
  }

  /** Where each glyph of a text goes, from the middle of it, kerning included. */
  private lay(text: string): Line {
    const known = this.lines.get(text);
    if (known) return known;
    const upTo = (n: number) => this.pen.measureText(text.slice(0, n)).width / SIZE, total = upTo(text.length);
    const glyphs = [...text].map((c, i) => {
      const glyph = this.glyphs.get(c)!;
      return { glyph, x: upTo(i + 1) - glyph.wide / 2 - total / 2 };
    });
    const line = { glyphs, scale: Math.min(1, WIDEST / (total * TALL)) };
    this.lines.set(text, line);
    return line;
  }
}
