// Only the alphabets the game is written in.
import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/baloo-2/latin-ext-800.css';
import './ui/style.css';
import './ui/journey.css';
import './ui/rewards.css';
import { App } from './app';
import { registerServiceWorker } from './pwa/register';
import type { Quality } from './render/stage';
import type { BotKind, Difficulty } from './sim';

const q = new URLSearchParams(location.search);
async function start(): Promise<void> {
  // Canvas labels need the fonts before the first gate is painted.
  await Promise.all(['40px "Lilita One"', '800 20px "Baloo 2"'].map((f) => document.fonts.load(f))).catch(() => {});

  const app = new App(document.querySelector('canvas')!, document.querySelector('#overlay')!, (q.get('q') as Quality | null) ?? undefined);

  if (import.meta.env.DEV) {
    await app.booted;
    // Nothing may still be compiling or warming up when a moment is frozen for a picture.
    await app.prepared;
    await app.loadAll();
    // ?level=3&bot=expert&t=12[&after=2][&freeze][&difficulty=splash] jumps straight to a moment of play.
    const name = q.get('level');
    const special = name === 'sandbox' || name === 'crowd' ? await import('./levels/sandbox') : null;
    // The pool's levels are not in the list yet.
    const pool = ['13', '14', '15', '16', '17'].includes(name!) ? (await import('./levels/world3'))[`LEVEL_${name as '13' | '14' | '15' | '16' | '17'}`] : null;
    const sewer = (await import('./levels/world4')).WORLD4.find((l) => String(l.id) === name) ?? null;
    const level = special ? (name === 'crowd' ? special.CROWD : special.SANDBOX) : pool ?? sewer ?? Number(name);
    // ?slide=rank.n[&bot=expert&t=12] rides a slide.
    const slide = q.get('slide')?.split('.').map(Number);
    if (slide) {
      if (q.has('bot')) app.slideForward(slide[0] ?? 0, slide[1] ?? 0, q.get('bot') as 'expert' | 'clumsy', Number(q.get('t') ?? 0));
      else app.slide(slide[0] ?? 0, slide[1] ?? 0);
    }
    if (level) app.fastForward(level, (q.get('bot') as BotKind | null) ?? 'expert', Number(q.get('t') ?? 0), Number(q.get('after') ?? 0), (q.get('difficulty') as Difficulty | null) ?? 'normal');
    if (!q.has('freeze')) app.run();
    Object.assign(window, { __ready: true, __info: () => app.info(), __app: app });
  } else {
    void app.booted.then(() => app.run());
    // Not before the models are built: caching must not compete with them on a slow phone.
    if (!__FIELD__) void app.booted.then(() => app.prepared).then(() => registerServiceWorker((apply) => app.offerUpdate(apply)));
  }

  if (__FIELD__) {
    const menuMs = Math.round(performance.now());
    // The renderer has to create the WebGL context, with its own options, before anyone else asks for it.
    await app.booted;
    (await import('./dev/field')).startField(app, document.querySelector('canvas')!, menuMs);
  }
}
void start();
