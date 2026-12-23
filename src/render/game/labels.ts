/** Crisp text over the 3D scene: life totals that follow things, and numbers that jump and fade. */
import { Vector3, type PerspectiveCamera } from 'three';

interface Tag { el: HTMLDivElement; text: string; cls: string; seen: number }
interface Floater { el: HTMLDivElement; x: number; y: number; z: number; age: number; life: number }

export class Labels {
  private readonly tags = new Map<string, Tag>();
  private floaters: Floater[] = [];
  private readonly v = new Vector3();
  private frame = 0;
  private w = 1;
  private h = 1;
  constructor(private readonly root: HTMLElement) {}

  begin(w: number, h: number): void { this.frame++; this.w = w; this.h = h; }

  private place(el: HTMLElement, x: number, y: number, z: number, camera: PerspectiveCamera, scale = 1): boolean {
    this.v.set(x, y, z).project(camera);
    if (this.v.z > 1 || Math.abs(this.v.x) > 1.3 || Math.abs(this.v.y) > 1.3) { el.style.display = 'none'; return false; }
    el.style.display = '';
    el.style.transform = `translate3d(${((this.v.x + 1) / 2) * this.w}px, ${((1 - this.v.y) / 2) * this.h}px, 0) translate(-50%, -50%) scale(${scale})`;
    return true;
  }

  private make(cls: string, text: string): HTMLDivElement {
    const el = document.createElement('div');
    el.className = cls;
    el.textContent = text;
    this.root.append(el);
    return el;
  }

  /** A label kept alive for as long as it is set every frame. */
  tag(key: string, text: string, cls: string, x: number, y: number, z: number, camera: PerspectiveCamera, scale = 1): void {
    let tag = this.tags.get(key);
    if (!tag) this.tags.set(key, (tag = { el: this.make(cls, text), text, cls, seen: 0 }));
    if (tag.text !== text) tag.el.textContent = tag.text = text;
    if (tag.cls !== cls) tag.el.className = tag.cls = cls;
    tag.seen = this.frame;
    this.place(tag.el, x, y, z, camera, scale);
  }

  pop(text: string, cls: string, x: number, y: number, z: number, life = 0.9): void {
    if (this.floaters.length > 24) this.floaters.shift()!.el.remove();
    this.floaters.push({ el: this.make(`float ${cls}`, text), x, y, z, age: 0, life });
  }

  end(dt: number, camera: PerspectiveCamera): void {
    for (const [key, tag] of this.tags) if (tag.seen !== this.frame) { tag.el.remove(); this.tags.delete(key); }
    this.floaters = this.floaters.filter((f) => {
      f.age += dt;
      const u = f.age / f.life;
      if (u >= 1) { f.el.remove(); return false; }
      const jump = u < 0.18 ? 0.5 + (u / 0.18) * 0.9 : 1.4 - Math.min(0.4, (u - 0.18) * 2.4);
      this.place(f.el, f.x, f.y + u * 2.2, f.z, camera, jump);
      f.el.style.opacity = String(Math.min(1, (1 - u) * 3));
      return true;
    });
  }

  clear(): void {
    for (const tag of this.tags.values()) tag.el.remove();
    for (const f of this.floaters) f.el.remove();
    this.tags.clear();
    this.floaters = [];
  }
}
