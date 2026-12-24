import { t } from '../../i18n';
import { h } from '../dom';
import { place } from '../../progress';
import { duckKey } from '../../render/portraits';
import { medalRow, purse, rankScene } from './celebrate';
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
  const forward = r.won
    ? button(t('next'), 'primary big', ctx.actions.next)
    : button(t('retry'), 'primary big', ctx.actions.retry);
  let frame = 0;
  const started = performance.now();
  const count = (now: number) => {
    const u = Math.min(1, (now - started) / 1100);
    score.textContent = String(Math.round(r.score * (1 - (1 - u) ** 3)));
    if (u < 1) frame = requestAnimationFrame(count);
  };
  frame = requestAnimationFrame(count);

  // Over the panel while a rank is being celebrated; what is under it cannot be reached.
  const layer = h('div', { class: 'veil', hidden: '' });
  const body = h('div', { class: 'result-body' });
  let scene: HTMLButtonElement | null = null;
  const closeScene = () => {
    if (!scene) return;
    scene = null;
    layer.hidden = true;
    layer.replaceChildren();
    body.inert = false;
    forward.focus({ preventScroll: true });
  };
  const celebrate = () => {
    scene = rankScene(ctx, r.from, r.to, closeScene);
    layer.replaceChildren(scene);
    layer.hidden = false;
    body.inert = true;
    scene.focus({ preventScroll: true });
  };
  // Both figures are drawn while the bar fills, so the scene has them when it comes.
  const ranks = [place(r.from).rank, place(r.to).rank] as const;
  if (ranks[1] > ranks[0]) for (const rank of ranks) ctx.portraits.make(duckKey(rank, ctx.store.profile.skin));
  const gain = r.to > r.from ? purse(r.from, r.to, celebrate) : null;
  if (gain) ctx.portraits.start();
  body.append(
    h('div', { class: 'result-news' },
      h('h2', { 'aria-live': 'polite' }, t(r.won ? 'won' : 'lost')),
      r.won ? stars : h('p', {}, t('lostHint')),
      ...(r.record ? [h('p', { class: 'record' }, t('newRecord'))] : []),
      h('div', { class: 'stats' },
        h('div', {}, h('small', {}, t('score')), score),
        h('div', {}, h('small', {}, t('ducks')), h('b', {}, String(r.ducks))),
        h('div', {}, h('small', {}, t('pearls')), h('b', {}, String(r.pearls))))),
    h('div', { class: 'result-rewards' }, ...(gain ? [gain.node] : []), ...(r.medals.length ? [medalRow(r.medals)] : [])),
    h('div', { class: `result-actions${r.won ? ' three' : ''}` },
      main(forward),
      ...(r.won ? [button(t('retry'), 'big', ctx.actions.retry)] : []),
      button(t('journey'), 'big', () => { ctx.actions.menu(); ctx.go('journey'); })));
  // A tap anywhere hurries the bar along.
  body.addEventListener('pointerdown', () => gain?.finish());
  return {
    cls: `result ${r.won ? 'won' : 'lost'}`, back: () => (scene ? closeScene() : ctx.actions.menu()),
    nodes: [body],
    over: layer,
    dispose: () => {
      cancelAnimationFrame(frame);
      gain?.dispose();
      ctx.portraits.stop();
    },
  };
}
