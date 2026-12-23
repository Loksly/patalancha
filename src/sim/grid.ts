/** 1 u spatial hash over the channel. Rows wrap around, which is safe while live objects span < ROWS units. */
const COLS = 12, ROWS = 128, OFFSET = 6;

export class Grid {
  readonly head = new Int32Array(COLS * ROWS);
  readonly next: Int32Array;
  constructor(capacity: number) { this.next = new Int32Array(capacity); this.head.fill(-1); }
  clear(): void { this.head.fill(-1); }
  private col(x: number): number { return Math.max(0, Math.min(COLS - 1, Math.floor(x + OFFSET))); }
  insert(i: number, x: number, s: number): void {
    const c = this.col(x) + COLS * (Math.floor(s) & (ROWS - 1));
    this.next[i] = this.head[c]!;
    this.head[c] = i;
  }
  /** Fills `out` with the ids whose cell touches the box, and returns how many. */
  query(x: number, s: number, rx: number, rs: number, out: Int32Array): number {
    let n = 0;
    const c0 = this.col(x - rx), c1 = this.col(x + rx), s1 = Math.floor(s + rs);
    for (let row = Math.floor(s - rs); row <= s1; row++) {
      const base = COLS * (row & (ROWS - 1));
      for (let c = c0; c <= c1; c++)
        for (let i = this.head[base + c]!; i >= 0; i = this.next[i]!) if (n < out.length) out[n++] = i;
    }
    return n;
  }
}
