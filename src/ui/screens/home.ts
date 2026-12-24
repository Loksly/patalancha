import { t } from '../../i18n';
import { place, RANKS } from '../../progress';
import { h } from '../dom';
import { button, main, pearls, playerName, type Ctx, type View } from './kit';

export function home(ctx: Ctx): View {
  const p = ctx.store.profile, here = place(p.feathers);
  const later = (label: string) => button(h('span', {}, label, h('small', {}, t('soon'))), 'tile later', () => {}, { disabled: '' });
  return {
    cls: 'home',
    nodes: [
      h('div', { class: 'who-row' },
        button(playerName(ctx, p.id), 'chip', () => ctx.go('who'), { 'aria-label': `${t('who')} ${playerName(ctx, p.id)}` }),
        pearls(p.pearls)),
      h('h1', {}, t('title')), h('p', { class: 'tagline' }, t('subtitle')),
      main(button(`▶  ${t('play')}`, 'primary big', ctx.actions.next, { 'data-key': 'play' })),
      button(h('span', {}, h('b', {}, t('journey')), h('small', {}, `${t(`rank.${RANKS[here.rank]!}`)} · ${t('tileN', { n: here.tile })}`)), 'tile journey-tile', () => ctx.go('journey')),
      h('div', { class: 'tiles' },
        button(t('wardrobe'), 'tile', () => ctx.go('wardrobe')),
        button(t('records'), 'tile', () => ctx.go('records')),
        button(t('settings'), 'tile', () => ctx.go('settings')),
        button(t('levels'), 'tile', () => ctx.go('levels')),
        later(t('river')), later(t('daily'))),
      ...(ctx.update
        ? [h('div', { class: 'update', role: 'status' }, h('span', {}, t('update.ready')), button(t('update.now'), 'small primary', ctx.update, { 'data-key': 'update' }))]
        : []),
    ],
  };
}

export function who(ctx: Ctx): View {
  const { profiles, active } = ctx.store.data;
  const cards = profiles.map((p) => {
    const b = button(h('span', {}, h('b', {}, playerName(ctx, p.id)), h('small', {}, `${t('level')} ${p.unlocked} · ${Object.values(p.stars).reduce((a, c) => a + c, 0)} ★`)),
      `card${p.id === active ? ' on' : ''}`, () => { ctx.store.select(p.id); ctx.actions.apply(); ctx.go('home'); });
    return p.id === active ? main(b) : b;
  });
  if (profiles.length < 6) cards.push(button(`＋ ${t('newPlayer')}`, 'card', () => { ctx.store.add(''); ctx.actions.apply(); ctx.go('settings'); }));
  return { cls: 'who', back: 'home', nodes: [h('h2', {}, t('who')), h('div', { class: 'cards' }, ...cards)] };
}
