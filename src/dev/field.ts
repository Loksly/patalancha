/**
 * Field telemetry for testing on real devices at home (`npm run field`).
 * It talks only to the computer that serves the page and is compiled out of every normal build.
 */
import type { App } from '../app';

type Row = Record<string, unknown>;
interface GpuTimer { begin(): void; end(): void; take(): number | null }

const quantile = (sorted: number[], q: number) => (sorted.length ? +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]!.toFixed(1) : 0);
const stats = (list: number[]) => { const s = [...list].sort((a, b) => a - b); return { p50: quantile(s, 0.5), p95: quantile(s, 0.95), max: quantile(s, 1) }; };

/** Real GPU time per frame, where the browser allows measuring it. */
function gpuTimer(gl: WebGL2RenderingContext): GpuTimer | null {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  if (!ext) return null;
  let pending: WebGLQuery | null = null, open = false, samples: number[] = [];
  return {
    begin() {
      if (pending) {
        if (!gl.getQueryParameter(pending, gl.QUERY_RESULT_AVAILABLE)) return;
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) samples.push((gl.getQueryParameter(pending, gl.QUERY_RESULT) as number) / 1e6);
        gl.deleteQuery(pending); pending = null;
      }
      pending = gl.createQuery(); if (!pending) return;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, pending); open = true;
    },
    end() { if (open) gl.endQuery(ext.TIME_ELAPSED_EXT); open = false; },
    take() { const s = samples.sort((a, b) => a - b); samples = []; return s.length ? quantile(s, 0.5) : null; },
  };
}

export function startField(app: App, canvas: HTMLCanvasElement, menuMs: number): void {
  const session = `${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}-${Math.random().toString(36).slice(2, 6)}`;
  let queue: Row[] = [];
  const log = (type: string, data: Row = {}) => { queue.push({ type, t: +(performance.now() / 1000).toFixed(1), ...data }); };
  const flush = () => {
    if (!queue.length) return;
    const rows = queue; queue = [];
    const body = JSON.stringify({ session, rows });
    // Beacons are capped at 64 KB, so the few rows with a picture go through fetch.
    if (body.length > 6e4 || !navigator.sendBeacon('/__field', body)) fetch('/__field', { method: 'POST', body }).catch(() => {});
  };

  const gl = canvas.getContext('webgl2'), dbg = gl?.getExtension('WEBGL_debug_renderer_info');
  const nav = navigator as Navigator & { deviceMemory?: number };
  log('device', {
    built: __BUILT__,
    ua: nav.userAgent, gpu: gl ? gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : 'none', cores: nav.hardwareConcurrency, memory: nav.deviceMemory,
    screen: `${screen.width}x${screen.height}`, view: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, touch: nav.maxTouchPoints, menuMs, readyMs: Math.round(performance.now()),
  });

  const chip = document.createElement('button');
  chip.style.cssText = 'position:fixed;left:8px;top:calc(env(safe-area-inset-top) + 84px);z-index:99;font:800 12px system-ui;padding:4px 10px;border:0;border-radius:12px;background:#10204acc;color:#fff';
  chip.textContent = `⏺ ${__BUILT__}`; document.body.append(chip);
  let shoot = false;
  chip.addEventListener('pointerdown', (e) => { e.stopPropagation(); shoot = true; });

  const timer = gl ? gpuTimer(gl) : null, original = app.frame.bind(app);
  let gaps: number[] = [], cpu: number[] = [], last = 0, since = performance.now(), state = '', began = 0;
  const peek = () => app.info() as { mode: string; phase: string; ducks: number; enemies: number; s: number };
  const level = () => (app as unknown as { game: { level: { id: number }; stars?: number; score?: number } }).game;

  app.frame = (dt, render) => {
    const start = performance.now();
    timer?.begin(); original(dt, render); timer?.end();
    cpu.push(performance.now() - start);
    if (shoot) { // Same task as the draw: the canvas still holds the picture.
      shoot = false;
      const c = document.createElement('canvas'), k = 480 / canvas.width; c.width = 480; c.height = Math.round(canvas.height * k);
      c.getContext('2d')!.drawImage(canvas, 0, 0, c.width, c.height);
      log('mark', { level: level().level.id, ...peek(), image: c.toDataURL('image/jpeg', 0.7) }); chip.textContent = '✔ anotado'; flush();
    }
  };

  const watch = (now: number) => {
    if (last) { const gap = now - last; if (gap < 2000) gaps.push(gap); if (gap > 120 && gap < 2000) log('hitch', { ms: Math.round(gap), ...peek() }); }
    last = now;
    const i = peek(), next = `${i.mode}/${i.phase}/${level().level.id}`;
    if (next !== state) {
      if (i.mode === 'play' && i.phase === 'play' && !state.startsWith('pause')) began = now;
      log('state', { from: state, to: next, level: level().level.id, ducks: i.ducks, s: i.s, stars: level().stars, score: level().score, seconds: Math.round((now - began) / 1000) });
      state = next;
    }
    if (now - since > 2000 && gaps.length) {
      const g = stats(gaps), fps = Math.round((1000 * gaps.length) / gaps.reduce((a, b) => a + b, 0)), gpu = timer?.take() ?? null;
      log('perf', { fps, gap: g, cpu: stats(cpu), gpu, px: `${canvas.width}x${canvas.height}`, level: level().level.id, ...app.info() });
      chip.textContent = `⏺ ${fps} fps${gpu ? ` · GPU ${gpu} ms` : ''}`;
      gaps = []; cpu = []; since = now; flush();
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);

  addEventListener('error', (e) => { log('error', { message: e.message, at: `${e.filename}:${e.lineno}:${e.colno}` }); flush(); });
  addEventListener('unhandledrejection', (e) => { log('error', { message: String(e.reason) }); flush(); });
  canvas.addEventListener('webglcontextlost', () => { log('error', { message: 'WebGL context lost' }); flush(); });
  document.addEventListener('visibilitychange', () => { last = 0; log('visibility', { hidden: document.hidden }); flush(); });
  addEventListener('pagehide', flush);
}
