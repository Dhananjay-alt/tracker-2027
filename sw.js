// Keeps a full copy of the app on the device, so it opens instantly and works offline.
// build.mjs fills in VERSION and FILES, so any change to the app installs a fresh copy.
const VERSION = 'tracker-2a0bbcc386', FILES = ["./","config.js","host.js","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable-512.png","https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js","https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js","https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js"];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  // Other sites share this web address, so only this app's old copies are removed.
  for (const key of await caches.keys()) if (key.startsWith('tracker-') && key !== VERSION) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const page = e.request.mode === 'navigate';
  const wanted = page ? './' : e.request.url;
  if (!page && !FILES.some(f => new URL(f, self.location).href === e.request.url)) return; // Firebase traffic goes straight through
  e.respondWith(caches.open(VERSION).then(c => c.match(wanted)).then(hit => hit || fetch(e.request)));
});
