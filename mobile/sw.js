/* ==========================================================
   Offline copy of the phone app (registered by mobile.js).

   - The app's own files (pages, scripts, styles, car pictures) and the station list: the network first,
     so you always get the newest version online; the saved copy only when there is no connection.
   - Map tiles and the libraries from CDNs: the saved copy first (they don't change), and up to
     MAX_TILES map tiles are kept, so the part of the map you have looked at still shows offline.
   Payments, reports and sign-in (anything but GET) always go to the network.
   Nothing personal is stored here: the wallet and settings live in the page's own storage.
   ========================================================== */
"use strict";

const APP_CACHE = "volt-app-v1";
const TILE_CACHE = "volt-tiles-v1";
const MAX_TILES = 600;
const SHELL = ["./", "./index.html", "./mobile.css", "./mobile.js", "../js/data.js", "../js/map-style.js", "../js/logo.js", "../css/fonts.css", "../fonts/geist-latin.woff2", "../fonts/geist-cyrillic.woff2", "../js/app.js", "../js/translations.js",
  "../js/i18n.js", "../js/rewards.js", "../js/privacy.js", "../manifest.webmanifest", "../img/icon-192.png", "../js/qr-scan.js", "../js/charge-done.js", "../css/charge-done.css"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(APP_CACHE).then((c) => c.addAll(SHELL)).catch(() => { /* first visit offline: fill as we go */ }));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((k) => k !== APP_CACHE && k !== TILE_CACHE)
    .map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

function isStatic(url) {
  return /tiles\.openfreemap\.org|cdnjs\.cloudflare\.com/.test(url.hostname);
}

async function networkFirst(request) {
  const cache = await caches.open(APP_CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) cache.put(request, fresh.clone());
    return fresh;
  } catch (err) {
    // ?v=… changes with every release, so look the file up without it too
    return (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true })) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(TILE_CACHE);
  const saved = await cache.match(request);
  if (saved) return saved;
  const fresh = await fetch(request);
  if (fresh.ok || fresh.type === "opaque") {
    cache.put(request, fresh.clone());
    cache.keys().then((keys) => { if (keys.length > MAX_TILES) keys.slice(0, keys.length - MAX_TILES).forEach((k) => cache.delete(k)); });
  }
  return fresh;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) event.respondWith(networkFirst(request));
  else if (isStatic(url)) event.respondWith(cacheFirst(request).catch(() => caches.match(request).then((r) => r || Response.error())));
});
