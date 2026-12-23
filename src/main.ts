// Only the alphabets the game is written in.
import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/baloo-2/latin-ext-800.css';
import './ui/style.css';
import { App } from './app';
import { lang, setLang } from './i18n';
import type { Quality } from './render/stage';
import type { BotKind, Difficulty } from './sim';

const q = new URLSearchParams(location.search);
if (import.meta.env.DEV && q.get('lang')) setLang(q.get('lang') as 'es' | 'en');
document.documentElement.lang = lang;
// Canvas labels need the fonts before the first gate is painted.
await Promise.all(['40px "Lilita One"', '800 20px "Baloo 2"'].map((f) => document.fonts.load(f))).catch(() => {});

const app = new App(document.querySelector('canvas')!, document.querySelector('#overlay')!, (q.get('q') as Quality | null) ?? undefined);

if (import.meta.env.DEV) {
  await app.booted;
  // ?level=3&bot=expert&t=12[&after=2][&freeze][&difficulty=splash] jumps straight to a moment of play.
  const name = q.get('level');
  const special = name === 'sandbox' || name === 'crowd' ? await import('./levels/sandbox') : null;
  const level = special ? (name === 'crowd' ? special.CROWD : special.SANDBOX) : Number(name);
  if (level) app.fastForward(level, (q.get('bot') as BotKind | null) ?? 'expert', Number(q.get('t') ?? 0), Number(q.get('after') ?? 0), (q.get('difficulty') as Difficulty | null) ?? 'normal');
  if (!q.has('freeze')) app.run();
  Object.assign(window, { __ready: true, __info: () => app.info(), __app: app });
} else void app.booted.then(() => app.run());

if (__FIELD__) {
  const menuMs = Math.round(performance.now());
  // The renderer has to create the WebGL context, with its own options, before anyone else asks for it.
  await app.booted;
  (await import('./dev/field')).startField(app, document.querySelector('canvas')!, menuMs);
}
