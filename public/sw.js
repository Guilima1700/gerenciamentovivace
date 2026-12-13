// Network-only. Authenticated HTML, requests and evidence must never enter CacheStorage.
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
