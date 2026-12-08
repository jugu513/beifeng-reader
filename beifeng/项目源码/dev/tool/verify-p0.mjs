#!/usr/bin/env node
/* P0 真机验证：CDP 驱动 chromium，验证「浏览器空库 → 目录快照恢复（清缓存数据仍在）」
   与「首启迁移 → 浏览器数据推到目录」两条主路径。纯 Node，无第三方包。 */
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './patch.mjs';
const PORT = 8802, CDP = 9341;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const getJSON = (url) => new Promise((res, rej) => {
  http.get(url, (r) => { let d = ''; r.on('data', (c) => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej);
});
class WS {
  constructor(url) { this.url = new URL(url); this.buf = Buffer.alloc(0); this.pending = new Map(); this.seq = 0; }
  connect() {
    return new Promise((resolve, reject) => {
      this.sock = net.connect(Number(this.url.port), this.url.hostname, () => {
        const key = crypto.randomBytes(16).toString('base64');
        this.sock.write(`GET ${this.url.pathname} HTTP/1.1\r\nHost: ${this.url.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
      });
      let h = false;
      this.sock.on('data', (c) => { this.buf = Buffer.concat([this.buf, c]); if (!h) { const i = this.buf.indexOf('\r\n\r\n'); if (i < 0) return; this.buf = this.buf.slice(i + 4); h = true; resolve(); } this._frames(); });
      this.sock.on('error', reject);
    });
  }
  _frames() {
    while (this.buf.length >= 2) {
      const op = this.buf[0] & 0x0f, len = this.buf[1] & 0x7f; let off = 2, n = len;
      if (len === 126) { if (this.buf.length < 4) return; n = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; n = Number(this.buf.readBigUInt64BE(2)); off = 10; }
      if (this.buf.length < off + n) return;
      const payload = this.buf.slice(off, off + n); this.buf = this.buf.slice(off + n);
      if (op === 1) { try { const m = JSON.parse(payload.toString()); if (m.id && this.pending.has(m.id)) { this.pending.get(m.id)(m); this.pending.delete(m.id); } } catch (e) {} }
    }
  }
  send(method, params = {}) {
    const id = ++this.seq, data = Buffer.from(JSON.stringify({ id, method, params })), mask = crypto.randomBytes(4);
    let head;
    if (data.length < 126) { head = Buffer.alloc(2); head[1] = 0x80 | data.length; }
    else if (data.length < 65536) { head = Buffer.alloc(4); head[1] = 0x80 | 126; head.writeUInt16BE(data.length, 2); }
    else { head = Buffer.alloc(10); head[1] = 0x80 | 127; head.writeBigUInt64BE(BigInt(data.length), 2); }
    head[0] = 0x81; const masked = Buffer.alloc(data.length);
    for (let i = 0; i < data.length; i++) masked[i] = data[i] ^ mask[i % 4];
    this.sock.write(Buffer.concat([head, mask, masked]));
    return new Promise((resolve) => this.pending.set(id, resolve));
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) return { error: r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text };
    return r.result?.result?.value;
  }
}
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓ ' + n + (x ? ' — ' + x : '')); } else { fail++; console.log('  ✗ ' + n + (x ? ' — ' + x : '')); } };

(async () => {
  const CHROME = process.env.BF_CHROMIUM || '/usr/bin/chromium';
  if (!fs.existsSync(CHROME)) { console.log('[SKIP] 无 chromium'); process.exit(0); }
  const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'bfp0data_'));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bfp0prof_'));
  const procs = [];
  let ws;
  try {
    const srv = spawn(process.execPath, [ROOT + '/tool/serve.mjs', String(PORT)], { cwd: ROOT, stdio: 'ignore', env: Object.assign({}, process.env, { BEIFENG_DATA_DIR: DATA_DIR }) });
    procs.push(srv); await delay(700);
    const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', `--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
    procs.push(chrome);
    let tabs;
    for (let i = 0; i < 40; i++) { try { tabs = await getJSON(`http://127.0.0.1:${CDP}/json`); if (tabs?.length) break; } catch (e) {} await delay(250); }
    if (!tabs?.length) throw new Error('CDP 未就绪');
    const page = tabs.find((t) => t.type === 'page');
    ws = new WS(page.webSocketDebuggerUrl); await ws.connect();
    await ws.send('Runtime.enable'); await ws.send('Page.enable');
    const load = async () => {
      await ws.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
      for (let i = 0; i < 60; i++) { const r = await ws.eval(`typeof BF!=='undefined' && !!(BF.disk && BF.disk.status)`); if (r === true) { await delay(400); return true; } await delay(200); }
      return false;
    };
    ok('页面加载且 BF.disk 就绪', await load());

    /* ① 服务探测：dataDir 应等于我们指定的 DATA_DIR */
    const st = await ws.eval(`BF.disk.status()`);
    ok('探测到数据目录模式', st && st.mode === 'dir', JSON.stringify(st));
    ok('dataDir 与 BEIFENG_DATA_DIR 一致', st && st.dataDir === DATA_DIR, st && st.dataDir);

    /* ② 首启迁移：写入一本书 → 触发 push → 目录出现 snapshot.json */
    await ws.eval(`(function(){
      var books=[{id:'p0test',title:'P0 迁移测试书',author:'佚名',chapters:1,words:100}];
      BF.store.lsSet(BF.store.K.BOOKS_META, books);
      try{BF.bus.emit(BF.EVENTS.BOOK_ADDED);}catch(e){}
      return true;
    })()`);
    await delay(2600);   /* 等防抖 push */
    ok('目录出现 snapshot.json（首启迁移推送）', fs.existsSync(path.join(DATA_DIR, 'snapshot.json')));
    let snap = null;
    try { snap = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'snapshot.json'), 'utf8')); } catch (e) {}
    ok('快照含 books_meta 且是刚写的书', snap && snap.data && snap.data.books_meta && snap.data.books_meta[0] && snap.data.books_meta[0].id === 'p0test');

    /* ③ 清缓存场景：清空浏览器 localStorage 的书架键 → 浏览器空库 → 重载 → 自动 pull */
    await ws.eval(`(function(){ BF.store.lsRemove(BF.store.K.BOOKS_META); return true; })()`);
    const before = await ws.eval(`(BF.store.lsGetArray(BF.store.K.BOOKS_META,[])||[]).length`);
    ok('清理后书架为空（模拟清缓存）', before === 0, 'books=' + before);
    ok('重新加载页面', await load());
    await delay(1800);   /* 等 boot 探测 + pull + applySilent */
    const after = await ws.eval(`(BF.store.lsGetArray(BF.store.K.BOOKS_META,[])||[]).length`);
    ok('从目录快照恢复，书回来了（清缓存数据仍在）', after === 1, 'books=' + after);
    const restored = await ws.eval(`(function(){var b=BF.store.lsGetArray(BF.store.K.BOOKS_META,[]);return b&&b[0]&&b[0].title;})()`);
    ok('恢复的书名正确', restored === 'P0 迁移测试书', String(restored));
    const pulls = await ws.eval(`BF.disk.status().pulls`);
    ok('记录了自动恢复次数', pulls >= 1, 'pulls=' + pulls);

    /* ④ syncNow 手动同步不报错 */
    const sync = await ws.eval(`BF.disk.syncNow()`);
    ok('syncNow 手动同步成功', sync && sync.ok === true, JSON.stringify(sync));
  } catch (e) {
    fail++; console.log('  ✗ 脚本异常：' + (e && e.stack || e));
  } finally {
    try { if (ws && ws.sock) ws.sock.destroy(); } catch (e) {}
    procs.forEach((p) => { try { p.kill('SIGKILL'); } catch (e) {} });
    try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch (e) {}
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
  }
  console.log('\n=== P0 真机验证: ' + pass + ' pass / ' + fail + ' fail ===');
  process.exit(fail ? 1 : 0);
})();
