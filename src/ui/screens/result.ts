import { t } from '../../i18n';
import { h } from '../dom';
import { button, main, type Ctx, type ResultData, type View } from './kit';

export function pause(ctx: Ctx): View {
  return {
    cls: 'pause', back: ctx.actions.resume,
    nodes: [h('h2', {}, t('pause')),
      main(button(t('resume'), 'primary big', ctx.actions.resume)),
      button(t('retry'), 'big', ctx.actions.retry),
      button(t('menu'), 'big', ctx.actions.menu)],
  };
}

export function result(ctx: Ctx, r: ResultData): View {
  const stars = h('div', { class: 'stars', role: 'img', 'aria-label': t('stars', { n: r.stars }) },
    ...[0, 1, 2].map((i) => {
      const star = h('span', { class: i < r.stars ? 'got' : '' }, '★');
      star.style.animationDelay = `${0.25 + i * 0.25}s`;
      return star;
    }));
  const score = h('b', {}, '0');
  const next = r.won && ctx.levels.some((l) => l.id === r.level + 1);
  const forward = next
    ? button(t('next'), 'primary big', () => ctx.actions.choose(r.level + 1))
    : button(t('retry'), 'primary big', ctx.actions.retry);
  let frame = 0;
  const started = performance.now();
  const count = (now: number) => {
    const u = Math.min(1, (now - started) / 1100);
    score.textContent = String(Math.round(r.score * (1 - (1 - u) ** 3)));
    if (u < 1) frame = requestAnimationFrame(count);
  };
  frame = requestAnimationFrame(count);
  return {
    cls: `result ${r.won ? 'won' : 'lost'}`, back: ctx.actions.menu,
    nodes: [
      h('h2', { 'aria-live': 'polite' }, t(r.won ? 'won' : 'lost')),
      r.won ? stars : h('p', {}, t('lostHint')),
      ...(r.record ? [h('p', { class: 'record' }, t('newRecord'))] : []),
      h('div', { class: 'stats' },
        h('div', {}, h('small', {}, t('score')), score),
        h('div', {}, h('small', {}, t('ducks')), h('b', {}, String(r.ducks))),
        h('div', {}, h('small', {}, t('pearls')), h('b', {}, String(r.pearls)))),
      main(forward),
      ...(next ? [button(t('retry'), 'big', ctx.actions.retry)] : []),
      button(t('menu'), 'big', ctx.actions.menu),
    ],
    dispose: () => cancelAnimationFrame(frame),
  };
}
