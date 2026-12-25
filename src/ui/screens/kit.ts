/** What every screen is built from. */
import type { Target } from '../../ghost/challenge';
import type { Recording } from '../../ghost/recording';
import type { Medal } from '../../progress';
import type { Portraits } from '../../render/portraits';
import type { Level } from '../../sim/types';
import type { SkinId, Store, TrailId } from '../../store';
import type { Door } from '../../store/river';
import { t } from '../../i18n';
import { h } from '../dom';

export type ScreenName = 'who' | 'home' | 'journey' | 'levels' | 'prep' | 'wardrobe' | 'records' | 'showcase' | 'settings' | 'about' | 'pause' | 'result' | 'challenge' | 'slide' | 'drain' | 'wave' | 'river' | 'lock' | 'riverEnd' | 'finale';

export interface ResultData { level: number; won: boolean; stars: number; score: number; pearls: number; ducks: number; record: boolean; from: number; to: number; medals: Medal[]; /** Set when the run was the wave of the day. */ wave?: { prize: boolean }; /** The ghost raced, if any. */ rival?: { id: string; own: boolean; /** Whoever is not a profile of this device. */ name?: string; ducks: number; score: number; stale: boolean }; /** A won run that can be sent as a challenge; `back` when it answers one. */ send?: { target: Target; run: Recording; back: boolean } }

export interface SlideData { rings: number; of: number; best: number; pearls: number; ducks: number; from: number; to: number; medals: Medal[] }

/** A lock reached: what is safe and the two doors to choose between. */
export interface LockData { stretch: number; safe: number; doors: Door[]; harder: boolean; pick: (door: Door) => void }

export interface RiverEndData { safe: number; stretches: number; pearls: number; feathers: number; record: boolean; arrived: boolean; picks: readonly Door[]; from: number; to: number; medals: Medal[] }

/** A challenge received, as its card shows it. */
export interface Dare { level: Level; run: Recording; nick: string; stale: boolean }

export interface AppActions {
  /** Play whatever run comes next on the journey. */
  next: () => void;
  /** Go to a level: through the preparation screen when there is something to prepare. */
  choose: (level: Level) => void;
  play: (level: Level) => void;
  /** Take the slide that is due. */
  ride: () => void;
  /** The scene behind the last page, framed clear of what `words` and `head` cover; null puts it away. */
  showFinale: (words: HTMLElement | null, head?: HTMLElement) => void;
  leaveFinale: (to: 'journey' | 'river') => void;
  /** See the end again. */
  finale: () => void;
  /** Play today's wave. */
  surf: () => void;
  resume: () => void;
  retry: () => void;
  /** Play the challenge received. */
  accept: () => void;
  menu: () => void;
  /** Into the river: the one left half way, or a new one, which closes and pays it. */
  river: (fresh: boolean) => void;
  /** Whether what is paused is a stretch of the river, which cannot be run again from there. */
  riding: () => boolean;
  /** A setting or the active profile changed. */
  apply: () => void;
  /** What the wardrobe shows on the duck; null leaves it. */
  preview: (look: { skin: SkinId; trail: TrailId } | null) => void;
}

/** How many medals the home screen wears. */
export const WORN = 3;

export interface Ctx {
  store: Store;
  levels: Level[];
  actions: AppActions;
  portraits: Portraits;
  /** Whose ghost was picked for each level this session. */
  picks: Map<number, string>;
  go: (name: ScreenName, level?: Level) => void;
  refresh: () => void;
  update?: () => void;
}

export interface View {
  cls: string;
  nodes: Node[];
  /** A layer over the whole screen: a dialog or a celebration. Outside the panel, which animates. */
  over?: Node;
  /** Where Escape and the back button lead. */
  back?: ScreenName | (() => void);
  dispose?: () => void;
}

export function button(label: string | Node, cls: string, onclick: () => void, attrs: Record<string, unknown> = {}): HTMLButtonElement {
  return h('button', { class: `btn ${cls}`, type: 'button', onclick, ...attrs }, label);
}

export const main = <T extends HTMLElement>(el: T): T => { el.dataset.main = ''; return el; };

/**
 * Title row with the way back, and whatever belongs at the right end of it.
 * `aside`: more of the title, for a phone on its side, where it has no line of its own.
 */
export function header(title: string, onBack: () => void, right?: Node, aside?: string): HTMLElement {
  return h('header', {}, button('‹', 'back', onBack, { 'aria-label': t('back') }), h('h2', {}, title, ...(aside ? [h('small', { class: 'aside' }, aside)] : [])), right ?? h('span', { class: 'spacer' }));
}

export const pearls = (n: number): HTMLElement => h('span', { class: 'balance', 'aria-label': `${n} ${t('pearls')}` }, h('i', { class: 'pearl-icon' }), String(n));

export const starsText = (n: number): string => '★'.repeat(n) + '☆'.repeat(3 - n);

export const playerName = (ctx: Ctx, id: string): string => {
  const i = ctx.store.data.profiles.findIndex((p) => p.id === id), p = ctx.store.data.profiles[i];
  return p?.name || t('player', { n: i + 1 });
};

/** A row of exclusive choices. */
export function choice<T extends string | boolean>(label: string, options: [T, string][], value: T, pick: (v: T) => void): HTMLElement {
  return h('div', { class: 'row', role: 'group', 'aria-label': label }, h('span', { class: 'label' }, label), h('div', { class: 'choices' },
    ...options.map(([v, text]) => button(text, `small${v === value ? ' on' : ''}`, () => pick(v), { 'aria-pressed': String(v === value), 'data-key': `${label}:${String(v)}` }))));
}
