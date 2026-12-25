/**
 * The curtain of foam that hides the change of stretch. Bubbles of every size painted once on a few
 * sheets, which drift over each other: only transforms move, so it keeps going while the page is busy.
 */
import { h } from '../ui/dom';

/** How far past the screen the sheets reach, so that drifting never shows their edge. */
const MARGIN = 40;
/** Where the solid part starts, below the top of the curtain: the bubbles above make its ragged edge. */
const CREST = 90;

/** A repeatable scatter: the foam looks the same every time, and in no rows. */
function dice(seed: number): () => number {
  let a = seed;
  return () => (a = (Math.imul(a, 48271) >>> 0) % 2147483647) / 2147483647;
}

function bubble(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const fill = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  fill.addColorStop(0, '#ffffff');
  fill.addColorStop(0.72, 'rgba(240, 250, 255, .96)');
  fill.addColorStop(0.93, 'rgba(168, 218, 250, .9)');
  fill.addColorStop(1, 'rgba(255, 255, 255, 0)');
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** `layer` 0 is the body of the foam, with its base colour; the ones above are looser. */
function paint(c: HTMLCanvasElement, width: number, height: number, layer: number): void {
  c.width = width;
  c.height = height;
  const g = c.getContext('2d')!, roll = dice(977 + layer * 7919);
  if (layer === 0) {
    g.fillStyle = '#dff3ff';
    g.fillRect(0, CREST, width, height - CREST);
  }
  // Many small ones and a few big: an even mix of sizes reads as a pattern.
  const count = Math.round((width * height) / [2600, 5200, 9000][layer]!);
  for (let i = 0; i < count; i++) {
    const big = roll() ** 3, r = [9, 7, 5][layer]! + big * [46, 36, 26][layer]!;
    bubble(g, roll() * width, CREST * 0.6 + roll() * (height - CREST * 0.6), r);
  }
  // The crest: heaps along the top, higher here and lower there.
  for (let x = 0; x < width; x += 8 + roll() * 30) bubble(g, x, CREST - 14 + Math.sin(x * 0.031 + layer * 2) * 18 + roll() * 26, 8 + roll() ** 2 * 34);
}

export function createFoam(): { node: HTMLElement; fit: () => void } {
  const sheets = [0, 1, 2].map(() => h('canvas'));
  const node = h('div', { class: 'foam-curtain', 'aria-hidden': 'true' }, ...sheets);
  let painted = '';
  return {
    node,
    /** Repaint if the screen has changed size since the last time. */
    fit() {
      const width = innerWidth + MARGIN * 2, height = innerHeight + CREST + MARGIN * 2, size = `${width}x${height}`;
      if (size === painted) return;
      painted = size;
      sheets.forEach((c, layer) => paint(c, width, height, layer));
    },
  };
}
