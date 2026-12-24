/** Shows one screen at a time and remembers how to leave it. */
import { h } from '../dom';
import { challenge } from './challenge';
import { home, who } from './home';
import type { Ctx, Dare, ResultData, SlideData, ScreenName, View } from './kit';
import { journey } from './journey';
import { levels } from './levels';
import type { Level } from '../../sim/types';
import { prep } from './prep';
import { records } from './records';
import { showcase } from './showcase';
import { pause, result } from './result';
import { about, settings } from './settings';
import { drain, slideResult } from './slide';
import { wardrobe } from './wardrobe';
import { wave } from './wave';

export type { AppActions, ResultData, ScreenName } from './kit';

export class Screens {
  readonly root = h('div', { class: 'screens' });
  private current: { name: ScreenName; level?: Level; view: View } | null = null;
  /** The screen the preparation was opened from, and goes back to. */
  private from: ScreenName = 'home';
  private outcome?: ResultData;
  private dare?: Dare;
  private ridden?: SlideData;
  /** Set when a newer version of the game is waiting to be applied. */
  set update(apply: () => void) { this.ctx.update = apply; }
  private readonly ctx: Ctx;

  constructor(ctx: Omit<Ctx, 'go' | 'refresh'>) {
    this.ctx = { ...ctx, go: (name, level) => this.show(name, level), refresh: () => this.refresh() };
  }

  get name(): ScreenName | null { return this.current?.name ?? null; }

  show(name: ScreenName, level?: Level): void {
    if (name === 'prep' && this.name !== 'prep') this.from = this.name === 'journey' || this.name === 'levels' ? this.name : 'home';
    this.hide();
    this.mount(name, level);
    // Something always holds the focus, so Enter and the gamepad work from the first press.
    this.root.querySelector<HTMLElement>('[data-main]')?.focus({ preventScroll: true });
    if (!this.root.contains(document.activeElement)) this.root.querySelector<HTMLElement>('button:not([disabled])')?.focus({ preventScroll: true });
  }

  result(data: ResultData): void {
    this.outcome = data;
    this.show('result');
  }

  slideResult(data: SlideData): void {
    this.ridden = data;
    this.show('slide');
  }

  challenge(dare: Dare): void {
    this.dare = dare;
    this.show('challenge');
  }

  hide(): void {
    this.current?.view.dispose?.();
    this.current = null;
    this.root.replaceChildren();
  }

  /** Redraw in place after a change, keeping the focus and the scroll where they were. */
  refresh(): void {
    if (!this.current) return;
    const { name, level } = this.current;
    const key = (document.activeElement as HTMLElement | null)?.dataset.key;
    const scrolled = [...this.root.querySelectorAll('.scroll')].map((el) => el.scrollTop);
    // The preview stays up: redrawing is not leaving.
    this.root.replaceChildren();
    this.mount(name, level, false);
    this.root.querySelectorAll('.scroll').forEach((el, i) => { el.scrollTop = scrolled[i] ?? 0; });
    if (key) this.root.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }

  back(): void {
    const to = this.current?.view.back;
    if (typeof to === 'function') to();
    else if (to) this.show(to);
  }

  private mount(name: ScreenName, level?: Level, animate = true): void {
    const c = this.ctx;
    const view = name === 'result' ? result(c, this.outcome!) : name === 'slide' ? slideResult(c, this.ridden!) : name === 'challenge' ? challenge(c, this.dare!) : name === 'prep' ? prep(c, level!, this.from)
      : { drain, wave, who, home, journey, levels, wardrobe, records, showcase, settings, about, pause }[name](c);
    this.current = { name, level, view };
    this.root.append(h('div', { class: `screen ${view.cls}${animate ? '' : ' still'}` }, h('div', { class: 'panel' }, ...view.nodes), ...(view.over ? [view.over] : [])));
  }
}
