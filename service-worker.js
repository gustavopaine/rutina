/* Service worker de Rutina.
 *
 * - Precache: todos los archivos de la app (lista y versión generadas por
 *   scripts/build.js en precache-manifest.js). Cualquier cambio en un
 *   archivo cambia la versión → caché nuevo, sin tocar este archivo.
 * - Actualizaciones: la versión nueva queda "en espera" y la app muestra
 *   "Hay una versión nueva · Actualizar" (antes se activaba sola a mitad
 *   de uso). Al tocar, la página manda SKIP_WAITING y se recarga.
 * - Mapas: los mosaicos de OpenStreetMap ya vistos se guardan (hasta 600)
 *   para que el mapa de Caminata funcione sin señal en zonas conocidas.
 * - Otras APIs externas (clima, Worker) no se interceptan (Nivel 19).
 */
importScripts('./precache-manifest.js');

const APP_CACHE = `rutina-app-${self.PRECACHE_VERSION}`;
const TILE_CACHE = 'rutina-tiles-v1';
const TILE_LIMIT = 600;
const TILE_HOST = /^https:\/\/[abc]?\.?tile\.openstreetmap\.org\//;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(self.PRECACHE_FILES.map((url) => new Request(url, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k !== APP_CACHE && k !== TILE_CACHE)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function trimCache(name, max){
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function tileResponse(request){
  const cache = await caches.open(TILE_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    if (response.ok || response.type === 'opaque'){
      cache.put(request, response.clone()).then(() => trimCache(TILE_CACHE, TILE_LIMIT));
    }
    return response;
  }).catch(() => cached || Response.error());
  return cached || network;
}

async function appResponse(request){
  const cache = await caches.open(APP_CACHE);
  // Navegación (abrir la app, recargar): siempre el index.html del caché.
  if (request.mode === 'navigate'){
    const shell = await cache.match('./index.html');
    if (shell) return shell;
  }
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && request.url.startsWith(self.location.origin)){
    cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (TILE_HOST.test(request.url)){ event.respondWith(tileResponse(request)); return; }
  if (!request.url.startsWith(self.location.origin)) return;
  event.respondWith(appResponse(request));
});

// Recordatorios push: el Worker manda { title, body } como JSON.
self.addEventListener('push', (event) => {
  let data = { title: 'Rutina', body: 'Revisá tu rutina.' };
  try {
    if (event.data) data = event.data.json();
  } catch (e) {
    // payload inesperado: usamos el default
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      tag: data.tag || undefined,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients){
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
    })
  );
});
