#!/usr/bin/env node
/* shots.mjs · 视觉回归截图（给外部开发使用，照跑即可）
   起 serve → CDP 连 chromium → 按场景切换界面 → Page.captureScreenshot 存 PNG。
   纯 Node，无第三方包；CDP 为最小 WebSocket 客户端（沿用 verify-full.mjs）。

   用法：
     node dev/tool/shots.mjs                 # 全部场景，输出到 docs/screenshots/
     node dev/tool/shots.mjs 08-gazette-home # 只拍指定场景
     BF_CHROMIUM=/path/to/chromium node dev/tool/shots.mjs

   场景切换用的是程序自带的公开 API（BF.app.go / BF.uiStyle.set / BF.settingsUI.open），
   不注入任何样式，截的是程序真实呈现。无 chromium 时显式 SKIP 退 0，不误判失败。 */
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './patch.mjs';

const PORT = 8797;
const CDP = 9337;
const DEMO = process.argv.includes('--demo');
const OUT = DEMO ? '/tmp/bf-demo-frames' : path.join(ROOT, '..', 'docs', 'screenshots');
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const getJSON = (url) => new Promise((res, rej) => {
  http.get(url, (r) => { let d = ''; r.on('data', (c) => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej);
});

class WS {
  constructor(url) { this.url = new URL(url); this.buf = Buffer.alloc(0); this.pending = new Map(); this.events = []; this.seq = 0; }
  connect() {
    return new Promise((resolve, reject) => {
      this.sock = net.connect(Number(this.url.port), this.url.hostname, () => {
        const key = crypto.randomBytes(16).toString('base64');
        this.sock.write(`GET ${this.url.pathname} HTTP/1.1\r\nHost: ${this.url.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`);
      });
      let hs = false;
      this.sock.on('data', (chunk) => {
        this.buf = Buffer.concat([this.buf, chunk]);
        if (!hs) { const i = this.buf.indexOf('\r\n\r\n'); if (i < 0) return; this.buf = this.buf.slice(i + 4); hs = true; resolve(); }
        this._frames();
      });
      this.sock.on('error', reject);
    });
  }
  _frames() {
    while (this.buf.length >= 2) {
      const b1 = this.buf[1]; let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
      if (this.buf.length < off + len) return;
      const payload = this.buf.slice(off, off + len).toString('utf8');
      this.buf = this.buf.slice(off + len);
      let msg; try { msg = JSON.parse(payload); } catch { continue; }
      if (msg.id && this.pending.has(msg.id)) { this.pending.get(msg.id)(msg); this.pending.delete(msg.id); }
      else if (msg.method) this.events.push(msg);
    }
  }
  send(method, params = {}) {
    const id = ++this.seq;
    const data = Buffer.from(JSON.stringify({ id, method, params }));
    const mask = crypto.randomBytes(4); let head;
    if (data.length < 126) { head = Buffer.alloc(2); head[1] = 0x80 | data.length; }
    else if (data.length < 65536) { head = Buffer.alloc(4); head[1] = 0x80 | 126; head.writeUInt16BE(data.length, 2); }
    else { head = Buffer.alloc(10); head[1] = 0x80 | 127; head.writeBigUInt64BE(BigInt(data.length), 2); }
    head[0] = 0x81;
    const masked = Buffer.alloc(data.length);
    for (let i = 0; i < data.length; i++) masked[i] = data[i] ^ mask[i % 4];
    this.sock.write(Buffer.concat([head, mask, masked]));
    return new Promise((resolve) => this.pending.set(id, resolve));
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) return { error: r.result.exceptionDetails.text };
    return r.result?.result?.value;
  }
}

/* 场景：id → 页面内执行的切换表达式（用公开 API，不注入样式）。
   切页后再延时等渲染稳定，截图前关掉通知气泡避免遮挡。 */
const SCENES = [
  ['01-reader',     `BF.uiStyle.set('classic');BF.settings.set('appearance','light');BF.theme.apply();BF.app.go('reader')`],
  ['02-workbench',  `BF.uiStyle.set('classic');BF.app.go('home')`],
  ['03-settings',   `BF.settingsUI.open()`],
  ['04-dark-mode',  `BF.settings.set('appearance','dark');BF.theme.apply();BF.app.go('reader')`],
  ['05-notes',      `BF.uiStyle.set('classic');BF.settings.set('appearance','light');BF.theme.apply();BF.app.go('notes')`],
  ['06-shelf',      `BF.uiStyle.set('classic');BF.app.go('bookshelf')`],
  ['07-settings-appearance', `BF.settingsUI.open('appearance')`],
  ['08-gazette-home',   `BF.uiStyle.set('gazette');BF.settings.set('appearance','light');BF.theme.apply();BF.app.go('home')`],
  ['09-gazette-reader', `BF.uiStyle.set('gazette');BF.app.go('reader')`],
  ['10-gazette-settings',`BF.uiStyle.set('gazette');BF.settingsUI.open()`],
  ['11-stats',      `BF.uiStyle.set('classic');BF.settings.set('appearance','light');BF.theme.apply();BF.app.go('mine');BF.statsPanel&&BF.statsPanel.open()`],
  /* 分享与传播场景：走真实面板 API，不注入样式、不造假数据。 */
  ['12-card',       `BF.shareCard.open({quote:'土地平旷，屋舍俨然，有良田、美池、桑竹之属。阡陌交通，鸡犬相闻。',bookTitle:'古文小品五篇',author:'陶渊明等',chapterTitle:'桃花源记',note:'此句写尽人间安顿。'})`, 900],
  ['13-report',     `BF.shareReport.open('year')`, 900],
  ['14-transfer',   `BF.library.openTransfer(window.__shotBook)`, 1800],
  ['15-recipes',    `BF.recipes.open()`, 900],
];

/* demo.gif 帧序列：同样走真实界面与公开 API，按「首页 → 书架 → 阅读 → 卡片三版式 → 报告/书单 → 传书 → 搬家」推进。 */
const CARD_DEMO = `BF.shareCard.open({quote:'土地平旷，屋舍俨然，有良田、美池、桑竹之属。阡陌交通，鸡犬相闻。',bookTitle:'古文小品五篇',author:'陶渊明等',chapterTitle:'桃花源记',note:'此句写尽人间安顿。'})`;
const DEMO_SCENES = [
  ['d01-home',   `BF.uiStyle.set('classic');BF.settings.set('appearance','light');BF.theme.apply();BF.app.go('home')`, 600],
  ['d02-shelf',  `BF.app.go('bookshelf')`, 600],
  ['d03-read',   `BF.app.go('reader')`, 600],
  ['d04-card-p', CARD_DEMO, 700],
  ['d05-card-s', `${CARD_DEMO};document.querySelector('[data-sc-fmt="square"]').click()`, 500],
  ['d06-card-w', `${CARD_DEMO};document.querySelector('[data-sc-fmt="wide"]').click()`, 500],
  ['d07-report', `BF.shareReport.open('year')`, 700],
  ['d08-list',   `BF.shareReport.openBookList()`, 700],
  ['d09-xfer',   `BF.library.openTransfer(window.__shotBook)`, 1500],
  ['d10-recipe', `BF.recipes.open()`, 700],
  ['d11-migrate',`BF.migrate.open()`, 700],
];

(async () => {
  const CHROME = process.env.BF_CHROMIUM || '/usr/bin/chromium';
  if (!fs.existsSync(CHROME)) {
    console.log('[SKIP] 截图未运行：找不到 chromium（' + CHROME + '）——环境缺件，非程序失败。');
    console.log('       有 chromium 时重跑；可用 BF_CHROMIUM 指定路径。缺件时请在交回说明中如实标注。');
    process.exitCode = 0; return;
  }
  const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null;
  const scenes = DEMO ? DEMO_SCENES : (only ? SCENES.filter(([id]) => id === only) : SCENES);
  if (!scenes.length) { console.error('未知场景：' + only + '（可用：' + SCENES.map(s => s[0]).join(' ') + '）'); process.exitCode = 1; return; }
  fs.mkdirSync(OUT, { recursive: true });
  console.log('[SHOT] chromium=' + CHROME + ' 场景=' + scenes.length + ' 输出=' + OUT);
  const procs = []; let ws;
  try {
    /* 用带控制接口的 Python 服务托管，14-transfer 才能走真实 /api/ctl/transfer 拿到二维码。 */
    const PY_SRV = path.join(ROOT, '..', '北风服务.py');
    const SHOT_DATA = '/tmp/bf-shots-data';
    try { fs.rmSync(SHOT_DATA, { recursive: true, force: true }); } catch (e) {}
    const usePy = process.env.BF_SHOTS_NODE !== '1' && fs.existsSync(PY_SRV);
    const srv = usePy
      ? spawn(process.env.BF_PYTHON || 'python3', [PY_SRV, String(PORT), path.join(ROOT, '..', 'index.html'), SHOT_DATA],
          { cwd: path.join(ROOT, '..'), stdio: 'ignore', env: { ...process.env, BEIFENG_DATA_DIR: SHOT_DATA } })
      : spawn(process.execPath, [path.join(ROOT, 'tool/serve.mjs'), String(PORT)], { cwd: ROOT, stdio: 'ignore' });
    procs.push(srv); await delay(600);
    /* 每次用干净 profile：旧数据里可能残留上一版「截图样书」，混进书架会把新样书挤掉。 */
    try { fs.rmSync('/tmp/bf-shots-profile', { recursive: true, force: true }); } catch (e) {}
    const chrome = spawn(CHROME, [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      `--remote-debugging-port=${CDP}`, '--user-data-dir=/tmp/bf-shots-profile', '--window-size=1280,900', 'about:blank',
    ], { stdio: 'ignore' });
    procs.push(chrome);
    let tabs;
    for (let i = 0; i < 40; i++) { try { tabs = await getJSON(`http://127.0.0.1:${CDP}/json`); if (tabs?.length) break; } catch {} await delay(250); }
    if (!tabs?.length) throw new Error('CDP 未就绪');
    const page = tabs.find((t) => t.type === 'page');
    ws = new WS(page.webSocketDebuggerUrl); await ws.connect();
    await ws.send('Runtime.enable'); await ws.send('Page.enable');
    await ws.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await ws.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
    let ready = false;
    for (let i = 0; i < 40; i++) {
      const r = await ws.eval(`typeof BF !== 'undefined' && !!(BF.settings && BF.settings.set)`);
      if (r === true) { ready = true; break; } await delay(250);
    }
    if (!ready) throw new Error('页面 BF 未就绪');
    console.log('[SHOT] page-ready');
    await delay(400);
    // 截图要的是「有正文的真实界面」：导入内置示例书（五篇公版古文）并打开。
    // 以前用测试临时造的「截图样书-<时间戳>」，README 里一眼就是占位内容；
    // 现在书架/阅读器/夜间/刊版都拍真书。重复运行时示例书已存在则直接复用并打开。
    const _seedR=await ws.eval(`(async()=>{try{
      if(!(BF.library&&BF.library.importSample)) return 'no-sample';
      var r=await BF.library.importSample({open:true,notify:false});
      var b=(r&&r.book)||null;
      window.__shotBook=(b&&b.id)||null;
      if(!window.__shotBook){
        var bs=BF.store.lsGetArray(BF.store.K.BOOKS_META,[])||[];
        var s=bs.find(function(x){return x&&x.sample===1});
        window.__shotBook=s?s.id:null;
      }
      if(window.__shotBook) await BF.app.openBook(window.__shotBook);
      return JSON.stringify({status:r&&r.status,id:window.__shotBook,open:!!(BF.reader&&BF.reader.cur&&BF.reader.cur.book)});
    }catch(e){return 'err:'+(e&&e.message||e)}})()`);
    console.log('[SHOT] 样书='+JSON.stringify(_seedR));
    let done = 0;
    for (const [id, expr, waitMs] of scenes) {
      // 每场景先回经典、关面板、清气泡，再执行切换表达式
      await ws.eval(`(()=>{try{BF.settingsUI&&BF.settingsUI.close()}catch(e){};try{['share-card-panel','share-report-panel','transfer-panel','recipes-panel','migrate-panel','drawer'].forEach(function(pid){try{if(BF.sheet&&BF.sheet.isOpen&&BF.sheet.isOpen(pid))BF.sheet.close(pid)}catch(e){}})}catch(e){};try{BF.uiStyle&&BF.uiStyle.set('classic')}catch(e){};try{var n=document.querySelector('.bf-noti-list,.bf-noti');if(n)n.innerHTML=''}catch(e){};try{var rt=document.getElementById('resume-tip');if(rt)rt.style.display='none'}catch(e){};})()`);
      const r = await ws.eval(`(()=>{try{${expr};return 'ok'}catch(e){return 'err:'+(e&&e.message||e)}})()`);
      await delay(waitMs || 500);
      /* 直接出 webp：仓库里的截图一律是 webp（体积约为 png 的 1/6），
         这里保持同一格式，产物可直接覆盖仓库对应文件。 */
      const shot = await ws.send('Page.captureScreenshot', { format: 'webp', quality: 90, captureBeyondViewport: false });
      if (shot.result?.data) {
        fs.writeFileSync(path.join(OUT, id + '.webp'), Buffer.from(shot.result.data, 'base64'));
        console.log('  ✓ ' + id + '.webp' + (r === 'ok' ? '' : ' [' + r + ']')); done++;
      } else console.log('  ✗ ' + id + ' 截图失败: ' + JSON.stringify(shot.error || shot));
    }
    console.log('\n✓ 完成 ' + done + '/' + scenes.length + ' 张截图，目录：' + OUT);
  } catch (e) {
    console.error('截图脚本异常：' + e.message); process.exitCode = 1;
  } finally {
    if (ws?.sock) ws.sock.destroy();
    procs.forEach((p) => { try { p.kill('SIGTERM'); } catch {} });
  }
})();
