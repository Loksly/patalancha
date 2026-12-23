import { t } from '../../i18n';
import { LEVEL_SLOTS } from '../../store';
import { h } from '../dom';
import { button, header, main, starsText, type Ctx, type View } from './kit';

const STEP = 92, SWING = 32;
/** Across the channel, in percent, for slot `i`. */
const sway = (i: number): number => 50 + Math.sin(i * 0.9) * SWING;

/** The levels strung along a winding channel, the first at the bottom. */
export function map(ctx: Ctx): View {
  const p = ctx.store.profile, next = Math.min(p.unlocked, ctx.levels.length), height = LEVEL_SLOTS * STEP + 40;
  const y = (i: number) => height - 60 - i * STEP;
  let path = `M ${sway(0)} ${y(0)}`;
  for (let i = 0.25; i <= LEVEL_SLOTS - 1; i += 0.25) path += ` L ${sway(i).toFixed(1)} ${y(i).toFixed(0)}`;
  const channel = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  channel.setAttribute('viewBox', `0 0 100 ${height}`);
  channel.setAttribute('preserveAspectRatio', 'none');
  channel.setAttribute('aria-hidden', 'true');
  channel.innerHTML = `<path class="edge" d="${path}"/><path class="water" d="${path}"/>`;
  const nodes = Array.from({ length: LEVEL_SLOTS }, (_, i) => {
    const id = i + 1, ready = id <= ctx.levels.length, open = ready && id <= p.unlocked, stars = p.stars[String(id)] ?? 0;
    const label = !ready ? `${t('level')} ${id}: ${t('soon')}` : `${t('level')} ${id}: ${t(`level.${id}`)}${open ? '' : `, ${t('locked')}`}`;
    const b = button(h('span', {}, h('b', {}, String(id)), h('small', {}, open ? starsText(stars) : ready ? '🔒' : t('soon'))),
      `node${id === next ? ' on' : ''}${ready ? '' : ' later'}`, () => ctx.go('prep', id), { 'aria-label': label, ...(open ? {} : { disabled: '' }) });
    b.style.left = `${sway(i)}%`;
    b.style.top = `${y(i)}px`;
    return id === next ? main(b) : b;
  });
  const river = h('div', { class: 'river' }, ...nodes);
  river.prepend(channel);
  river.style.height = `${height}px`;
  const scroll = h('div', { class: 'scroll' }, river);
  // Open where the player is, not at the far end.
  requestAnimationFrame(() => { scroll.scrollTop = y(next - 1) - scroll.clientHeight / 2; });
  return { cls: 'map sheet', back: 'home', nodes: [header(t('map'), () => ctx.go('home')), scroll] };
}
