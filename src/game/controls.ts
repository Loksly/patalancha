/** Touch, mouse, keyboard and gamepad, boiled down to the sim input. Dragging is relative and 1:1 with the channel. */
import { lateralLimit, type Formation, type Game, type Input } from '../sim';

export class Controls {
  private target = 0;
  private formation: Formation | -1 = -1;
  private avalanche = false;
  private pointer: number | null = null;
  private lastX = 0;
  private readonly keys = new Set<string>();
  private readonly padPrev: boolean[] = [];
  /** World units per CSS pixel at the depth of the flock. */
  unitsPerPixel = 0.02;
  enabled = false;
  onPause = (): void => {};
  onAny = (): void => {};

  constructor(surface: HTMLElement) {
    surface.addEventListener('pointerdown', (e) => {
      this.onAny();
      if (this.pointer !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
      this.pointer = e.pointerId;
      this.lastX = e.clientX;
      surface.setPointerCapture(e.pointerId);
    });
    surface.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointer) return;
      if (this.enabled) this.target += (e.clientX - this.lastX) * this.unitsPerPixel;
      this.lastX = e.clientX;
    });
    const up = (e: PointerEvent) => { if (e.pointerId === this.pointer) this.pointer = null; };
    surface.addEventListener('pointerup', up);
    surface.addEventListener('pointercancel', up);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) this.onPause(); return; }
      if (!this.enabled) return;
      this.onAny();
      // Space on a focused HUD button would press it as well.
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'Space') this.avalanche = true;
      else if (e.code === 'Digit1' || e.code === 'Numpad1') this.formation = 0;
      else if (e.code === 'Digit2' || e.code === 'Numpad2') this.formation = 1;
      else if (e.code === 'Digit3' || e.code === 'Numpad3') this.formation = 2;
      else if (e.code === 'KeyQ') this.cycle = -1;
      else if (e.code === 'KeyE') this.cycle = 1;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.pointer = null; });
  }

  private cycle = 0;

  choose(f: Formation): void { this.formation = f; }
  fire(): void { this.avalanche = true; }

  reset(): void {
    this.target = 0;
    this.formation = -1;
    this.avalanche = false;
    this.cycle = 0;
    this.keys.clear();
    this.pointer = null;
  }

  /** Called once per frame: gamepads have no events, and held keys move at a steady speed. */
  poll(game: Game | null, dt: number): void {
    let axis = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) axis--;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) axis++;
    const pad = navigator.getGamepads?.().find((p) => p);
    if (pad) {
      const stick = pad.axes[0] ?? 0;
      if (Math.abs(stick) > 0.18) axis += stick;
      if (pad.buttons[14]?.pressed) axis--;
      if (pad.buttons[15]?.pressed) axis++;
      const pressed = (i: number) => {
        const now = !!pad.buttons[i]?.pressed, edge = now && !this.padPrev[i];
        this.padPrev[i] = now;
        return edge;
      };
      if (pressed(9)) this.onPause();
      const a = pressed(0), prev = pressed(14) || pressed(12), next = pressed(15) || pressed(13);
      if (a) { this.onAny(); if (this.enabled) this.avalanche = true; }
      // In menus the pad walks the buttons and presses the focused one.
      if (!this.enabled) {
        const buttons = [...document.querySelectorAll<HTMLButtonElement>('.screen button')];
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if ((prev || next) && buttons.length) buttons[(at + (next ? 1 : buttons.length - 1)) % buttons.length]!.focus();
        else if (a && at >= 0) buttons[at]!.click();
      }
      if (pressed(4)) this.cycle = -1;
      if (pressed(5)) this.cycle = 1;
    }
    if (!game || !this.enabled) return;
    this.target += Math.max(-1, Math.min(1, axis)) * 9 * dt;
    // Never let the target run away past the wall, or coming back would feel stuck.
    const limit = lateralLimit(game);
    this.target = Math.max(-limit, Math.min(limit, this.target));
    if (this.cycle) {
      this.formation = (((game.flock.formation + this.cycle + 3) % 3) as Formation);
      this.cycle = 0;
    }
  }

  /** The input for the next sim step; one-shot requests are consumed. */
  read(): Input {
    const input: Input = { x: this.target, formation: this.formation, avalanche: this.avalanche };
    this.formation = -1;
    this.avalanche = false;
    return input;
  }
}
