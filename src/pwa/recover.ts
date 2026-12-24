/**
 * A part that cannot be fetched is most often one that a newer version of the game has replaced:
 * reloading brings that version. Saves are written as they happen, so nothing is lost by it.
 */
const KEY = 'patalancha.reloaded';
/** Failing again this soon after a reload, another one would only spin. */
export const AGAIN_MS = 60_000;

export const shouldReload = (online: boolean, last: number, now: number): boolean => online && now - last > AGAIN_MS;

/** True if the page is on its way out. */
export function recover(): boolean {
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (!shouldReload(navigator.onLine, last, Date.now())) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Without somewhere to note it, a loop could not be told from a first try.
    return false;
  }
  void reload();
  return true;
}

/** A newer service worker may be waiting with the files that are missing: let it take over first. */
async function reload(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    await registration?.update().catch(() => {});
    if (registration?.waiting) {
      navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
      registration.waiting.postMessage('update');
      setTimeout(() => location.reload(), 3000);
      return;
    }
  } catch {
    // No service worker here: a plain reload is all there is.
  }
  location.reload();
}
