/**
 * The moments worth a little noise: feathers coming in on the result, the old duck bursting into bubbles
 * when a rank is gained, and the one greeting to whoever had played before the journey existed. All of it
 * can be skipped, and moves only by transform and opacity.
 */
import { t } from '../../i18n';
import { duckKey } from '../../render/portraits';
import { place, RANKS, tileNumber, type Medal } from '../../progress';
import { h } from '../dom';
import { badgeName, medal, tierName } from '../medals';
import { button, main, type Ctx } from './kit';
import { featherIcon } from './journey';

/** The best three, and a count of the rest. */
export function medalRow(medals: readonly Medal[]): HTMLElement {
  const shown = medals.slice(0, 3);
  return h('ul', { class: 'medals', 'aria-label': t('medalsGot') },
    ...shown.map((m, i) => {
      const li = h('li', {}, medal(m.id, m.tier), h('b', {}, badgeName(m.id)), h('span', { class: 'sr' }, tierName(m.tier)));
      li.style.animationDelay = `${0.5 + i * 0.18}s`;
      return li;
    }),
    ...(medals.length > 3 ? [h('li', { class: 'more' }, `+${medals.length - 3}`)] : []));
}

export interface Purse {
  node: HTMLElement;
  /** Jump to the end. */
  finish: () => void;
  dispose: () => void;
}

const FILL_MS = 1500;

/** What the run paid, with the bar filling tile by tile. `onRank` is called once, when the bar gets there. */
export function purse(from: number, to: number, onRank?: () => void): Purse {
  const before = place(from), after = place(to), calm = document.body.classList.contains('calm');
  const fill = h('i'), next = h('span', { class: 'next-tile' }), where = h('b');
  const pop = h('span', { class: 'tile-up', 'aria-hidden': 'true' });
  const node = h('div', { class: 'feather-card', role: 'status', 'aria-label': `${t('feathersGot', { n: to - from })}. ${t(`rank.${RANKS[after.rank]!}`)}, ${t('tileN', { n: after.tile })}` },
    h('div', { class: 'feather-row', 'aria-hidden': 'true' },
      h('span', { class: 'feathers' }, featherIcon() as unknown as Node, h('b', {}, `+${to - from}`)),
      h('div', { class: 'gauge' }, fill), next),
    h('div', { class: 'feather-where', 'aria-hidden': 'true' }, where), pop);
  let index = before.index, frame = 0, told = false, start = 0;
  const show = (feathers: number) => {
    const s = place(feathers);
    fill.style.transform = `scaleX(${Math.min(1, s.into / s.need)})`;
    next.textContent = String(tileNumber(s.index + 1));
    where.textContent = `${t(`rank.${RANKS[s.rank]!}`)} · ${t('tileN', { n: s.tile })}`;
    if (s.index !== index) {
      index = s.index;
      pop.textContent = t('tileUp', { n: s.tile });
      // Taking the class off and reading the width lets the animation run again.
      pop.classList.remove('go');
      void pop.offsetWidth;
      pop.classList.add('go');
    }
  };
  const done = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    show(to);
    if (!told && after.rank > before.rank) { told = true; onRank?.(); }
  };
  const tick = (now: number) => {
    start ||= now + 350;
    const u = Math.max(0, Math.min(1, (now - start) / FILL_MS));
    const feathers = Math.round(from + (to - from) * (1 - (1 - u) ** 2));
    show(feathers);
    if (!told && place(feathers).rank > before.rank) { told = true; onRank?.(); }
    if (u < 1) frame = requestAnimationFrame(tick);
    else done();
  };
  show(from);
  // The scene waits for whoever asked to be on screen first.
  frame = requestAnimationFrame(calm ? done : tick);
  return { node, finish: () => { if (frame) done(); }, dispose: () => cancelAnimationFrame(frame) };
}

/** The old figure bursts into bubbles and the new one comes out. A tap, Enter or Escape ends it. */
export function rankScene(ctx: Ctx, from: number, to: number, close: () => void): HTMLButtonElement {
  const before = place(from).rank, after = place(to).rank, skin = ctx.store.profile.skin;
  const name = t(`rank.${RANKS[after]!}`);
  const bubbles = h('span', { class: 'burst' }, ...Array.from({ length: 22 }, (_, i) => {
    const b = h('i');
    const a = (i / 22) * Math.PI * 2 + (i % 3) * 0.2, r = 90 + (i % 4) * 28;
    b.style.cssText = `--x:${(Math.cos(a) * r).toFixed(0)}px;--y:${(Math.sin(a) * r).toFixed(0)}px;--s:${0.6 + (i % 5) * 0.22};animation-delay:${(i % 6) * 0.03}s`;
    return b;
  }));
  const scene = button(h('span', { class: 'scene-stage' },
    h('span', { class: 'figures' },
      h('span', { class: 'old' }, ctx.portraits.make(duckKey(before, skin))),
      h('span', { class: 'new' }, ctx.portraits.make(duckKey(after, skin))),
      bubbles),
    h('b', {}, t('rankUp', { rank: name })),
    h('small', {}, t('tapOn'))), 'scene', close, { 'aria-label': `${t('rankUp', { rank: name })} ${t('tapOn')}`, 'data-key': 'scene' });
  return scene;
}

/** Said once: what was already played has its feathers and badges. */
export function welcome(ctx: Ctx, close: (see: boolean) => void): HTMLElement {
  const p = ctx.store.profile, here = place(p.feathers);
  const earned = Object.entries(p.badges).sort((a, b) => b[1]! - a[1]!).map(([id, tier]) => ({ id: id as Medal['id'], tier: tier! }));
  const rank = t(`rank.${RANKS[here.rank]!}`);
  return h('div', { class: 'veil welcome', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('welcomeTitle') },
    h('div', { class: 'welcome-card' },
      h('h3', {}, t('welcomeTitle')),
      h('div', { class: `framed rank-${here.rank}` }, ctx.portraits.make(duckKey(here.rank, p.skin))),
      h('p', {}, t('welcomeText', { n: p.feathers, rank, tile: here.tile })),
      ...(earned.length ? [medalRow(earned)] : []),
      main(button(t('seeJourney'), 'primary big', () => close(true), { 'data-key': 'see' })),
      button(t('later'), 'small', () => close(false), { 'data-key': 'later' })));
}
