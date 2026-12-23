/** Shows one screen at a time and remembers how to leave it. */
import { h } from '../dom';
import { home, who } from './home';
import type { Ctx, ResultData, ScreenName, View } from './kit';
import { map } from './map';
import { prep } from './prep';
import { records } from './records';
import { pause, result } from './result';
import { about, settings } from './settings';
import { wardrobe } from './wardrobe';

export type { AppActions, ResultData, ScreenName } from './kit';

export class Screens {
  readonly root = h('div', { class: 'screens' });
  private current: { name: ScreenName; arg: number; view: View } | null = null;
  private outcome?: ResultData;
  /** Set when a newer version of the game is waiting to be applied. */
  set update(apply: () => void) { this.ctx.update = apply; }
  private readonly ctx: Ctx;

  constructor(ctx: Omit<Ctx, 'go' | 'refresh'>) {
    this.ctx = { ...ctx, go: (name, arg) => this.show(name, arg), refresh: () => this.refresh() };
  }

  get name(): ScreenName | null { return this.current?.name ?? null; }

  show(name: ScreenName, arg = 0): void {
    this.hide();
    this.mount(name, arg);
    // Something always holds the focus, so Enter and the gamepad work from the first press.
    this.root.querySelector<HTMLElement>('[data-main]')?.focus({ preventScroll: true });
    if (!this.root.contains(document.activeElement)) this.root.querySelector<HTMLElement>('button:not([disabled])')?.focus({ preventScroll: true });
  }

  result(data: ResultData): void {
    this.outcome = data;
    this.show('result');
  }

  hide(): void {
    this.current?.view.dispose?.();
    this.current = null;
    this.root.replaceChildren();
  }

  /** Redraw in place after a change, keeping the focus and the scroll where they were. */
  refresh(): void {
    if (!this.current) return;
    const { name, arg } = this.current;
    const key = (document.activeElement as HTMLElement | null)?.dataset.key;
    const scrolled = [...this.root.querySelectorAll('.scroll')].map((el) => el.scrollTop);
    // The preview stays up: redrawing is not leaving.
    this.root.replaceChildren();
    this.mount(name, arg, false);
    this.root.querySelectorAll('.scroll').forEach((el, i) => { el.scrollTop = scrolled[i] ?? 0; });
    if (key) this.root.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }

  back(): void {
    const to = this.current?.view.back;
    if (typeof to === 'function') to();
    else if (to) this.show(to);
  }

  private mount(name: ScreenName, arg: number, animate = true): void {
    const c = this.ctx;
    const view = name === 'result' ? result(c, this.outcome!) : name === 'prep' ? prep(c, arg)
      : { who, home, map, wardrobe, records, settings, about, pause }[name](c);
    this.current = { name, arg, view };
    this.root.append(h('div', { class: `screen ${view.cls}${animate ? '' : ' still'}` }, h('div', { class: 'panel' }, ...view.nodes)));
  }
}
