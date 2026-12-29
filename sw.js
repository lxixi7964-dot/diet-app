/* 资源按发布版本整套安装。等待旧窗口关闭后接管，不让两套脚本混用。 */
'use strict';
const VERSION = '2.2.0';
const SCOPE = self.registration.scope;
const PREFIX = 'daily-rhythm:' + SCOPE + ':';
const CACHE = PREFIX + VERSION;
const LEGACY = 'diet-app-v10-restart-20261228';
const SCRIPTS = [
  'config', 'appearance', 'utils', 'templates', 'store', 'domain', 'plans', 'insights', 'ui',
  'agenda', 'clock', 'cash', 'views/focus', 'views/quick-entry',
  'views/tasks', 'views/day', 'views/study', 'views/health', 'views/inventory',
  'views/ledger', 'views/review', 'views/calendar', 'views/settings', 'lens', 'motion', 'gestures', 'app'
];
const STATIC = [
  'index.html', 'manifest.json', 'icons/icon.svg', 'icons/touch-180.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'
];
const ASSETS = [
  ...STATIC,
  ...['app','controls','activity','wide','phone','preferences'].map(file => 'css/' + file + '.css'),
  ...SCRIPTS.map(file => 'js/' + file + '.js')
].map(file => new URL(file + '?v=' + VERSION, SCOPE).href);
const pages = new Set([SCOPE, new URL('index.html', SCOPE).href]);
// 主屏图标、manifest 以及旧书签可能省略版本参数。
const aliases = new Map(STATIC.map((file,i) => [new URL(file,SCOPE).href, ASSETS[i]]));

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  try {
    await cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })));
    const index = await cache.match(ASSETS[0]);
    const manifest = await cache.match(ASSETS[1]);
    if (!(await index.text()).includes('js/app.js?v=' + VERSION) || (await manifest.json()).id !== './') {
      throw Error('页面与缓存版本不一致，请稍后重试。');
    }
  } catch (err) {
    await caches.delete(CACHE);
    throw err;
  }
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    if (key === LEGACY) {
      // 旧版缓存可能由多个同源应用共用。只清理本站的资源，保留其他条目。
      const legacy = await caches.open(key);
      if (!await legacy.match(new URL('index.html', SCOPE).href)) continue;
      const entries = await legacy.keys();
      for (const req of entries) if (req.url.startsWith(SCOPE)) await legacy.delete(req);
      if (!(await legacy.keys()).length) await caches.delete(key);
    }
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  const u = new URL(req.url);
  const page = req.mode === 'navigate' && pages.has(u.origin + u.pathname);
  const key = page ? ASSETS[0] : (aliases.get(req.url) || req.url);
  if (!ASSETS.includes(key)) return;
  e.respondWith((async () => {
    const hit = await (await caches.open(CACHE)).match(key);
    return hit || fetch(req);
  })());
});
