// Usage: node scripts/fps.mjs <url> <width>x<height> — real frame rate over 4 s with the local GPU, vsync off.
import { chromium } from 'playwright-core';
const [url, size] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--ignore-gpu-blocklist', '--use-angle=gl-egl', '--enable-gpu', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const p = await b.newPage({ viewport: { width, height } }); await p.goto(url); await p.waitForFunction('window.__ready');
const r = await p.evaluate(() => new Promise((ok) => { const ts = []; const f = (t) => { ts.push(t); if (t - ts[0] < 4000) requestAnimationFrame(f); else { const d = ts.slice(1).map((x, i) => x - ts[i]).sort((a, c) => a - c); ok({ fps: Math.round(d.length / 4), p95ms: +d[Math.floor(d.length * 0.95)].toFixed(1) }); } }; requestAnimationFrame(f); }));
console.log(url.split('?')[1], size, JSON.stringify(r)); await b.close();
