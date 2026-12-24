/** The card of the wave of the day: what comes today, one's own mark and the month. No streaks, no clocks. */
import { lang, t } from '../../i18n';
import { themeOf } from '../../levels/courses';
import { dayKey, monthOf, RANKS, waveOf, WAVE_PRIZE } from '../../progress';
import { h } from '../dom';
import { button, header, main, type Ctx, type View } from './kit';

/** Names of months and weekdays come from the browser, in the language of the game. */
const named = (date: string, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(lang, { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

function calendar(today: string, beaten: readonly string[]): HTMLElement {
  const { blank, days } = monthOf(today), title = named(today, { month: 'long', year: 'numeric' });
  // 1 January 2024 was a Monday.
  const names = Array.from({ length: 7 }, (_, i) => h('li', { class: 'name', 'aria-hidden': 'true' }, named(`2024-01-0${i + 1}`, { weekday: 'narrow' })));
  return h('div', { class: 'calendar' }, h('h4', {}, title),
    h('ol', { 'aria-label': t('wave.days') }, ...names,
      ...Array.from({ length: blank }, () => h('li', { 'aria-hidden': 'true' })),
      ...days.map((date, i) => {
        const done = beaten.includes(date);
        return h('li', { class: `day${done ? ' done' : ''}${date === today ? ' today' : ''}`, ...(done ? { 'aria-label': `${i + 1} ✓` } : {}) }, String(i + 1));
      })));
}

export function wave(ctx: Ctx): View {
  const p = ctx.store.profile, { date, rank, seed, tactics } = waveOf(dayKey(new Date()));
  const best = p.wave?.date === date ? p.wave.run.n : undefined;
  return {
    // Not `wave`: that is the Avalanche button.
    cls: 'daily sheet', back: 'home',
    nodes: [
      header(t('wave'), () => ctx.go('home')),
      h('div', { class: 'scroll', tabindex: '0' },
        h('div', { class: 'wave-card' },
          h('div', { class: 'wave-info' },
            h('h3', {}, t(`course.${themeOf(seed)}`)),
            h('p', { class: 'wave-kind' }, `${named(date, { weekday: 'long', day: 'numeric' })} · ${t(`rank.${RANKS[rank]!}`)} · ${t('normal')}`),
            h('ul', { class: 'wave-tactics', 'aria-label': t('wave.tactics') },
              ...tactics.map((x) => h('li', {}, h('b', {}, t(`tactic.${x}`)), h('small', { class: 'pro' }, t(`tactic.${x}.pro`)), h('small', { class: 'con' }, t(`tactic.${x}.con`))))),
            h('p', { class: 'wave-best' }, best === undefined ? t('wave.none') : t('wave.best', { n: best })),
            h('p', { class: 'wave-pays' }, p.days.includes(date) ? t('wave.paid') : t('wave.pays', { p: WAVE_PRIZE.pearls, f: WAVE_PRIZE.feathers }))),
          calendar(date, p.days))),
      main(button(`▶  ${t('play')}`, 'primary big', ctx.actions.surf, { 'data-key': 'play' })),
    ],
  };
}
