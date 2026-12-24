/** Menus by keyboard arrows and gamepad: focus moves to the nearest control in that direction. */
export type Direction = 'up' | 'down' | 'left' | 'right';

const controls = (): HTMLElement[] =>
  [...document.querySelectorAll<HTMLElement>('.screen button:not([disabled]), .screen input:not([hidden]), .screen a[href], .screen [tabindex="0"]')]
    // What lies under a dialog or a celebration cannot take the focus.
    .filter((el) => !el.closest('[inert]'));

export function move(direction: Direction): void {
  const list = controls(), from = document.activeElement as HTMLElement | null;
  if (!list.length) return;
  if (!from || !list.includes(from)) { (document.querySelector<HTMLElement>('.screen [data-main]') ?? list[0]!).focus(); return; }
  // A long road scrolls under the arrows before the focus leaves it.
  if (from.hasAttribute('data-scrolls') && (direction === 'up' || direction === 'down')) {
    const room = direction === 'up' ? from.scrollTop : from.scrollHeight - from.clientHeight - from.scrollTop;
    if (room > 1) { from.scrollBy({ top: direction === 'up' ? -160 : 160, behavior: 'smooth' }); return; }
  }
  const a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  const vertical = direction === 'up' || direction === 'down', sign = direction === 'up' || direction === 'left' ? -1 : 1;
  let best: HTMLElement | null = null, score = Infinity;
  for (const el of list) {
    if (el === from) continue;
    const b = el.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay;
    const along = (vertical ? dy : dx) * sign, across = Math.abs(vertical ? dx : dy);
    if (along < 4) continue;
    const d = along + across * 2.5;
    if (d < score) { score = d; best = el; }
  }
  best?.focus();
  best?.scrollIntoView({ block: 'nearest' });
}

export function press(): void {
  const el = document.activeElement as HTMLElement | null;
  if (el?.closest('.screen')) el.click();
}
