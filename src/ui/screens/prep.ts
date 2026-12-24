import { TACTICS, tacticSlots, type TacticId } from '../../sim/tactics';
import { t } from '../../i18n';
import { h } from '../dom';
import { button, header, main, starsText, type Ctx, type ScreenName, type View } from './kit';
import type { Level } from '../../sim/types';

export function prep(ctx: Ctx, level: Level, from: ScreenName): View {
  const p = ctx.store.profile, id = level.id, slots = tacticSlots(p.unlocked);
  // A generated course has no name or records of its own.
  const listed = ctx.levels.some((l) => l.id === id);
  const chosen = p.tactics.slice(0, slots);
  const toggle = (tactic: TacticId) => {
    // With one slot, picking another swaps; with two, the older one gives way.
    p.tactics = chosen.includes(tactic) ? chosen.filter((c) => c !== tactic) : [...chosen, tactic].slice(-slots);
    ctx.store.save();
    ctx.refresh();
  };
  const best = p.best[String(id)];
  return {
    cls: 'prep sheet', back: from,
    nodes: [
      header(listed ? `${t('level')} ${id}` : t('course'), () => ctx.go(from)),
      h('div', { class: 'scroll' },
        ...(listed ? [h('h3', {}, t(`level.${id}`))] : []),
        h('div', { class: 'goal' }, h('span', { class: 'goal-stars' }, starsText(p.stars[String(id)] ?? 0)),
          h('span', {}, t('starsAt', { a: level.stars[0], b: level.stars[1] })),
          ...(best ? [h('span', {}, `${t('best')}: ${best}`)] : [])),
        slots
          ? h('div', { class: 'tactics', role: 'group', 'aria-label': t('tactics') },
            h('h4', {}, `${t('tactics')} · ${t('tacticSlots', { n: slots })}`),
            ...TACTICS.map((x) => button(
              h('span', {}, h('b', {}, t(`tactic.${x}`)), h('small', { class: 'pro' }, t(`tactic.${x}.pro`)), h('small', { class: 'con' }, t(`tactic.${x}.con`))),
              `tactic${chosen.includes(x) ? ' on' : ''}`, () => toggle(x), { 'aria-pressed': String(chosen.includes(x)), 'data-key': x })))
          : h('p', { class: 'note' }, t('tacticsLater'))),
      main(button(`▶  ${t('play')}`, 'primary big', () => ctx.actions.play(level), { 'data-key': 'play' })),
    ],
  };
}
