// Offline cache for the Home Hub so the tablet keeps working without wifi.
const CACHE = 'homehub-v4';
const FILES = ['./', './index.html', './styles.css', './app.js', './logic.js', './seed.js', './icons.js', './voice.js', './manifest.webmanifest', './icon.svg'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Own files: network first so a new version shows up on the next load, cache as the offline fallback.
// Fonts (googleapis / gstatic) and the speech library on jsdelivr: cache first, so they survive offline.
// Whisper model files from huggingface.co are cached by the library itself (Cache API), so they fall through here.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const own = url.origin === self.location.origin;
  const cacheable = own || /fonts\.(googleapis|gstatic)\.com$|^cdn\.jsdelivr\.net$/.test(url.hostname);
  if (own) {
    e.respondWith(fetch(e.request).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; }).catch(() => caches.match(e.request)));
    return;
  }
  if (!cacheable) return;
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => { if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; })));
});
