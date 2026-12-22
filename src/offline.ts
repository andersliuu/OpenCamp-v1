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
    const ready = (worker: ServiceWorker) => onUpdate(() => worker.postMessage('update'));
    const watch = (worker: ServiceWorker | null) => worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && registration.active) ready(worker);
      if (worker.state === 'activated') report('Saved for offline use.');
      if (worker.state === 'redundant' && !registration.active) failed('a file did not arrive whole');
    });
    if (registration.waiting && registration.active) ready(registration.waiting);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    if (registration.active) return report('Saved for offline use.');
    report('Saving for offline use… Keep this page open.');
    watch(registration.installing);
    navigator.storage?.persist?.(); // asks the browser not to clear it when space runs low
  }).catch(failed);
}
