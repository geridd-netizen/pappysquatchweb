// Pappy Squatch Logger — offline app shell.
// Cache-first for the app shell + Leaflet library files.
// Network-first with cache fallback for everything else.
// Map tiles are NEVER cached (they would balloon storage).
const CACHE_NAME = 'psrg-logger-v1';

const APP_SHELL = [
    'PSRGApp.html',
    'manifest.json',
    'sw.js'
];

const LEAFLET_FILES = [
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(APP_SHELL.concat(LEAFLET_FILES)))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

function isMapTile(url) {
    return url.hostname.indexOf('tile.openstreetmap.org') !== -1;
}

function isShellFile(url, requestUrl) {
    if (requestUrl === self.registration.scope || requestUrl === self.registration.scope + 'PSRGApp.html') return true;
    return APP_SHELL.some((f) => requestUrl.endsWith('/' + f)) || LEAFLET_FILES.indexOf(requestUrl) !== -1;
}

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);

    // Never cache map tiles — always go to the network.
    if (isMapTile(url)) return;

    // App shell + Leaflet: cache-first.
    if (event.request.mode === 'navigate' || isShellFile(url, event.request.url)) {
        event.respondWith(
            caches.match(event.request.url.endsWith('/') || event.request.mode === 'navigate' ? 'PSRGApp.html' : event.request)
                .then((cached) => {
                    if (cached) return cached;
                    return fetch(event.request).then((resp) => {
                        const copy = resp.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                        return resp;
                    });
                })
        );
        return;
    }

    // Everything else: network-first, cache fallback.
    event.respondWith(
        fetch(event.request)
            .then((resp) => {
                const copy = resp.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
                return resp;
            })
            .catch(() => caches.match(event.request))
    );
});
