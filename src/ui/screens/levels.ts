/** Every level of the game, world by world, to play again whichever one likes; and each world's two chests. */
import { t } from '../../i18n';
import { CHEST_IDS, chestNeed, chestPrize, chestState, chestWorld, LEVELS_PER_WORLD, worldStars, WORLDS, type ChestId } from '../../progress';
import { h, icon } from '../dom';
import { button, header, main, pearls, starsText, type Ctx, type View } from './kit';

const CHEST = '<path class="box" d="M6 22h36v18a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z"/><path class="lid" d="M6 22c0-10 6-15 12-15h12c6 0 12 5 12 15z"/><path class="band" d="M6 21h36v5H6z"/><rect class="lock" x="20" y="19" width="8" height="11" rx="2"/>';
/** The boss that stands for a world not built yet. */
const BOSS_OF_WORLD = ['boss-plug', 'boss-grease', 'boss-hairkraken', 'boss-clog'] as const;

export function levels(ctx: Ctx): View {
  const p = ctx.store.profile;
  const built = WORLDS.filter((w) => ctx.levels.some((l) => l.world === w));
  let current: HTMLElement | undefined;

  const row = (id: number) => {
    const level = ctx.levels.find((l) => l.id === id)!, open = id <= p.unlocked, stars = p.stars[String(id)] ?? 0;
    // One dot per way through the level, filled once it has been swum.
    const forks = level.items.flatMap((i) => (i.t === 'fork' ? [i.paths.length] : []))[0] ?? 0;
    const swum = p.paths[String(id)] ?? 0;
    let label = `${t('level')} ${id}: ${t(`level.${id}`)}, ${open ? t('stars', { n: stars }) : t('locked')}`;
    if (open && forks) label += `, ${t('paths', { n: [0, 1, 2].filter((k) => swum & (1 << k)).length, of: forks })}`;
    const b = button(h('span', { class: 'level-row' },
      h('b', { class: 'num' }, String(id)),
      h('span', { class: 'name' }, t(`level.${id}`)),
      open && forks ? h('span', { class: 'ways', 'aria-hidden': 'true' }, ...Array.from({ length: forks }, (_, k) => h('i', { class: swum & (1 << k) ? 'done' : '' }))) : '',
      h('span', { class: 'got', 'aria-hidden': 'true' }, open ? starsText(stars) : '🔒')),
    `level${level.boss ? ' boss' : ''}`, () => ctx.actions.choose(level), { 'aria-label': label, 'data-key': `level:${id}`, ...(open ? {} : { disabled: '' }) });
    if (open) current = b;
    return b;
  };

  const chest = (id: ChestId) => {
    const state = chestState(p, id), need = chestNeed(id), have = worldStars(p, chestWorld(id)), prize = chestPrize(p, id);
    const extra = prize.skin ? t(`skin.${prize.skin}`) : prize.trail ? t(`trail.${prize.trail}`) : '';
    const holds = `${t('price', { n: prize.pearls })}${extra ? ` + ${extra}` : ''}`;
    const words = state === 'open' ? t('chestDone') : state === 'ready' ? t('chestOpen') : `${have}/${need} ★`;
    return button(h('span', {}, icon(CHEST) as unknown as Node, h('b', {}, words), h('small', {}, state === 'open' ? '✔' : holds)),
      `chest ${state}`, () => { if (ctx.store.openChest(id)) ctx.refresh(); },
      { 'aria-label': `${t('chestNeed', { n: need })}. ${words}. ${state === 'open' ? '' : holds}`, 'data-key': `chest:${id}`, ...(state === 'ready' ? {} : { 'aria-disabled': 'true' }) });
  };

  const worlds = built.map((w) => {
    const ids = ctx.levels.filter((l) => l.world === w).map((l) => l.id);
    return h('section', { class: `world world-${w}` },
      h('h3', {}, t(`world.${w}`), h('small', {}, `${worldStars(p, w)}/${LEVELS_PER_WORLD * 3} ★`)),
      ...ids.map(row),
      h('div', { class: 'chests' }, ...CHEST_IDS.filter((c) => chestWorld(c) === w).map(chest)));
  });
  // What does not exist yet shows once, as a shadow of who waits there.
  const coming = WORLDS.find((w) => !built.includes(w));
  const soon = coming
    ? h('section', { class: `world soon world-${coming}` }, ctx.portraits.make(`statue:egg:${BOSS_OF_WORLD[coming - 1]!}`, 'silhouette'),
      h('h3', {}, t(`world.${coming}`), h('small', {}, t('comingSoon'))))
    : null;

  const scroll = h('div', { class: 'scroll' }, ...worlds, ...(soon ? [soon] : []));
  if (current) main(current);
  let frame = requestAnimationFrame(() => {
    ctx.portraits.start();
    // Open at the furthest level reached, not at the top of the list.
    if (current) scroll.scrollTop = current.offsetTop - scroll.offsetTop - scroll.clientHeight / 2;
    frame = 0;
  });
  return {
    cls: 'levels sheet', back: 'journey',
    nodes: [header(t('levels'), () => ctx.go('journey'), pearls(p.pearls)), scroll],
    dispose: () => { cancelAnimationFrame(frame); ctx.portraits.stop(); },
  };
}
