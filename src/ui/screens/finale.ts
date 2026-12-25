/** The last page: what is said over the clean tub, who made the game, and where to next. */
import './finale.css';
import { t } from '../../i18n';
import { h } from '../dom';
import { button, main, type Ctx, type View } from './kit';

/** Seconds the picture has to itself, unless a tap asks for the rest. */
const ALONE = 4500;

export function finale(ctx: Ctx): View {
  const words = h('div', { class: 'finale-words' },
    h('div', { class: 'credits' },
      h('p', {}, h('b', {}, t('title')), ` · ${t('finale.by')}`),
      h('p', {}, t('finale.made')),
      h('p', {}, t('license')),
      h('p', {}, h('a', { href: 'https://github.com/Loksly/patalancha', target: '_blank', rel: 'noopener' }, t('source')))),
    h('div', { class: 'finale-actions' },
      main(button(t('finale.on'), 'primary big', () => ctx.actions.leaveFinale('journey'), { 'data-key': 'finale-on' })),
      button(t('river.title'), 'big', () => ctx.actions.leaveFinale('river'), { 'data-key': 'finale-river' })));
  const head = h('h2', { 'aria-live': 'polite' }, t('finale.clean'), ' ', h('em', {}, t('finale.fornow')));
  let shown = false;
  const all = () => {
    if (shown) return;
    shown = true;
    clearTimeout(timer);
    words.classList.add('on');
    ctx.actions.showFinale(words);
  };
  const timer = setTimeout(all, ALONE);
  const tap = (e: Event) => { if (!shown) { e.preventDefault(); all(); } };
  // Not before the press that brought the screen up is over.
  const armed = setTimeout(() => { addEventListener('pointerup', tap); addEventListener('keydown', tap); }, 400);
  const frame = requestAnimationFrame(() => ctx.actions.showFinale(words, head));
  return {
    cls: 'finale', back: () => ctx.actions.menu(),
    nodes: [head, words],
    dispose: () => {
      clearTimeout(timer);
      clearTimeout(armed);
      cancelAnimationFrame(frame);
      removeEventListener('pointerup', tap);
      removeEventListener('keydown', tap);
      ctx.actions.showFinale(null);
    },
  };
}
