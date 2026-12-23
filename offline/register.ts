/** Keeps a copy of the published app on this device, so that it opens without a network. Never in development. */
export function keepOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // After the page has loaded: the copy must not slow the first visit down
  addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}); // it only opens online, as before
  });
}
