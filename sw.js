/**
 * sw.js
 * Service Worker para Simplex GO!.
 * Permite que la aplicación se instale en el móvil y funcione completamente sin conexión (offline).
 */

const CACHE_NAME = 'simplex-go-standalone-v2';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './styles.css',
  './simplex.js',
  './grapher.js',
  './app.js',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// 1. Evento de Instalación (Descarga y almacenamiento de archivos en caché)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Service Worker: Guardando recursos estáticos en caché...');
        return cache.addAll(ASSETS_TO_CACHE);
      })
      .then(() => self.skipWaiting())
  );
});

// 2. Evento de Activación (Limpieza de cachés antiguas)
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            console.log('Service Worker: Limpiando caché antigua...', cache);
            return caches.delete(cache);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// 3. Evento Fetch (Estrategia de caché: Cache First con caída en Red)
self.addEventListener('fetch', (event) => {
  // Solo procesar peticiones GET de recursos HTTP/HTTPS (ignorar peticiones del plugin del navegador u otras extensiones)
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) {
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then((cachedResponse) => {
        if (cachedResponse) {
          // Recursos encontrados en la caché local
          return cachedResponse;
        }

        // Si el recurso no está en la caché, intentar buscarlo en la red
        return fetch(event.request)
          .then((response) => {
            // Verificar si la respuesta es válida
            if (!response || response.status !== 200 || response.type !== 'basic') {
              return response;
            }

            // Clonar la respuesta y guardarla dinámicamente en la caché para el futuro
            const responseToCache = response.clone();
            caches.open(CACHE_NAME)
              .then((cache) => {
                cache.put(event.request, responseToCache);
              });

            return response;
          })
          .catch(() => {
            // Fallback si no hay conexión ni caché (ej. páginas HTML secundarias)
            console.log('Service Worker: Sin red ni caché para', event.request.url);
          });
      })
  );
});
