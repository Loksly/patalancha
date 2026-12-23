/** A few drops of water left on the "lens" by a big splash, sliding off and drying. Plain DOM: no draw calls. */
export class Lens {
  private readonly root = document.createElement('div');
  private timer = 0;

  constructor(parent: HTMLElement) {
    this.root.className = 'lens';
    this.root.setAttribute('aria-hidden', 'true');
    this.root.hidden = true;
    parent.append(this.root);
  }

  splash(): void {
    this.clear();
    // Kept to the sides, away from where the action is.
    for (let i = 0; i < 12; i++) {
      const drop = document.createElement('i'), size = 14 + Math.random() * 34, side = i % 2 ? 0.72 : 0;
      drop.style.width = `${size}px`;
      drop.style.height = `${size * 1.18}px`;
      drop.style.left = `${(side + Math.random() * 0.28) * 100}%`;
      drop.style.top = `${Math.random() * 85}%`;
      drop.style.animationDelay = `${Math.random() * 0.12}s`;
      this.root.append(drop);
    }
    this.root.hidden = false;
    this.timer = window.setTimeout(() => this.clear(), 1500);
  }

  clear(): void {
    clearTimeout(this.timer);
    this.root.replaceChildren();
    this.root.hidden = true;
  }
}
