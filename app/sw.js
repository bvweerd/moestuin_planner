// Offline use: all files of the app in one cache per version. VERSION and FILES are written by tools/sw.mjs.
const VERSION = 'afea417b15be';
const FILES = ['css/app.css', 'drive.json', 'i18n/nl.json', 'i18n/sv.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.svg', 'index.html', 'js/analysis/balance.js', 'js/analysis/checks.js', 'js/analysis/chores.js', 'js/analysis/harvest.js', 'js/analysis/index.js', 'js/analysis/learn.js', 'js/analysis/lookback.js', 'js/analysis/recipes.js', 'js/analysis/shopping.js', 'js/analysis/sun.js', 'js/analysis/tasks.js', 'js/analysis/water.js', 'js/core/backup.js', 'js/core/dates.js', 'js/core/geom.js', 'js/core/model.js', 'js/core/sanitize.js', 'js/core/text.js', 'js/data/ailments.js', 'js/data/animals.js', 'js/data/climate.js', 'js/data/crops.js', 'js/data/families.js', 'js/data/looks.js', 'js/data/needs.js', 'js/data/preserve.js', 'js/data/recipes.js', 'js/data/templates.js', 'js/data/varieties.js', 'js/output/agenda.js', 'js/output/align.js', 'js/output/csv.js', 'js/output/ics.js', 'js/output/plan.js', 'js/output/scene.js', 'js/plan/climate.js', 'js/plan/feed.js', 'js/plan/needs.js', 'js/plan/rotation.js', 'js/plan/schedule.js', 'js/plan/start.js', 'js/plan/suggest.js', 'js/plan/timing.js', 'js/plan/turns.js', 'js/ui/ailments.js', 'js/ui/ar3d.js', 'js/ui/backup.js', 'js/ui/calendar.js', 'js/ui/canvas.js', 'js/ui/cloud.js', 'js/ui/cloudjobs.js', 'js/ui/cloudmenu.js', 'js/ui/common/direct.js', 'js/ui/common/icons.js', 'js/ui/common/onplan.js', 'js/ui/common/shell.js', 'js/ui/crops.js', 'js/ui/dialogs.js', 'js/ui/diary.js', 'js/ui/dom.js', 'js/ui/drive.js', 'js/ui/drivemenu.js', 'js/ui/export.js', 'js/ui/garden.js', 'js/ui/garden3d.js', 'js/ui/host.js', 'js/ui/i18n.js', 'js/ui/install.js', 'js/ui/land3d.js', 'js/ui/life3d.js', 'js/ui/main.js', 'js/ui/own.js', 'js/ui/pantry.js', 'js/ui/photos.js', 'js/ui/plants3d.js', 'js/ui/recipes.js', 'js/ui/self.js', 'js/ui/shop.js', 'js/ui/sos.js', 'js/ui/store.js', 'js/ui/surfaces3d.js', 'js/ui/tasks.js', 'js/ui/things3d.js', 'js/ui/walk3d.js', 'js/ui/weather.js', 'manifest.webmanifest', 'vendor/three/LICENSE', 'vendor/three/OrbitControls.js', 'vendor/three/exporters/USDZExporter.js', 'vendor/three/libs/fflate.module.js', 'vendor/three/three.core.min.js', 'vendor/three/three.module.min.js'];
const CACHE = `moestuin-${VERSION}`;

self.addEventListener('install', (e) => {
  // cache: 'reload' goes past the browser cache, so that all files come from the same version
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('moestuin-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return; // the forecast always goes to the network
  const key = request.mode === 'navigate' ? 'index.html' : request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true })).then((hit) => hit ?? fetch(request)));
});
