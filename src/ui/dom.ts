/** The few lines of DOM sugar the interface needs. */
type Props = Record<string, unknown> & { class?: string; onclick?: () => void };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v as string;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else el.setAttribute(k, String(v));
  }
  el.append(...children);
  return el;
}

export const icon = (path: string): SVGSVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = path;
  return svg;
};

const dots = (...p: [number, number][]) => p.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join('');
export const ICONS = {
  wedge: dots([24, 12], [15, 21], [33, 21], [24, 24], [17, 33], [31, 33]),
  line: dots([6, 21], [15, 27], [24, 21], [33, 27], [42, 21]),
  file: dots([24, 6], [24, 15], [24, 24], [24, 33], [24, 42]),
  wave: '<path d="M3 34c6 0 6-6 10.5-6S18 34 24 34s6-6 10.5-6S39 34 45 34v10H3z"/><path d="M5 26C6 12 17 4 29 7c8 2 12 9 10 15-3-6-9-8-13-5-4 4-2 9 3 9-5 4-13 3-15-2-3-7 3-12 8-12-8-1-14 4-17 14z"/>',
  levels: [10, 22, 34].map((y) => `<circle cx="9" cy="${y + 3}" r="4.5"/><rect x="18" y="${y}" width="24" height="6" rx="3"/>`).join(''),
  gear: '<rect x="20.5" y="3" width="7" height="10" rx="2.5" transform="rotate(0 24 24)"/><rect x="20.5" y="3" width="7" height="10" rx="2.5" transform="rotate(45 24 24)"/><rect x="20.5" y="3" width="7" height="10" rx="2.5" transform="rotate(90 24 24)"/><rect x="20.5" y="3" width="7" height="10" rx="2.5" transform="rotate(135 24 24)"/><rect x="20.5" y="3" width="7" height="10" rx="2.5" transform="rotate(180 24 24)"/><rect x="20.5" y="3" width="7" height="10" rx="2.5" transform="rotate(225 24 24)"/><rect x="20.5" y="3" width="7" height="10" rx="2.5" transform="rotate(270 24 24)"/><rect x="20.5" y="3" width="7" height="10" rx="2.5" transform="rotate(315 24 24)"/><path fill-rule="evenodd" d="M24 9.5a14.5 14.5 0 1 0 0 29 14.5 14.5 0 0 0 0-29zm0 8.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"/>',
  pause: '<rect x="12" y="9" width="9" height="30" rx="3"/><rect x="27" y="9" width="9" height="30" rx="3"/>',
};
