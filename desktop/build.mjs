#!/usr/bin/env node
/* 北风桌面版构建编排 —— 不动成品一字，只用打包好的成品 HTML 作为渲染层。
   用法：cd desktop && node build.mjs [--skip-electron]

   流程：
     ⓪ 校验仓库根成品 MD5（与 13 道签字闸同一口径）
     ① 准备 app/ 资源（北风.html + 数据服务核心 + 文档）
     ② electron-builder 产出 win-unpacked
     ③ makensis 用 win-unpacked 打 Windows 安装版 Setup.exe
     ④ 把 win-unpacked 原样打成 Windows 桌面绿色免安装版 Portable.zip
     ⑤ 将产物按 release-manifest.mjs 的命名复制到仓库根 dist/，打印 MD5 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { PKG, VER } from '../dev/tool/patch.mjs';

const HERE = path.resolve(import.meta.dirname);
const REPO = path.dirname(HERE);
const DIST = path.join(REPO, 'dist');
const REL = path.join(HERE, 'release');
const APP = path.join(HERE, 'app');
const EXPECT_MD5 = '7fb565478a2fb95c5bdac3f2210b4953';
const md5 = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');

const SRC_HTML = path.join(REPO, PKG + '.html');
console.log('【⓪ 成品指纹】');
if (!fs.existsSync(SRC_HTML)) throw new Error('缺成品：' + SRC_HTML);
const h = md5(SRC_HTML);
if (h !== EXPECT_MD5) throw new Error('成品指纹不符：期望 ' + EXPECT_MD5 + '，实际 ' + h);
console.log('  ✓ ' + h + '（与 13 道闸一致）');

console.log('\n【① 准备 app/ 资源】');
fs.rmSync(APP, { recursive: true, force: true });
fs.mkdirSync(APP, { recursive: true });
const copies = [
  [SRC_HTML, path.join(APP, '北风.html')],
  [path.join(REPO, 'dev/tool/_dataserver_core.cjs'), path.join(APP, '_dataserver_core.cjs')],
  [path.join(REPO, 'dev/tool/_ssrf.cjs'), path.join(APP, '_ssrf.cjs')],
  [path.join(REPO, 'README.md'), path.join(APP, 'README.md')],
  [path.join(REPO, 'LICENSE'), path.join(APP, 'LICENSE')],
  [path.join(REPO, 'THIRD-PARTY-NOTICES.md'), path.join(APP, 'THIRD-PARTY-NOTICES.md')],
];
for (const [from, to] of copies) {
  if (!fs.existsSync(from)) throw new Error('缺资源：' + from);
  fs.copyFileSync(from, to);
}
if (md5(path.join(APP, '北风.html')) !== EXPECT_MD5) throw new Error('复制后的成品字节变化');
console.log('  ✓ 6 项资源就位，内置 HTML 字节未变');

/* NSIS 只认带 BOM 的 UTF-8，否则中文安装文案乱码。 */
const nsi = path.join(HERE, 'installer.nsi');
const nsiText = fs.readFileSync(nsi, 'utf8').replace(/^\uFEFF/, '');
if (!nsiText.startsWith('\uFEFF')) fs.writeFileSync(nsi, '\uFEFF' + nsiText, 'utf8');

fs.mkdirSync(DIST, { recursive: true });

if (!process.argv.includes('--skip-electron')) {
  fs.rmSync(REL, { recursive: true, force: true });
  console.log('\n【② electron-builder 打包】');
  const builder = path.join(HERE, 'node_modules/.bin/electron-builder');
  if (!fs.existsSync(builder)) throw new Error('缺 electron-builder，先 cd desktop && npm install');
  const r = spawnSync(builder, ['--win', '--publish', 'never'], { cwd: HERE, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('electron-builder 失败（退出码 ' + r.status + '）');
}

console.log('\n【③ makensis 打 Windows 安装版】');
const winUnpacked = path.join(REL, 'win-unpacked');
const exe = path.join(winUnpacked, '北风.exe');
if (!fs.existsSync(exe)) throw new Error('缺 win-unpacked/北风.exe');
const setupTmp = path.join(REL, 'beifeng-setup.exe');
execFileSync('makensis', [
  '-DAPP_DIR=' + winUnpacked,
  '-DOUT_FILE=' + setupTmp,
  '-DICON_FILE=' + path.join(HERE, 'assets/icon.ico'),
  '-DVER=' + VER,
  nsi,
], { stdio: 'inherit' });
console.log('  ✓ ' + setupTmp);

console.log('\n【④ 打 Windows 桌面绿色免安装版】');
/* win-unpacked 原样复制进一层 PKG/ 目录再压，解压不散文件。
   不放 installed.flag：service.cjs 据此判定为绿色版，数据落在 exe 旁的 data/。 */
const portableStage = path.join(REL, 'portable', PKG);
fs.rmSync(path.join(REL, 'portable'), { recursive: true, force: true });
fs.mkdirSync(portableStage, { recursive: true });
function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    if (ent.name === 'installed.flag') continue;
    const s = path.join(src, ent.name), d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyTree(s, d);
    else fs.copyFileSync(s, d);
  }
}
copyTree(winUnpacked, portableStage);
if (!fs.existsSync(path.join(portableStage, '北风.exe'))) throw new Error('绿色版缺 北风.exe');
const portableTmp = path.join(REL, 'beifeng-desktop-portable.zip');
fs.rmSync(portableTmp, { force: true });
const zp = spawnSync('zip', ['-Xr9q', portableTmp, PKG], { cwd: path.join(REL, 'portable'), stdio: 'inherit' });
if (zp.status !== 0) throw new Error('zip 绿色版失败（退出码 ' + zp.status + '）');
const zt = spawnSync('unzip', ['-tqq', portableTmp], { stdio: 'pipe' });
if (zt.status !== 0) throw new Error('绿色版 zip 完整性自检失败');
console.log('  ✓ ' + portableTmp);

console.log('\n【⑤ 汇总到仓库根 dist/】');
const list = [];
function put(from, name) {
  const to = path.join(DIST, name);
  fs.copyFileSync(from, to);
  list.push({ name, size: fs.statSync(to).size, md5: md5(to) });
  console.log('  ✓ ' + name + '  ' + (list[list.length - 1].size / 1048576).toFixed(1) + ' MB  ' + list[list.length - 1].md5);
}
/* 原生桌面版只发 Windows 安装版与绿色免安装版，与轻量启动器版共存于 latest。
   名字带 Desktop 与轻量 Setup 区分；其余端的 Electron 包不产出、不发布。 */
put(setupTmp, PKG + '-Desktop-Setup.exe');
put(portableTmp, PKG + '-Desktop-Portable.zip');
console.log('\n【MD5 汇总】');
for (const x of list) console.log('  ' + x.md5 + '  ' + x.name);
