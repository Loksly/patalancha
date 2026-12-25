import { t } from '../../i18n';
import { h } from '../dom';
import { header, playerName, starsText, type Ctx, type View } from './kit';

/** Best scores per level, everybody on this device side by side. */
export function records(ctx: Ctx): View {
  const { profiles, active } = ctx.store.data;
  const boards = ctx.levels.flatMap((level) => {
    const key = String(level.id);
    const rows = profiles.filter((p) => p.best[key]).sort((a, b) => b.best[key]! - a.best[key]!);
    if (!rows.length) return [];
    return [h('section', { class: 'board' }, h('h3', {}, `${level.id} · ${t(`level.${level.id}`)}`),
      h('ol', {}, ...rows.map((p) => h('li', { class: p.id === active ? 'on' : '' },
        h('span', {}, playerName(ctx, p.id)), h('span', { class: 'goal-stars' }, starsText(p.stars[key] ?? 0)), h('b', {}, String(p.best[key]))))))];
  });
  const river = profiles.filter((p) => p.river.best.safe).sort((a, b) => b.river.best.safe - a.river.best.safe);
  if (river.length) {
    boards.unshift(h('section', { class: 'board' }, h('h3', {}, t('river.title')),
      h('ol', {}, ...river.map(({ id, river: { best } }) => h('li', { class: id === active ? 'on' : '' },
        h('span', {}, playerName(ctx, id)), h('span', {}, best.stretches === 1 ? t('river.inStretch') : t('river.inStretches', { s: best.stretches })), h('b', {}, String(best.safe)))))));
  }
  const scroll = h('div', { class: 'scroll', tabindex: '0' }, ...(boards.length ? boards : [h('p', { class: 'note' }, t('noRecords'))]));
  return { cls: 'records sheet', back: 'home', nodes: [header(t('records'), () => ctx.go('home')), scroll] };
}
