/**
 * Still pictures of the game's own models for the journey and the list of levels. Each is drawn once, with
 * the game's renderer (a phone has no room for a second WebGL context), and kept as a small 2D canvas.
 */
import {
  Box3, Color, DirectionalLight, DoubleSide, Group, HalfFloatType, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Sphere,
  Vector3, WebGLRenderTarget, type BufferGeometry, type Material, type Texture, type WebGLRenderer,
} from 'three';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RANKS, type RankId } from '../progress/ranks';
import type { SkinId } from '../store/catalog';
import { Forge } from './forge';
import { toyMaterial } from './materials';
import { place } from './models';
import type { Recipe } from './recipes';
import { BATHROOM, studio } from './stage';

/** What the statues of each rank are made of. `natural` keeps the model's own colours. */
export type Finish = 'natural' | 'ivory' | 'bronze' | 'silver' | 'gold' | 'crystal' | 'champion' | 'legend';
export const RANK_FINISH: Record<RankId, Finish> = {
  egg: 'ivory', duckling: 'natural', bronze: 'bronze', silver: 'silver', gold: 'gold', crystal: 'crystal', champion: 'champion', legend: 'legend',
};

interface Part { recipe: Recipe; finish: Finish; at?: [number, number, number]; scale?: number }
interface Shot {
  parts: Part[];
  /** Where the camera stands: turned from dead ahead of a model that looks towards +Z, and how high. */
  yaw: number; pitch: number; size: number;
  /** Below 1 comes closer than the sphere around everything, which is generous for most shapes. */
  tight?: number;
}

/** Ducks look towards -Z, everything else towards +Z. */
const duckShot = (yaw: number) => Math.PI + yaw;

export type DuckPortrait = `duck:${RankId}:${SkinId}`;
export type StatuePortrait = `statue:${RankId}:${string}`;
export type ThingPortrait = `thing:${string}`;
export type PortraitKey = DuckPortrait | StatuePortrait | ThingPortrait;

/** The player's duck as each rank makes it: out of its shell, rubber, metal, glass, crowned. */
function duck(rank: RankId, skin: SkinId): Shot {
  const finish = rank === 'egg' || rank === 'duckling' ? 'natural' : RANK_FINISH[rank];
  const parts: Part[] = [{ recipe: ['duck', skin, 'hero'], finish, ...(rank === 'egg' ? { at: [0, 0.14, 0] as [number, number, number] } : {}) }];
  if (rank === 'egg') parts.push({ recipe: ['shell'], finish: 'natural' });
  if (rank === 'legend') parts.push({ recipe: ['crown'], finish: 'natural', at: [0, 0.03, 0] });
  return { parts, yaw: duckShot(0.55), pitch: 0.24, size: 320, tight: 0.86 };
}

function statue(rank: RankId, model: string): Shot {
  const finish = RANK_FINISH[rank];
  const boss = model.startsWith('boss-') ? (model.slice(5) as 'plug' | 'grease' | 'hairkraken' | 'clog') : null;
  // The plinth is 2.2 across and its top is at 0.16; a boss is about six across.
  const figure: Part = model === 'patosaurio'
    ? { recipe: ['patosaurio', 'classic'], finish, at: [0, 0.14, 0], scale: 1.15 }
    : boss
    ? { recipe: ['boss', boss], finish, at: [0, 0.16, 0], scale: 0.34 }
    : { recipe: ['duck', model.slice(5) as SkinId, 'hero'], finish, at: [0, 0.14, 0], scale: 1.45 };
  return {
    parts: [figure, { recipe: ['journey', 'plinth'], finish }],
    yaw: boss ? 0.35 : duckShot(model === 'duck-pirate' || model === 'duck-viking' ? 0.6 : -0.6), pitch: 0.2, size: 360, tight: 0.84,
  };
}

const THINGS: Record<string, { recipe: Recipe; yaw?: number; pitch?: number; tight?: number }> = {
  soap: { recipe: ['decor', 'soap', 0xff9ccf], pitch: 0.55, tight: 0.8 },
  bluesoap: { recipe: ['decor', 'soap', 0x8fc7ff], pitch: 0.55, tight: 0.8 },
  sponge: { recipe: ['decor', 'sponge', 0xffd23c], pitch: 0.5, tight: 0.8 },
  bottle: { recipe: ['decor', 'bottle', 0xff7a3d], tight: 0.9 },
  shampoo: { recipe: ['decor', 'bottle', 0x7b6cff], tight: 0.9 },
  ring: { recipe: ['decor', 'ring', 0xff4f6e], pitch: 0.75, tight: 0.78 },
  magenta: { recipe: ['decor', 'ring', 0xff2fc4], pitch: 0.75, tight: 0.78 },
  foam: { recipe: ['decor', 'foam', 0xffffff], pitch: 0.55, tight: 0.72 },
  bomb: { recipe: ['bathbomb', 0x12c8ff, 0xffffff], tight: 0.82 },
  duckling: { recipe: ['duck', 'classic', 'hero'], yaw: duckShot(0.7), tight: 0.82 },
  toybox: { recipe: ['toybox'], pitch: 0.4, tight: 0.85 },
  lemon: { recipe: ['journey', 'lemon'], tight: 0.85 }, mug: { recipe: ['journey', 'mug'], yaw: -0.3 }, pot: { recipe: ['journey', 'pot'], pitch: 0.45, tight: 0.85 },
  plates: { recipe: ['journey', 'plates'], pitch: 0.4, tight: 0.85 }, candle: { recipe: ['journey', 'candle'] }, flamingo: { recipe: ['journey', 'flamingo'], yaw: 0.9, pitch: 0.4, tight: 0.85 },
  palm: { recipe: ['journey', 'palm'], tight: 0.88 }, pipe: { recipe: ['journey', 'pipe'] }, mushroom: { recipe: ['journey', 'mushroom'], pitch: 0.35, tight: 0.85 },
  cloud: { recipe: ['journey', 'cloud'], yaw: 0.1, tight: 0.75 },
  gunk: { recipe: ['grime', 'gunk', 'hero'] }, mold: { recipe: ['grime', 'mold', 'hero'] }, fluff: { recipe: ['grime', 'fluff', 'hero'] },
  crust: { recipe: ['grime', 'crust', 'hero'] },
};

function shot(key: PortraitKey): Shot {
  const [kind, a, b] = key.split(':') as [string, string, string | undefined];
  if (kind === 'duck') return duck(a as RankId, b as SkinId);
  if (kind === 'statue') return statue(a as RankId, b!);
  const thing = THINGS[a] ?? THINGS.soap!;
  return { parts: [{ recipe: thing.recipe, finish: 'natural' }], yaw: thing.yaw ?? 0.45, pitch: thing.pitch ?? 0.28, size: 260, tight: thing.tight ?? 0.92 };
}

/** A metal keeps the model's lights and darks, so eyes and mouths still read on it. */
function tinted(color: number, o: { roughness: number; metalness: number; glow?: number; alpha?: number; iridescent?: boolean }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: o.roughness, metalness: o.metalness, envMapIntensity: 1 });
  if (o.alpha !== undefined) { m.transparent = true; m.side = DoubleSide; m.depthWrite = false; }
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = { value: new Color(color) };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTint;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        diffuseColor.rgb = uTint * mix(0.05, 1.0, smoothstep(0.0, 0.14, lum)) * (0.62 + 0.6 * sqrt(lum));
        ${o.iridescent ? 'diffuseColor.rgb *= 0.72 + 0.34 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + vNormal.x * 0.55 + vNormal.y * 0.4));' : ''}`)
      .replace('#include <opaque_fragment>', `
        float edge = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.0);
        outgoingLight += uTint * edge * ${(o.glow ?? 0.25).toFixed(2)} + diffuseColor.rgb * 0.08;
        ${o.alpha !== undefined ? `diffuseColor.a = clamp(${o.alpha.toFixed(2)} + edge * 0.8 + (1.0 - smoothstep(0.0, 0.14, lum)) * 0.6 + smoothstep(1.2, 3.0, dot(outgoingLight, vec3(0.333))), 0.0, 1.0);` : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `portrait-${color}-${o.glow}-${o.alpha}-${o.iridescent}`;
  return m;
}

const MATERIALS: Record<Finish, () => Material> = {
  natural: () => toyMaterial(),
  ivory: () => tinted(0xfff4dd, { roughness: 0.3, metalness: 0 }),
  bronze: () => tinted(0xd9844a, { roughness: 0.3, metalness: 0.85, glow: 0.3 }),
  silver: () => tinted(0xdfe9f7, { roughness: 0.22, metalness: 0.9, glow: 0.25 }),
  gold: () => tinted(0xffc229, { roughness: 0.22, metalness: 0.88, glow: 0.35 }),
  crystal: () => tinted(0x9fe8ff, { roughness: 0.06, metalness: 0.2, glow: 0.9, alpha: 0.42 }),
  champion: () => tinted(0xd0306e, { roughness: 0.18, metalness: 0.8, glow: 0.6 }),
  legend: () => tinted(0xffffff, { roughness: 0.16, metalness: 0.75, glow: 0.4, iridescent: true }),
};

type Idle = (run: () => void) => void;
const idle: Idle = (run) => ('requestIdleCallback' in window ? requestIdleCallback(() => run(), { timeout: 120 }) : setTimeout(run, 30));

export class Portraits {
  private readonly cache = new Map<PortraitKey, HTMLCanvasElement>();
  private readonly waiting = new Map<PortraitKey, Set<HTMLCanvasElement>>();
  private readonly geometry = new Map<string, Promise<BufferGeometry>>();
  private readonly materials = new Map<Finish, Material>();
  private readonly ready: PortraitKey[] = [];
  private readonly ordered = new Set<PortraitKey>();
  private forge?: Forge;
  private env?: Texture;
  private output?: OutputPass;
  private open = false;
  private busy = false;
  /** For the tests of this screen: how many have been drawn. */
  drawn = 0;

  /** `renderer` is nothing until the 3D view exists. */
  constructor(private readonly renderer: () => WebGLRenderer | undefined) {}

  /** A canvas that shows `key` now if it has been drawn, and as soon as it is otherwise. */
  make(key: PortraitKey, cls = ''): HTMLCanvasElement {
    const el = document.createElement('canvas');
    el.className = `portrait wait ${cls}`;
    el.setAttribute('aria-hidden', 'true');
    el.width = el.height = 1;
    const done = this.cache.get(key);
    if (done) { paint(el, done); return el; }
    let set = this.waiting.get(key);
    if (!set) this.waiting.set(key, set = new Set());
    set.add(el);
    this.order(key);
    return el;
  }

  has(key: PortraitKey): boolean { return this.cache.has(key); }

  /** Work only while a screen that shows portraits is open. */
  start(): void {
    this.open = true;
    this.pump();
  }

  stop(): void {
    this.open = false;
    // Those canvases are gone; they will be asked for again next time.
    this.waiting.clear();
  }

  private order(key: PortraitKey): void {
    if (this.ordered.has(key)) { this.pump(); return; }
    this.ordered.add(key);
    void Promise.all(shot(key).parts.map((p) => this.sculpted(p.recipe))).then(() => { this.ready.push(key); this.pump(); });
  }

  /** Sculpting happens in a worker of its own, one recipe at most once. */
  private sculpted(recipe: Recipe): Promise<BufferGeometry> {
    const name = recipe.join(',');
    let g = this.geometry.get(name);
    if (!g) {
      const forge = (this.forge ??= new Forge());
      g = new Promise<BufferGeometry>((done) => forge.order(recipe, done));
      // Starts the queue; harmless once it is running.
      forge.work(() => {});
      this.geometry.set(name, g);
    }
    return g;
  }

  private pump(): void {
    if (!this.open || this.busy) return;
    const at = this.ready.findIndex((k) => this.waiting.has(k));
    if (at < 0) return;
    const gl = this.renderer();
    this.busy = true;
    if (!gl) { setTimeout(() => { this.busy = false; this.pump(); }, 150); return; }
    const [key] = this.ready.splice(at, 1) as [PortraitKey];
    idle(() => void this.draw(gl, key).catch((e: unknown) => console.warn('portrait', key, e)).finally(() => { this.busy = false; this.pump(); }));
  }

  private material(f: Finish): Material {
    let m = this.materials.get(f);
    if (!m) this.materials.set(f, m = MATERIALS[f]());
    return m;
  }

  private async draw(gl: WebGLRenderer, key: PortraitKey): Promise<void> {
    const s = shot(key), size = s.size;
    const scene = new Scene();
    this.env ??= studio(gl, BATHROOM);
    scene.environment = this.env;
    scene.environmentIntensity = 0.55;
    const sun = new DirectionalLight(0xfff0d2, 2.2), back = new DirectionalLight(0xbfe4ff, 1.6);
    scene.add(new HemisphereLight(0xe6f6ff, 0x5a78c0, 0.95), sun, back);
    const group = new Group();
    for (const part of s.parts) {
      const mesh = new Mesh(await this.sculpted(part.recipe), this.material(part.finish));
      const k = part.scale ?? 1, [x, y, z] = part.at ?? [0, 0, 0];
      mesh.applyMatrix4(place(x, y, z, 0, 0, 0, k));
      group.add(mesh);
    }
    scene.add(group);
    const box = new Box3().setFromObject(group), ball = box.getBoundingSphere(new Sphere()), centre = box.getCenter(new Vector3());
    const camera = new PerspectiveCamera(24, 1, 0.1, 200);
    const far = (ball.radius / Math.sin((12 * Math.PI) / 180)) * (s.tight ?? 1);
    const flat = Math.cos(s.pitch);
    camera.position.set(centre.x + Math.sin(s.yaw) * flat * far, centre.y + Math.sin(s.pitch) * far, centre.z + Math.cos(s.yaw) * flat * far);
    camera.lookAt(centre);
    // Lights keep their place beside the camera, so every picture is lit from the upper left.
    sun.position.set(-6, 9, 7).applyQuaternion(camera.quaternion).add(centre);
    back.position.set(7, 3, -8).applyQuaternion(camera.quaternion).add(centre);
    sun.target.position.copy(centre);
    back.target.position.copy(centre);
    scene.add(sun.target, back.target);
    const linear = new WebGLRenderTarget(size, size, { type: HalfFloatType, samples: 4 });
    const shown = new WebGLRenderTarget(size, size);
    this.output ??= new OutputPass();
    // The shader variant depends on what is drawn into: compile for this target, or the draw stalls on another one.
    const screen = gl.getRenderTarget();
    gl.setRenderTarget(linear);
    const compiled = gl.compileAsync(scene, camera);
    gl.setRenderTarget(screen);
    await compiled;
    const clear = gl.getClearColor(new Color()), alpha = gl.getClearAlpha(), before = gl.getRenderTarget();
    gl.setRenderTarget(linear);
    gl.setClearColor(0x000000, 0);
    gl.clear();
    gl.render(scene, camera);
    this.output.render(gl, shown, linear, 0, false);
    gl.setRenderTarget(before);
    gl.setClearColor(clear, alpha);
    const pixels = new Uint8Array(size * size * 4);
    await gl.readRenderTargetPixelsAsync(shown, 0, 0, size, size, pixels);
    linear.dispose();
    shown.dispose();

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const image = new ImageData(size, size), out = image.data;
    for (let row = 0; row < size; row++) {
      // GL reads bottom-up, and gives colour already weighed by its coverage.
      let i = (size - 1 - row) * size * 4, o = row * size * 4;
      for (let col = 0; col < size; col++, i += 4, o += 4) {
        const a = pixels[i + 3]!, k = a ? 255 / a : 0;
        out[o] = pixels[i]! * k;
        out[o + 1] = pixels[i + 1]! * k;
        out[o + 2] = pixels[i + 2]! * k;
        out[o + 3] = a;
      }
    }
    canvas.getContext('2d')!.putImageData(image, 0, 0);
    this.cache.set(key, canvas);
    this.drawn++;
    for (const el of this.waiting.get(key) ?? []) paint(el, canvas);
    this.waiting.delete(key);
  }
}

function paint(el: HTMLCanvasElement, source: HTMLCanvasElement): void {
  el.width = source.width;
  el.height = source.height;
  el.getContext('2d')!.drawImage(source, 0, 0);
  el.classList.remove('wait');
}

/** The duck of a player on a given rank. */
export const duckKey = (rank: number, skin: SkinId): DuckPortrait => `duck:${RANKS[rank]!}:${skin}`;
