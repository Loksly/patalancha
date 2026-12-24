/** The card a challenge link opens. Anything in it that came from the link goes in as text. */
import { t } from '../../i18n';
import { themeOf } from '../../levels/courses';
import { tacticsOf } from '../../sim/tactics';
import { h } from '../dom';
import { button, main, type Ctx, type Dare, type View } from './kit';

export function challenge(ctx: Ctx, dare: Dare): View {
  const { id, course } = dare.level, tactics = tacticsOf(dare.run.t ?? 0);
  return {
    cls: 'who dare', back: ctx.actions.menu,
    nodes: [
      h('h2', {}, t('dare.title', { n: dare.run.n })),
      h('p', { class: 'dare-from' }, h('i', { class: 'ghost-icon', 'aria-hidden': 'true' }), h('small', {}, t('dare.from')), h('b', {}, dare.nick || t('dare.mystery'))),
      h('p', { class: 'dare-where' }, h('b', {}, course ? `${t('course')} · ${t(`course.${themeOf(course.seed)}`)}` : `${t('level')} ${id} · ${t(`level.${id}`)}`), h('small', {}, [t(dare.run.d), ...tactics.map((x) => t(`tactic.${x}`))].join(' · '))),
      ...(tactics.length ? [h('p', { class: 'note' }, t('dare.tactics'))] : []),
      ...(dare.stale ? [h('p', { class: 'note' }, t('ghostStale'))] : []),
      ...(!course && id > ctx.store.profile.unlocked ? [h('p', { class: 'note' }, t('dare.closed'))] : []),
      main(button(`▶  ${t('play')}`, 'primary big', ctx.actions.accept, { 'data-key': 'accept' })),
      button(t('dare.later'), 'big', ctx.actions.menu, { 'data-key': 'later' }),
    ],
  };
}
