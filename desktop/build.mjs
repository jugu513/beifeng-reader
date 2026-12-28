#!/usr/bin/env node
/* 北风桌面版构建编排 —— 不动成品一字，只用打包好的成品 HTML 作为渲染层。
   用法：cd desktop && node build.mjs [--skip-electron]

   流程：
     ⓪ 校验仓库根成品 MD5（与 13 道签字闸同一口径）
     ① 准备 app/ 资源（北风.html + 数据服务核心 + 文档）
     ② electron-builder 产出 win-unpacked / Linux AppImage / deb（及 macOS zip）
     ③ makensis 用 win-unpacked 打 Windows Setup.exe
     ④ 将产物按 release-manifest.mjs 的命名复制到仓库根 dist/，打印 MD5 */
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
fs.rmSync(REL, { recursive: true, force: true });

if (!process.argv.includes('--skip-electron')) {
  console.log('\n【② electron-builder 打包】');
  const builder = path.join(HERE, 'node_modules/.bin/electron-builder');
  if (!fs.existsSync(builder)) throw new Error('缺 electron-builder，先 cd desktop && npm install');
  const r = spawnSync(builder, ['--win', '--linux', '--publish', 'never'], { cwd: HERE, stdio: 'inherit' });
  if (r.status !== 0) throw new Error('electron-builder 失败（退出码 ' + r.status + '）');
  const rm = spawnSync(builder, ['--mac', '--publish', 'never'], { cwd: HERE, stdio: 'inherit' });
  if (rm.status !== 0) console.log('  ! macOS 交叉打包未成功（需在 Mac 上打 .dmg），Windows/Linux 不受影响');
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

console.log('\n【④ 汇总到仓库根 dist/】');
const list = [];
function put(from, name) {
  const to = path.join(DIST, name);
  fs.copyFileSync(from, to);
  list.push({ name, size: fs.statSync(to).size, md5: md5(to) });
  console.log('  ✓ ' + name + '  ' + (list[list.length - 1].size / 1048576).toFixed(1) + ' MB  ' + list[list.length - 1].md5);
}
put(setupTmp, PKG + '-Setup.exe');
/* 绿色便携版：套一层同名文件夹，解压不散文件 */
const zipOut = path.join(DIST, PKG + '-win.zip');
const stage = path.join(REL, 'stage');
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(path.join(stage, '北风'), { recursive: true });
fs.cpSync(winUnpacked, path.join(stage, '北风'), { recursive: true });
execFileSync('zip', ['-qry', zipOut, '北风'], { cwd: stage });
list.push({ name: PKG + '-win.zip', size: fs.statSync(zipOut).size, md5: md5(zipOut) });
console.log('  ✓ ' + PKG + '-win.zip  ' + (list[list.length - 1].size / 1048576).toFixed(1) + ' MB  ' + list[list.length - 1].md5);

for (const f of fs.readdirSync(REL)) {
  if (f.endsWith('.AppImage')) put(path.join(REL, f), PKG + '-linux.AppImage');
  else if (f.endsWith('.deb')) put(path.join(REL, f), PKG + '-linux.deb');
  else if (f.includes('mac') && f.endsWith('.zip')) put(path.join(REL, f), PKG + '-mac.zip');
}
console.log('\n【MD5 汇总】');
for (const x of list) console.log('  ' + x.md5 + '  ' + x.name);
