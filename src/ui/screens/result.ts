import { t } from '../../i18n';
import { h } from '../dom';
import { place, WAVE_PRIZE } from '../../progress';
import { duckKey } from '../../render/portraits';
import { medalRow, purse, rankScene } from './celebrate';
import { sendCard } from './send';
import { beats } from '../../ghost/recording';
import { button, main, playerName, type Ctx, type ResultData, type View } from './kit';

export function pause(ctx: Ctx): View {
  return {
    cls: 'pause', back: ctx.actions.resume,
    nodes: [h('h2', {}, t('pause')),
      main(button(t('resume'), 'primary big', ctx.actions.resume)),
      ...(ctx.actions.riding() ? [] : [button(t('retry'), 'big', ctx.actions.retry)]),
      button(t('menu'), 'big', ctx.actions.menu)],
  };
}

/** Both counts, and who got there with more ducks: points settle a level number. */
function duel(ctx: Ctx, r: ResultData): HTMLElement {
  const rival = r.rival!, mine = { n: r.won ? r.ducks : 0, s: r.score }, theirs = { n: rival.ducks, s: rival.score };
  const verdict = r.won && beats(mine, theirs) ? 'won' : r.won && !beats(theirs, mine) ? 'tie' : 'lost';
  const name = rival.name ?? (rival.own ? t('duel.before') : playerName(ctx, rival.id));
  return h('div', { class: `duel ${verdict}`, role: 'status' },
    h('div', { class: 'duel-sides' },
      h('span', { class: 'theirs' }, h('i', { class: 'ghost-icon', 'aria-hidden': 'true' }), h('small', {}, name), h('b', {}, String(theirs.n))),
      h('span', { class: 'mine' }, h('small', {}, t(rival.own ? 'duel.now' : 'you')), h('b', {}, String(mine.n)))),
    ...(rival.stale ? [h('small', { class: 'duel-note' }, t('ghostStale'))] : []),
    h('p', {}, `${t(`duel.${verdict}`)}${r.won && mine.n === theirs.n && mine.s !== theirs.s ? ` ${t('byScore')}` : ''}`));
}

export function result(ctx: Ctx, r: ResultData): View {
  const stars = h('div', { class: 'stars', role: 'img', 'aria-label': t('stars', { n: r.stars }) },
    ...[0, 1, 2].map((i) => {
      const star = h('span', { class: i < r.stars ? 'got' : '' }, '★');
      star.style.animationDelay = `${0.25 + i * 0.25}s`;
      return star;
    }));
  const score = h('b', {}, '0');
  const open = (name: 'journey' | 'wave') => () => { ctx.actions.menu(); ctx.go(name); };
  // After the wave of the day there is no "next": its card shows the new sticker.
  const forward = r.won
    ? r.wave ? button(t('wave'), 'primary big', open('wave')) : button(t('next'), 'primary big', ctx.actions.next)
    : button(t('retry'), 'primary big', ctx.actions.retry);
  let frame = 0;
  const started = performance.now();
  const count = (now: number) => {
    // The first frame may carry a time from before the start.
    const u = Math.max(0, Math.min(1, (now - started) / 1100));
    score.textContent = String(Math.round(r.score * (1 - (1 - u) ** 3)));
    if (u < 1) frame = requestAnimationFrame(count);
  };
  frame = requestAnimationFrame(count);

  // Over the panel while a rank is being celebrated; what is under it cannot be reached.
  const layer = h('div', { class: 'veil', hidden: '' });
  const body = h('div', { class: 'result-body' });
  let scene: HTMLButtonElement | null = null;
  let sending = false;
  /** Asked to send the run while the bar still had a new rank to show: it opens by itself afterwards. */
  let owed = false;
  const closeScene = () => {
    if (!scene && !sending) return;
    scene = null;
    sending = false;
    layer.hidden = true;
    layer.replaceChildren();
    body.inert = false;
    if (owed && dare) { owed = false; dare.click(); return; }
    forward.focus({ preventScroll: true });
  };
  const celebrate = () => {
    // A tap already on its way when the scene comes up is not for it.
    const shown = performance.now();
    scene = rankScene(ctx, r.from, r.to, () => { if (performance.now() - shown > 500) closeScene(); });
    layer.replaceChildren(scene);
    layer.hidden = false;
    body.inert = true;
    scene.focus({ preventScroll: true });
  };
  const dare = r.send && button(t(r.send.back ? 'dare.reply' : 'dare'), 'big send-button', () => {
    sending = true;
    const card = sendCard(r.send!, r.ducks, closeScene);
    layer.replaceChildren(card);
    layer.hidden = false;
    body.inert = true;
    card.querySelector<HTMLElement>('[data-main]')!.focus({ preventScroll: true });
  }, { 'data-key': 'dare' });
  // Both figures are drawn while the bar fills, so the scene has them when it comes.
  const ranks = [place(r.from).rank, place(r.to).rank] as const;
  if (ranks[1] > ranks[0]) for (const rank of ranks) ctx.portraits.make(duckKey(rank, ctx.store.profile.skin));
  const gain = r.to > r.from ? purse(r.from, r.to, celebrate) : null;
  if (gain) ctx.portraits.start();
  body.append(
    h('div', { class: 'result-news' },
      h('h2', { 'aria-live': 'polite' }, t(r.won ? 'won' : 'lost')),
      r.won ? stars : h('p', {}, t('lostHint')),
      ...(r.wave?.prize
        ? [h('p', { class: 'wave-prize', role: 'status' }, h('i', { class: 'sticker', 'aria-hidden': 'true' }),
          h('span', {}, h('b', {}, t('wave.won')), h('small', {}, t('wave.gain', { p: WAVE_PRIZE.pearls, f: WAVE_PRIZE.feathers }))))]
        : []),
      ...(r.record ? [h('p', { class: 'record' }, t('newRecord'))] : []),
      h('div', { class: 'stats' },
        h('div', {}, h('small', {}, t('score')), score),
        h('div', {}, h('small', {}, t('ducks')), h('b', {}, String(r.ducks))),
        h('div', {}, h('small', {}, t('pearls')), h('b', {}, String(r.pearls))))),
    h('div', { class: 'result-rewards' }, ...(r.rival ? [duel(ctx, r)] : []), ...(gain ? [gain.node] : []), ...(r.medals.length ? [medalRow(r.medals)] : [])),
    h('div', { class: `result-actions${r.won ? ' three' : ''}` },
      main(forward),
      ...(dare ? [dare] : []),
      ...(r.won ? [button(t('retry'), 'big', ctx.actions.retry)] : []),
      r.wave ? button(t('menu'), 'big', ctx.actions.menu) : button(t('journey'), 'big', open('journey'))));
  // A tap anywhere hurries the bar along.
  // On the click and not on the press: a finger lifted over the scene that has just come up would close it unseen.
  body.addEventListener('click', (e) => {
    if (scene || !gain) return;
    gain.finish();
    if (!scene) return;
    // A new rank has its scene before anything else, and a duel asked for waits behind it.
    e.stopPropagation();
    owed = !!dare && dare.contains(e.target as Node);
  }, true);
  return {
    cls: `result ${r.won ? 'won' : 'lost'}`, back: () => (scene || sending ? closeScene() : ctx.actions.menu()),
    nodes: [body],
    over: layer,
    dispose: () => {
      cancelAnimationFrame(frame);
      gain?.dispose();
      ctx.portraits.stop();
    },
  };
}
