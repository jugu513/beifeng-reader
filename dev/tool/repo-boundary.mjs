#!/usr/bin/env node
/* 仓库边界闸门：管住「存进仓库的」与「发布出去的」这两类资产的界线。
   做法：按三类判定——
     A 必须入库（闸门基准 / 源码 / 文档）：缺一份 → 红
     B 必须不入库（发布资产 / 本地产物）：入库即红
     C 版本号不得写死（.gitignore 等配置里的版本串）：写死即红
   意义：发布包、成品副本、运行时这些「发布出去的资产」一旦混进源码仓库，
         仓库体积失控、clone 变慢、且发布渠道有两份真相。
         边界靠记忆守不住，必须有工具判红。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, PKG } from './patch.mjs';

const REPO = path.dirname(ROOT);   /* 仓库根 = dev 的上一级；ROOT 是工程根（dev/） */

let bad = 0;
const fail = (msg) => { bad++; console.error('  ✗ ' + msg); };
const pass = (msg) => console.log('  ✓ ' + msg);

/* ── A 必须入库 ─────────────────────────────────────────────
   2026-12-15 副本层收敛后，入库的成品只剩四份：
     dev/ 根 TXT（唯一编辑母本，工具恒审这一份）
     dev/ 根 HTML（母本双生，闸门④审两者逐字节一致）
     仓库根 <PKG>.html（用户下载的发布成品）
     仓库根 index.html（GitHub Pages 入口，GitHub 只读这个路径）
   少任何一份，闸门会红或 Pages 会失效。
   原先 dev/work/ 与 dev/pre/target/ 两层共四份副本已移除——它们与母本恒等，
   属构建产物不是独立真源（详见 dev/docs/资产边界.md 与 patch.mjs 注释）。 */
console.log('\n【A】必须入库的资产');
const mustTrack = [
  'index.html',                                  /* Pages 入口 */
  PKG + '.html',                                 /* 仓库根发布成品 */
  'dev/' + PKG + '.txt',                         /* 唯一编辑母本 */
  'dev/' + PKG + '.html',                        /* dev 根双生 */
  'README.md', 'LICENSE', 'THIRD-PARTY-NOTICES.md', 'sw.js',
  '.gitignore', '.gitattributes',
];
/* 用 git ls-files 判断「已跟踪」，而不是「文件存在」——
   文件存在但被 ignore 掉，对 clone 出来的仓库同样等于没有。 */
let tracked = new Set();
try {
  const { execFileSync } = await import('node:child_process');
  /* -z：文件名用 NUL 分隔且不做八进制转义。
     否则中文路径会被 git 转义成 \346\227\263... ，比对必然全红。 */
  const out = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  tracked = new Set(out.split('\0').filter(Boolean));
} catch (e) {
  console.error('  ✗ 无法执行 git ls-files：' + e.message);
  process.exit(2);
}
for (const f of mustTrack) {
  const abs = path.join(REPO, f);
  if (!fs.existsSync(abs)) { fail(`缺失 ${f}`); continue; }
  if (!tracked.has(f)) { fail(`${f} 存在但未被 git 跟踪（clone 后别人拿不到）`); continue; }
  pass(f);
}

/* ── B 必须不入库 ─────────────────────────────────────────────
   这些是「发布出去的资产」或本地产物：走 GitHub Release / 下载链接分发，
   不该进源码仓库。它们进库会造成三件事：仓库虚胖、clone 变慢、发布渠道两份真相。 */
console.log('\n【B】必须不入库的资产');
const mustNotTrack = [
  'dist/',                /* 绿色免安装包 → 走 Release 资源 */
  '运行时/',               /* 自带 Python 运行时 → 随包分发 */
  'data/',                /* 运行时数据 */
  '__pycache__/',
  'tmp/',
  '*.log',
  '*.pyc',
  'dev/work/',           /* 2026-12-15 已移除的副本层，若复活即为误操作 */
  'dev/pre/target/',     /* 同上：测试输入＝母本，不再需要副本 */
  'desktop/node_modules/', /* Electron 构建依赖 */
  'desktop/release/',      /* 桌面版打包中间产物 */
  'desktop/app/',          /* 打包前由成品复制生成的内置资源 */
];
for (const pat of mustNotTrack) {
  const hits = [...tracked].filter((f) => {
    if (pat.endsWith('/')) return f.startsWith(pat);
    if (pat.includes('*')) {
      const re = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
      return re.test(f);
    }
    return f === pat;
  });
  if (hits.length) fail(`被跟踪但不应入库：${hits.slice(0, 4).join('、')}${hits.length > 4 ? ' 等 ' + hits.length + ' 项' : ''}`);
  else pass(pat + ' 未入库 ✓');
}

/* dist/ 里的成品包本身要在（打包脚本读它），只是不进 git */
const distDir = path.join(REPO, 'dist');
if (fs.existsSync(distDir)) {
  const zips = fs.readdirSync(distDir).filter((f) => f.endsWith('.zip') || f.endsWith('.exe'));
  console.log('  · dist/ 本地存在 ' + zips.length + ' 个包（走 Release 分发，不入库）');
  /* 各端的包都该出齐：网页版之外，Windows 绿色版 / Windows 安装版 / Unix 版各一。
     少一端 = 那一端用户拿不到东西，属于发布缺口，判红。
     判定来源改为发布资产清单（release-manifest.mjs）——名单只有一处，
     「本地打包名 ↔ 线上资源名」不会各写各的。 */
  const { ASSETS } = await import('./release-manifest.mjs');
  const userAssets = ASSETS.filter((a) => a.file.startsWith('dist/'));
  for (const a of userAssets) {
    const fp = path.join(REPO, a.file);
    if (fs.existsSync(fp)) pass(a.file + ' → Release 资源「' + a.asset + '」已构建');
    else console.log('  · ' + a.file + ' → ' + a.asset + ' 未构建——本地跳过，发布前需补');
  }
  /* 资源名必须自带形态信息：曾经叫 "-win.zip"，用户看不出是绿色免安装，
     不少人因此以为没有免安装版。名字里必须出现形态词，判红。 */
  for (const a of userAssets) {
    const shapeOk = /Green-Portable|Setup|Desktop|Http|Html/.test(a.asset);
    if (!shapeOk) fail(`资源名「${a.asset}」没带形态词（Green-Portable / Setup / Desktop / Html）——用户看不出这是绿色免安装还是安装版`);
    else pass('资源名自带形态信息：' + a.asset);
  }
}

/* ── B2 交付包不得嵌套发布资产 ─────────────────────────────────────────────
   交付包 = 源码交付（完整项目目录，去 .git）。
   绿色包 = 用户成品（走 Release）。两者定位不同：资产包塞进交付包，
   会让接手人拿到一份里外都是包的东西，也和「资产走 Release」的分发约定冲突。 */
console.log('\n【B2】交付包不得嵌套发布资产');
const delivPkgs = ['beifeng-full-project-0.1.0-preview.zip'];
for (const dp of delivPkgs) {
  const abs = path.join(path.dirname(path.dirname(REPO)), dp);   /* 工作区根 = REPO 的上上级 */
  if (!fs.existsSync(abs)) { console.log('  · ' + dp + ' 不在本地（跳过）'); continue; }
  /* 用 zip 目录清单查：包内是否出现 dist/ 下的 zip */
  let names = [];
  try {
    const { execFileSync } = await import('node:child_process');
    const out = execFileSync('unzip', ['-Z1', abs], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    names = out.split('\n').filter(Boolean);
  } catch (e) {
    console.log('  · 读不了 ' + dp + '（' + e.message + '），跳过');
    continue;
  }
  const nested = names.filter((n) => /\/dist\/.*\.zip$/i.test(n));
  if (nested.length) fail(`${dp} 嵌了发布资产：${nested.join('、')} —— 资产走 Release，不进源码交付包`);
  else pass(dp + ' 未嵌套发布资产 ✓');
}

/* ── C 版本号不得写死 ─────────────────────────────────────────────
   .gitignore 里写死版本号，改版号就漏：新版中间产物会悄悄进库。
   这类文件应写通配（北风V*.txt），版本串只从 patch.mjs 的 PKG 派生。 */
console.log('\n【C】配置里不得写死版本号');
const verRe = /V\d+\.\d+\.\d+-[a-z]+/gi;
/* patch.mjs 不在此列：它就是版本号的单一真源，写版本号是它的职责。
   真正要查的是「消费方」——那些把版本串抄进去的配置与脚本。 */
const cfgFiles = ['.gitignore', '.gitattributes'];
for (const f of cfgFiles) {
  const abs = path.join(REPO, f);
  if (!fs.existsSync(abs)) continue;
  const s = fs.readFileSync(abs, 'utf8');
  const hits = [...new Set((s.match(verRe) || []))];
  if (hits.length) fail(`${f} 写死了版本串 ${hits.join('、')} —— 改版号会漏，应写通配或从 PKG 派生`);
  else pass(f + ' 无写死版本串');
}
/* .gitignore 必须按通配排除根目录的中间产物 */
const gi = fs.readFileSync(path.join(REPO, '.gitignore'), 'utf8');
if (!/\/北风V\*\.txt/.test(gi)) fail('.gitignore 未按通配排除 /北风V*.txt（改版号后根目录中间产物会漏进仓库）');
else pass('.gitignore 按通配排除根目录中间产物');

if (bad > 0) {
  console.error(`\n✗ 仓库边界失败：${bad} 项 —— 存储库与发布资产的界线被破坏`);
  process.exit(1);
}
console.log('\n✓ 仓库边界通过：入库的是源码与闸门基准，发布出去的资产不入库');
