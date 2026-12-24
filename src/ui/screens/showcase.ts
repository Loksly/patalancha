/** All sixteen badges, earned or not, and the up to three the player wears by their name. */
import { t } from '../../i18n';
import { BADGES, type BadgeId } from '../../progress';
import { h } from '../dom';
import { badgeName, medal, progressOf, tierName } from '../medals';
import { button, header, main, type Ctx, type View } from './kit';

export const WORN = 3;

export function showcase(ctx: Ctx): View {
  const p = ctx.store.profile;
  const note = h('p', { class: 'note worn-note', role: 'status', 'aria-live': 'polite' }, t('wornHint', { n: p.shown.length }));
  const cards = BADGES.map((id: BadgeId) => {
    const tier = p.badges[id] ?? 0, worn = p.shown.includes(id);
    const { need, have, part, done } = progressOf(id, p, ctx.levels);
    const bar = h('i');
    bar.style.transform = `scaleX(${part})`;
    const state = tier ? tierName(tier) : t('notYet');
    const words = done ? t('badgeDone') : `${need}. ${have}`;
    const b = button(h('span', { class: 'badge-card' },
      medal(id, tier),
      h('b', {}, badgeName(id)),
      h('small', {}, done ? t('badgeDone') : need),
      done ? '' : h('span', { class: 'meter-bar' }, bar, h('em', {}, have)),
      worn ? h('span', { class: 'worn-tag' }, '✔') : ''),
    `badge${tier ? '' : ' missing'}${worn ? ' worn' : ''}`, () => {
      const at = p.shown.indexOf(id);
      if (at >= 0) p.shown.splice(at, 1);
      else if (!tier) { note.textContent = `${t('notYet')}: ${badgeName(id)}`; return; }
      else if (p.shown.length >= WORN) { note.textContent = t('wornFull'); return; }
      else p.shown.push(id);
      ctx.store.save();
      ctx.refresh();
    }, { 'aria-label': `${badgeName(id)}, ${state}. ${words}`, 'aria-pressed': String(worn), 'data-key': `badge:${id}` });
    return b;
  });
  main(cards.find((c) => !c.classList.contains('missing')) ?? cards[0]!);
  return {
    cls: 'showcase sheet', back: 'home',
    nodes: [header(t('showcase'), () => ctx.go('home')), note, h('div', { class: 'scroll badges' }, ...cards)],
  };
}
