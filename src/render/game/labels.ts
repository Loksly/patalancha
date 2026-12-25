/** Crisp text over the 3D scene: life totals that follow things, and numbers that jump and fade. */
import { Vector3, type PerspectiveCamera } from 'three';
import { BOARD } from './forks';
import { drawWeaponIcon } from '../weapon-icons';
import { WEAPON_SECONDS, type Arm } from '../../sim/weapons/state';

interface Tag { el: HTMLDivElement; text: string; cls: string; seen: number }
interface Floater { el: HTMLDivElement; x: number; y: number; z: number; age: number; life: number; big?: string }

const DUCK_ICON = '<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="30" cy="44" rx="25" ry="15" fill="#ffd60a"/><circle cx="38" cy="23" r="16" fill="#ffd60a"/><circle cx="43" cy="19" r="3.5" fill="#15131f"/><path d="M50 25h13l-4 8h-10z" fill="#ff6a13"/></svg>';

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

  /** A cry that belongs to the whole screen: big, in the middle, and never two of the same at once. */
  cry(text: string, life: number): void {
    this.floaters = this.floaters.filter((f) => { if (f.big === text) f.el.remove(); return f.big !== text; });
    this.floaters.push({ el: this.make('float cry', text), x: 0, y: 0, z: 0, age: 0, life, big: text });
  }

  private counter?: { el: HTMLDivElement; value: HTMLElement; text: string; x: number; y: number; on: boolean };
  private badge?: { el: HTMLSpanElement; icon: HTMLCanvasElement; shown: string };
  private rising: { el: HTMLDivElement; age: number; side: number }[] = [];

  /** The flock count: a solid pill with a duck on it, so it can never be read as a gate. */
  count(n: number, hurt: boolean, pulse: number, x: number, y: number, z: number, camera: PerspectiveCamera, signs: readonly Vector3[] = []): void {
    if (!this.counter) {
      const el = this.make('pill', ''), value = document.createElement('b');
      el.innerHTML = DUCK_ICON;
      el.append(value);
      this.counter = { el, value, text: '', x: 0, y: 0, on: false };
    }
    const c = this.counter, text = String(n);
    if (c.text !== text) c.value.textContent = c.text = text;
    c.el.classList.toggle('hurt', hurt);
    this.v.set(x, y, z).project(camera);
    // Kept on screen whatever the camera does.
    c.x = Math.max(56, Math.min(this.w - 56, ((this.v.x + 1) / 2) * this.w));
    c.y = Math.max(110, Math.min(this.h - 60, ((1 - this.v.y) / 2) * this.h));
    c.on = true;
    // Never in front of a picture board: it steps back while it passes one.
    c.el.classList.toggle('aside', this.over(c.x, c.y, signs, camera));
    c.el.style.display = '';
    c.el.style.transform = `translate3d(${c.x}px, ${c.y}px, 0) translate(-50%, -50%) scale(${1 + pulse * 0.3})`;
  }

  /** The ghost's number: small and white, and it gives way to the player's own. Call after `count`. */
  ghost(n: number, at: Vector3, camera: PerspectiveCamera): void {
    const c = this.counter;
    let lift = 0;
    // Never over the player's own number: it goes up until it clears it.
    for (; c?.on && lift < 12; lift += 0.6) {
      this.v.set(at.x, at.y + lift, at.z).project(camera);
      const x = ((this.v.x + 1) / 2) * this.w, y = ((1 - this.v.y) / 2) * this.h;
      if (Math.abs(x - c.x) >= 76 || c.y - y >= 36) break;
    }
    this.tag('ghost', String(n), 'ghost-count', at.x, at.y + lift, at.z, camera);
  }

  /** The toy carried, beside the count: a ring that empties and blinks at the end. Call after `count`. */
  weapon(arm: Arm): void {
    if (!this.counter) return;
    if (!arm.id) { this.badge?.el.remove(); this.badge = undefined; return; }
    if (!this.badge) {
      const el = document.createElement('span'), icon = document.createElement('canvas');
      el.className = 'arm';
      icon.width = 200; icon.height = 160;
      el.append(icon);
      this.counter.el.append(el);
      this.badge = { el, icon, shown: '' };
    }
    const b = this.badge, key = `${arm.id}${arm.level}`;
    if (b.shown !== key) {
      b.shown = key;
      const g = b.icon.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, 100, 80);
      g.clearRect(-100, -80, 200, 160);
      drawWeaponIcon(g, arm.id, '#2a0764');
      b.el.dataset.level = String(arm.level);
    }
    b.el.style.setProperty('--left', `${(arm.time / WEAPON_SECONDS) * 360}deg`);
    b.el.classList.toggle('ending', arm.time < 2);
  }

  private over(x: number, y: number, signs: readonly Vector3[], camera: PerspectiveCamera): boolean {
    for (const sign of signs) {
      this.v.set(sign.x + BOARD / 2, sign.y, sign.z).project(camera);
      const edge = ((this.v.x + 1) / 2) * this.w;
      this.v.copy(sign).project(camera);
      if (this.v.z > 1) continue;
      const cx = ((this.v.x + 1) / 2) * this.w, cy = ((1 - this.v.y) / 2) * this.h, r = Math.abs(edge - cx);
      if (Math.abs(x - cx) < r + 56 && Math.abs(y - cy) < r + 22) return true;
    }
    return false;
  }

  /** "+12", "−3" or the name of a new toy, rising out of the counter and never over it. */
  change(text: string, cls: 'gain' | 'loss' | 'toy'): void {
    if (this.rising.length > 5) this.rising.shift()!.el.remove();
    // A newer number of the same kind takes the place of the older one.
    this.rising = this.rising.filter((r) => { const same = r.el.classList.contains(cls) && (r.age < 0.25 || cls === 'toy'); if (same) r.el.remove(); return !same; });
    this.rising.push({ el: this.make(`delta ${cls}`, text), age: 0, side: cls === 'gain' ? 0.6 : cls === 'loss' ? -0.6 : 0 });
  }

  end(dt: number, camera: PerspectiveCamera): void {
    const c = this.counter;
    if (c && !c.on) c.el.style.display = 'none';
    this.rising = this.rising.filter((r) => {
      r.age += dt;
      if (r.age > 0.8 || !c?.on) { r.el.remove(); return false; }
      const lift = c.el.offsetHeight * 0.55 + r.el.offsetHeight * 0.5 + 4 + r.age * 55;
      r.el.style.transform = `translate3d(${c.x + r.side * c.el.offsetWidth * 0.6}px, ${c.y - lift}px, 0) translate(-50%, -50%) scale(${1 + Math.max(0, 0.15 - r.age) * 3})`;
      r.el.style.opacity = String(Math.min(1, (0.8 - r.age) * 4));
      return true;
    });
    if (c) c.on = false;
    for (const [key, tag] of this.tags) if (tag.seen !== this.frame) { tag.el.remove(); this.tags.delete(key); }
    this.floaters = this.floaters.filter((f) => {
      f.age += dt;
      const u = f.age / f.life;
      if (u >= 1) { f.el.remove(); return false; }
      const jump = u < 0.18 ? 0.5 + (u / 0.18) * 0.9 : 1.4 - Math.min(0.4, (u - 0.18) * 2.4);
      if (f.big) f.el.style.transform = `translate3d(${this.w / 2}px, ${this.h * 0.32}px, 0) translate(-50%, -50%) scale(${jump})`;
      else this.place(f.el, f.x, f.y + u * 2.2, f.z, camera, jump);
      f.el.style.opacity = String(Math.min(1, (1 - u) * 3));
      return true;
    });
  }

  clear(): void {
    for (const tag of this.tags.values()) tag.el.remove();
    for (const f of this.floaters) f.el.remove();
    for (const r of this.rising) r.el.remove();
    this.counter?.el.remove();
    this.counter = this.badge = undefined;
    this.rising = [];
    this.tags.clear();
    this.floaters = [];
  }
}
