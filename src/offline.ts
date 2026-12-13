/** Saves the app for offline use, once everything else has loaded, and reports how that goes. */
export function saveForOffline(report: (text: string) => void): void {
  if (!('serviceWorker' in navigator)) return;
  const failed = (error?: unknown) => {
    console.warn('Offline use:', error);
    report('Not saved for offline use. It will try again on your next visit.');
  };
  navigator.serviceWorker.register('./sw.js').then((registration) => {
    if (registration.active) return report('Saved for offline use.');
    report('Saving for offline use… Keep this page open.');
    const worker = registration.installing ?? registration.waiting;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'activated') report('Saved for offline use.');
      if (worker.state === 'redundant') failed('a file did not arrive whole');
    });
    navigator.storage?.persist?.(); // asks the browser not to clear it when space runs low
  }).catch(failed);
}
