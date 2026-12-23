/** Start, pause and result. Deliberately small: the full menus arrive with profiles. */
import type { Difficulty, Level } from '../sim';
import { t } from '../i18n';
import { h } from './dom';

export interface ResultData { won: boolean; stars: number; score: number; pearls: number; ducks: number; hasNext: boolean }
export interface ScreenActions {
  play: (level: number) => void; resume: () => void; retry: () => void; next: () => void; menu: () => void;
  difficulty: (d: Difficulty) => void;
}

export class Screens {
  readonly root = h('div', { class: 'screens' });
  private counter = 0;
  constructor(private readonly actions: ScreenActions, private readonly levels: Level[]) {}

  hide(): void { cancelAnimationFrame(this.counter); this.root.replaceChildren(); }
  get open(): boolean { return this.root.childElementCount > 0; }

  private panel(cls: string, ...children: Node[]): void {
    this.hide();
    this.root.append(h('div', { class: `screen ${cls}` }, h('div', { class: 'panel' }, ...children)));
    this.root.querySelector<HTMLButtonElement>('[data-main]')?.focus({ preventScroll: true });
  }

  private button(label: string, cls: string, onclick: () => void, main = false): HTMLButtonElement {
    const b = h('button', { class: `btn ${cls}`, type: 'button', onclick }, label);
    if (main) b.dataset.main = '';
    return b;
  }

  start(unlocked: number, difficulty: Difficulty, best: (level: number) => number): void {
    const next = Math.min(unlocked, this.levels.length);
    const levels = this.levels.map((l) => {
      const stars = best(l.id);
      const b = h('button', { class: `btn level${l.id === next ? ' on' : ''}`, type: 'button', 'aria-label': `${t('level')} ${l.id}: ${t(`level.${l.id}`)}`, title: t(`level.${l.id}`), onclick: () => this.actions.play(l.id) },
        h('b', {}, String(l.id)), h('small', {}, '★'.repeat(stars) + '☆'.repeat(3 - stars)));
      return b;
    });
    const modes = (['splash', 'normal', 'storm'] as const).map((d) => {
      const b = this.button(t(d), `mode${d === difficulty ? ' on' : ''}`, () => {
        this.actions.difficulty(d);
        for (const m of modes) { m.classList.toggle('on', m === b); m.setAttribute('aria-pressed', String(m === b)); }
      });
      b.setAttribute('aria-pressed', String(d === difficulty));
      return b;
    });
    this.panel('start',
      h('h1', {}, t('title')), h('p', {}, t('subtitle')),
      this.button(`▶  ${t('play')}`, 'primary big', () => this.actions.play(next), true),
      h('div', { class: 'levels' }, ...levels),
      h('div', { class: 'modes', role: 'group', 'aria-label': t('difficulty') }, ...modes));
  }

  pause(): void {
    this.panel('pause', h('h2', {}, t('pause')),
      this.button(t('resume'), 'primary big', this.actions.resume, true),
      this.button(t('retry'), 'big', this.actions.retry),
      this.button(t('menu'), 'big', this.actions.menu));
  }

  result(r: ResultData): void {
    const stars = h('div', { class: 'stars', role: 'img', 'aria-label': t('stars', { n: r.stars }) },
      ...[0, 1, 2].map((i) => h('span', { class: i < r.stars ? 'got' : '', style: `animation-delay:${0.25 + i * 0.25}s` }, '★')));
    const score = h('b', {}, '0');
    const main = r.won && r.hasNext
      ? this.button(t('next'), 'primary big', this.actions.next, true)
      : this.button(t('retry'), 'primary big', this.actions.retry, true);
    this.panel(`result ${r.won ? 'won' : 'lost'}`,
      h('h2', { 'aria-live': 'polite' }, t(r.won ? 'won' : 'lost')),
      r.won ? stars : h('p', {}, t('lostHint')),
      h('div', { class: 'stats' },
        h('div', {}, h('small', {}, t('score')), score),
        h('div', {}, h('small', {}, t('ducks')), h('b', {}, String(r.ducks))),
        h('div', {}, h('small', {}, t('pearls')), h('b', {}, String(r.pearls)))),
      main,
      ...(r.won && r.hasNext ? [this.button(t('retry'), 'big', this.actions.retry)] : []),
      this.button(t('menu'), 'big', this.actions.menu));
    const started = performance.now();
    const count = (now: number) => {
      const u = Math.min(1, (now - started) / 1100);
      score.textContent = String(Math.round(r.score * (1 - (1 - u) ** 3)));
      if (u < 1) this.counter = requestAnimationFrame(count);
    };
    this.counter = requestAnimationFrame(count);
  }
}
