import { t } from '../../i18n';
import { SKIN_PRICE, SKINS, TRAIL_PRICE, TRAILS, type SkinId, type TrailId } from '../../store';
import { h } from '../dom';
import { button, header, pearls, type Ctx, type View } from './kit';

let tab: 'skins' | 'trails' = 'skins';
/** What is being looked at, which need not be owned yet. */
let looking: { skin: SkinId; trail: TrailId } | null = null;

export function wardrobe(ctx: Ctx): View {
  const p = ctx.store.profile;
  const look = looking ?? { skin: p.skin, trail: p.trail };
  ctx.actions.preview(look);
  const item = <T extends SkinId | TrailId>(id: T, kind: 'skin' | 'trail', owned: boolean, price: number, wear: () => boolean) => {
    const on = (kind === 'skin' ? p.skin : p.trail) === id, seen = (kind === 'skin' ? look.skin : look.trail) === id;
    return button(
      h('span', {}, h('b', {}, t(`${kind}.${id}`)), h('small', {}, on ? `✔ ${t('wear')}` : owned ? '' : t('price', { n: price }))),
      `item${on ? ' on' : ''}${seen ? ' seen' : ''}${owned ? '' : ' shop'}`, () => {
        // Pressing an item tries it on; spending pearls always takes the buy button.
        looking = { ...look, [kind]: id };
        if (owned) wear();
        ctx.refresh();
      }, { 'data-key': `${kind}:${id}` });
  };
  /** What to do with the thing being tried on, when it is not owned yet. */
  const offer = (owned: boolean, price: number, buy: () => boolean) => {
    if (owned) return null;
    const short = price - p.pearls;
    return short > 0 ? h('p', { class: 'note', role: 'status' }, t('needPearls', { n: short }))
      : button(h('span', {}, t('buy', { n: price })), 'primary buy', () => { buy(); ctx.refresh(); }, { 'data-key': 'buy' });
  };
  const tabs = (['skins', 'trails'] as const).map((name) => button(t(name), `small${tab === name ? ' on' : ''}`, () => { tab = name; ctx.refresh(); }, { 'aria-pressed': String(tab === name), 'data-key': name }));
  const items = tab === 'skins'
    ? SKINS.map((id) => item(id, 'skin', p.skins.includes(id), SKIN_PRICE[id], () => ctx.store.wearSkin(id)))
    : TRAILS.map((id) => item(id, 'trail', p.trails.includes(id), TRAIL_PRICE[id], () => ctx.store.wearTrail(id)));
  const deal = tab === 'skins'
    ? offer(p.skins.includes(look.skin), SKIN_PRICE[look.skin], () => ctx.store.wearSkin(look.skin))
    : offer(p.trails.includes(look.trail), TRAIL_PRICE[look.trail], () => ctx.store.wearTrail(look.trail));
  const leave = () => { looking = null; ctx.go('home'); };
  return {
    cls: 'wardrobe', back: leave,
    nodes: [
      header(t('wardrobe'), leave, pearls(p.pearls)),
      h('div', { class: 'stage-gap' }),
      h('div', { class: 'drawer' }, h('div', { class: 'choices' }, ...tabs), h('div', { class: 'deal' }, ...(deal ? [deal] : [])), h('div', { class: 'scroll items' }, ...items)),
    ],
    dispose: () => ctx.actions.preview(null),
  };
}
