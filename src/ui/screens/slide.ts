/** Said once, before the first ride. */
export function drain(ctx: Ctx): View {
  return {
    cls: 'pause drain', back: ctx.actions.menu,
    nodes: [h('h2', {}, t('drain.title')), h('p', {}, t('drain.text')), main(button(`▶  ${t('drain.go')}`, 'primary big', ctx.actions.ride))],
  };
}

/** What the slide paid. No stars and nobody lost: it is the prize. */
import { t } from '../../i18n';
import { h } from '../dom';
import { medalRow, purse } from './celebrate';
import { button, main, type Ctx, type SlideData, type View } from './kit';

export function slideResult(ctx: Ctx, r: SlideData): View {
  const gain = purse(r.from, r.to);
  const figure = (label: string, value: string) => h('div', {}, h('small', {}, label), h('b', {}, value));
  return {
    cls: 'result won', back: ctx.actions.menu,
    nodes: [h('div', { class: 'result-body' },
      h('div', { class: 'result-news' },
        h('h2', { 'aria-live': 'polite' }, t('slide.done')),
        h('div', { class: 'stats' }, figure(t('slide.rings'), `${r.rings}/${r.of}`), figure(t('slide.best'), String(r.best)), figure(t('pearls'), String(r.pearls)))),
      h('div', { class: 'result-rewards' }, gain.node, ...(r.medals.length ? [medalRow(r.medals)] : [])),
      h('div', { class: 'result-actions' },
        main(button(t('slide.on'), 'primary big', ctx.actions.next)),
        button(t('menu'), 'big', ctx.actions.menu)))],
    dispose: gain.dispose,
  };
}
