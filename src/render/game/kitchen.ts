/** La Cocina below the channel: a checked tablecloth with giant crockery and fruit standing on it. */
import { BufferGeometry, Color, Group, Mesh, MeshStandardMaterial, PlaneGeometry, ShaderMaterial } from 'three';
import type { Forge } from '../forge';
import type { KitchenKind } from '../kitchenDecor';
import { flare, Herd } from '../materials';
import { KITCHEN } from '../stage';

const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** Standing things, and how big each is drawn. */
const BIG: readonly (readonly [KitchenKind, number, number])[] = [
  ['plates', 0x2fa8a0, 1.15], ['cup', 0xe8523f, 1.1], ['lemon', 0xffffff, 1.2], ['plates', 0xe8523f, 0.95],
  ['pot', 0xd97a3c, 1.1], ['ladle', 0xd5dde6, 0.9], ['cup', 0x3f7fd0, 0.95], ['scourer', 0xffffff, 1],
];
const SMALL: readonly (readonly [KitchenKind, number, number])[] = [['slice', 0xffffff, 0.8], ['cube', 0xffffff, 1], ['lemon', 0xffffff, 0.55]];
const STEP = 7, CRUMB = 5.5;
/** How far ahead of the flock the table ends and the wall stands. */
const FAR = 72;

/** Gingham painted in world space, so the cloth can follow the camera and still stand still. */
function cloth(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.92, envMapIntensity: 0.5 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = (modelMatrix * vec4(transformed, 1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vCloth;
      float stripe(float v){ float f = fract(v), aa = fwidth(v) * 1.2; return smoothstep(.5 - aa, .5 + aa, f) * (1. - smoothstep(1. - aa, 1., f)); }`)
      .replace('#include <color_fragment>', `
        float check = (stripe(vCloth.x / 7.) + stripe(vCloth.y / 7.)) * .5;
        // Linear colours: cream linen and terracotta thread.
        diffuseColor.rgb = mix(vec3(.66, .43, .24), vec3(.30, .045, .025), check);
        float weave = sin(vCloth.x * 9.) * sin(vCloth.y * 9.);
        diffuseColor.rgb *= 1. + weave * .05 * (1. - min(1., fwidth(vCloth.x) * 4.));`);
    flare(s, true);
  };
  m.customProgramCacheKey = () => 'cloth';
  return m;
}

/**
 * The far side of a kitchen for a giant: soft tiles and a tall window with the sun going down, all
 * half lost in the haze. It is painted behind everything else, so the channel runs on in front of it.
 */
function wall(haze: number): Mesh {
  const m = new ShaderMaterial({
    uniforms: { uHaze: { value: new Color(haze) }, uTile: { value: new Color(0xf6d7ae) }, uGrout: { value: new Color(0xb9704a) }, uHigh: { value: new Color(0xc4603f) }, uLow: { value: new Color(0xffd27a) }, uFrame: { value: new Color(0xfff1dc) }, uSun: { value: new Color(0xfffbe0) } },
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uHaze, uTile, uGrout, uHigh, uLow, uFrame, uSun; varying vec2 p;
      float box(vec2 q, vec2 half_){ vec2 d = abs(q) - half_; return max(d.x, d.y); }
      void main(){
        vec2 cell = p / 4.5; cell.x += step(1., mod(cell.y, 2.)) * .5;
        vec2 g = abs(fract(cell) - .5); float grout = smoothstep(.44, .49, max(g.x, g.y));
        vec3 c = mix(uTile, uGrout, grout * .7);
        // Two panes each way, low enough for the sun to show over the table's edge.
        vec2 q = p - vec2(17., 9.);
        float outer = box(q, vec2(15., 11.)), glass = box(vec2(abs(q.x) - 6.6, abs(q.y) - 4.9), vec2(5.9, 4.4));
        vec3 sky = mix(uLow, uHigh, smoothstep(-2., 17., p.y));
        float d = length(p - vec2(12.5, 3.));
        sky = mix(sky, uSun, smoothstep(3.6, 3.2, d));
        sky += uSun * .45 * exp(-d * .16);
        c = mix(c, uFrame, step(outer, 0.));
        c = mix(c, sky, smoothstep(.15, -.15, glass));
        float light = smoothstep(.15, -.15, glass);
        float mist = mix(.62, .26, smoothstep(0., 13., p.y)) * (1. - light * .6);
        gl_FragColor = vec4(mix(c, uHaze, mist), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(520, 110).translate(0, 55, 0), m);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

export class Kitchen {
  readonly group = new Group();
  private readonly table: Mesh;
  private readonly wall = wall(KITCHEN.fog);
  /** The wall at our back, for when the camera turns round to watch the arrival. */
  private readonly behind = wall(KITCHEN.fog).rotateY(Math.PI);
  private readonly big: Herd[];
  private readonly small: Herd[];

  constructor(rubber: MeshStandardMaterial, forge: Forge) {
    const later = ([kind, color]: readonly [KitchenKind, number, number], capacity: number) => {
      const herd = forge.later(new Herd(new BufferGeometry(), rubber, capacity, false), ['kitchen', kind, color]);
      herd.culled = true;
      return herd;
    };
    this.table = new Mesh(new PlaneGeometry(520, FAR * 2).rotateX(-Math.PI / 2), cloth());
    this.table.receiveShadow = true;
    this.big = BIG.map((b) => later(b, 8));
    this.small = SMALL.map((b) => later(b, 24));
    this.group.add(this.wall, this.behind, this.table, ...[...this.big, ...this.small].map((h) => h.mesh));
    this.group.visible = false;
  }

  /** As Scenery.update: `near` is the flock distance, nothing stands past `until`. */
  update(near: number, until: number, seaY: number, centre: (s: number) => number, arriving: boolean): void {
    if (!this.group.visible) return;
    this.table.position.set(centre(near), seaY, -near);
    this.wall.position.set(centre(near), seaY, -near - FAR);
    this.behind.position.set(centre(near), seaY, -near + FAR);
    this.behind.visible = arriving;
    for (const h of [...this.big, ...this.small]) h.begin();
    for (let k = Math.floor((near - 18) / STEP); k < (near + FAR) / STEP; k++) {
      for (const side of [-1, 1]) {
        const s = k * STEP + hash(k, side) * 3 + (side > 0 ? STEP / 2 : 0);
        if (s > until || s > near + FAR - 5) continue;
        // Cycled, not drawn by lot: two of a kind side by side look like a mistake.
        const type = (((k * 3 + (side > 0 ? 4 : 0)) % BIG.length) + BIG.length) % BIG.length;
        const size = BIG[type]![2] * (0.85 + hash(side, k) * 0.3);
        const x = centre(s) + side * (10.5 + hash(k + 9, side) * 4.5);
        this.big[type]!.put(x, seaY, -s, (hash(k, side + 5) - 0.5) * 1.4 + (side > 0 ? 0 : Math.PI), 0, 0, size);
      }
    }
    for (let k = Math.floor((near - 14) / CRUMB); k < (near + FAR) / CRUMB; k++) {
      for (const side of [-1, 1]) {
        const s = k * CRUMB + hash(k + 2, side) * 3;
        if (s > until || s > near + FAR - 2) continue;
        const type = Math.floor(hash(side + 3, k) * SMALL.length);
        const x = centre(s) + side * (7 + hash(k, side + 11) * 20);
        this.small[type]!.put(x, seaY + 0.05, -s, hash(k, 13) * 6, 0, 0, SMALL[type]![2]);
      }
    }
    for (const h of [...this.big, ...this.small]) { h.commit(); h.mesh.visible = h.mesh.count > 0 && !!h.mesh.geometry.getAttribute('position'); }
  }
}
