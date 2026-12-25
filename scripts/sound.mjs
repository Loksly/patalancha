// Usage: node scripts/sound.mjs <dev server url> [wav dir] — renders the sounds offline and measures them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const [url = 'http://localhost:5173/', dir] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
// An empty page on the dev server's origin: only its module loader is needed, not the game.
const blank = new URL('__blank', url).href;
await page.route(blank, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
await page.goto(blank);

const measure = async (spec) => page.evaluate(async ({ spec, wav }) => {
  const load = (m) => import(/* @vite-ignore */ `/src/audio/${m}.ts`);
  const [{ createRig, loudness }, { EFFECTS }, { Music }, { Director }] = await Promise.all(['engine', 'sfx', 'music', 'director'].map(load));
  const rate = 44100, ctx = new OfflineAudioContext(1, Math.ceil(rate * spec.seconds), rate), rig = createRig(ctx);
  rig.music.gain.value = loudness(spec.music) * 1.4;
  rig.sfx.gain.value = loudness(spec.sound);
  let played = 0;
  const play = (c, at) => EFFECTS[c.name](rig, rig.sfx, { at, level: c.level, step: c.step });
  if (spec.effect) play({ name: spec.effect, level: 1, step: 2 }, 0.02);
  if (spec.world) { const m = new Music(rig); m.set(spec.world, spec.intensity); m.schedule(spec.seconds); }
  if (spec.horde) {
    // Far more than the game can throw: thirty deaths and three lost ducks a step, sixty steps a second.
    const director = new Director(), cues = [];
    const ev = (type, a = 0, b = 0) => ({ type, a, b, x: 0, s: 0, id: 0 });
    for (let i = 0; i < spec.seconds * 60; i++) {
      const events = [...Array.from({ length: 30 }, () => ev(0)), ev(5), ev(5), ev(5), ev(8), ev(15)];
      if (i % 10 === 0) events.push(ev(2, 3), ev(3));
      if (i % 90 === 0) events.push(ev(1, 1, (i / 90) % 2), ev(17));
      if (i % 300 === 0) events.push(ev(9));
      director.direct(cues, events, events.length, 1 + (i % 240) / 60, i / 60);
      played += cues.length;
      for (const c of cues) play(c, i / 60);
      cues.length = 0;
    }
  }
  const data = (await ctx.startRendering()).getChannelData(0);
  let peak = 0, square = 0, last = 0;
  for (let i = 0; i < data.length; i++) { const a = Math.abs(data[i]); peak = Math.max(peak, a); square += a * a; if (a > 0.002) last = i; }
  // Magnitude weighted mean frequency over Hann windows.
  const N = 2048;
  let weighted = 0, total = 0;
  for (let start = 0; start + N <= data.length; start += N) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) re[i] = data[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) [re[i], re[j]] = [re[j], re[i]];
    }
    for (let len = 2; len <= N; len <<= 1) for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
      const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a), u = i + k, v = u + len / 2;
      const tr = re[v] * c - im[v] * s, ti = re[v] * s + im[v] * c;
      re[v] = re[u] - tr; im[v] = im[u] - ti; re[u] += tr; im[u] += ti;
    }
    for (let k = 1; k < N / 2; k++) { const m = Math.hypot(re[k], im[k]); weighted += m * ((k * rate) / N); total += m; }
  }
  const db = (v) => (v > 0 ? 20 * Math.log10(v) : -120);
  let bytes = null;
  if (wav) {
    const pcm = new Int16Array(data.length);
    for (let i = 0; i < data.length; i++) pcm[i] = Math.max(-1, Math.min(1, data[i])) * 32767;
    bytes = Array.from(new Uint8Array(pcm.buffer));
  }
  // Effects are measured over the time they sound, not over the silence after them.
  const span = spec.effect ? last + 1 : data.length;
  return { peak: db(peak), rms: db(Math.sqrt(square / span)), centroid: total ? weighted / total : 0, bytes, played };
}, { spec, wav: !!dir });

const header = (n) => {
  const h = Buffer.alloc(44);
  h.write('RIFF'); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(44100, 24); h.writeUInt32LE(88200, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  return h;
};

// The defaults of a new profile, then everything at full.
const usual = { music: 0.6, sound: 0.8 }, full = { music: 1, sound: 1 };
const effects = ['quack', 'bigquack', 'hose', 'blow', 'toss', 'soak', 'squeak', 'bloop', 'windup', 'plin', 'plop', 'bomb', 'pop', 'merge', 'pearl', 'avalanche', 'crack', 'tick', 'munch', 'tap', 'gateUp', 'gateDown', 'flourish', 'win', 'lose', 'fall', 'splash', 'roar', 'warn', 'heave', 'gulp', 'pickup', 'cheeks', 'flood', 'rush', 'dizzy', 'cork', 'creak'];
const cases = [
  ...effects.map((e) => [e, { ...usual, effect: e, seconds: 2.5 }]),
  ...[0, 1, 2].map((i) => [`music w1 intensity ${i}`, { ...usual, world: 1, intensity: i, seconds: 20 }]),
  ...[2, 3, 4].map((w) => [`music w${w} intensity 2`, { ...usual, world: w, intensity: 2, seconds: 20 }]),
  ['huge horde + music', { ...usual, world: 1, intensity: 2, horde: true, seconds: 8 }],
  ['huge horde + music, full', { ...full, world: 1, intensity: 2, horde: true, seconds: 8 }],
];
if (dir) mkdirSync(dir, { recursive: true });
console.log('sound'.padEnd(28), 'peak dBFS', ' RMS dBFS', ' centroid Hz');
let worst = -120;
for (const [name, spec] of cases) {
  const r = await measure(spec);
  worst = Math.max(worst, r.peak);
  const note = r.played ? `  (${(r.played / spec.seconds).toFixed(0)} effects/s)` : '';
  console.log(name.padEnd(28), r.peak.toFixed(1).padStart(9), r.rms.toFixed(1).padStart(9), r.centroid.toFixed(0).padStart(12) + note);
  if (dir) writeFileSync(`${dir}/${name.replaceAll(/[^a-z0-9]+/gi, '-')}.wav`, Buffer.concat([header(r.bytes.length), Buffer.from(r.bytes)]));
}
console.log(worst < -0.5 ? `OK: nothing clips (highest peak ${worst.toFixed(1)} dBFS)` : `FAIL: peak ${worst.toFixed(1)} dBFS`);
process.exitCode = worst < -0.5 ? 0 : 1;
await browser.close();
