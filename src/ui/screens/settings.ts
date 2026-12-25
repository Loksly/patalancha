import { t } from '../../i18n';
import { beenHome } from '../../progress/slides';
import { NAME_LENGTH, type Settings } from '../../store';
import { h } from '../dom';
import { button, choice, header, playerName, type Ctx, type View } from './kit';

export function settings(ctx: Ctx): View {
  const p = ctx.store.profile, s = p.settings;
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    s[key] = value;
    ctx.store.save();
    ctx.actions.apply();
    ctx.refresh();
  };
  const volume = (key: 'music' | 'sound') => {
    const step = (d: number) => set(key, Math.min(1, Math.max(0, Math.round((s[key] + d) * 5) / 5)));
    return h('div', { class: 'row', role: 'group', 'aria-label': t(key) }, h('span', { class: 'label' }, t(key)), h('div', { class: 'choices' },
      button('−', 'small', () => step(-0.2), { 'aria-label': `${t('quieter')}: ${t(key)}`, 'data-key': `${key}-` }),
      h('span', { class: 'meter', 'aria-live': 'polite', 'aria-label': `${Math.round(s[key] * 100)} %` }, '●'.repeat(Math.round(s[key] * 5)) + '○'.repeat(5 - Math.round(s[key] * 5))),
      button('+', 'small', () => step(0.2), { 'aria-label': `${t('louder')}: ${t(key)}`, 'data-key': `${key}+` })));
  };
  const name = h('input', { type: 'text', maxlength: NAME_LENGTH, value: p.name, placeholder: playerName(ctx, p.id), 'aria-label': t('name'), autocomplete: 'off', 'data-key': 'name' });
  name.addEventListener('change', () => ctx.store.rename(name.value));

  let armed = false;
  const remove = button(t('remove'), 'small danger', () => {
    if (!armed) { armed = true; remove.textContent = t('confirmRemove'); return; }
    ctx.store.remove(p.id);
    ctx.actions.apply();
    ctx.go('who');
  });
  const note = h('p', { class: 'note', role: 'status', 'aria-live': 'polite' });
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: '' });
  file.addEventListener('change', () => {
    const picked = file.files?.[0];
    if (!picked) return;
    void picked.text().then((text) => {
      const ok = ctx.store.import(text);
      // Success redraws the screen with the imported profiles, so the note goes with it.
      if (ok) { ctx.actions.apply(); ctx.go('who'); }
      else note.textContent = t('importFailed');
    });
    file.value = '';
  });
  const download = () => {
    const link = h('a', { href: URL.createObjectURL(new Blob([ctx.store.export()], { type: 'application/json' })), download: 'patalancha.json' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  return {
    cls: 'settings sheet', back: 'home',
    nodes: [
      header(t('settings'), () => ctx.go('home')),
      h('div', { class: 'scroll' },
        h('div', { class: 'row' }, h('span', { class: 'label' }, t('profile')), h('div', { class: 'choices' }, name)),
        choice(t('difficulty'), [['splash', t('splash')], ['normal', t('normal')], ['storm', t('storm')]], p.difficulty, (v) => { p.difficulty = v; ctx.store.save(); ctx.refresh(); }),
        volume('music'), volume('sound'),
        choice(t('vibration'), [[true, t('on')], [false, t('off')]], s.vibration, (v) => set('vibration', v)),
        choice(t('quality'), [['auto', t('auto')], ['low', t('low')], ['medium', t('medium')], ['high', t('high')]], s.quality, (v) => set('quality', v)),
        choice(t('language'), [['auto', t('auto')], ['es', 'Español'], ['en', 'English']], s.lang, (v) => set('lang', v)),
        choice(t('motion'), [['auto', t('auto')], ['reduced', t('reduced')], ['full', t('full')]], s.motion, (v) => set('motion', v)),
        h('div', { class: 'actions' },
          button(t('who'), 'small', () => ctx.go('who')),
          button(t('exportSave'), 'small', download),
          button(t('importSave'), 'small', () => file.click()),
          button(t('about'), 'small', () => ctx.go('about')),
          remove),
        file, note),
    ],
  };
}

export function about(ctx: Ctx): View {
  return {
    cls: 'about sheet', back: 'settings',
    nodes: [
      header(t('about'), () => ctx.go('settings')),
      h('div', { class: 'scroll' },
        h('h3', {}, t('title')), h('p', {}, t('aboutText')), h('p', {}, t('license')),
        h('p', {}, h('a', { class: 'btn small', href: 'https://github.com/Loksly/patalancha', target: '_blank', rel: 'noopener' }, t('source'))),
        // Only for whoever has been there.
        ...(beenHome(ctx.store.profile, ctx.levels) ? [h('p', {}, button(t('finale.again'), 'small', ctx.actions.finale))] : []),
        h('p', { class: 'note' }, t('version', { v: __VERSION__ }))),
    ],
  };
}
