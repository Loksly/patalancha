export * from './catalog';
export * from './data';
export * from './store';

/** Asks the browser not to evict the save when space runs short. */
export function keepStorage(): void {
  void navigator.storage?.persist?.().catch(() => {});
}
