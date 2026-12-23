// Usage: node scripts/icons.mjs <dev server url> — photographs the duck into public/icons (the PNGs are committed).
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:5173/';
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--ignore-gpu-blocklist', '--use-angle=gl-egl', '--enable-gpu'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
const blank = new URL('__blank', url).href;
await page.route(blank, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
await page.goto(blank);

mkdirSync('public/icons', { recursive: true });
// Maskable and Apple icons are cropped by the system: full bleed, and the duck well inside the safe circle.
for (const [name, size, inset, round] of [['icon-192', 192, 0.92, true], ['icon-512', 512, 0.92, true], ['maskable-512', 512, 0.7, false], ['apple-touch-icon', 180, 0.82, false]]) {
  const data = await page.evaluate(async (args) => (await import(/* @vite-ignore */ '/src/dev/icon.ts')).drawIcon(...args), [size, inset, round]);
  writeFileSync(`public/icons/${name}.png`, Buffer.from(data.split(',')[1], 'base64'));
  console.log(name, size);
}
await browser.close();
