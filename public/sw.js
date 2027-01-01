/**
 * @file sw.js
 * @description Service Worker ligero para instalación PWA (WebAPK en Android / Vercel).
 * - Navegación (HTML): Network-First con respaldo en caché para recibir despliegues de Vercel al instante.
 * - Activos versionados (`/assets/*`, manifest e iconos PWA): Stale-While-Revalidate seguro.
 * - Limpieza automática de cachés anteriores al activar una nueva versión.
 */

const CACHE_VERSION = 'be-a-legend-pwa-v1';
const CORE_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/assets/pwa/icon-192.png',
  '/assets/pwa/icon-512.png',
  '/assets/pwa/icon-maskable-192.png',
  '/assets/pwa/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(CORE_SHELL))
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.warn('[SW] Precache parcial durante install:', err);
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
      .catch((err) => {
        console.warn('[SW] Error limpiando cachés previas:', err);
      })
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navegación HTML: Network-First para reflejar inmediatamente nuevos despliegues en Vercel
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION)
              .then((cache) => cache.put('/index.html', copy))
              .catch((err) => console.warn('[SW] No se pudo actualizar caché HTML:', err));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match('/index.html');
          return cached || Response.error();
        })
    );
    return;
  }

  // Activos estáticos propios (JS/CSS/imágenes/audio/iconos): Stale-While-Revalidate
  if (url.pathname.startsWith('/assets/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(CACHE_VERSION)
                .then((cache) => cache.put(request, copy))
                .catch((err) => console.warn('[SW] Error guardando recurso en caché:', err));
            }
            return response;
          })
          .catch(() => cached || Response.error());

        return cached || networkFetch;
      })
    );
  }
});
