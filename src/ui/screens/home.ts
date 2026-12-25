import { t } from '../../i18n';
import { dayKey, place, RANKS, waveOf, WAVE_OPENS } from '../../progress';
import { themeOf } from '../../levels/courses';
import { duckKey } from '../../render/portraits';
import { h, icon, ICONS } from '../dom';
import { badgeName, medal } from '../medals';
import { welcome } from './celebrate';
import { button, main, pearls, playerName, WORN, type Ctx, type View } from './kit';

export function home(ctx: Ctx): View {
  const p = ctx.store.profile, here = place(p.feathers), name = playerName(ctx, p.id);
  const rank = t(`rank.${RANKS[here.rank]!}`);

  // The card: the duck as the rank makes it, in that rank's frame, and by the name the badges worn.
  const frame = h('span', { class: `framed rank-${here.rank}` });
  const worn = p.shown.map((id) => medal(id, p.badges[id]!));
  // The empty places show once there is a badge to put in them.
  const some = Object.keys(p.badges).length > 0;
  const empty = Array.from({ length: WORN - worn.length }, () => h('span', { class: 'medal slot', 'aria-hidden': 'true' }));
  const wornNames = p.shown.map(badgeName).join(', ');
  const card = h('div', { class: 'player-card' },
    button(frame, 'frame-button', () => ctx.go('journey'), { 'aria-label': `${t('journey')}: ${rank}, ${t('tileN', { n: here.tile })}`, 'data-key': 'frame' }),
    h('div', { class: 'card-lines' },
      h('div', { class: 'card-row' },
        button(h('span', { class: 'clip' }, name), 'chip', () => ctx.go('who'), { 'aria-label': `${t('who')} ${name}` }),
        button(icon(ICONS.gear), 'gear', () => ctx.go('settings'), { 'aria-label': t('settings'), 'data-key': 'gear' })),
      h('div', { class: 'card-row' },
        ...(some
          ? [button(h('span', { class: 'worn-row' }, ...worn, ...empty), 'worn-button', () => ctx.go('showcase'),
            { 'aria-label': wornNames ? t('wornList', { list: wornNames }) : t('wornNone'), 'data-key': 'worn' })]
          : []),
        pearls(p.pearls))));

  // The wave of the day shares its row with the journey: the menu has no height to spare.
  const today = waveOf(dayKey(new Date()));
  const best = p.wave?.date === today.date ? p.wave.run.n : undefined;
  const wave = p.unlocked >= WAVE_OPENS
    ? button(h('span', {}, h('b', {}, t('wave')), h('small', {}, `${t(`theme.${themeOf(today.seed)}`)}${best === undefined ? '' : ` · ${best}`}`)),
      `tile wave-tile${p.days.includes(today.date) ? ' done' : ''}`, () => ctx.go('wave'), { 'data-key': 'wave' })
    : null;

  // The river opens once the plug is out; a run left half way says where.
  const river = ctx.levels.some((l) => l.boss === 'plug' && p.stars[String(l.id)])
    ? button(h('span', {}, h('b', {}, t(p.river.run ? 'river.resume' : 'river.title')), h('small', {}, p.river.run ? t('river.stretchN', { n: p.river.run.stretch + 1 }) : p.river.best.safe ? t('river.safe', { n: p.river.best.safe }) : t('river.new'))),
      'tile river-tile', () => ctx.go('river'), { 'data-key': 'river' })
    : null;

  const panel = h('div', { class: 'home-main' },
    card,
    h('h1', {}, t('title')), h('p', { class: 'tagline' }, t('subtitle')),
    main(button(`▶  ${t('play')}`, 'primary big', ctx.actions.next, { 'data-key': 'play' })),
    h('div', { class: `roads${wave ? ' two' : ''}` },
      button(h('span', {}, h('b', {}, t('journey')), h('small', {}, `${rank} · ${t('tileN', { n: here.tile })}`)), 'tile journey-tile', () => ctx.go('journey')),
      ...(wave ? [wave] : []),
      ...(river ? [river] : [])),
    h('div', { class: 'tiles' },
      button(t('wardrobe'), 'tile', () => ctx.go('wardrobe')),
      button(t('levels'), 'tile', () => ctx.go('levels')),
      button(t('showcase'), 'tile', () => ctx.go('showcase')),
      button(t('records'), 'tile', () => ctx.go('records'))),
    ...(ctx.update
      ? [h('div', { class: 'update', role: 'status' }, h('span', {}, t('update.ready')), button(t('update.now'), 'small primary', ctx.update, { 'data-key': 'update' }))]
      : []));

  const layer = p.welcome
    ? welcome(ctx, (see) => {
      p.welcome = false;
      ctx.store.save();
      if (see) ctx.go('journey');
      else ctx.go('home');
    })
    : null;
  if (layer) {
    panel.inert = true;
    // The greeting takes the focus, not the Play button under it.
    delete panel.querySelector<HTMLElement>('[data-main]')!.dataset.main;
  }

  // The portrait waits a moment: the menu and the models of the game come first.
  const key = duckKey(here.rank, p.skin);
  const portrait = () => {
    frame.append(ctx.portraits.make(key));
    ctx.portraits.start();
  };
  let draw: ReturnType<typeof setTimeout> | undefined;
  if (layer || ctx.portraits.has(key)) portrait();
  else draw = setTimeout(portrait, 700);
  return {
    cls: 'home',
    nodes: [panel],
    over: layer ?? undefined,
    back: layer ? () => layer.querySelector<HTMLButtonElement>('[data-key="later"]')!.click() : undefined,
    dispose: () => { clearTimeout(draw); ctx.portraits.stop(); },
  };
}

export function who(ctx: Ctx): View {
  const { profiles, active } = ctx.store.data;
  const cards = profiles.map((p) => {
    const b = button(h('span', {}, h('b', {}, playerName(ctx, p.id)), h('small', {}, `${t('level')} ${p.unlocked} · ${Object.values(p.stars).reduce((a, c) => a + c, 0)} ★`)),
      `card${p.id === active ? ' on' : ''}`, () => { ctx.store.select(p.id); ctx.actions.apply(); ctx.go('home'); });
    return p.id === active ? main(b) : b;
  });
  if (profiles.length < 6) cards.push(button(`＋ ${t('newPlayer')}`, 'card', () => { ctx.store.add(''); ctx.actions.apply(); ctx.go('settings'); }));
  return { cls: 'who', back: 'home', nodes: [h('h2', {}, t('who')), h('div', { class: 'cards' }, ...cards)] };
}
