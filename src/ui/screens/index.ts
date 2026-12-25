/** Shows one screen at a time and remembers how to leave it. */
import { t } from '../../i18n';
import { h } from '../dom';
import { home, who } from './home';
import type { Ctx, Dare, LockData, ResultData, RiverEndData, SlideData, ScreenName, View } from './kit';
import type { Level } from '../../sim/types';
import { prep } from './prep';
import { pause, result } from './result';
import { parts, type PartName } from '../../parts';

export type { AppActions, ResultData, ScreenName } from './kit';

/** The screens that come with a later part of the game, and which. */
const PART_OF: Partial<Record<ScreenName, PartName>> = {
  journey: 'menus', levels: 'menus', wardrobe: 'menus', records: 'menus', showcase: 'menus', settings: 'menus', about: 'menus', challenge: 'menus', wave: 'menus',
  drain: 'slide', slide: 'slide', finale: 'slide',
  river: 'river', lock: 'river', riverEnd: 'river',
};

export class Screens {
  readonly root = h('div', { class: 'screens' });
  private current: { name: ScreenName; level?: Level; view: View } | null = null;
  /** The screen the preparation was opened from, and goes back to. */
  private from: ScreenName = 'home';
  private outcome?: ResultData;
  private dare?: Dare;
  private ridden?: SlideData;
  private locked?: LockData;
  private swum?: RiverEndData;
  /** Set when a newer version of the game is waiting to be applied. */
  set update(apply: () => void) { this.ctx.update = apply; }
  private readonly ctx: Ctx;

  /** Counts the screens left behind: what waited for something can tell whether it still is wanted. */
  visit = 0;
  private busy = false;

  constructor(ctx: Omit<Ctx, 'go' | 'refresh'>, private readonly need: (part: PartName) => Promise<boolean>) {
    this.ctx = { ...ctx, go: (name, level) => this.show(name, level), refresh: () => this.refresh() };
  }

  get name(): ScreenName | null { return this.current?.name ?? null; }

  show(name: ScreenName, level?: Level): void {
    const part = PART_OF[name];
    // The screen in front stays until the next one can be drawn.
    if (part && !parts.get(part)) {
      const visit = ++this.visit;
      void this.need(part).then((ok) => { if (ok && visit === this.visit) this.show(name, level); });
      return;
    }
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

  lock(data: LockData): void {
    this.locked = data;
    this.show('lock');
  }

  riverEnd(data: RiverEndData): void {
    this.swum = data;
    this.show('riverEnd');
  }

  challenge(dare: Dare): void {
    this.dare = dare;
    this.show('challenge');
  }

  /** The main button of this screen is waiting for something; returns the visit to check afterwards. */
  wait(): number {
    this.busy = true;
    this.markBusy();
    return this.visit;
  }

  /** It was not to be. */
  idle(): void {
    this.busy = false;
    this.refresh();
  }

  private markBusy(): void {
    const button = this.busy ? this.root.querySelector<HTMLButtonElement>('button[data-main]') : null;
    if (!button) return;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = t('loading');
  }

  hide(): void {
    this.visit++;
    this.busy = false;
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
    const menus = parts.get('menus'), slide = parts.get('slide'), river = parts.get('river');
    const view = name === 'result' ? result(c, this.outcome!) : name === 'slide' ? slide!.slideResult(c, this.ridden!) : name === 'drain' ? slide!.drain(c) : name === 'finale' ? slide!.finale(c)
      : name === 'river' ? river!.river(c) : name === 'lock' ? river!.lock(c, this.locked!) : name === 'riverEnd' ? river!.riverEnd(c, this.swum!)
      : name === 'challenge' ? menus!.challenge(c, this.dare!) : name === 'prep' ? prep(c, level!, this.from)
      : name === 'who' ? who(c) : name === 'home' ? home(c) : name === 'pause' ? pause(c) : menus![name](c);
    this.current = { name, level, view };
    this.root.append(h('div', { class: `screen ${view.cls}${animate ? '' : ' still'}` }, h('div', { class: 'panel' }, ...view.nodes), ...(view.over ? [view.over] : [])));
    this.markBusy();
  }
}
