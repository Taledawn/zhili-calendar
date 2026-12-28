/* 值历 · offline app shell. Bump CACHE_VERSION when any cached asset changes. */
'use strict';

const CACHE_VERSION = '1.3.0';
const CACHE_NAME = 'zhili-v' + CACHE_VERSION;
const APP_SHELL = [
  './',
  './index.html',
  './assets/styles.css',
  './assets/data.js',
  './assets/app.js',
  './manifest.webmanifest',
  './icons/mark.svg',
  './icons/favicon-64.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) {
          if (key.indexOf('zhili-') === 0 && key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return Promise.resolve();
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url;
  try {
    url = new URL(request.url);
  } catch (error) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(request, { ignoreSearch: true }).then(function (cached) {
        if (cached) return cached;
        return fetch(request).then(function (response) {
          if (response && response.ok) {
            cache.put(request, response.clone()).catch(function () {});
          }
          return response;
        }).catch(function () {
          if (request.mode === 'navigate') {
            return cache.match('./index.html').then(function (fallback) {
              if (fallback) return fallback;
              return new Response('值历暂时无法载入，请恢复网络后重试。', {
                status: 503,
                headers: { 'Content-Type': 'text/plain; charset=utf-8' }
              });
            });
          }
          return new Response('离线状态下该资源不可用。', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        });
      });
    })
  );
});
