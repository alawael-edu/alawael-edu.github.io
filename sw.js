// خدمة بسيطة عشان المنصة تتثبت كتطبيق. مفيش تخزين: كل حاجة بتيجي من النت دايما.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function () {});
