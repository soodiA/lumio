// Minimal service worker: it only exists so browsers treat Lumio as an installable app.
// It does not cache anything; every request goes to the network as before (questions and scores stay live).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
