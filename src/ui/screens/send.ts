/** "Challenge": a nickname if wanted, and the link by the share sheet, the clipboard or by hand. */
import { challengeLink, NICK_LENGTH } from '../../ghost/challenge';
import { t } from '../../i18n';
import { h } from '../dom';
import { button, main, type ResultData } from './kit';

/** The last nickname typed, until the page is closed. Never the name of a profile. */
let nick = '';

export function sendCard(send: NonNullable<ResultData['send']>, ducks: number, close: () => void): HTMLElement {
  // The player's words are a value and nothing else: no markup is ever built from them.
  const name = h('input', { type: 'text', maxlength: NICK_LENGTH, placeholder: t('dare.mystery'), autocomplete: 'off', 'data-key': 'nick', oninput: () => { nick = name.value; } });
  name.value = nick;
  const status = h('p', { class: 'send-status', role: 'status' });
  const link = h('input', { type: 'text', class: 'send-link', readonly: '', hidden: '', 'aria-label': t('send.select') });
  const byHand = (url: string) => {
    status.textContent = t('send.select');
    link.hidden = false;
    link.value = url;
    link.focus();
    link.select();
  };
  const copy = (url: string) => {
    // Missing on plain http, refused by some browsers.
    if (!navigator.clipboard) return byHand(url);
    navigator.clipboard.writeText(url).then(() => { status.textContent = t('send.copied'); }, () => byHand(url));
  };
  const share = () => {
    const url = challengeLink(location.origin + location.pathname, { target: { kind: 'level', id: send.level }, run: send.run, nick });
    if (!url) return;
    if (!navigator.share) return copy(url);
    navigator.share({ title: t('title'), text: t('send.text', { n: ducks }), url }).then(
      () => { status.textContent = t('send.sent'); },
      // Closing the sheet is a choice; anything else still has to get the link out.
      (e: unknown) => { if ((e as Error).name !== 'AbortError') copy(url); });
  };
  const title = t(send.back ? 'dare.back' : 'dare');
  return h('div', { class: 'send-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('h3', {}, title),
    h('label', {}, h('span', {}, t('send.nick')), name),
    h('p', { class: 'send-private' }, t('send.private')),
    main(button(t('send.share'), 'primary big', share, { 'data-key': 'share' })),
    status, link,
    button(t('send.close'), 'small', close, { 'data-key': 'close' }));
}
