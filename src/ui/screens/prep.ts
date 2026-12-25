import { TACTICS, tacticSlots, type TacticId } from '../../sim/tactics';
import { t } from '../../i18n';
import { h } from '../dom';
import { chosenRival, rivals } from '../../ghost/rival';
import { themeOf } from '../../levels/courses';
import { button, choice, header, main, playerName, starsText, type Ctx, type ScreenName, type View } from './kit';
import type { Level } from '../../sim/types';

/** The tactics to choose from, with as many slots as the profile has. */
export function tacticPicker(ctx: Ctx): HTMLElement {
  const p = ctx.store.profile, slots = tacticSlots(p.unlocked), chosen = p.tactics.slice(0, slots);
  const toggle = (tactic: TacticId) => {
    // With one slot, picking another swaps; with two, the older one gives way.
    p.tactics = chosen.includes(tactic) ? chosen.filter((c) => c !== tactic) : [...chosen, tactic].slice(-slots);
    ctx.store.save();
    ctx.refresh();
  };
  return h('div', { class: 'tactics', role: 'group', 'aria-label': t('tactics') },
    h('h4', {}, `${t('tactics')} · ${t('tacticSlots', { n: slots })}`),
    ...TACTICS.map((x) => button(
      h('span', {}, h('b', {}, t(`tactic.${x}`)), h('small', { class: 'pro' }, t(`tactic.${x}.pro`)), h('small', { class: 'con' }, t(`tactic.${x}.con`))),
      `tactic${chosen.includes(x) ? ' on' : ''}`, () => toggle(x), { 'aria-pressed': String(chosen.includes(x)), 'data-key': x })));
}

export function prep(ctx: Ctx, level: Level, from: ScreenName): View {
  const p = ctx.store.profile, id = level.id, slots = tacticSlots(p.unlocked);
  // A generated course has a theme, but no records of its own.
  const listed = ctx.levels.some((l) => l.id === id);
  const best = p.best[String(id)];
  // Nothing is said about ghosts until somebody has left one here.
  const all = rivals(ctx.store.data, level, listed), rival = chosenRival(all, ctx.picks.get(id));
  const race = all.length
    ? [h('div', { class: 'ghost-pick' },
      choice(t('ghost'), [...all.map((r): [string, string] => [r.id, `${r.own ? t('ghostYours') : playerName(ctx, r.id)} · ${r.run.n}`]), ['none', t('ghostNone')]],
        rival?.id ?? 'none', (pick) => { ctx.picks.set(id, pick); ctx.refresh(); }),
      ...(rival?.stale ? [h('p', { class: 'note' }, t('ghostStale'))] : []))]
    : [];
  const name = t(level.course ? `course.${themeOf(level.course.seed)}` : `level.${id}`);
  return {
    cls: 'prep sheet', back: from,
    nodes: [
      header(listed ? `${t('level')} ${id}` : t('course'), () => ctx.go(from), undefined, name),
      h('div', { class: 'scroll' },
        h('h3', {}, name),
        h('div', { class: 'goal' }, h('span', { class: 'goal-stars' }, starsText(p.stars[String(id)] ?? 0)),
          h('span', {}, t('starsAt', { a: level.stars[0], b: level.stars[1] })),
          ...(best ? [h('span', {}, `${t('best')}: ${best}`)] : [])),
        ...race,
        slots
          ? tacticPicker(ctx)
          : h('p', { class: 'note' }, t('tacticsLater'))),
      main(button(`▶  ${t('play')}`, 'primary big', () => ctx.actions.play(level), { 'data-key': 'play' })),
    ],
  };
}
