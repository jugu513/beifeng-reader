#!/usr/bin/env node
/* Windows 原生桌面绿色版（Tauri）打包 —— 产出给 Windows 桌面用户的免安装 zip。
   用法：node dev/tool/pack-tauri.mjs

   与 pack.mjs / pack-installer.mjs 的区别：
     · 外壳是 Tauri 2 + 系统 WebView2（不是 Electron），体积约 14 MB；
     · 仍沿用内置 Python 运行时（app/runtime/python）跑北风服务.py，页面逻辑一字不改；
     · 壳产物由 desktop/tauri 交叉编译得到（见 desktop/tauri/README.md），本脚本只负责组装。

   产出：dist/<PKG>-Desktop-Tauri.zip，内部顶层目录「北风/」，解压不散文件。
   依赖（不入库，缺了会明确报错）：运行时/python（Windows embeddable Python 3.12）。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT, PKG } from './patch.mjs';

const PUB = path.dirname(ROOT);                       /* 仓库根 */
const OUT_DIR = path.join(PUB, 'dist');
const OUT = path.join(OUT_DIR, PKG + '-Desktop-Tauri.zip');
const TAURI = path.join(PUB, 'desktop', 'tauri');
const PKG_DIR = path.join(PUB, 'desktop', 'tauri', 'pkg');
const EXE_NAME = '北风.exe';
const SHELL = path.join(TAURI, 'target', 'x86_64-pc-windows-gnu', 'release', 'beifeng-desktop.exe');
const WEBVIEW2 = path.join(TAURI, 'WebView2Loader.dll');
const RUNTIME = path.join(PUB, '运行时', 'python');
const STAGE = path.join(OUT_DIR, '.tauri-stage', '北风');
const MD5 = '1eb2d67b7745194b1ac5cb1e29903905';      /* 成品指纹，与 pack.mjs / README 同步 */

const md5 = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');
const fail = (msg) => { console.error('✗ ' + msg); process.exit(1); };

/* ⓪ 成品指纹 */
const main = path.join(PUB, PKG + '.html');
if (!fs.existsSync(main)) fail('缺成品：' + PKG + '.html');
const h = md5(main);
if (h !== MD5) fail('成品指纹不一致：\n  期望 ' + MD5 + '\n  实际 ' + h + '\n  先 node dev/tool/deploy.mjs 同步成品');

/* ① 壳产物与依赖 */
if (!fs.existsSync(SHELL)) {
  fail('缺桌面壳产物：' + path.relative(PUB, SHELL) + '\n  先跑 desktop/tauri/build-windows.sh（需 Rust + mingw-w64）');
}
if (!fs.existsSync(WEBVIEW2)) fail('缺 WebView2Loader.dll：' + path.relative(PUB, WEBVIEW2));
if (!fs.existsSync(RUNTIME)) fail('缺内置运行时：运行时/python（Windows embeddable Python，不入库）');

/* ② 组装 */
fs.rmSync(path.dirname(STAGE), { recursive: true, force: true });
fs.mkdirSync(path.join(STAGE, 'app'), { recursive: true });
fs.mkdirSync(path.join(STAGE, 'data'), { recursive: true });
fs.copyFileSync(SHELL, path.join(STAGE, EXE_NAME));
fs.copyFileSync(WEBVIEW2, path.join(STAGE, 'WebView2Loader.dll'));
fs.copyFileSync(main, path.join(STAGE, 'app', 'index.html'));
fs.copyFileSync(path.join(PUB, '北风服务.py'), path.join(STAGE, 'app', 'service.py'));
fs.cpSync(RUNTIME, path.join(STAGE, 'app', 'runtime', 'python'), { recursive: true });
fs.copyFileSync(path.join(PUB, 'LICENSE'), path.join(STAGE, 'LICENSE'));
fs.copyFileSync(path.join(PUB, 'THIRD-PARTY-NOTICES.md'), path.join(STAGE, 'THIRD-PARTY-NOTICES.md'));
fs.copyFileSync(path.join(PKG_DIR, 'README.md'), path.join(STAGE, 'README.md'));
fs.copyFileSync(path.join(PKG_DIR, '使用说明.md'), path.join(STAGE, '使用说明.md'));
fs.copyFileSync(path.join(PKG_DIR, 'data-说明.txt'), path.join(STAGE, 'data', '说明.txt'));

/* ③ 打包 */
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.rmSync(OUT, { force: true });
const z = spawnSync('zip', ['-rq', OUT, '北风'], { cwd: path.dirname(STAGE), stdio: 'inherit' });
if (z.status !== 0) fail('zip 失败（退出码 ' + z.status + '）');
fs.rmSync(path.dirname(STAGE), { recursive: true, force: true });

const size = fs.statSync(OUT).size;
console.log('✓ ' + path.relative(PUB, OUT) + ' · ' + (size / 1048576).toFixed(1) + ' MB · MD5 ' + md5(OUT));
console.log('  线上资源名：' + PKG + '-Windows-Green-Portable-Tauri.zip（见 release-manifest.mjs）');
