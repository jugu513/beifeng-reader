/* 北风 · Service Worker（仅在线版 / http(s) 生效；本地文件与启动器不依赖它）
   职责：
   1. 离线打开：页面导航网络优先，失败回退缓存；静态资源缓存优先。
   2. 接住 Android 分享菜单：/share-target?url=…&text=… 直接回退应用页，
      应用启动自举读取 URL 后走 import.url 导入（不经过任何外部服务器）。
   3. 不缓存 /api/ 与跨域请求（AI 转发、数据接口始终走网络）。
   刷新内容：把 CACHE 版本号 +1 即可。 */
const CACHE = 'beifeng-shell-v1';
const SHELL = ['./', './index.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== location.origin) return;
  if (u.pathname.indexOf('/api/') >= 0) return;
  /* 分享入口：不管在线与否都用应用页接住（地址栏保留 share-target?… 供应用读取参数）。 */
  if (/\/share-target\/?$/.test(u.pathname)) {
    e.respondWith(caches.match('./').then((r) => r || caches.match('./index.html')).then((r) => r || fetch('./')));
    return;
  }
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put('./', cp)).catch(() => {}); }
        return res;
      }).catch(() => caches.match('./').then((r) => r || caches.match('./index.html')).then((r) => r || new Response('离线缓存尚未就绪，请联网后再试一次。', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } })))
    );
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
