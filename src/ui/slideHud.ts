/** On the slide there is little to say: how far, how many rings in a row, pearls and pause. */
import { t } from '../i18n';
import type { Slide } from '../sim/slide';
import { h, icon, ICONS } from './dom';

export class SlideHud {
  readonly root: HTMLElement;
  private readonly fill = h('i');
  private readonly rings = h('b', {}, '0');
  private readonly pearls = h('b', {}, '0');
  private readonly chain = h('div', { class: 'slide-chain', role: 'status', 'aria-live': 'polite' });
  private shown = '';

  constructor(pause: () => void) {
    this.root = h('div', { class: 'hud', hidden: '' },
      h('div', { class: 'top' },
        h('div', { class: 'score' }, h('i', { class: 'ring-icon', 'aria-label': t('slide.rings') }), this.rings),
        h('div', { class: 'purse' }, h('i', { class: 'pearl-icon' }), this.pearls),
        h('button', { class: 'btn pause-button', type: 'button', 'aria-label': t('pause'), onclick: pause }, icon(ICONS.pause) as unknown as Node)),
      this.chain,
      h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('level') }, this.fill));
  }

  show(visible: boolean): void { this.root.hidden = !visible; }
  reset(): void { this.shown = ''; this.chain.textContent = ''; }

  /** The chain jumps when it grows. */
  hear(run: Slide): void {
    for (const e of run.events) {
      if (e.type === 'miss') this.chain.textContent = '';
      if (e.type !== 'ring' || e.chain < 3) continue;
      this.chain.textContent = t('slide.chain', { n: e.chain });
      this.chain.classList.remove('jump');
      void this.chain.offsetWidth;
      this.chain.classList.add('jump');
    }
  }

  update(run: Slide): void {
    const key = `${run.caught} ${run.pearls} ${Math.round((run.s / run.def.length) * 200)}`;
    if (key === this.shown) return;
    this.shown = key;
    this.rings.textContent = String(run.caught);
    this.pearls.textContent = String(run.pearls);
    this.fill.style.width = `${Math.min(100, (run.s / run.def.length) * 100)}%`;
  }
}
