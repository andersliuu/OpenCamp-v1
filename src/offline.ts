/** Saves the app for offline use, once everything else has loaded, and reports how that goes. onUpdate gets a function that switches every open tab to the new version. */
export function saveForOffline(report: (text: string) => void, onUpdate: (reload: () => void) => void): void {
  if (!('serviceWorker' in navigator)) return;
  const { serviceWorker } = navigator;
  const failed = (error?: unknown) => {
    console.warn('Offline use:', error);
    report('Not saved for offline use. It will try again on your next visit.');
  };
  // Not on the first visit, when the worker takes over a page it has already saved.
  const updating = !!serviceWorker.controller;
  serviceWorker.addEventListener('controllerchange', () => { if (updating) location.reload(); });
  serviceWorker.register('./sw.js').then((registration) => {
    // Several versions may have come out since this page opened, and the one that waits may not be the last: look once more, and switch to the newest.
    const ready = () => onUpdate(async () => {
      await registration.update().catch(() => {}); // offline: the one that waits will do
      const coming = registration.installing;
      if (coming) await new Promise<void>((done) => coming.addEventListener('statechange', () => { if (coming.state !== 'installing') done(); }));
      registration.waiting?.postMessage('update');
    });
    const watch = (worker: ServiceWorker | null) => worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && registration.active) ready();
      if (worker.state === 'activated') report('Saved for offline use.');
      if (worker.state === 'redundant' && !registration.active) failed('a file did not arrive whole');
    });
    if (registration.waiting && registration.active) ready();
    registration.addEventListener('updatefound', () => watch(registration.installing));
    watch(registration.installing); // one may be on its way already, and its updatefound has passed
    if (registration.active) return report('Saved for offline use.');
    report('Saving for offline use… Keep this page open.');
    navigator.storage?.persist?.(); // asks the browser not to clear it when space runs low
  }).catch(failed);
}
