/** The screens of the river: getting in, the two golden doors of a lock and how far it went. */
import { t } from '../i18n';
import { iconTexture, TONES } from '../render/gate';
import { tacticSlots } from '../sim/tactics';
import type { Door } from '../store/river';
import { h } from '../ui/dom';
import { medalRow, purse } from '../ui/screens/celebrate';
import { button, header, main, type Ctx, type LockData, type RiverEndData, type View } from '../ui/screens/kit';
import { tacticPicker } from '../ui/screens/prep';

const doorName = (door: Door): string => t(door === 'fireman' || door === 'umbrella' || door === 'whistle' ? `role_${door}` : `up_${door}`);

/** The drawing of a golden gate without its word, for whoever does not read yet. */
function doorIcon(door: Door): HTMLCanvasElement {
  // The gate label is 512 by 256, with the drawing in the upper half and the word under it.
  const label = iconTexture(door, '', TONES.power[2]), c = h('canvas', { class: 'door-icon', width: 200, height: 130, 'aria-hidden': 'true' });
  c.getContext('2d')!.drawImage(label.image as HTMLCanvasElement, 156, 0, 200, 130, 0, 0, 200, 130);
  label.dispose();
  return c;
}

/** What has been picked up in the locks, each kind once with its count. */
function picked(picks: readonly Door[]): HTMLElement | null {
  if (!picks.length) return null;
  const count = new Map<Door, number>();
  for (const p of picks) count.set(p, (count.get(p) ?? 0) + 1);
  return h('ul', { class: 'picks', 'aria-label': t('river.upgrades') },
    ...[...count].map(([door, n]) => h('li', {}, doorIcon(door), n > 1 ? `${doorName(door)} ×${n}` : doorName(door))));
}

export function river(ctx: Ctx): View {
  const p = ctx.store.profile, { best, run } = p.river;
  const home = () => ctx.go('home');
  // Closing a river pays it: worth a second tap.
  let sure = false;
  const other = run && button(t('river.other'), 'big', () => {
    if (sure) return ctx.actions.river(true);
    sure = true;
    other!.textContent = t('river.otherSure');
  }, { 'data-key': 'other' });
  return {
    cls: 'prep sheet river', back: 'home',
    nodes: [
      header(t('river.title'), home),
      h('div', { class: 'scroll' },
        h('p', { class: 'note' }, t('river.about')),
        h('p', { class: 'river-record' }, best.safe ? t(best.stretches === 1 ? 'river.record1' : 'river.record', { n: best.safe, s: best.stretches }) : t('river.none')),
        ...(run
          ? [h('div', { class: 'river-run' },
            h('h3', {}, t('river.stretchN', { n: run.stretch + 1 })),
            h('p', {}, `${t('river.safe', { n: run.safe })} · ${t(run.difficulty)}`),
            ...[picked(run.picks)].filter((n) => n !== null))]
          : [h('p', { class: 'note' }, t(p.difficulty)), ...(tacticSlots(p.unlocked) ? [tacticPicker(ctx)] : [])])),
      main(button(`▶  ${run ? t('river.resumeAt', { n: run.stretch + 1 }) : t('river.go')}`, 'primary big', () => ctx.actions.river(false), { 'data-key': 'play' })),
      ...(other ? [other] : []),
    ],
  };
}

export function lock(ctx: Ctx, d: LockData): View {
  return {
    cls: 'pause lock', back: ctx.actions.menu,
    nodes: [
      h('h2', {}, t('lock.title')),
      h('p', { class: 'lock-done' }, `${t('lock.done', { n: d.stretch })} · ${t('river.safe', { n: d.safe })}`),
      ...(d.harder ? [h('p', { class: 'lock-harder', role: 'status' }, t('lock.harder'))] : []),
      h('p', {}, t('lock.pick')),
      h('div', { class: 'doors' }, ...d.doors.map((door, i) => {
        const b = button(h('span', {}, doorIcon(door), h('b', {}, doorName(door)), h('small', {}, t(`door.${door}`))), 'door', () => d.pick(door), { 'data-key': door });
        return i ? b : main(b);
      })),
      button(t('menu'), 'small', ctx.actions.menu),
    ],
  };
}

export function riverEnd(ctx: Ctx, r: RiverEndData): View {
  const gain = r.to > r.from ? purse(r.from, r.to) : null;
  const figure = (label: string, value: number) => h('div', {}, h('small', {}, label), h('b', {}, String(value)));
  const again = () => { ctx.actions.menu(); ctx.go('river'); };
  return {
    cls: 'result won', back: ctx.actions.menu,
    nodes: [h('div', { class: 'result-body' },
      h('div', { class: 'result-news' },
        h('h2', { 'aria-live': 'polite' }, t(r.arrived ? 'river.sea' : 'river.end')),
        ...(r.record ? [h('p', { class: 'record' }, t('newRecord'))] : []),
        h('div', { class: 'stats' }, figure(t('river.saved'), r.safe), figure(t('river.stretches'), r.stretches), figure(t('pearls'), r.pearls)),
        ...[picked(r.picks)].filter((n) => n !== null)),
      h('div', { class: 'result-rewards' }, ...(gain ? [gain.node] : []), ...(r.medals.length ? [medalRow(r.medals)] : [])),
      h('div', { class: 'result-actions' },
        main(button(t('river.again'), 'primary big', again)),
        button(t('menu'), 'big', ctx.actions.menu)))],
    dispose: gain?.dispose,
  };
}
