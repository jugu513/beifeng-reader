/* Electron 实跑烟测：原生窗口 + 内置服务 + 页面加载 + 数据落盘。
   用法：xvfb-run -a ./node_modules/.bin/electron --no-sandbox --disable-gpu tests/smoke.cjs */
'use strict';
const { app } = require('electron');
const path = require('path');
const fs = require('fs');

/* 数据落到临时目录，不污染真实用户数据 */
const tmp = path.join(app.getPath('temp'), 'bf-desktop-smoke-' + process.pid);
process.env.BEIFENG_DATA_DIR = tmp;

const { getWindow, getService } = require('../main.cjs');

let done = false;
async function check() {
  const win = getWindow();
  const svc = getService();
  if (!win || !svc || win.isDestroyed()) return false;
  const title = win.getTitle();
  const url = win.webContents.getURL();
  if (!url.startsWith('http://127.0.0.1:')) return false;
  try {
    const boot = await (await fetch(svc.url + 'api/boot')).json();
    const ctl = await (await fetch(svc.url + 'api/ctl/status', { headers: { 'X-BF-Token': boot.guard.ctlToken } })).json();
    if (!boot.ok || !ctl.ok || ctl.engine !== 'electron') throw new Error('控制面异常');
    await fetch(svc.url + 'api/data/smoke', {
      method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{"ok":true}',
    });
    if (!fs.existsSync(path.join(tmp, 'smoke.json'))) throw new Error('数据未落盘');
    const html = await win.webContents.executeJavaScript('document.title + "|" + (typeof BF) + "|" + location.protocol');
    console.log('SMOKE_OK title=' + title + ' url=' + url + ' page=' + html + ' dataDir=' + svc.dataDir);
    return true;
  } catch (e) {
    console.log('SMOKE_FAIL ' + String(e && e.message || e));
    return true;
  }
}

const timer = setInterval(async () => {
  if (done) return;
  if (await check()) { done = true; clearInterval(timer); setTimeout(() => app.quit(), 200); }
}, 300);
setTimeout(() => { if (!done) { done = true; console.log('SMOKE_TIMEOUT'); app.quit(); } }, 30000);
