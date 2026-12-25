/** Progress, score, formation, avalanche and pause: thumbs at the bottom, information at the top. */
import { avalancheNeed, clingAt, CLOG_RAGE, finalScore, type Formation, type Game } from '../sim';
import { t } from '../i18n';
import { h, icon, ICONS } from './dom';
import type { BadgeId } from '../progress/badges';
import { badgeName, medal } from './medals';

export interface HudActions { formation: (f: Formation) => void; avalanche: () => void; pause: () => void }

export class Hud {
  readonly root: HTMLElement;
  private readonly fill = h('i');
  private readonly score = h('b', {}, '0');
  private readonly combo = h('span', { class: 'combo' });
  private readonly pearls = h('b', {}, '0');
  private readonly forms: HTMLButtonElement[];
  private readonly wave: HTMLButtonElement;
  private readonly tip = h('div', { class: 'tip', role: 'status', 'aria-live': 'polite' });
  private readonly cache = new Map<string, string>();
  /** The badge just earned, at the side and out of the way of the channel. */
  private readonly notice = h('div', { class: 'earned', role: 'status', 'aria-live': 'polite', hidden: '' });
  private readonly earned: [BadgeId, 1 | 2 | 3][] = [];
  private noticeTimer?: ReturnType<typeof setTimeout>;
  private readonly bossName = h('b');
  private readonly bossLife = h('i');
  private readonly bossTrack = h('span', {}, this.bossLife);
  private readonly boss = h('div', { class: 'boss-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', hidden: '' }, this.bossName, this.bossTrack);

  constructor(actions: HudActions) {
    // Pointer events act on press: a runner cannot wait for the finger to lift.
    const press = (button: HTMLButtonElement, act: () => void) => {
      button.addEventListener('pointerdown', (e) => { e.preventDefault(); act(); });
      button.addEventListener('click', (e) => { if (e.detail === 0) act(); });
    };
    this.forms = (['wedge', 'line', 'file'] as const).map((name, i) => {
      const b = h('button', { class: 'btn form', type: 'button', 'aria-label': t(name), title: t(name) }, icon(ICONS[name]) as unknown as Node, h('small', {}, t(name)));
      press(b, () => actions.formation(i as Formation));
      return b;
    });
    this.wave = h('button', { class: 'btn wave', type: 'button', 'aria-label': t('avalanche') }, icon(ICONS.wave) as unknown as Node, h('small', {}, t('avalanche')));
    press(this.wave, actions.avalanche);
    const pause = h('button', { class: 'btn pause-button', type: 'button', 'aria-label': t('pause'), onclick: actions.pause }, icon(ICONS.pause) as unknown as Node);
    this.root = h('div', { class: 'hud', hidden: '' },
      h('div', { class: 'top' },
        h('div', { class: 'score' }, this.score, this.combo),
        h('div', { class: 'purse' }, h('i', { class: 'pearl-icon' }), this.pearls),
        pause),
      this.tip,
      this.boss,
      this.notice,
      h('div', { class: 'progress', role: 'progressbar', 'aria-label': t('level') }, this.fill),
      h('div', { class: 'forms' }, ...this.forms),
      this.wave);
  }

  show(visible: boolean): void { this.root.hidden = !visible; }

  /** Several at once take turns. */
  medal(id: BadgeId, tier: 1 | 2 | 3): void {
    this.earned.push([id, tier]);
    if (this.noticeTimer === undefined) this.nextNotice();
  }

  private nextNotice(): void {
    const next = this.earned.shift();
    this.notice.hidden = !next;
    this.noticeTimer = undefined;
    if (!next) return;
    this.notice.replaceChildren(medal(next[0], next[1]), h('b', {}, badgeName(next[0])));
    this.noticeTimer = setTimeout(() => this.nextNotice(), 2600);
  }

  private set(key: string, value: string, apply: (v: string) => void): void {
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    apply(value);
  }

  update(game: Game): void {
    const f = game.flock;
    this.set('progress', Math.min(100, (f.s / game.level.length) * 100).toFixed(1), (v) => this.fill.style.width = `${v}%`);
    this.set('score', String(finalScore(game)), (v) => this.score.textContent = v);
    this.set('combo', game.combo >= 1.5 ? `${t('combo')} ×${game.combo.toFixed(1)}` : '', (v) => this.combo.textContent = v);
    this.set('pearls', String(game.pearlCount), (v) => this.pearls.textContent = v);
    this.set('form', String(f.formation), () => this.forms.forEach((b, i) => { b.classList.toggle('on', i === f.formation); b.setAttribute('aria-pressed', String(i === f.formation)); }));
    const charge = game.charge / avalancheNeed(game);
    this.set('charge', charge.toFixed(2), (v) => this.wave.style.setProperty('--charge', v));
    this.set('ready', String(charge >= 1), (v) => this.wave.classList.toggle('ready', v === 'true'));
    const boss = game.boss;
    const fighting = !!boss && boss.mood !== 'waiting' && boss.mood !== 'beaten';
    this.set('boss', fighting ? boss.id : '', (v) => {
      this.boss.hidden = !v;
      if (!v) return;
      this.bossName.textContent = t(`boss.${v}`);
      this.boss.setAttribute('aria-label', t(`boss.${v}`));
      // The notches: where it loses its temper and, for the last one, where it holds on.
      const last = v === 'clog';
      this.boss.classList.toggle('two', last);
      this.bossTrack.style.setProperty('--rage', `${(last ? CLOG_RAGE : 0.5) * 100}%`);
      if (last) this.bossTrack.style.setProperty('--cling', `${clingAt(game) * 100}%`);
    });
    if (fighting) {
      this.set('bossLife', Math.max(0, (boss.hp / boss.max) * 100).toFixed(1), (v) => { this.bossLife.style.width = `${v}%`; this.boss.setAttribute('aria-valuenow', String(Math.round(Number(v)))); });
      this.set('bossPhase', String(boss.phase), (v) => this.boss.classList.toggle('angry', v === '2'));
    }
    let tip = '';
    for (const sign of game.level.tips ?? []) if (f.s >= sign.s && f.s < sign.s + 30) tip = sign.key;
    // The first thing the last boss throws says what to do with it.
    if (boss?.id === 'clog' && boss.thrown === 1 && boss.junk.length) tip = 'tip.junk';
    this.set('tip', tip, (v) => { this.tip.textContent = v ? t(v) : ''; this.tip.classList.toggle('on', !!v); });
  }

  reset(): void { clearTimeout(this.noticeTimer); this.noticeTimer = undefined; this.earned.length = 0; this.notice.hidden = true; this.cache.clear(); this.tip.classList.remove('on'); this.boss.hidden = true; }
}
