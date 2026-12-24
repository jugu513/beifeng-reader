#!/usr/bin/env node
/* 无语音 CDP 冒烟（V4-D2）：零依赖（Node 标准库）+ --remote-debugging-pipe，不依赖语音合成。
   做什么：起一份本地服务（可复用已有 --url），开一个「没有 speechSynthesis」的 Chromium 会话
   （addScriptToEvaluateOnNewDocument 里把 window.speechSynthesis 置 undefined，模拟无语音环境），
   打开首页 → 断言应用外壳、关键命名空间、页面就绪、无未捕获异常 / console.error，退出码 0/1。
   为什么用 pipe 而不是 WebSocket：Node 20 没有全局 WebSocket，仓库不留第三方依赖；
   Chromium 的 --remote-debugging-pipe 用 fd 3（读命令）/ fd 4（写响应）+ NUL 分隔 JSON，stdbuf 都能跑。 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const argOf = (name, def) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
const USE_JSON = process.argv.includes('--json');
const TIMEOUT = Number(argOf('--timeout', '20000'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const portOpen = (port) => new Promise((resolve) => {
  const s = net.connect({ port, host: '127.0.0.1' });
  s.once('connect', () => { s.destroy(); resolve(true); });
  s.once('error', () => resolve(false));
});
const freePort = () => new Promise((resolve) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
});

function findChrome() {
  const explicit = argOf('--chrome', process.env.CHROME_BIN || '');
  if (explicit) return explicit;
  const cands = [];
  if (process.platform === 'win32') {
    for (const base of [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]) {
      if (!base) continue;
      cands.push(path.join(base, 'Google/Chrome/Application/chrome.exe'), path.join(base, 'Microsoft/Edge/Application/msedge.exe'));
    }
  } else if (process.platform === 'darwin') {
    cands.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
  } else {
    cands.push('/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/snap/bin/chromium');
  }
  for (const c of cands) if (fs.existsSync(c)) return c;
  for (const name of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'chrome', 'msedge']) {
    const w = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8' });
    if (w.status === 0 && w.stdout.trim()) return w.stdout.trim().split(/\r?\n/)[0];
  }
  return '';
}

/* ── 极简 CDP over pipe ── */
function makeCdp(child) {
  const w = child.stdio[3], r = child.stdio[4];
  let buf = '';
  let seq = 0;
  const waits = new Map();
  const events = [];
  r.setEncoding('utf8');
  r.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\0')) >= 0) {
      const raw = buf.slice(0, i); buf = buf.slice(i + 1);
      if (!raw) continue;
      let msg; try { msg = JSON.parse(raw); } catch (e) { continue; }
      if (msg.id && waits.has(msg.id)) { const { res, rej } = waits.get(msg.id); waits.delete(msg.id); msg.error ? rej(new Error(msg.error.message || JSON.stringify(msg.error))) : res(msg.result || {}); }
      else if (msg.method) events.push(msg);
    }
  });
  return {
    events,
    send(method, params = {}, sessionId) {
      const id = ++seq;
      const payload = { id, method, params };
      if (sessionId) payload.sessionId = sessionId;
      w.write(JSON.stringify(payload) + '\0');
      return new Promise((res, rej) => {
        waits.set(id, { res, rej });
        setTimeout(() => { if (waits.has(id)) { waits.delete(id); rej(new Error('CDP 超时：' + method)); } }, 15000);
      });
    },
  };
}

const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => {
  if (cond) { t.pass++; } else { t.fail++; }
  if (!USE_JSON) console.log('  ' + (cond ? '✓' : '✗') + ' ' + name + (extra ? ' — ' + extra : ''));
  return !!cond;
};

let srv = null, chrome = null, tmpDir = '';
let exitCode = 1;
try {
  let url = argOf('--url', '');
  if (!url) {
    const port = await freePort();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-smoke-'));
    const dataDir = path.join(tmpDir, 'data'); fs.mkdirSync(dataDir, { recursive: true });
    const py = process.platform === 'win32' ? 'python' : 'python3';
    srv = spawn(py, [path.join(REPO, '北风服务.py'), String(port), path.join(REPO, 'index.html'), REPO], { cwd: REPO, env: { ...process.env, BEIFENG_DATA_DIR: dataDir }, stdio: 'ignore', windowsHide: true });
    for (let i = 0; i < 60; i++) { if (await portOpen(port)) break; await sleep(150); }
    if (!(await portOpen(port))) throw new Error('本地服务没起来（' + py + ' 北风服务.py ' + port + '）——可用 --url 指定已有服务');
    url = 'http://127.0.0.1:' + port + '/index.html';
  }
  const bin = findChrome();
  if (!bin) throw new Error('找不到 Chromium/Chrome（用 --chrome 或环境变量 CHROME_BIN 指定）');
  if (!tmpDir) tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-smoke-'));
  const profile = path.join(tmpDir, 'profile');
  chrome = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-pipe', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--window-size=1280,900', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
  const cdp = makeCdp(chrome);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => cdp.send(m, p, sessionId);
  await S('Page.enable'); await S('Runtime.enable'); await S('Log.enable');
  /* 无语音环境：把 speechSynthesis 拿掉（模拟没有 TTS 的浏览器/被禁用的设备） */
  await S('Page.addScriptToEvaluateOnNewDocument', { source: "try{Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true,writable:true});}catch(e){window.speechSynthesis=undefined;}" });
  await S('Page.navigate', { url });
  let ready = false;
  const t0 = Date.now();
  while (Date.now() - t0 < TIMEOUT) {
    const r = await S('Runtime.evaluate', { expression: "document.readyState === 'complete' && !!(window.BF && BF.appState && BF.library && BF.reader)", returnByValue: true });
    if (r && r.result && r.result.value === true) { ready = true; break; }
    await sleep(150);
  }
  const ev = async (expr) => { const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); return r && r.result ? r.result.value : undefined; };
  const bootMs = Date.now() - t0;
  ok('应用外壳就绪（BF.appState / BF.library / BF.reader）', ready, bootMs + 'ms');
  const title = await ev('document.title');
  ok('标题含「北风」', /北风/.test(String(title || '')), String(title));
  const noSpeech = await ev("typeof window.speechSynthesis === 'undefined'");
  ok('会话确为无语音环境（speechSynthesis === undefined）', noSpeech === true);
  const ns = await ev("JSON.stringify({v: BF.VERSION || BF.VERSION_DISPLAY || '', page: BF.appState.currentPage, lib: typeof BF.library.chapNo, tts: typeof (BF.tts && BF.tts.start), ai: typeof (BF.ai && BF.ai.tools), hk: typeof (BF.hotkeys && BF.hotkeys.fmt)})");
  let nso = {}; try { nso = JSON.parse(ns); } catch (e) {}
  ok('关键命名空间齐备（chapNo / tts.start / ai.tools / hotkeys.fmt）', nso.lib === 'function' && nso.tts === 'function' && nso.ai === 'object' && nso.hk === 'function', String(ns));
  ok('首屏落在书架/首页且无音色列表仍可初始化语音模块', (nso.page === 'home' || nso.page === 'bookshelf') && nso.tts === 'function', 'page=' + nso.page);
  await sleep(400);
  const errs = cdp.events.filter((m) => m.method === 'Runtime.exceptionThrown' || (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') || (m.method === 'Log.entryAdded' && m.params.entry.level === 'error'))
    .map((m) => {
      if (m.method === 'Runtime.exceptionThrown') return 'EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').slice(0, 160);
      if (m.method === 'Runtime.consoleAPICalled') return 'CONSOLE ' + (m.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 160);
      return 'LOG ' + (m.params.entry.text || '').slice(0, 160);
    });
  ok('无未捕获异常 / console.error', errs.length === 0, errs.slice(0, 3).join(' | '));
  exitCode = t.fail ? 1 : 0;
  if (USE_JSON) console.log(JSON.stringify({ url, chrome: path.basename(bin), bootMs, pass: t.pass, fail: t.fail, errors: errs }));
  else console.log('smoke-cdp：' + t.pass + ' pass / ' + t.fail + ' fail（' + url + ' · ' + bootMs + 'ms）');
  try { await cdp.send('Browser.close'); } catch (e) {}
} catch (e) {
  t.fail++;
  if (USE_JSON) console.log(JSON.stringify({ pass: t.pass, fail: t.fail, error: String(e && e.message || e) }));
  else console.error('smoke-cdp 失败：' + (e && e.message || e));
  exitCode = 1;
} finally {
  try { chrome && chrome.kill(); } catch (e) {}
  try { srv && srv.kill(); } catch (e) {}
  try { if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) {}
}
process.exit(exitCode);
