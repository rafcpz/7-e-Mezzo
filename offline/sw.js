// The service worker: it keeps a copy of the published app, so that it opens without a network too. With
// one, the page always comes from there. offline/plugin.ts fills in the two constants while building.
const VERSION = '__VERSION__';
const FILES = '__FILES__';

const PREFIX = '7-e-mezzo-';
const CACHE = PREFIX + VERSION;
const PAGE = new URL('./', self.location).href;
const PATIENCE_MS = 4000; // a network that does not answer is as good as none

self.addEventListener('install', (event) => {
  // All or nothing: a copy with a file missing would open to a broken app
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(new URL(file, PAGE), { cache: 'no-cache' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  // The copy before this one stays: a page still open may yet ask for its files
  event.waitUntil(
    caches
      .keys()
      .then((keys) => keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).slice(0, -1))
      .then((old) => Promise.all(old.map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// By address alone: what is kept does not change with the headers, and `Vary: Origin` would hide the scripts
const ANY = { ignoreVary: true };
const kept = async (request) => (await (await caches.open(CACHE)).match(request, ANY)) ?? caches.match(request, ANY);

async function page(request) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PATIENCE_MS);
  try {
    const answer = await fetch(request, { signal: abort.signal });
    if (answer.ok) return answer;
    return (await kept(PAGE)) ?? answer;
  } catch (error) {
    const copy = await kept(PAGE);
    if (copy) return copy;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(PAGE)) return; // Firebase is none of its business
  if (request.mode === 'navigate') event.respondWith(page(request));
  else event.respondWith(kept(request).then((copy) => copy ?? fetch(request)));
});
