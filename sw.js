/* 一次安装一个完整的静态版本。更新默认等待旧窗口关闭，避免混用脚本。 */
const VERSION = '2.2.0-preview.2';
const PREFIX = 'daily-rhythm:preview:' + self.registration.scope + ':';
const CACHE = PREFIX + VERSION;
const SCRIPTS = [
  'config', 'preview', 'utils', 'templates', 'store', 'domain', 'plans', 'insights', 'ui',
  'agenda', 'clock', 'cash', 'views/focus', 'views/quick-entry',
  'views/tasks', 'views/day', 'views/study', 'views/health', 'views/inventory',
  'views/ledger', 'views/review', 'views/calendar', 'views/settings', 'lens', 'motion', 'gestures', 'app'
];
const ASSETS = [
  'index.html', 'manifest.json', 'icons/icon.svg', 'icons/touch-180.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  ...['app','controls','activity','wide','phone','preferences'].map(file => 'css/' + file + '.css?v=' + VERSION),
  ...SCRIPTS.map(file => 'js/' + file + '.js?v=' + VERSION)
].map(file => new URL(file, self.registration.scope).href);

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })));
  const index = await cache.match(ASSETS[0]);
  if (!(await index.text()).includes('js/app.js?v=' + VERSION)) {
    await caches.delete(CACHE);
    throw Error('页面与缓存版本不一致，请稍后重试。');
  }
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  const url = new URL(req.url);
  const isPage = req.mode === 'navigate' && [self.registration.scope, ASSETS[0]].includes(url.origin + url.pathname);
  if (!isPage && !ASSETS.includes(req.url)) return;
  e.respondWith((async () => {
    const hit = await (await caches.open(CACHE)).match(isPage ? ASSETS[0] : req);
    return hit || fetch(req);
  })());
});
