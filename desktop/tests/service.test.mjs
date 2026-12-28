/* 桌面版内置服务契约测试 —— 不依赖 Electron 窗口，直接起服务验回环与数据落盘。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createDesktopService } = require('../service.cjs');

function start(opts) {
  const s = createDesktopService({
    appDir: opts.appDir,
    dataDir: opts.dataDir,
    servedFile: opts.servedFile,
    shell: { openPath: async () => '' },
  });
  return s.listen().then(() => s);
}

test('内置服务：启动握手、数据落盘、控制面鉴权、传书与静态首页', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-desktop-'));
  const page = Buffer.from('<!doctype html><title>北风</title>');
  const s = await start({ appDir: tmp, dataDir: path.join(tmp, 'data'), servedFile: page });
  try {
    const base = s.url;
    /* ① 启动握手带控制令牌 */
    const boot = await (await fetch(base + 'api/boot')).json();
    assert.equal(boot.ok, true);
    assert.equal(boot.mode, 'dir');
    assert.equal(boot.dataDir, path.join(tmp, 'data'));
    assert.ok(boot.guard && boot.guard.ctlToken && boot.guard.ctlToken.length >= 32);
    const token = boot.guard.ctlToken;

    /* ② 控制面必须带令牌 */
    const unauthorized = await fetch(base + 'api/ctl/status');
    assert.equal(unauthorized.status, 401);
    const status = await (await fetch(base + 'api/ctl/status', { headers: { 'X-BF-Token': token } })).json();
    assert.equal(status.engine, 'electron');
    assert.equal(status.ok, true);

    /* ③ 数据键原子写与读回 */
    const put = await (await fetch(base + 'api/data/snapshot', {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{"books":3}',
    })).json();
    assert.equal(put.ok, true);
    assert.ok(fs.readFileSync(path.join(tmp, 'data', 'snapshot.json'), 'utf8').includes('"books":3'));
    const got = await (await fetch(base + 'api/data/snapshot')).text();
    assert.equal(got, '{"books":3}');

    /* ④ 扫码传书：返回局域网链接且内容可只读取回 */
    const xfer = await (await fetch(base + 'api/ctl/transfer', {
      method: 'POST', headers: { 'X-BF-Token': token, 'content-type': 'application/json' },
      body: JSON.stringify({ name: '测试轻读包', kind: 'html', content: '<h1>轻读</h1>' }),
    })).json();
    assert.equal(xfer.ok, true);
    assert.match(xfer.url, /\/t\/[a-f0-9]{12}$/);
    const xres = await fetch(xfer.url);
    assert.equal(xres.status, 200);
    assert.equal(await xres.text(), '<h1>轻读</h1>');
    const xpost = await fetch(xfer.url, { method: 'POST', body: 'x' });
    assert.equal(xpost.status, 405);

    /* ⑤ 静态首页逐字节一致 */
    const html = Buffer.from(await (await fetch(base)).arrayBuffer());
    assert.deepEqual(html, page);

    /* ⑥ Host 闸门（fetch 不改 Host 头，用 http 原生请求验 DNS rebinding 防护） */
    const http = require('node:http');
    const badHostStatus = await new Promise((resolve, reject) => {
      const r = http.request({ host: '127.0.0.1', port: new URL(base).port, path: '/api/boot', headers: { Host: 'evil.example' } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      r.on('error', reject);
      r.end();
    });
    assert.equal(badHostStatus, 403);
  } finally {
    s.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
