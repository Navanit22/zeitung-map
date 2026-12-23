// Keeps the whole app on the phone. With internet it looks for a newer plan first, without it the stored copy opens.
const STORE = 'zeitung-1d02ab3671', FILES = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

addEventListener('install', e => e.waitUntil(caches.open(STORE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('zeitung-') && k !== STORE).map(k => caches.delete(k))))
  .then(() => clients.claim())));

let stuck;   // a request left hanging by a bad signal would block the next one, so it is cancelled
async function page(e) {
  const store = await caches.open(STORE), kept = await store.match('./');
  stuck?.abort();
  const ask = stuck = new AbortController(), limit = setTimeout(() => ask.abort(), 60000);
  const fresh = fetch('./', {cache: 'no-cache', signal: ask.signal}).then(async res => {
    // a wifi login page must not replace the map
    if (!res.ok || res.redirected || !(await res.clone().text()).includes('SHARED_PLAN')) throw Error('not the map');
    await store.put('./', res.clone());
    return res;
  }).finally(() => clearTimeout(limit));
  if (!kept) return fresh;
  e.waitUntil(fresh.catch(() => {}));   // a slow download still finishes for next time
  return Promise.race([fresh, new Promise(done => setTimeout(done, 2500, kept))]).catch(() => kept);
}
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.mode === 'navigate') e.respondWith(page(e));
  else e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(hit => hit || fetch(e.request)));
});
