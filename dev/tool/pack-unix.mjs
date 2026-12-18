#!/usr/bin/env node
/* macOS / Linux 绿色版打包 —— 产出给 Unix 用户的免安装 zip。
   用法：node dev/tool/pack-unix.mjs

   与 pack.mjs（Windows 版）的区别：
     · Windows 版自带 embeddable Python 运行时（Windows 才有），故包 12 MB；
       mac/Linux 零依赖——系统自带 python3，故不带运行时，包仅几百 KB。
     · 启动器是 启动北风.sh（不是 .bat），且需保留可执行位。
     · 不装 .bat（Windows 专用）。必须装 北风服务.py —— 2026-12-17 起 sh 不再内嵌
       服务副本，三端共用仓库根这一份守护服务；少了它启动器会给人话报错并退出。
   产出：dist/<PKG>-unix.zip，内部套一层同名文件夹，解压不散文件。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT, PKG } from './patch.mjs';

const PUB = path.dirname(ROOT);   /* 仓库根：面向使用者的发布成品与启动器都在这里 */
const OUT_DIR = path.join(PUB, 'dist');
const OUT = path.join(OUT_DIR, PKG + '-unix.zip');
const LAUNCHER = '启动北风.sh';
const SUBDIR = '程序';
const FILES = [
  PKG + '.html',
  '北风服务.py',     /* 唯一守护服务：启动北风.sh 直接调用它，不再内嵌副本 */
  'README.md',
  'LICENSE',
  '北风.ico',        /* 图标：可自行拖到 Dock / 桌面 */
];
/* 启动北风.sh 不作为普通程序文件进「程序」子目录——它只在 zip 顶层放一份（下方单独 chmod），
   避免程序/里出现一份用户永远不会双击的副本（2026-12-17 清遗留）。 */
/* 官方指纹：与 README、校验文件.bat、pack.mjs 保持一致；改成品必须同步。 */
const EXPECT_MD5 = '4ba8ee02b09a4550675c0847b0f63c54';

const md5 = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');

/* ⓪ 成品指纹 */
const main = path.join(PUB, FILES[0]);
if (!fs.existsSync(main)) { console.error('✗ 缺成品：' + FILES[0]); process.exit(1); }
const h = md5(main);
if (h !== EXPECT_MD5) {
  console.error(`✗ 成品指纹不符：${h.slice(0, 12)} ≠ 期望 ${EXPECT_MD5.slice(0, 12)}——先同步成品再打包`);
  process.exit(1);
}
console.log('  ✓ 成品指纹 ' + h.slice(0, 12));

/* ① 文件齐否 */
const missing = [LAUNCHER, ...FILES].filter((f) => !fs.existsSync(path.join(PUB, f)));
if (missing.length) { console.error('✗ 缺文件：' + missing.join('、')); process.exit(1); }
console.log('  ✓ 用户文件齐 · ' + FILES.length + ' 项');

/* ② 打包：zip 内套 PKG/ 一层。
   目录结构：PKG/启动北风.sh（顶层，chmod +x 后直接跑）
             PKG/程序/<其余程序文件>（其余都收进子目录，与 Windows 版一致） */
fs.mkdirSync(OUT_DIR, { recursive: true });
const stage = path.join(OUT_DIR, PKG);
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
/* 启动器放最外层：解压后一眼可见，chmod +x 后 ./启动北风.sh 即用 */
fs.copyFileSync(path.join(PUB, LAUNCHER), path.join(stage, LAUNCHER));
fs.chmodSync(path.join(stage, LAUNCHER), 0o755);
const sub = path.join(stage, SUBDIR);
fs.mkdirSync(sub, { recursive: true });
for (const f of FILES) {
  fs.copyFileSync(path.join(PUB, f), path.join(sub, f));
}
fs.rmSync(OUT, { force: true });
const r = spawnSync('zip', ['-Xr9q', OUT, PKG], { cwd: OUT_DIR, encoding: 'utf8' });
fs.rmSync(stage, { recursive: true, force: true });
if (r.status !== 0) { console.error('✗ zip 失败：' + (r.stderr || r.stdout)); process.exit(1); }
const size = fs.statSync(OUT).size;
console.log('  ✓ ' + path.relative(PUB, OUT) + ' · ' + (size / 1024).toFixed(0) + ' KB');

/* ③ 包内清单自检：完整性 + 条目结构 + 启动器可执行位 */
const t = spawnSync('unzip', ['-tqq', OUT], { encoding: 'utf8' });
if (t.status !== 0) { console.error('✗ 包完整性自检失败'); process.exit(1); }
const l = spawnSync('unzip', ['-Z1', OUT], { encoding: 'utf8' });
const entries = String(l.stdout || '').trim().split('\n').filter(Boolean);
const rootOk = entries.every((e) => e.startsWith(PKG + '/'));
const launcherTop = entries.includes(PKG + '/' + LAUNCHER);
const appInSub = entries.includes(PKG + '/' + SUBDIR + '/' + PKG + '.html');
/* zip 会保留 Unix 权限位（-X 只影响扩展属性，不影响权限）。
   启动器必须带 x 位，否则解压后 ./启动北风.sh 报 Permission denied。
   unzip -Z 的权限列形如 -rwxr-xr-x，逐字符判断第 4 位是否为 x。 */
const perm = spawnSync('unzip', ['-Z', '-l', OUT], { encoding: 'utf8' });
const shLines = String(perm.stdout || '').split('\n').filter((l) => l.includes('启动北风.sh'));
const execOk = shLines.length > 0 && shLines.every((l) => {
  const m = l.match(/^([-dl])([rwx-]{9})/);
  if (!m) return false;
  /* 权限串是三组：属主 rwx(0-2) 组组 rwx(3-5) 其他人 rwx(6-8)。
     属主执行位在索引 2，不是 3 —— 数错位会误判为「没执行位」。 */
  return m[2][2] === 'x';
});
console.log('  ✓ 包内 ' + entries.length + ' 个条目' + (rootOk ? '' : '（警告：有条目在套夹外）'));
if (!rootOk || !launcherTop || !appInSub || !execOk) {
  if (!rootOk) console.error('    ✗ 有条目在套夹外');
  if (!launcherTop) console.error('    ✗ 启动器不在最外层');
  if (!appInSub) console.error('    ✗ 程序文件没进「程序」子目录');
  if (!execOk) console.error('    ✗ 启动器丢了可执行位（解压后无法直接运行）');
  process.exit(1);
}
/* ④ 反向验：包内成品字节须与仓库根一致 */
const ex = spawnSync('unzip', ['-p', OUT, PKG + '/' + SUBDIR + '/' + PKG + '.html'], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
if (ex.status !== 0) { console.error('✗ 读不出包内成品'); process.exit(1); }
const exMd5 = crypto.createHash('md5').update(ex.stdout).digest('hex');
if (exMd5 !== EXPECT_MD5) { console.error('✗ 包内成品指纹不符：' + exMd5.slice(0, 12)); process.exit(1); }
console.log('  ✓ 包内成品指纹一致 · 启动器带可执行位');
console.log('✓ Unix 版打包完成：' + path.relative(PUB, OUT));
