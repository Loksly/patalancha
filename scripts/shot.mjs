// Usage: node scripts/shot.mjs <url> <width>x<height> <out.png> [more triples…] — screenshots through the local Chrome, with its real GPU.
import { chromium } from 'playwright-core';
const args = process.argv.slice(2), browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--ignore-gpu-blocklist', '--use-angle=gl-egl', '--enable-gpu'] });
for (let i = 0; i < args.length; i += 3) {
  const [width, height] = args[i + 1].split('x').map(Number), page = await browser.newPage({ viewport: { width, height } });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/ReadPixels/.test(m.text()) && console.log(m.type(), m.text().slice(0, 900))); page.on('pageerror', (e) => console.log('pageerror', e.message));
  await page.goto(args[i]); await page.waitForFunction('window.__ready', null, { timeout: 45000 }); await page.waitForTimeout(250); await page.screenshot({ path: args[i + 2] });
  if (!i) console.log(await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); }));
  console.log(args[i + 2], JSON.stringify(await page.evaluate('window.__info?.()'))); await page.close();
}
await browser.close();
