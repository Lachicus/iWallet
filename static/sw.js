/**
 * iWallet — Service Worker
 * Provides offline-first caching for static assets and API responses.
 */

const CACHE_NAME = 'iwallet-v2';
const STATIC_ASSETS = [
    '/',
    '/static/css/variables.css',
    '/static/css/base.css',
    '/static/css/components.css',
    '/static/css/layout.css',
    '/static/css/pages.css',
    '/static/js/utils.js',
    '/static/js/state.js',
    '/static/js/offlineManager.js',
    '/static/js/dataStore.js',
    '/static/js/api.js',
    '/static/js/router.js',
    '/static/js/charts.js',
    '/static/js/auth.js',
    '/static/js/pages/dashboard.js',
    '/static/js/pages/transactions.js',
    '/static/js/pages/categories.js',
    '/static/js/pages/reports.js',
    '/static/js/pages/savings.js',
    '/static/js/pages/loans.js',
    '/static/js/pages/share.js',
    '/static/js/pages/settings.js',
    '/static/js/app.js',
    '/static/manifest.json',
];

// Install — pre-cache static assets
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(STATIC_ASSETS);
        })
    );
    self.skipWaiting();
});

// Activate — clean old caches
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
            );
        })
    );
    self.clients.claim();
});

// Fetch — strategy based on request type
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // Skip non-GET requests (mutations must go to network)
    if (request.method !== 'GET') return;

    // API requests — Network first, fall back to cache
    if (url.pathname.startsWith('/api/')) {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
                    return response;
                })
                .catch(() => caches.match(request))
        );
        return;
    }

    // Static assets — Cache first, fall back to network
    event.respondWith(
        caches.match(request).then((cached) => {
            if (cached) return cached;
            return fetch(request).then((response) => {
                const clone = response.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
                return response;
            });
        })
    );
});
