/** Installs the service worker and reports when a newer version is ready to be applied. */
export function registerServiceWorker(offer: (apply: () => void) => void): void {
  if (!('serviceWorker' in navigator)) return;
  const workers = navigator.serviceWorker;
  let accepted = false;
  // The very first install also takes control: only an accepted update reloads.
  workers.addEventListener('controllerchange', () => { if (accepted) location.reload(); });
  void workers.register('./sw.js').then((registration) => {
    const ready = (worker: ServiceWorker | null) => {
      if (worker && workers.controller) offer(() => { accepted = true; worker.postMessage('update'); });
    };
    ready(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => { if (worker.state === 'installed') ready(worker); });
    });
    // An installed app may stay open for days: look again whenever it comes back.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void registration.update().catch(() => {}); });
  }).catch(() => { /* private windows and some browsers refuse: the game plays anyway */ });
}
