/*
 * service-worker.js
 * Uygulama bir web adresinden (https) açıldığında dosyaları telefona kaydeder;
 * böylece uygulama internet olmadan da açılır. Arşiv verileri burada değil,
 * cihazın tarayıcı depolamasında tutulur. Bilgisayarda index.html doğrudan
 * açıldığında bu dosya kullanılmaz.
 *
 * Dosyalarda değişiklik yaptığınızda SURUM değerini artırın.
 */
var SURUM = 'dijital-arsiv-v9';
var DOSYALAR = [
  './', './index.html', './manifest.json', './css/style.css',
  './js/storage.js', './js/search.js', './js/records.js', './js/backup.js', './js/app.js',
  './assets/icons/arsiv.svg', './assets/icons/ikon-192.png', './assets/icons/ikon-512.png',
  './assets/icons/ikon-maskable-512.png', './assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SURUM).then(function (c) { return c.addAll(DOSYALAR); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (adlar) {
    return Promise.all(adlar.filter(function (a) { return a !== SURUM; }).map(function (a) { return caches.delete(a); }));
  }).then(function () { return self.clients.claim(); }));
});

// Önce önbellekten ver (hızlı ve çevrimdışı), arka planda güncel sürümü indir.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(SURUM).then(function (c) {
    return c.match(e.request, { ignoreSearch: true }).then(function (onbellek) {
      var ag = fetch(e.request).then(function (yanit) {
        if (yanit && yanit.ok) c.put(e.request, yanit.clone());
        return yanit;
      }).catch(function () { return onbellek || c.match('./index.html'); });
      return onbellek || ag;
    });
  }));
});
