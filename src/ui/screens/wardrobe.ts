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
  const note = h('p', { class: 'note', role: 'status', 'aria-live': 'polite' });
  const item = <T extends SkinId | TrailId>(id: T, kind: 'skin' | 'trail', owned: boolean, price: number, wear: () => boolean) => {
    const on = (kind === 'skin' ? p.skin : p.trail) === id, seen = (kind === 'skin' ? look.skin : look.trail) === id;
    return button(
      h('span', {}, h('b', {}, t(`${kind}.${id}`)), h('small', {}, on ? `✔ ${t('wear')}` : owned ? '' : t('price', { n: price }))),
      `item${on ? ' on' : ''}${seen ? ' seen' : ''}${owned ? '' : ' shop'}`, () => {
        // First look at it; a second press buys what is not owned yet.
        if (!owned && !seen) { looking = { ...look, [kind]: id }; ctx.refresh(); return; }
        looking = { ...look, [kind]: id };
        if (wear()) ctx.refresh();
        else note.textContent = t('needPearls', { n: price - p.pearls });
      }, { 'data-key': `${kind}:${id}` });
  };
  const tabs = (['skins', 'trails'] as const).map((name) => button(t(name), `small${tab === name ? ' on' : ''}`, () => { tab = name; ctx.refresh(); }, { 'aria-pressed': String(tab === name), 'data-key': name }));
  const items = tab === 'skins'
    ? SKINS.map((id) => item(id, 'skin', p.skins.includes(id), SKIN_PRICE[id], () => ctx.store.wearSkin(id)))
    : TRAILS.map((id) => item(id, 'trail', p.trails.includes(id), TRAIL_PRICE[id], () => ctx.store.wearTrail(id)));
  const leave = () => { looking = null; ctx.go('home'); };
  return {
    cls: 'wardrobe', back: leave,
    nodes: [
      header(t('wardrobe'), leave, pearls(p.pearls)),
      h('div', { class: 'stage-gap' }),
      h('div', { class: 'drawer' }, h('div', { class: 'choices' }, ...tabs), note, h('div', { class: 'scroll items' }, ...items)),
    ],
    dispose: () => ctx.actions.preview(null),
  };
}
