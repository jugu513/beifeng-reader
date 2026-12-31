#!/usr/bin/env node
/* 发版流水线（本地一条命令，CI 只跑 selfcheck）。
   用法：node dev/tool/publish.mjs [--tag latest] [--go]

   做什么（按顺序，任一步失败即停）：
     ① selfcheck（闸门 + 回归），不过不上传
     ② 按需重新打包四个资产（--skip-pack 可跳过，直接用 dist/ 现成产物）
     ③ release-manifest 收集本地产物与 MD5，生成 dist/MD5SUMS
     ④ 上传到 GitHub Release（--clobber），再把线上资产下载回来核对 MD5
     ⑤ 输出一份上传结果摘要

   默认只演练（不写 GitHub）；确认无误后加 --go。令牌从 GH_TOKEN 环境变量读取，
   或由调用方用 `gh auth` 注入，脚本本身不读取任何本地凭据文件。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { ROOT, PKG } from './patch.mjs';

const REPO_ROOT = path.dirname(ROOT);
const DIST = path.join(REPO_ROOT, 'dist');
const args = process.argv.slice(2);
const GO = args.includes('--go');
const SKIP_PACK = args.includes('--skip-pack');
const tagIdx = args.indexOf('--tag');
const TAG = tagIdx >= 0 && args[tagIdx + 1] ? args[tagIdx + 1] : 'latest';
const REPO = process.env.BF_REPO || 'jugu513/beifeng-reader';

const md5 = (p) => crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex');
const step = (s) => console.log('\n=== ' + s + ' ===');
const die = (m) => { console.error('✗ ' + m); process.exit(1); };
const run = (cmd, a, opts = {}) => {
  const r = spawnSync(cmd, a, { stdio: 'inherit', cwd: REPO_ROOT, ...opts });
  if (r.status !== 0) die(cmd + ' ' + a.join(' ') + ' 退出码 ' + r.status);
};

/* ① 自检 */
step('① selfcheck');
run('node', ['dev/tool/selfcheck.mjs']);

/* ② 打包 */
if (!SKIP_PACK) {
  step('② 打包四个用户资产');
  for (const s of ['pack.mjs', 'pack-installer.mjs', 'pack-unix.mjs', 'pack-tauri.mjs']) {
    run('node', ['dev/tool/' + s]);
  }
}

/* ③ 清单与 MD5 */
step('③ 发布清单');
const man = spawnSync('node', ['dev/tool/release-manifest.mjs', '--md5'], { cwd: REPO_ROOT, encoding: 'utf8' });
if (man.status !== 0) die('release-manifest 失败：\n' + (man.stdout || '') + (man.stderr || ''));
process.stdout.write(man.stdout);

/* 资产名从 release-manifest 的 ASSETS 取，避免在脚本里再抄一份清单 */
const { ASSETS: MANIFEST } = await import('./release-manifest.mjs');
const uploads = [];
for (const a of MANIFEST) {
  const abs = path.join(REPO_ROOT, a.file);
  if (!fs.existsSync(abs)) die('缺产物 ' + a.file);
  uploads.push({ abs, name: a.asset, md5: md5(abs) });
}
const sumsPath = path.join(DIST, 'MD5SUMS');
fs.mkdirSync(DIST, { recursive: true });
fs.writeFileSync(sumsPath, uploads.map((u) => `${u.md5}  ${u.name}`).join('\n') + '\n');
uploads.push({ abs: sumsPath, name: 'MD5SUMS', md5: md5(sumsPath) });

console.log('\n待上传 ' + uploads.length + ' 个资产 → Release ' + TAG + '（' + REPO + '）');
for (const u of uploads) console.log('  ' + u.name + '  ' + u.md5);

if (!GO) {
  console.log('\n（演练模式：未上传。加 --go 真正发布）');
  process.exit(0);
}
if (!process.env.GH_TOKEN && !process.env.GITHUB_TOKEN) die('缺少 GH_TOKEN / GITHUB_TOKEN 环境变量');

/* ④ 上传 + 回读校验 */
step('④ 上传 Release 资产');
const files = uploads.map((u) => u.abs);
run('gh', ['release', 'upload', TAG, ...files, '--repo', REPO, '--clobber']);

step('⑤ 回读校验');
const tmp = fs.mkdtempSync(path.join(DIST, '.verify-'));
try {
  run('gh', ['release', 'download', TAG, '--repo', REPO, '--pattern', 'MD5SUMS', '--dir', tmp]);
  run('gh', ['release', 'download', TAG, '--repo', REPO, '--pattern', '*.html', '--dir', tmp]);
  for (const u of uploads) {
    if (u.name === 'MD5SUMS') continue;
    const got = path.join(tmp, u.name);
    if (!fs.existsSync(got)) die('线上缺少 ' + u.name);
    const g = md5(got);
    if (g !== u.md5) die(u.name + ' 线上 MD5 不一致：期望 ' + u.md5 + '，实际 ' + g);
    console.log('  ✓ ' + u.name + '  ' + g);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log('\n✓ 发布完成：' + uploads.length + ' 个资产已上传并回读校验');
