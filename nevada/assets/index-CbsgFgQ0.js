const old = (await navigator.serviceWorker.getRegistrations()).filter(({ scope }) => location.href.startsWith(scope) && !scope.includes('/nevada/'));
await Promise.all(old.map((registration) => registration.unregister()));
if (old.length) location.reload();
