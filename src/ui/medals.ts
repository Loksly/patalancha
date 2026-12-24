/** A badge drawn: an inflatable medal in bronze, silver or gold with what it counts on it. */
import { badgeValue, LESS_IS_MORE, thresholds, type BadgeId, type Tier } from '../progress';
import { t } from '../i18n';
import type { Level } from '../sim/types';
import type { Profile } from '../store/data';
import { h, icon } from './dom';

/** Each drawn on 48 by 48, filled with the current colour. */
const GLYPHS: Record<BadgeId, string> = {
  traveller: '<path d="M14 6h4v36h-4z"/><path d="M18 8h20l-6 8 6 8H18z"/>',
  constellation: '<path d="M18 6l4 9 10 1-8 7 2 10-8-5-9 5 2-10-7-7 10-1zM36 27l2 5 6 1-4 4 1 6-5-3-5 3 1-6-4-4 6-1z"/>',
  explorer: '<path d="M24 4a20 20 0 1 0 0 40 20 20 0 0 0 0-40zm0 5a15 15 0 1 1 0 30 15 15 0 0 1 0-30z"/><path d="M33 15l-6 13-12 5 6-13z"/>',
  brave: '<path d="M25 4c2 10 13 13 13 25a14 14 0 0 1-28 0c0-6 3-9 6-12 0 5 2 7 4 8-1-9 1-16 5-21z"/>',
  bosses: '<path d="M6 16l10 8 8-16 8 16 10-8-4 23H10z"/>',
  dry: '<path d="M24 4l17 6v13c0 11-8 18-17 21C15 41 7 34 7 23V10z"/>',
  close: '<path d="M24 43C10 33 4 26 4 18a11 11 0 0 1 20-6 11 11 0 0 1 20 6c0 8-6 15-20 25z"/>',
  patosaur: '<path d="M27 6a10 10 0 0 1 10 9l8 3-8 5-3 1c6 3 8 7 8 11 0 6-8 9-18 9S5 40 5 31l12 1c0-3 2-6 4-8a10 10 0 0 1 6-18z"/>',
  domino: '<circle cx="22" cy="28" r="15"/><path d="M29 15l5-6 5 5-6 5z"/><path d="M38 3l2 5 5 1-5 3 1 5-4-4z"/>',
  surfer: '<path d="M4 38c4-20 18-30 30-24 6 3 8 9 6 13-3-5-8-6-11-3s-2 8 3 9c-4 4-9 6-14 5 1 3 4 5 8 5h18v1z"/>',
  broom: '<path d="M30 4l6 4-10 17-6-4z"/><path d="M15 21l17 10-6 13-4-7-2 6-5-9-3 4-6-9c4 0 7-3 9-8z"/>',
  unstoppable: '<path d="M27 3L9 27h12l-3 18 20-26H25z"/>',
  shifter: '<circle cx="24" cy="11" r="7"/><circle cx="11" cy="33" r="7"/><circle cx="37" cy="33" r="7"/>',
  pearler: '<circle cx="24" cy="20" r="11"/><path d="M4 28c4 10 11 14 20 14s16-4 20-14c-6 4-12 6-20 6S10 32 4 28z"/>',
  stylist: '<path d="M15 7h18v19H15z"/><path d="M6 27h36c3 0 3 7 0 7H6c-3 0-3-7 0-7z"/><path d="M15 21h18v5H15z" opacity=".45"/>',
  storm: '<path d="M13 28a9 9 0 0 1 1-18 12 12 0 0 1 22 2 8 8 0 0 1 0 16z"/><path d="M22 30h10l-7 7h5L18 46l4-9h-5z"/>',
};

export const badgeName = (id: BadgeId): string => t(`badge.${id}`);
export const tierName = (tier: Tier): string => t(`tier.${tier}`);

/** Tier 0 is a badge still to be earned. Hidden from screen readers: whoever shows it says what it is. */
export const medal = (id: BadgeId, tier: Tier, cls = ''): HTMLElement =>
  h('span', { class: `medal tier-${tier} ${cls}`, 'aria-hidden': 'true' }, icon(GLYPHS[id]) as unknown as Node);

/** What the next tier asks, and how far along it is. */
export function progressOf(id: BadgeId, p: Profile, levels: readonly Level[]): { need: string; have: string; part: number; done: boolean } {
  const tier = p.badges[id] ?? 0, done = tier >= 3;
  const at = thresholds(id, levels)[Math.min(2, tier)]!, value = badgeValue(id, p, levels);
  const need = t(`need.${id}`, { n: at });
  if (LESS_IS_MORE.has(id)) {
    // The smaller the better: there is no bar to fill, only a best to beat.
    return { need, have: value < 0 ? '—' : t('yourBest', { n: value }), part: done ? 1 : 0, done };
  }
  return { need, have: `${Math.min(value, at)}/${at}`, part: done ? 1 : Math.min(1, value / at), done };
}

const FEATHER = '<path d="M42 4C22 6 10 18 9 34l-6 9 3 2 6-8c17 1 29-9 30-33z"/><path d="M14 34C22 24 29 17 37 10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>';
export const featherIcon = (): SVGSVGElement => {
  const svg = icon(FEATHER);
  svg.classList.add('feather');
  return svg;
};
