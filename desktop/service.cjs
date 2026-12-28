/* 北风桌面版内置服务 —— 复用 dev/tool/_dataserver_core.cjs 的数据契约，
   补齐前端 BF.ctl 需要的控制面（/api/ctl/*）与 /api/boot 的 guard.ctlToken。
   目标：桌面版零 Python / 零 bat / 零外部进程，双击 exe 即拥有完整北风能力。

   安全边界沿用北风原有约定：
     · 主服务只绑 127.0.0.1，随机端口，Host/Origin 白名单；
     · 控制面需 X-BF-Token（令牌只从同源 /api/boot 下发，随进程生成）；
     · 扫码传书另起只读临时局域网服务，仅 /t/<随机token>，15 分钟过期；
     · 静态首页只返回内置成品 HTML，不 serve 整个磁盘。 */
'use strict';
const fs = require('fs');
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const path = require('path');
const core = (() => {
  try { return require('./app/_dataserver_core.cjs'); }
  catch (e) { return require('../dev/tool/_dataserver_core.cjs'); }
})();

const HOST_OK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const XFER_TTL = 900 * 1000;

function hostOf(h) {
  h = String(h || '').trim().toLowerCase();
  if (!h) return '';
  if (h.charAt(0) === '[') { const i = h.indexOf(']'); return i < 0 ? h : h.slice(0, i + 1); }
  const c = h.indexOf(':');
  return c < 0 ? h : h.slice(0, c);
}

function json(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': body.length,
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'no-referrer',
  });
  res.end(body);
}

function lanIP() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const n of list || []) {
      if (n.family === 'IPv4' && !n.internal) return n.address;
    }
  }
  return '127.0.0.1';
}

function createDesktopService(opts) {
  opts = opts || {};
  const appDir = path.resolve(opts.appDir || process.cwd());
  const ctlToken = crypto.randomBytes(24).toString('hex');
  const startedAt = Date.now();
  const xfer = new Map();
  let proxyEnabled = true;
  let xferServer = null;
  let xferPort = 0;
  let mainServer = null;
  let mainPort = 0;

  const resolved = opts.dataDir
    ? { dir: path.resolve(opts.dataDir), source: 'override' }
    : core.resolveDataDir({ appDir, install: !!opts.install, env: opts.env, platform: opts.platform });
  const dataDir = resolved.dir;
  try { fs.mkdirSync(dataDir, { recursive: true }); } catch (e) {}

  const coreHandler = core.createHandler({
    appDir,
    install: !!opts.install,
    dataDir,
    env: opts.env,
    platform: opts.platform,
    servedFile: opts.servedFile,
  });

  /* 局域网只读传书服务：按需启动，只认 /t/<tid>，过期即清。 */
  function ensureXferServer() {
    if (xferServer) return Promise.resolve(xferPort);
    return new Promise((resolve, reject) => {
      const srv = http.createServer((req, res) => {
        const url = (req.url || '').split('?')[0];
        const m = url.match(/^\/t\/([a-f0-9]{12})$/);
        const item = m && xfer.get(m[1]);
        if (!item || Date.now() - item.at > XFER_TTL) {
          res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
          return res.end('链接已过期或不存在');
        }
        if (req.method !== 'GET' && req.method !== 'HEAD') {
          res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' });
          return res.end('只读');
        }
        res.writeHead(200, {
          'content-type': item.kind === 'json' ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
          'content-length': item.body.length,
        });
        res.end(req.method === 'HEAD' ? undefined : item.body);
      });
      srv.once('error', reject);
      srv.listen(0, '0.0.0.0', () => {
        xferPort = srv.address().port;
        xferServer = srv;
        resolve(xferPort);
      });
    });
  }

  async function handleCtl(req, res, url, method) {
    if (!HOST_OK.has(hostOf(req.headers.host))) return json(res, 403, { ok: false, error: 'forbidden host' });
    if (String(req.headers['x-bf-token'] || '') !== ctlToken) return json(res, 401, { ok: false, error: 'unauthorized' });
    if (url === '/api/ctl/status') {
      return json(res, 200, {
        ok: true, version: 1, engine: 'electron', pid: process.pid,
        protocol: 'http', origin: 'http://127.0.0.1:' + mainPort,
        dataDir, dataSource: resolved.source,
        proxy: { enabled: proxyEnabled, calls: 0, denied: 0 },
        platform: opts.platform || process.platform,
        uptime: Math.floor((Date.now() - startedAt) / 1000),
        plans: { count: 0, fired: 0, last: null },
      });
    }
    if (url === '/api/ctl/proxy' && method === 'POST') {
      let body = {};
      try { body = JSON.parse(await readBody(req)); } catch (e) {}
      const act = body.enabled;
      if (typeof act === 'boolean') proxyEnabled = act;
      else if (typeof act === 'string') proxyEnabled = ['on', '1', 'true', 'enable', '开'].includes(act.toLowerCase());
      return json(res, 200, { ok: true, enabled: proxyEnabled });
    }
    if (url === '/api/ctl/transfer' && method === 'POST') {
      let body = {};
      try { body = JSON.parse(await readBody(req, 32 * 1024 * 1024)); } catch (e) { return json(res, 400, { ok: false, error: 'bad body' }); }
      const content = body.content;
      const kind = body.kind === 'json' ? 'json' : 'html';
      const name = String(body.name || '北风轻读包').slice(0, 120);
      if (typeof content !== 'string' || !content) return json(res, 400, { ok: false, error: 'empty content' });
      const tid = crypto.randomBytes(6).toString('hex');
      const now = Date.now();
      for (const [k, v] of xfer) if (now - v.at > XFER_TTL) xfer.delete(k);
      xfer.set(tid, { name, kind, body: Buffer.from(content, 'utf8'), at: now });
      let port;
      try { port = await ensureXferServer(); }
      catch (e) { return json(res, 500, { ok: false, error: '局域网传书服务启动失败（端口被占用或被防火墙拦截）' }); }
      const ip = lanIP();
      return json(res, 200, {
        ok: true, url: 'http://' + ip + ':' + port + '/t/' + tid,
        token: tid, port, lan: ip !== '127.0.0.1', expires: 900,
      });
    }
    if (url === '/api/ctl/open-folder') {
      let ok = false, msg = '当前环境不支持打开文件夹';
      try {
        if (opts.shell && opts.shell.openPath) {
          const r = await opts.shell.openPath(dataDir);
          ok = r === '';
          msg = ok ? '已打开数据目录' : String(r);
        }
      } catch (e) { msg = String(e && e.message || e); }
      return json(res, ok ? 200 : 400, { ok, msg, path: dataDir });
    }
    if (url === '/api/ctl/quit') {
      json(res, 200, { ok: true, msg: '北风即将退出' });
      setTimeout(() => { try { if (opts.onQuit) opts.onQuit(); } catch (e) {} }, 300);
      return;
    }
    if (url === '/api/ctl/restart') {
      return json(res, 200, { ok: true, msg: '请关闭后重新打开北风' });
    }
    return json(res, 404, { ok: false, error: '未知控制命令' });
  }

  function readBody(req, limit) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > (limit || core.MAX_BODY)) { reject(new Error('body too large')); req.destroy(); return; }
        chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  function handler(req, res) {
    const raw = req.url || '/';
    const url = raw.split('?')[0];
    const method = String(req.method || 'GET').toUpperCase();
    if (url.indexOf('/api/ctl/') === 0) {
      Promise.resolve(handleCtl(req, res, url, method)).catch((e) => {
        try { json(res, 500, { ok: false, error: String(e && e.message || e) }); } catch (_) {}
      });
      return;
    }
    if (url === '/api/boot') {
      /* 给 core 的 /api/boot 回执注入控制面令牌；其余字段一字不动。 */
      const origEnd = res.end.bind(res);
      const origWriteHead = res.writeHead.bind(res);
      let code = 200;
      res.writeHead = function (c, headers) {
        code = c;
        /* 注入 guard 会让响应体变长，原 content-length 必须去掉，否则被截断成坏 JSON。 */
        if (headers && typeof headers === 'object') {
          const nh = Object.assign({}, headers);
          delete nh['content-length'];
          return origWriteHead.call(res, c, nh);
        }
        return origWriteHead.apply(res, arguments);
      };
      res.end = function (chunk) {
        if (code === 200 && chunk) {
          try {
            const j = JSON.parse(String(chunk));
            j.guard = { ctlToken };
            return origEnd(Buffer.from(JSON.stringify(j), 'utf8'));
          } catch (e) {}
        }
        return origEnd(chunk);
      };
    }
    Promise.resolve(coreHandler(req, res)).catch((e) => {
      try { json(res, 500, { ok: false, error: String(e && e.message || e) }); } catch (_) {}
    });
  }

  function listen() {
    return new Promise((resolve, reject) => {
      const srv = http.createServer(handler);
      srv.once('error', reject);
      srv.listen(0, '127.0.0.1', () => {
        mainServer = srv;
        mainPort = srv.address().port;
        resolve({ port: mainPort, url: 'http://127.0.0.1:' + mainPort + '/' });
      });
    });
  }

  function close() {
    try { if (mainServer) mainServer.close(); } catch (e) {}
    try { if (xferServer) xferServer.close(); } catch (e) {}
  }

  return { ctlToken, dataDir, resolved, listen, close, get port() { return mainPort; }, get url() { return 'http://127.0.0.1:' + mainPort + '/'; } };
}

module.exports = { createDesktopService, lanIP };
