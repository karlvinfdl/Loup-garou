// Service worker : garde en mémoire les images et les sons (gros fichiers qui ne changent pas),
// pour que la partie démarre vite et ne coupe pas si le réseau faiblit.
// Ne touche jamais au temps réel (/socket.io) ni à l'API (/api).

// Changer ce numéro dès qu'une image ou un son est remplacé sous le même nom : les téléphones repartent à neuf.
const CACHE = 'lg-media-v2';
const MEDIA = /^\/(cards|items|bg|audio|sfx|assets)\//;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || !MEDIA.test(url.pathname)) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(event.request);
      if (hit) return hit;
      const response = await fetch(event.request);
      if (response.ok && response.type === 'basic') cache.put(event.request, response.clone());
      return response;
    }),
  );
});
