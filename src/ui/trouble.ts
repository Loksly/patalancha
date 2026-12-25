/** What the player is told when the browser cannot draw the game, or stops drawing it. */
import { t } from '../i18n';
import { h } from './dom';
import { button, main } from './screens/kit';

/** `none`: there were never any graphics. `lost`: the browser took them back, which phones do to save memory. */
export function troubleCard(kind: 'none' | 'lost'): HTMLElement {
  const title = t(`graphics.${kind}`), again = main(button(t('graphics.again'), 'primary', () => location.reload(), { 'data-key': 'again' }));
  requestAnimationFrame(() => again.focus());
  return h('div', { class: 'veil trouble' },
    h('div', { class: 'send-card', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': title }, h('h3', {}, title), h('p', {}, t(`graphics.${kind}.why`)), again));
}
