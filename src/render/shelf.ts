/** Things that are put back instead of thrown away: remaking them, and their shaders, is what play would wait for. */
export class Shelf<T> {
  private readonly all = new Map<unknown, T[]>();
  private readonly out = new Map<unknown, number>();
  take(key: unknown, make: () => T): T {
    const made = this.all.get(key) ?? [], n = this.out.get(key) ?? 0;
    this.all.set(key, made);
    this.out.set(key, n + 1);
    return (made[n] ??= make());
  }
  /** Everything is back, to be taken again. */
  reset(): void { this.out.clear(); }
}
