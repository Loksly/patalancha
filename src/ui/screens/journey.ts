/**
 * The journey: a winding channel of numbered floating tiles, one landscape per rank, with the player's duck
 * on its own tile. Everything that moves here moves by transform or opacity, and stops with the screen.
 */
import { t } from '../../i18n';
import { duckKey, type PortraitKey } from '../../render/portraits';
import { LAST_RANK, LEGEND_START, place, rankOfTile, RANKS, tileNumber, TILES_PER_RANK, type Place } from '../../progress';
import { h, icon, ICONS } from '../dom';
import { featherIcon } from '../medals';
import { button, header, main, playerName, type Ctx, type View } from './kit';

/** Pixels between tiles, and the room each landscape opens with, for its name. */
const STEP = 104, HEAD = 150;
/** The road starts a little before its first landscape, so the first tile clears the dock. */
const FOOT = 170;
/** Where the channel is, from -1 to 1 across, at `height` pixels from the start of the road. */
const bend = (height: number): number => Math.sin((height / STEP) * 0.78 - 0.4);
/** Legend never ends: only this much of it is laid out, around where the duck is. */
const LEGEND_BEHIND = 30, LEGEND_AHEAD = 6;
const SPARKS = 10;

/** `head`: pixels before the first tile. */
interface Land { rank: number; first: number; count: number; base: number; head: number; height: number }

/** The landscapes laid out for a player standing on `here`: everything up to the one after theirs. */
function lands(here: Place): Land[] {
  const out: Land[] = [];
  let base = 0;
  for (let rank = 0; rank <= Math.min(LAST_RANK, here.rank + 1); rank++) {
    let first = rank * TILES_PER_RANK, count = TILES_PER_RANK;
    if (rank === LAST_RANK) {
      const on = Math.max(0, here.index - LEGEND_START);
      const from = Math.max(0, on - LEGEND_BEHIND);
      first = LEGEND_START + from;
      count = Math.max(TILES_PER_RANK, on - from + LEGEND_AHEAD);
    }
    const head = rank ? HEAD : HEAD + FOOT, height = head + count * STEP;
    out.push({ rank, first, count, base, head, height });
    base += height;
  }
  return out;
}

/** What floats beside the channel in each landscape, and whose statues stand there. */
const SCENERY: readonly { statues: string[]; things: string[] }[] = [
  { statues: ['duck-classic', 'boss-plug'], things: ['soap', 'duckling', 'ring', 'bottle', 'sponge', 'bomb', 'foam'] },
  { statues: ['duck-pirate', 'boss-plug'], things: ['candle', 'bluesoap', 'duckling', 'candle', 'foam', 'shampoo'] },
  { statues: ['duck-chef', 'boss-grease'], things: ['plates', 'lemon', 'mug', 'pot', 'lemon'] },
  { statues: ['duck-viking', 'boss-grease'], things: ['pot', 'mug', 'plates', 'lemon', 'candle'] },
  { statues: ['patosaurio', 'boss-hairkraken', 'duck-flamenco'], things: ['flamingo', 'palm', 'ring', 'palm', 'toybox'] },
  { statues: ['duck-unicorn', 'boss-hairkraken'], things: ['flamingo', 'magenta', 'palm', 'ring', 'magenta'] },
  { statues: ['duck-punk', 'boss-clog'], things: ['pipe', 'mushroom', 'gunk', 'pipe', 'mushroom', 'mold'] },
  { statues: ['duck-wizard', 'boss-clog', 'duck-astronaut'], things: ['cloud', 'cloud', 'cloud', 'foam'] },
];

/** A little water slide: a ladder, the bend of the tube and the water at its foot. */
const SLIDE = '<path d="M10 44V10M20 44V10M10 20h10M10 31h10" fill="none" stroke="#14104a" stroke-width="4" stroke-linecap="round"/><path d="M14 10C34 6 20 34 44 36" fill="none" stroke="#14104a" stroke-width="13" stroke-linecap="round"/><path d="M15 10C34 7 20 34 43 36" fill="none" stroke="#ff3f6c" stroke-width="7" stroke-linecap="round"/><path d="M30 45q4-4 8 0t8 0" fill="none" stroke="#1697d6" stroke-width="4" stroke-linecap="round"/>';

const svg = (tag: string, attrs: Record<string, string>): SVGElement => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

/** The water and its two inflatable rims, one stretch per landscape, drawn from a single line. */
function channel(land: Land): SVGElement {
  const out = svg('svg', { class: 'canal', viewBox: `-1 0 2 ${land.height}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  let d = '';
  for (let y = -24; y <= land.height + 24; y += 12) d += `${d ? 'L' : 'M'}${bend(land.base + y).toFixed(3)} ${land.height - y}`;
  for (const cls of ['shade', 'rim', 'stripe', 'lip', 'water', 'deep', 'shine']) out.append(svg('path', { class: cls, d }));
  return out;
}

/** How many times the journey has been opened: the captain does not talk every time. */
let visits = 0;
const SAYINGS = 10;

export function journey(ctx: Ctx): View {
  const p = ctx.store.profile, portraits = ctx.portraits;
  const seen = Math.min(p.seen, p.feathers), gained = p.feathers - seen;
  const here = place(p.feathers), before = place(seen);
  const arriving = gained > 0;
  if (p.seen !== p.feathers) { p.seen = p.feathers; ctx.store.save(); }
  const calm = document.body.classList.contains('calm');
  const shown = lands(here);
  /** Height of the centre of a tile above the start of the road. */
  const heightOf = (index: number): number => {
    const land = shown.find((l) => l.rank === rankOfTile(index))!;
    // A tile older than the legend laid out stands at its first one.
    return land.base + land.head + Math.max(0, index - land.first) * STEP + STEP / 2;
  };
  const at = (el: HTMLElement, x: string, bottom: number): HTMLElement => {
    el.style.left = x;
    el.style.bottom = `${bottom}px`;
    return el;
  };
  const along = (k: number): string => `calc(50% + var(--amp) * ${k.toFixed(3)})`;

  /** Portraits are asked for only once their landscape is near the screen. */
  const pending = new Map<Element, (() => void)[]>();
  const later = (section: Element, holder: HTMLElement, key: PortraitKey) => {
    const list = pending.get(section) ?? [];
    list.push(() => holder.append(portraits.make(key)));
    pending.set(section, list);
  };

  const sections = shown.map((land) => {
    const rank = RANKS[land.rank]!, scenery = SCENERY[land.rank]!;
    const section = h('section', { class: `land land-${land.rank}${land.rank > here.rank ? ' ahead' : ''}` });
    section.style.height = `${land.height}px`;
    section.append(...Array.from({ length: SPARKS }, (_, i) => {
      const spark = h('i', { class: 'spark' });
      spark.style.cssText = `left:${(i * 37 + 11 + land.rank * 13) % 96}%;top:${(i * 61 + 7) % 94}%;animation-delay:${-i * 0.73}s`;
      return spark;
    }), channel(land));

    const prop = (cls: string, key: PortraitKey, x: string, y: number) => {
      const el = at(h('div', { class: cls }), x, y);
      section.append(el);
      later(section, el, key);
    };
    // Scenery stands where the channel swings away from it: at each bend, on the other side.
    let n = 0, statue = 0, thing = 0;
    for (let y = land.head - 40; y < land.height - 40; y += STEP / 4) {
      const k = bend(land.base + y), next = Math.abs(bend(land.base + y + STEP / 4)), previous = Math.abs(bend(land.base + y - STEP / 4));
      if (Math.abs(k) < 0.9 || Math.abs(k) < previous || Math.abs(k) <= next) continue;
      const side = k > 0 ? -1 : 1, big = n % 2 === 0;
      const away = `calc(50% + var(--aside) * ${side})`;
      if (big) prop('statue', `statue:${rank}:${scenery.statues[statue++ % scenery.statues.length]!}`, away, y);
      else prop('thing big', `thing:${scenery.things[thing++ % scenery.things.length]!}`, away, y);
      // Smaller things fill the water's edge between bends, and the far banks of wide screens.
      prop(`thing small${n % 2 ? ' flip' : ''}`, `thing:${scenery.things[thing++ % scenery.things.length]!}`, `calc(50% + (var(--amp) + 82px) * ${-side})`, y + STEP * 1.9);
      const near = `calc(50% + var(--edge) * ${side})`;
      prop('thing small', `thing:${scenery.things[(n * 3 + 1) % scenery.things.length]!}`, near, y + STEP * 1.25);
      if (y - STEP * 1.1 > land.head - STEP) prop('thing tiny flip', `thing:${scenery.things[(n * 3 + 3) % scenery.things.length]!}`, near, y - STEP * 1.1);
      for (let i = 0; i < 4; i++) {
        const bank = i % 2 ? 1 : -1, out = 220 + ((n * 67 + i * 131) % 280);
        prop(`thing far${i > 1 ? ' small' : ''}`, `thing:${scenery.things[(n * 2 + i * 3 + 1) % scenery.things.length]!}`, `calc(50% + (var(--amp) + ${out}px) * ${bank})`, y + (((n + i) % 4) - 1) * STEP);
      }
      n++;
    }

    for (let i = 0; i < land.count; i++) {
      const index = land.first + i, y = land.head + i * STEP + STEP / 2;
      const state = index < here.index ? 'done' : index === here.index ? 'here' : 'next';
      const last = land.rank < LAST_RANK && i === land.count - 1;
      const tile = h('div', { class: `stop ${state}${last ? ' goal' : ''}` }, h('i'), h('b', {}, String(tileNumber(index))));
      // Its last tile is the way down to the next landscape.
      if (last) {
        const mark = icon(SLIDE);
        mark.classList.add('slide-mark');
        tile.append(mark);
      }
      tile.style.setProperty('--bob', `${-(index % 7) * 0.4}s`);
      section.append(at(tile, along(bend(land.base + y)), y));
    }

    const sign = h('div', { class: 'rank-sign' }, h('b', {}, t(`rank.${rank}`)), h('small', {}, t(`land.${land.rank}`)));
    // Clear of the channel: on the side it is leaving.
    const k = bend(land.base + land.head - 50);
    section.append(at(sign, `calc(50% + var(--sign) * ${k > 0 ? -1 : 1})`, land.head - 50));
    return section;
  });

  const clouds = shown.length <= LAST_RANK
    ? [h('div', { class: 'beyond' }, ...Array.from({ length: 9 }, () => h('i')), h('b', {}, '?'))]
    : [];

  // The player's duck, on its tile.
  const meArt = h('div', { class: 'me-art' }, portraits.make(duckKey(arriving ? before.rank : here.rank, p.skin)));
  // The form to change into is drawn while the duck is still swimming.
  const grown = portraits.make(duckKey(here.rank, p.skin));
  const me = h('div', { class: `me rank-${here.rank}` }, meArt, h('span', { class: 'me-name' }, playerName(ctx, p.id)));
  at(me, along(bend(heightOf(here.index))), heightOf(here.index));

  // A string of foam where two landscapes meet, so the channel does not change colour with a cut.
  const seams = shown.slice(1).map((land) => at(h('div', { class: 'seam' }, ...Array.from({ length: 5 }, () => h('i'))), along(bend(land.base)), land.base));
  const road = h('div', { class: 'road', 'aria-hidden': 'true' }, ...clouds, ...[...sections].reverse(), ...seams, me);
  const summary = t('journeyAt', { rank: t(`rank.${RANKS[here.rank]!}`), tile: here.tile, feathers: p.feathers, more: here.need - here.into });
  const scroll = h('div', { class: 'scroll', tabindex: '0', 'data-scrolls': '', role: 'region', 'aria-label': summary }, road);

  // The dock: what you have, how far the next tile is, and the one big button.
  const count = h('b', {}, String(seen));
  const fill = h('i');
  const nextTile = h('span', { class: 'next-tile' }, String(tileNumber((arriving && !calm ? before : here).index + 1)));
  const gauge = (into: number, need: number) => { fill.style.transform = `scaleX(${Math.min(1, into / need)})`; };
  gauge(arriving ? before.into : here.into, arriving ? before.need : here.need);
  const play = main(button(h('span', {}, `▶  ${t('play')}`), 'primary big play', ctx.actions.next, { 'data-key': 'play' }));
  const dock = h('div', { class: 'dock' },
    h('div', { class: 'purse-row' },
      h('span', { class: 'feathers', 'aria-label': `${p.feathers} ${t('feathers')}` }, featherIcon() as unknown as Node, count),
      h('div', { class: 'gauge', role: 'progressbar', 'aria-label': t('toNext', { n: here.need - here.into }), 'aria-valuemin': '0', 'aria-valuemax': String(here.need), 'aria-valuenow': String(here.into) }, fill),
      nextTile),
    h('div', { class: 'go-row' }, play, button(h('span', {}, icon(ICONS.levels) as unknown as Node, t('levels')), 'levels-button', () => ctx.go('levels'), { 'data-key': 'levels' })));

  const rankName = h('b'), tileName = h('span');
  const whereAt = (s: Place) => {
    const rank = t(`rank.${RANKS[s.rank]!}`), tile = t('tileN', { n: s.tile });
    if (rankName.textContent !== rank) rankName.textContent = rank;
    if (tileName.textContent !== tile) tileName.textContent = tile;
  };
  whereAt(arriving && !calm ? before : here);
  const title = h('div', { class: 'where' }, rankName, tileName);
  const top = header(t('journey'), () => ctx.go('home'), title);
  const probe = h('div', { class: 'amp-probe' });

  const cleanups: (() => void)[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  const later2 = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));
  let frame = 0;
  const flights: Animation[] = [];

  /** The scroll that puts a height of the road a little below the middle of the screen. */
  const scrollFor = (height: number) => road.offsetHeight - height - scroll.clientHeight * (scroll.clientHeight < 480 ? 0.68 : 0.55);

  /**
   * How much to move a scroll so that no landscape's sign is left half under the back button or the rank
   * at the top: whichever is less of bringing it below them or taking it off the screen.
   */
  const dodge = (at: number): number => {
    const view = scroll.getBoundingClientRect();
    const held = [...top.querySelectorAll('button, .where')].map((el) => el.getBoundingClientRect());
    const floor = Math.max(...held.map((r) => r.bottom)) - view.top + 8;
    for (const sign of road.querySelectorAll('.rank-sign')) {
      const box = sign.getBoundingClientRect(), y = box.top - view.top + scroll.scrollTop - at;
      if (y >= floor || y + box.height <= 0 || !held.some((r) => r.left < box.right && r.right > box.left)) continue;
      const down = y - floor, gone = y + box.height + 8;
      // Not below zero: a road cannot be scrolled past its top.
      return at + down >= 0 && -down < gone ? down : gone;
    }
    return 0;
  };

  const say = () => {
    const bubble = h('button', { class: 'bubble', type: 'button', tabindex: '-1' }, t(`say.${1 + (((visits >> 1) + p.stats.wins + here.index) % SAYINGS)}`));
    // On the side of the duck with more room.
    if (bend(heightOf(here.index)) > 0) bubble.classList.add('left');
    bubble.addEventListener('click', () => bubble.remove());
    me.append(bubble);
    // Where the dock stands at the side, the bubble may need the other one.
    const panel = dock.getBoundingClientRect(), end = me.getBoundingClientRect().left + bubble.offsetLeft + bubble.offsetWidth;
    if (panel.top < scroll.clientHeight / 2 && end > panel.left) bubble.classList.add('left');
    later2(7000, () => bubble.remove());
  };

  /** The duck swims from where it was last seen, and the bar fills with it. */
  const swim = () => {
    const dest = heightOf(here.index), from = Math.max(heightOf(before.index), dest - STEP * 12);
    const amp = probe.offsetWidth, tiles = (dest - from) / STEP;
    const ms = Math.min(2600, 700 + tiles * 420);
    const ease = (u: number) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
    me.style.transform = '';
    if (dest > from) {
      const steps = Math.ceil(tiles * 10) + 2;
      flights.push(me.animate(Array.from({ length: steps }, (_, i) => {
        const y = from + (dest - from) * ease(i / (steps - 1));
        return { transform: `translate(${(bend(y) - bend(dest)) * amp}px, ${dest - y}px)` };
      }), { duration: ms, fill: 'backwards' }));
    }
    const nudged = dodge(scrollFor(dest)), nudge = dodge(scrollFor(from));
    // Only the last fill is shown in full; the ones on the way just sweep past.
    const start = performance.now();
    let watching = true;
    const leave = () => { watching = false; };
    for (const type of ['pointerdown', 'wheel', 'keydown'] as const) scroll.addEventListener(type, leave, { once: true, passive: true });
    const tick = (now: number) => {
      const u = Math.max(0, Math.min(1, (now - start) / ms)), e = ease(u);
      const feathers = Math.round(seen + gained * e), standing = place(feathers);
      count.textContent = String(feathers);
      gauge(standing.into, standing.need);
      nextTile.textContent = String(tileNumber(standing.index + 1));
      whereAt(standing);
      if (watching && dest > from) scroll.scrollTop = scrollFor(from + (dest - from) * e) + nudge + (nudged - nudge) * e;
      if (u < 1) frame = requestAnimationFrame(tick);
      else {
        meArt.replaceChildren(grown);
        me.classList.add('landed');
      }
    };
    frame = requestAnimationFrame(tick);
  };
  visits++;
  /** Where the swim starts, so the duck waits there and not at the end of it. */
  const start = arriving && !calm ? Math.max(heightOf(before.index), heightOf(here.index) - STEP * 12) : heightOf(here.index);
  // Everything that needs the screen to be laid out.
  frame = requestAnimationFrame(() => {
    portraits.start();
    cleanups.push(() => portraits.stop());
    const dest = heightOf(here.index);
    if (start !== dest) me.style.transform = `translate(${(bend(start) - bend(dest)) * probe.offsetWidth}px, ${dest - start}px)`;
    scroll.scrollTop = scrollFor(start) + dodge(scrollFor(start));
    const watch = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        entry.target.classList.toggle('live', entry.isIntersecting);
        if (!entry.isIntersecting) continue;
        for (const run of pending.get(entry.target) ?? []) run();
        pending.delete(entry.target);
      }
    }, { root: scroll, rootMargin: '400px 0px' });
    for (const section of sections) watch.observe(section);
    cleanups.push(() => watch.disconnect());
    if (arriving && !calm) {
      // Not before there is a duck to watch, within reason.
      let tries = 0;
      const go = () => { if (tries++ < 20 && meArt.querySelector('.wait')) later2(100, go); else swim(); };
      later2(450, go);
    } else {
      count.textContent = String(p.feathers);
      gauge(here.into, here.need);
      meArt.replaceChildren(grown);
    }
    if (visits % 2 === 1) later2(arriving ? 3400 : 1100, say);
  });

  return {
    cls: 'journey', back: 'home',
    nodes: [probe, scroll, top, dock],
    dispose: () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
      flights.forEach((f) => f.cancel());
      cleanups.forEach((run) => run());
    },
  };
}
