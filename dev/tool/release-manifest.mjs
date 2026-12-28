#!/usr/bin/env node
/* 发布资产清单 —— 「本地打包产物」与「Release 上给用户看的资源」的唯一对照表。
   为什么要有这张表：
     1. 用户看到的名字和本地文件的名字历来不一致（本地 北风V0.1.0-Preview-win.zip，
        线上 V0.1.0-Preview-win.zip），发版时靠人记，就出现过漏传、传错。
     2. 线上名是给人看的，必须自带信息。曾经的 "-win.zip" 看不出是「绿色免安装」，
        不少人因此以为没有免安装版——所以线上名一律写成 <版本>-<端>-<形态>，
        形态词用 Desktop（原生桌面）/Portable（绿色免安装）/Setup（安装版）/Html（网页版）。
     3. GitHub 的 Release 资源名不接受非 ASCII（中文名会被剥成 "-"），
        所以线上名一律 ASCII，中文说明放在 Release 正文与 README 表格里。

   用法：
     node dev/tool/release-manifest.mjs           打印清单 + 校验本地齐备性
     node dev/tool/release-manifest.mjs --md5     额外打印各产物的 MD5

   退出码：本地缺某个待发布产物 → 1（发布前必过）。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, VER_DISPLAY, PKG } from './patch.mjs';

const REPO = path.dirname(ROOT);          /* 仓库根 */
const DIST = path.join(REPO, 'dist');

/* ── 清单本体 ─────────────────────────────────────────────
   file     ：本地产物（相对仓库根），打包脚本产出
    asset    ：Release 上的资源名（ASCII，用户可见）
    label    ：中文说明，写进 README 表格与 Release 正文
    audience ：这包给谁 */
export const ASSETS = [
  {
    file: PKG + '.html',
    asset: VER_DISPLAY + '.html',
    label: '网页版：浏览器打开即用，数据存在浏览器里',
    audience: '只想读，不想装',
  },
  {
    file: 'dist/' + PKG + '-Desktop-Setup.exe',
    asset: VER_DISPLAY + '-Windows-Desktop-Setup.exe',
    label: 'Windows 原生桌面安装版：独立 Electron 窗口，不依赖浏览器/Python/启动器；装到 %LOCALAPPDATA%\\Programs\\北风，数据独立留存',
    audience: 'Windows，想要真正的桌面程序且要卸载项',
  },
  {
    file: 'dist/' + PKG + '-Desktop-Portable.zip',
    asset: VER_DISPLAY + '-Windows-Desktop-Portable.zip',
    label: 'Windows 原生桌面绿色免安装版：解压双击 北风.exe，独立 Electron 窗口，不写注册表，数据落在 exe 旁的 data/',
    audience: 'Windows，想要独立窗口又不想安装',
  },
  {
    file: 'dist/' + PKG + '-Setup.exe',
    asset: VER_DISPLAY + '-Windows-Setup.exe',
    label: 'Windows 安装版（轻量启动器）：装到 %LOCALAPPDATA%\\北风\\，带开始菜单与桌面图标，可卸载',
    audience: 'Windows，想一步到位且追求小体积',
  },
  {
    file: 'dist/' + PKG + '-win.zip',
    asset: VER_DISPLAY + '-Windows-Green-Portable.zip',
    label: 'Windows 绿色版免安装：解压后双击「一键启动北风.bat」，包内自带 Python 运行时',
    audience: 'Windows，不想装',
  },
  {
    file: 'dist/' + PKG + '-unix.zip',
    asset: VER_DISPLAY + '-macOS-Linux-Green-Portable.zip',
    label: 'macOS / Linux 绿色版免安装：解压后 ./启动北风.sh，零依赖，只用系统自带 python3',
    audience: 'macOS / Linux',
  },
];

/* 源码交付包不在 dist/（由发布流程单独产出），单列，避免被误当成普通用户资产 */
export const SOURCE_DELIVERY = {
  asset: 'beifeng-source-delivery-0.1.0-preview.zip',
  label: '源码交付包：完整项目（无 .git），供审阅或接手，非普通用户用',
};

const md5 = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');

/* 主流程只在「直接运行本文件」时执行；被 import（如 repo-boundary 取 ASSETS）时不跑，
   否则导入方会平白多出一屏输出，甚至被这里的 process.exit(1) 打断。 */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isMain) main();

function main() {
const wantMd5 = process.argv.includes('--md5');

console.log('【发布资产清单】' + VER_DISPLAY + '（本地 dist/ ↔ Release 资源名）\n');
let bad = 0;
const rows = [];
for (const a of ASSETS) {
  const abs = path.join(REPO, a.file);
  if (!fs.existsSync(abs)) {
    console.log('  ✗ 缺产物 ' + a.file + '（发布前必须补齐）');
    bad++;
    continue;
  }
  const size = fs.statSync(abs).size;
  const h = md5(abs);
  rows.push({ ...a, size, md5: h, local: a.file });
  console.log('  ✓ ' + a.asset);
  console.log('      本地 ' + a.file + ' · ' + (size / 1048576).toFixed(1) + ' MB · MD5 ' + h);
  console.log('      ' + a.label);
}
console.log('  · ' + SOURCE_DELIVERY.asset + '（源码交付包，不在 dist/，发布流程单独产出）');
console.log('      ' + SOURCE_DELIVERY.label);

if (wantMd5) {
  console.log('\n【MD5 汇总（用于发布后下载端到端校验）】');
  for (const r of rows) console.log('  ' + r.md5 + '  ' + r.asset);
}

if (bad > 0) {
  console.error('\n✗ 发布资产不齐：' + bad + ' 项缺失');
  process.exit(1);
}
console.log('\n✓ 发布资产齐备：' + rows.length + ' 个用户资产 + 1 个源码交付包');
}
