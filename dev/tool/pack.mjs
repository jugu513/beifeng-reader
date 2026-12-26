#!/usr/bin/env node
/* 绿色版打包 —— 产出给普通用户的免安装 zip（Windows/macOS/Linux 通用，双击 bat 仅 Windows）。
   用法：node dev/tool/pack.mjs        （在仓库根运行；或 cd dev 后 node tool/pack.mjs）

   打什么：只有用户要的东西——成品单文件 + 三个 bat + macOS/Linux 启动器 sh + README + LICENSE。
   不打：dev/（源码与工具）、docs/screenshots/（README 里引用，网页看仓库即可）、index.html（Pages 入口）。
   打之前先验成品指纹，指纹对不上说明成品没同步，打出去的是坏包。
   产出：dist/<PKG>-win.zip，内部套一层同名文件夹，解压不散文件。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT, PKG } from './patch.mjs';

const PUB = path.dirname(ROOT);   /* 仓库根：面向使用者的发布成品与 bat 都在这里 */
/* PKG 由 patch.mjs 派生，避免版本号散落 */
const OUT_DIR = path.join(PUB, 'dist');
const OUT = path.join(OUT_DIR, PKG + '-win.zip');
/* 启动器与诊断工具放 zip 顶层：解压后一眼可见，双击即用；其余程序文件进「程序」子目录。 */
const LAUNCHER = '一键启动北风.bat';
const TOP_FILES = ['诊断北风.bat'];  /* 预案诊断工具，同样放最外层 */
const SUBDIR = '程序';
const FILES = [
  PKG + '.html',
  '北风服务.py',         /* 守护服务（独立文件，随包携带，不再从 bat 抽取） */
  '启动北风.bat',        /* 兼容启动器：系统 Python/Node/Windows PowerShell */
  '启动北风.sh',
  '安装环境.bat',
  '校验文件.bat',
  '创建桌面快捷方式.bat',
  '北风.ico',
  'README.md',
  'LICENSE',
  'THIRD-PARTY-NOTICES.md',
];
/* 强化版自带运行时：整个目录递归打进包（Windows embeddable Python，仅标准库）。
   不依赖系统是否装 Python/Node，双击「一键启动北风.bat」必定能跑。 */
const DIRS = ['运行时'];
/* 官方指纹：与 README、校验文件.bat 保持一致；改成品必须三处同步（selfcheck 的成品指纹闸门会盯成品）。 */
const EXPECT_MD5 = '7fb565478a2fb95c5bdac3f2210b4953';

const md5 = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');

/* ⓪ 成品指纹 */
const main = path.join(PUB, FILES[0]);
if (!fs.existsSync(main)) { console.error('✗ 缺成品：' + FILES[0]); process.exit(1); }
const h = md5(main);
if (h !== EXPECT_MD5) {
  console.error('✗ 成品指纹不符，拒绝打包');
  console.error('  期望 ' + EXPECT_MD5 + '\n  实际 ' + h);
  process.exit(1);
}
console.log('  ✓ 成品指纹 ' + h);

/* ① 清点：缺任何一个都不打，避免打出残缺包 */
const missing = [LAUNCHER, ...TOP_FILES, ...FILES].filter((f) => !fs.existsSync(path.join(PUB, f)));
const missingDirs = DIRS.filter((d) => !fs.statSync(path.join(PUB, d), { throwIfNoEntry: false })?.isDirectory());
if (missing.length || missingDirs.length) {
  console.error('✗ 缺文件：' + missing.join('、') + (missingDirs.length ? ('；缺目录：' + missingDirs.join('、')) : ''));
  process.exit(1);
}
console.log('  ✓ 用户文件齐：' + (FILES.length + 1 + TOP_FILES.length) + ' 项（含顶层启动器与诊断）+ 目录 ' + DIRS.length + ' 个');

/* ② 打包：zip 内套 PKG/ 一层，解压不散文件。
   目录结构：PKG/一键启动北风.bat（顶层，双击即用）
             PKG/程序/<全部程序文件 + 运行时/>（其余都收进子目录）
   -X 不带扩展属性，-q 不刷屏。 */
fs.mkdirSync(OUT_DIR, { recursive: true });
const stage = path.join(OUT_DIR, PKG);
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
/* 启动器、诊断工具放最外层 */
fs.copyFileSync(path.join(PUB, LAUNCHER), path.join(stage, LAUNCHER));
for (const t of TOP_FILES) fs.copyFileSync(path.join(PUB, t), path.join(stage, t));
/* 其余程序文件进「程序」子目录 */
const sub = path.join(stage, SUBDIR);
fs.mkdirSync(sub, { recursive: true });
for (const f of FILES) fs.copyFileSync(path.join(PUB, f), path.join(sub, f));
/* 目录递归复制（自带运行时）→ 也进「程序」子目录 */
function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name), d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}
for (const d of DIRS) copyDir(path.join(PUB, d), path.join(sub, d));
fs.rmSync(OUT, { force: true });
const r = spawnSync('zip', ['-Xr9q', OUT, PKG], { cwd: OUT_DIR, encoding: 'utf8' });
fs.rmSync(stage, { recursive: true, force: true });
if (r.status !== 0) { console.error('✗ zip 失败：' + (r.stderr || r.stdout)); process.exit(1); }
const size = fs.statSync(OUT).size;
console.log('  ✓ ' + path.relative(PUB, OUT) + ' · ' + (size / 1048576).toFixed(1) + ' MB');

/* ③ 包内清单自检：zip -T 校验完整性，再列一遍条目确认套了文件夹层 */
const t = spawnSync('unzip', ['-tqq', OUT], { encoding: 'utf8' });
if (t.status !== 0) { console.error('✗ 包完整性自检失败'); process.exit(1); }
const l = spawnSync('unzip', ['-Z1', OUT], { encoding: 'utf8' });
const entries = String(l.stdout || '').trim().split('\n').filter(Boolean);
const rootOk = entries.every((e) => e.startsWith(PKG + '/'));
const launcherTop = entries.includes(PKG + '/' + LAUNCHER);
const diagTop = TOP_FILES.every((t) => entries.includes(PKG + '/' + t));
const appInSub = entries.includes(PKG + '/' + SUBDIR + '/' + PKG + '.html');
const rtInSub = entries.some((e) => e.startsWith(PKG + '/' + SUBDIR + '/运行时/python/python.exe'));
console.log('  ✓ 包内 ' + entries.length + ' 个条目' + (rootOk ? '' : '（警告：有条目在套夹外'));
if (!rootOk || !launcherTop || !diagTop || !appInSub || !rtInSub) {
  if (!rootOk) console.error('    ✗ 有条目在套夹外');
  if (!launcherTop) console.error('    ✗ 启动器不在最外层');
  if (!diagTop) console.error('    ✗ 诊断工具不在最外层');
  if (!appInSub) console.error('    ✗ 程序文件没进「程序」子目录');
  if (!rtInSub) console.error('    ✗ 自带运行时没进「程序」子目录');
  process.exit(1);
}
console.log('  ✓ 启动器与诊断工具在最外层 · 程序与运行时在「程序」子目录');
console.log('✓ 绿色版打包完成：' + path.relative(PUB, OUT));
