// Usage: npm run build && npm run smoke — the built game in a real browser, at a phone's size and a desktop's:
// the menu, playing, a level that needs a later download, and playing again with no network, the river
// included. And what is said when there are no graphics, or they are lost. Only the DOM is read, as a player would. CHROME=<path> picks another browser.
//
// A build machine has no graphics card, and drawing the game in software takes minutes. So the draw calls
// are turned into nothing and the lowest quality is asked for: models are still sculpted and shaders still
// compiled and linked, but no picture is looked at. That is not what this checks.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' };
/** For each thing waited for. Generous: a build machine draws without a graphics card. */
const STEP_MS = 30_000;
const TOTAL_MS = 100_000;

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('smoke: there is no dist/index.html, run `npm run build` first');
  process.exit(1);
}

/** One server each, so that cutting one size off the network does not touch the other. */
async function serve() {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const file = join(DIST, path.endsWith(sep) ? `${path}index.html` : path);
    if (!file.startsWith(DIST + sep) || !existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    createReadStream(file).pipe(res);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    stop: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }),
  };
}

/** A save that has got as far as level 7, with the slide of the first boss already ridden. */
const AT_LEVEL_7 = JSON.stringify({
  v: 3, active: 'smoke',
  profiles: [{ id: 'smoke', unlocked: 7, stars: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 3 }, slid: ['boss6'], rides: 1 }],
});

async function run(browser, { name, width, height, touch }) {
  const server = await serve(), problems = [];
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, locale: 'es-ES' });
  context.setDefaultTimeout(STEP_MS);
  context.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith(server.url) && !/^(data|blob):/.test(url)) problems.push(`request to another domain: ${url}`);
  });
  await context.addInitScript(() => {
    for (const draw of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) WebGL2RenderingContext.prototype[draw] = () => {};
    const save = sessionStorage.getItem('smoke-save');
    if (!save) return;
    localStorage.setItem('patalancha', save);
    sessionStorage.removeItem('smoke-save');
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 300)} ${m.location().url}`); });

  const press = async (selector) => (touch ? page.tap(selector) : page.click(selector));
  const progress = () => page.evaluate(() => parseFloat(document.querySelector('.hud .progress > *')?.style.width || '0'));
  /** In the water and moving: the bar of the level grows. */
  const swimming = async () => {
    await page.waitForFunction(() => document.body.dataset.mode === 'play' && !document.querySelector('.hud').hidden);
    await page.waitForFunction(() => parseFloat(document.querySelector('.hud .progress > *')?.style.width || '0') > 0.5);
    const from = await progress();
    await page.waitForFunction((min) => parseFloat(document.querySelector('.hud .progress > *').style.width) > min, from + 1);
  };
  const menu = () => page.waitForSelector('.screen.home button[data-key="play"]');
  const playLevel7 = async () => {
    await menu();
    await press('.screen.home button[data-key="play"]');
    await page.waitForSelector('.screen.prep h2:has-text("7"), .screen.prep header:has-text("7")');
    await press('.screen.prep button[data-key="play"]');
    await swimming();
  };

  let step = 'menu';
  const began = Date.now();
  try {
    await page.goto(`${server.url}?q=low`);
    await menu();

    step = 'play the first level';
    await press('.screen.home button[data-key="play"]');
    await swimming();

    step = 'level 7, which needs the kitchen';
    await page.evaluate((save) => sessionStorage.setItem('smoke-save', save), AT_LEVEL_7);
    await page.reload();
    await playLevel7();
    if (!(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /\/world2-[^/]*\.js$/.test(r.name))))) throw new Error('the kitchen part was never fetched');

    step = 'the service worker keeping the game';
    await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated' && !!navigator.serviceWorker.controller);

    step = 'reload and play with no network';
    await server.stop();
    await context.setOffline(true);
    await page.reload();
    await playLevel7();

    step = 'the river, with no network';
    const river = async () => {
      await menu();
      await press('.screen.home button[data-key="river"]');
      await press('.screen.river button[data-key="play"]');
      await swimming();
    };
    await page.reload();
    await river();

    step = 'the river taken up again after a reload, with no network';
    await page.reload();
    await page.waitForSelector('.screen.home button[data-key="river"]:has-text("Seguir el río")');
    await river();

    if (problems.length) throw new Error('see below');
    console.log(`ok   ${name} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
    return true;
  } catch (error) {
    const seen = await page.evaluate(() => `mode ${document.body.dataset.mode}, on screen: ${document.querySelector('#overlay, body').innerText.replace(/\s+/g, ' ').slice(0, 160)}`).catch(() => 'page gone');
    console.error(`FAIL ${name} at "${step}": ${error.message.split('\n')[0]}\n     ${seen}${problems.map((p) => `\n     ${p}`).join('')}`);
    return false;
  } finally {
    await context.close();
    await server.stop();
  }
}

/** A browser without 3D, and one that takes the graphics away: both have to say so. */
async function trouble(browser) {
  const server = await serve(), began = Date.now();
  const say = async (title, setUp) => {
    const context = await browser.newContext({ viewport: { width: 357, height: 595 }, locale: 'es-ES' });
    context.setDefaultTimeout(STEP_MS);
    try {
      const page = await context.newPage();
      await setUp(page);
      await page.waitForSelector(`.trouble:has-text("${title}")`);
      await Promise.all([page.waitForEvent('load'), page.click('.trouble button')]);
    } finally {
      await context.close();
    }
  };
  try {
    await say('No se puede dibujar el juego', async (page) => {
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /^webgl/.test(kind) ? null : get.call(this, kind, ...rest); };
      });
      await page.goto(server.url);
    });
    await say('Se han apagado los gráficos', async (page) => {
      await page.goto(`${server.url}?q=low`);
      // Once the game has sized it, the canvas has its context: asking any earlier would get in its way.
      await page.waitForFunction(() => document.querySelector('canvas').width !== 300);
      await page.evaluate(() => document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    });
    console.log(`ok   no graphics (${((Date.now() - began) / 1000).toFixed(1)} s)`);
    return true;
  } catch (error) {
    console.error(`FAIL no graphics: ${error.message.split('\n')[0]}`);
    return false;
  } finally {
    await server.stop();
  }
}

// Software rendering everywhere, so that a computer with a graphics card sees what the build machine sees.
const browser = await chromium.launch({
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const deadline = setTimeout(() => { console.error(`FAIL smoke: not done after ${TOTAL_MS / 1000} s`); process.exit(1); }, TOTAL_MS);
const began = Date.now();
const results = await Promise.all([
  run(browser, { name: '412x915 ', width: 412, height: 915, touch: true }),
  run(browser, { name: '1280x800', width: 1280, height: 800, touch: false }),
  trouble(browser),
]);
clearTimeout(deadline);
await browser.close();
console.log(`smoke: ${results.every(Boolean) ? 'passed' : 'FAILED'} in ${((Date.now() - began) / 1000).toFixed(1)} s`);
process.exitCode = results.every(Boolean) ? 0 : 1;
