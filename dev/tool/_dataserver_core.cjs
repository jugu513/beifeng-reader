/* 北风数据服务核心（三引擎共用的契约参考实现 · CommonJS）
   ============================================================
   这不是成品的一部分，不进单文件 HTML。它服务于两处：
     ① dev/tool/serve.mjs 用 createRequire 引入，给开发预览提供数据 API；
     ② 单元/集成测试 require 它，验证数据根解析、原子写、API 契约。
   启动 bat 内嵌的 Node 引擎把同样的逻辑内联（自包含，无法 require 外部文件）。
   Python / PowerShell 引擎各自实现同一份契约。

   契约（与 README / 任务书 P0 一致）：
     GET  /api/boot          → { ok:true, version:1, dataDir, mode, keys, cap }
     GET  /api/data/<key>    → 该键的 JSON 值（200）或 404
     PUT  /api/data/<key>    → body 为 JSON，原子写（临时文件 + rename），返回 { ok:true }
     DELETE /api/data/<key>  → 删除，返回 { ok:true }
     GET  /api/data/         → { keys:[...] }
     其余路径               → 静态文件（由调用方提供 servedFile）

   数据根解析优先级：
     BEIFENG_DATA_DIR 环境变量 > <appDir>/data-dir.txt > 安装版系统目录 > <appDir>/data
*/
'use strict';
const fs = require('fs');
const ssrf = require('./_ssrf.cjs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const API_VERSION = 1;
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;   /* 白名单，挡 ../ 穿越 */
const MAX_BODY = 256 * 1024 * 1024;                     /* 单键上限 256MB，超过拒收 */

function isInstallDir(appDir, installFlag, env) {
  return !!(installFlag || (env || process.env).BEIFENG_INSTALL);
}

/* 系统数据目录：按平台选。安装版专用，卸载默认保留。 */
function systemDataDir(platform, env) {
  env = env || process.env;
  if (platform === 'win32') return path.join(env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), '北风');
  if (platform === 'darwin') return path.join(os.homedir(), 'Library', 'Application Support', '北风');
  return path.join(os.homedir(), '.local', 'share', 'beifeng');
}

/* 返回 { dir, source }，source 用于 /api/boot 的透明展示。 */
function resolveDataDir(opts) {
  opts = opts || {};
  const appDir = path.resolve(opts.appDir || process.cwd());
  const env = opts.env || process.env;
  const platform = opts.platform || process.platform;
  /* ① 环境变量最高优先级 */
  const fromEnv = env.BEIFENG_DATA_DIR;
  if (fromEnv && String(fromEnv).trim()) {
    const p = String(fromEnv).trim();
    return { dir: path.resolve(appDir, p), source: 'env' };
  }
  /* ② 包目录旁的 data-dir.txt（一行路径） */
  const cfg = path.join(appDir, 'data-dir.txt');
  try {
    if (fs.existsSync(cfg)) {
      const line = fs.readFileSync(cfg, 'utf8').split(/\r?\n/).map(function (s) { return s.trim(); })
        .find(function (s) { return s && s.charAt(0) !== '#'; });
      if (line) return { dir: path.resolve(appDir, line), source: 'file' };
    }
  } catch (e) { /* 读不了配置就往下走默认，不阻断启动 */ }
  /* ③ 安装版 → 系统数据目录 */
  if (isInstallDir(appDir, opts.install, env)) return { dir: systemDataDir(platform, env), source: 'system' };
  /* ④ 绿色版默认 */
  return { dir: path.join(appDir, 'data'), source: 'default' };
}

function keyPath(dataDir, key) {
  return path.join(dataDir, key + '.json');
}

/* 乐观并发控制（P2 多标签）：ETag 取文件内容摘要。
   用 mtime+size 会在「同毫秒、同长度」的连续写入上撞车，导致旧 If-Match 误判为匹配。 */
function etagOf(file) {
  try {
    return '"' + crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 16) + '"';
  } catch (e) { return null; }
}

function listKeys(dataDir) {
  const out = [];
  try {
    for (const f of fs.readdirSync(dataDir)) {
      if (f.endsWith('.json') && KEY_RE.test(f.slice(0, -5))) out.push(f.slice(0, -5));
    }
  } catch (e) { /* 目录还没建 → 空列表 */ }
  return out.sort();
}

/* 原子写：写同目录临时文件 → rename 覆盖。返回 true/false（不抛）。 */
function atomicWrite(file, text) {
  const dir = path.dirname(file);
  let tmp;
  try {
    fs.mkdirSync(dir, { recursive: true });
    tmp = path.join(dir, '.' + path.basename(file) + '.tmp-' + process.pid + '-' + Math.random().toString(36).slice(2));
    fs.writeFileSync(tmp, text, 'utf8');
    // fsync 必须关掉 fd：旧版 fs.fsyncSync(fs.openSync(tmp,'r')) 打开后从不 close，
    // Windows 上泄漏的句柄会让随后的 renameSync 抛 EPERM —— 覆盖写恒失败、PUT 一律 500
    // （实测 5/5 失败；关 fd 或整段去掉 fsync 均 5/5 通过）。且只读句柄 fsync 本就 EPERM，
    // 改用 'r+' 才真的落盘。
    try { const fd = fs.openSync(tmp, 'r+'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } } catch (e) {}
    fs.renameSync(tmp, file);
    return true;
  } catch (e) {
    try { if (tmp) fs.unlinkSync(tmp); } catch (_) {}
    return false;
  }
}

/* 入站 Host/Origin 闸门（与 Python _guard / PS 引擎同口径）。
   只监听 127.0.0.1 挡不住 DNS rebinding：浏览器会把恶意域名解析到 127.0.0.1，
   而 Host 头是脚本改不了的那一项。写方法才校验 Origin（GET 不带）。 */
const HOST_OK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
function hostOf(h) {
  h = String(h || '').trim().toLowerCase();
  if (!h) return '';
  if (h.charAt(0) === '[') { const i = h.indexOf(']'); return i < 0 ? h : h.slice(0, i + 1); }
  const c = h.indexOf(':');
  return c < 0 ? h : h.slice(0, c);
}
function guard(req, res) {
  if (!HOST_OK.has(hostOf(req.headers.host))) { json(res, 403, { ok: false, error: 'forbidden host' }); return false; }
  const m = String(req.method || 'GET').toUpperCase();
  if (m !== 'GET' && m !== 'HEAD') {
    const o = req.headers.origin;
    if (o) {
      let oh = '?';
      try { oh = new URL(o).hostname.toLowerCase(); } catch (e) { oh = '?'; }
      if (!HOST_OK.has(oh)) { json(res, 403, { ok: false, error: 'forbidden origin' }); return false; }
    }
  }
  return true;
}

function json(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': body.length, 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' });
  res.end(body);
}

/* 读请求体，带上限。返回 Promise<string>。 */
function readBody(req, limit) {
  return new Promise(function (resolve, reject) {
    let size = 0;
    const chunks = [];
    req.on('data', function (c) {
      size += c.length;
      if (size > (limit || MAX_BODY)) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', function () { resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', reject);
  });
}

/* 构造请求处理器。opts: { appDir, install, servedFile, dataDir(可覆盖), env, platform }
   servedFile: Buffer | (()=>Buffer|string) | null —— 静态首页内容。 */
function createHandler(opts) {
  opts = opts || {};
  const resolved = opts.dataDir ? { dir: path.resolve(opts.dataDir), source: 'override' } : resolveDataDir(opts);
  const dataDir = resolved.dir;
  try { fs.mkdirSync(dataDir, { recursive: true }); } catch (e) {}

  return async function handler(req, res) {
    if (!guard(req, res)) return;
    const url = (req.url || '/').split('?')[0];
    const method = (req.method || 'GET').toUpperCase();
    try {
      /* 同源代理 /?to=<url>：页面把外部 AI 请求经本机转发。
         开发预览缺这段，前端会拿到 index.html 而不是 JSON，AI 全废。
         安全：字面量判据 + DNS 多答案 + 逐跳重判 + 拒非 http(s)/带凭据 URL。 */
      const _to = new URL(req.url || '/', 'http://localhost').searchParams.get('to');
      if (_to) {
        let cur = _to;
        for (let hop = 0; hop <= 5; hop++) {
          const chk = await ssrf.checkUrl(cur);
          if (!chk.ok) return json(res, 403, { ok: false, error: 'blocked target: ' + chk.reason });
          const _hdr = {};
          ['authorization', 'content-type', 'accept', 'x-api-key', 'api-key'].forEach(function (h) {
            if (req.headers[h]) _hdr[h] = req.headers[h];
          });
          const _body = (method === 'GET' || method === 'HEAD') ? undefined : await readBody(req, 4 * 1024 * 1024);
          const _r = await fetch(cur, { method: method, headers: _hdr, body: _body, redirect: 'manual' });
          if (_r.status >= 300 && _r.status < 400 && _r.headers.get('location')) {
            /* 跨源重定向丢掉 Authorization：否则等于替攻击者把凭据送到下一跳。 */
            delete _hdr.authorization;
            cur = new URL(_r.headers.get('location'), cur).toString();
            continue;
          }
          const _buf = Buffer.from(await _r.arrayBuffer());
          if (_buf.length > 8 * 1024 * 1024) return json(res, 502, { ok: false, error: 'upstream body too large' });
          res.writeHead(_r.status, {
            'content-type': _r.headers.get('content-type') || 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          });
          return res.end(_buf);
        }
        return json(res, 502, { ok: false, error: 'too many redirects' });
      }
      /* ---- 启动握手：告知页面数据根与能力 ---- */
      if (url === '/api/boot') {
        return json(res, 200, {
          ok: true, version: API_VERSION, dataDir: dataDir, source: resolved.source,
          mode: 'dir', keys: listKeys(dataDir), cap: MAX_BODY,
          snapshotEtag: etagOf(keyPath(dataDir, 'snapshot')),
        });
      }
      /* ---- 键列表 ---- */
      if (url === '/api/data' || url === '/api/data/') {
        if (method !== 'GET') return json(res, 405, { ok: false, error: 'method not allowed' });
        return json(res, 200, { ok: true, keys: listKeys(dataDir) });
      }
      /* ---- 单键读写删 ---- */
      const m = url.match(/^\/api\/data\/([A-Za-z0-9_-]+)$/);
      if (m) {
        const key = m[1];
        if (!KEY_RE.test(key)) return json(res, 400, { ok: false, error: 'bad key' });
        const file = keyPath(dataDir, key);
        if (method === 'GET') {
          try {
            const txt = fs.readFileSync(file, 'utf8');
            const etag = etagOf(file);
            const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
            if (etag) h.etag = etag;
            res.writeHead(200, h);
            return res.end(txt);
          } catch (e) { return json(res, 404, { ok: false, error: 'not found' }); }
        }
        if (method === 'PUT') {
          /* If-Match 乐观并发：客户端带着上次读到的 ETag 来写；磁盘上的版本已变
             （被另一个标签页写过）→ 409，让客户端出声而不是静默覆盖对方数据。 */
          const ifMatch = req.headers['if-match'];
          if (ifMatch) {
            const cur = etagOf(file);
            if (cur && cur !== ifMatch) return json(res, 409, { ok: false, error: 'conflict', etag: cur });
            if (!cur && ifMatch !== '*') return json(res, 409, { ok: false, error: 'conflict', etag: null });
          }
          let body;
          try { body = await readBody(req); } catch (e) { return json(res, 413, { ok: false, error: 'too large' }); }
          try { JSON.parse(body); } catch (e) { return json(res, 400, { ok: false, error: 'invalid json' }); }
          if (!atomicWrite(file, body)) return json(res, 500, { ok: false, error: 'write failed' });
          return json(res, 200, { ok: true, key: key, etag: etagOf(file) });
        }
        if (method === 'DELETE') {
          try { fs.unlinkSync(file); } catch (e) { /* 不存在也算成功（幂等） */ }
          return json(res, 200, { ok: true, key: key });
        }
        return json(res, 405, { ok: false, error: 'method not allowed' });
      }
      /* ---- 静态首页 ---- */
      if (url === '/' || url === '/index.html' || /\.(html?|txt)$/.test(url)) {
        const sf = opts.servedFile;
        let body = null;
        try { body = typeof sf === 'function' ? sf() : sf; } catch (e) {}
        if (body == null) { res.writeHead(404); return res.end('404'); }
        const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-length': buf.length });
        return res.end(buf);
      }
      res.writeHead(404); res.end('404');
    } catch (e) {
      try { json(res, 500, { ok: false, error: String(e && e.message || e) }); } catch (_) {}
    }
  };
}

module.exports = { API_VERSION, KEY_RE, MAX_BODY, resolveDataDir, systemDataDir, keyPath, listKeys, atomicWrite, createHandler };
