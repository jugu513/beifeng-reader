/* 北风桌面版主进程 —— Electron 原生窗口 + 内置 Node 服务。
   与单文件版同源同构：加载的正是仓库根那份「北风V0.1.0-Preview.html」，一字不改，
   因此 13 道签字闸与四份成品指纹继续有效；差别只在承载方式：
     · 独立桌面窗口（无地址栏、无浏览器标签、系统菜单与原生文件对话框）
     · 内置 127.0.0.1 服务（_dataserver_core + 控制面），数据落到本机真实文件夹
     · 零 Python / 零 bat / 零系统浏览器依赖 */
'use strict';
const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const { createDesktopService } = require('./service.cjs');

const APP_NAME = '北风';
const HOME_URL = 'https://github.com/jugu513/beifeng-reader';
const CONTACT = 'mailto:bytelate@163.com';
let win = null;
let service = null;

function appDir() {
  return app.isPackaged ? path.dirname(app.getPath('exe')) : path.join(__dirname, 'app');
}

function isInstalled() {
  try { return fs.existsSync(path.join(appDir(), 'installed.flag')); } catch (e) { return false; }
}

function htmlFile() {
  return path.join(__dirname, 'app', '北风.html');
}

function iconFile() {
  const f = path.join(__dirname, 'assets', 'icon.png');
  return fs.existsSync(f) ? f : undefined;
}

/* 只允许打开自己的回环页面；任何外部导航都交给系统浏览器（且限 https / mailto）。 */
function safeExternal(url) {
  return /^https:\/\//i.test(String(url || '')) || /^mailto:/i.test(String(url || ''));
}

function sendCommand(cmd) {
  if (!win || win.isDestroyed()) return;
  try { win.webContents.executeJavaScript("(function(){var el=document.getElementById('file-input');if(el)el.click();})()", true); } catch (e) {}
}

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const tpl = [
    ...(isMac ? [{ label: APP_NAME, submenu: [
      { role: 'about', label: '关于北风' },
      { type: 'separator' },
      { role: 'hide', label: '隐藏' },
      { role: 'quit', label: '退出北风' },
    ] }] : []),
    {
      label: '文件',
      submenu: [
        { label: '导入书籍…', accelerator: 'CmdOrCtrl+O', click: () => sendCommand('import') },
        { type: 'separator' },
        { label: '打开数据目录', click: () => { if (service && service.resolved) shell.openPath(service.dataDir); } },
        { type: 'separator' },
        { role: isMac ? 'close' : 'quit', label: isMac ? '关闭窗口' : '退出' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' }, { role: 'redo', label: '重做' }, { type: 'separator' },
        { role: 'cut', label: '剪切' }, { role: 'copy', label: '复制' }, { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全屏' },
        { role: 'toggleDevTools', label: '开发者工具' },
      ],
    },
    {
      label: '帮助',
      submenu: [
        { label: '关于北风', click: () => dialog.showMessageBox(win, {
          type: 'info', title: '关于北风',
          message: APP_NAME,
          detail: '离线优先的桌面阅读器：书架、听书、读书卡片、年度报告。\n数据目录：' + (service ? service.dataDir : '—') + '\n' + HOME_URL,
          buttons: ['好'],
        }) },
        { label: '联系作者', click: () => shell.openExternal(CONTACT) },
        { label: '项目主页', click: () => shell.openExternal(HOME_URL) },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

async function createWindow() {
  const html = htmlFile();
  if (!fs.existsSync(html)) {
    dialog.showErrorBox('北风启动失败', '缺少内置页面：' + html);
    app.quit();
    return;
  }
  const page = fs.readFileSync(html);
  service = createDesktopService({
    appDir: appDir(),
    install: isInstalled(),
    servedFile: page,
    shell,
    onQuit: () => app.quit(),
  });
  const { url } = await service.listen();

  win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 900, minHeight: 600,
    title: APP_NAME, icon: iconFile(), show: false,
    backgroundColor: '#f6f3ec',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false,
    },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (safeExternal(target)) shell.openExternal(target);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, target) => {
    if (!String(target || '').startsWith(service.url) && !safeExternal(target)) e.preventDefault();
  });
  win.on('closed', () => { win = null; });
  buildMenu();
  await win.loadURL(url);
}

module.exports = { getWindow: () => win, getService: () => service };

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.on('ready', () => { createWindow().catch((e) => { dialog.showErrorBox('北风启动失败', String(e && e.message || e)); app.quit(); }); });
  app.on('activate', () => { if (!win) createWindow().catch(() => {}); });
  app.on('before-quit', () => { if (service) service.close(); });
}
