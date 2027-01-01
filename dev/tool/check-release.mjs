#!/usr/bin/env node
/* 发版一致性检查：从成品 HTML 实算指纹、行数、字节，核所有手工同步处。
   指纹散在 README、校验文件.bat、pack*.mjs、docs 里，改一处漏一处就对不上。
   用法：node dev/tool/check-release.mjs（selfcheck 第 14 道闸门）
   退出码 0 全过，1 有不一致。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, VER, VER_DISPLAY, PKG, TXT, HTML } from './patch.mjs';
import { ASSETS } from './release-manifest.mjs';

const PUB = path.dirname(ROOT);
let pass = 0;
const fails = [];
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log('  ok   ' + name); }
  else { fails.push(name + (detail ? ' — ' + detail : '')); console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
function rel(p) { return path.relative(PUB, p).split(path.sep).join('/'); }
function read(p) { return fs.readFileSync(p, 'utf8'); }
function exists(p) { return fs.existsSync(p); }
function linesWith(file, re) {
  const out = [];
  if (!exists(file)) return out;
  read(file).split(/\r?\n/).forEach((l, i) => { if (re.test(l)) out.push({ line: i + 1, text: l }); });
  return out;
}

console.log('北风 · 发版一致性检查');
const pubHtml = path.join(PUB, PKG + '.html');
if (!exists(pubHtml)) { console.log('  FAIL 缺少发布成品 ' + rel(pubHtml)); process.exit(1); }
const buf = fs.readFileSync(pubHtml);
const md5 = crypto.createHash('md5').update(buf).digest('hex');
const sha = crypto.createHash('sha256').update(buf).digest('hex');
const lineCount = buf.toString('utf8').split('\n').length - 1;
const byteCount = buf.length;
console.log('  成品 ' + rel(pubHtml) + ' · ' + md5 + ' · ' + lineCount + ' 行 / ' + byteCount + ' 字节');

/* 1. 指纹：每个声明处必须等于实算值，并报出文件:行号 */
function expectAll(label, file, re, expected) {
  const hits = linesWith(file, re);
  ok(label + ' 存在', hits.length > 0, rel(file));
  for (const h of hits) {
    const got = (h.text.match(expected.regex) || [])[1];
    ok(label + ' ' + rel(file) + ':' + h.line, got === expected.value, '实算 ' + expected.value + '，声明 ' + got);
  }
}
expectAll('MD5', path.join(PUB, 'README.md'), /^#\s*期望：[0-9a-f]{32}/, { regex: /期望：([0-9a-f]{32})/, value: md5 });
expectAll('MD5', path.join(PUB, 'README.en.md'), /^#\s*expected:\s*[0-9a-f]{32}/, { regex: /expected:\s*([0-9a-f]{32})/, value: md5 });
expectAll('MD5', path.join(PUB, '校验文件.bat'), /set EXPECT=/, { regex: /set EXPECT=([0-9a-f]{32})/i, value: md5 });
for (const f of ['pack.mjs', 'pack-installer.mjs', 'pack-unix.mjs', 'pack-tauri.mjs']) {
  const fp = path.join(ROOT, 'tool', f);
  expectAll('MD5', fp, /(?:EXPECT_MD5|MD5)\s*=/, { regex: /(?:EXPECT_MD5|MD5)\s*=\s*'([0-9a-f]{32})'/, value: md5 });
}
for (const [file, re, rx] of [
  ['README.md', /^#\s*期望：\s*\d+\s*行/, /期望：(\d+)\s*行\s*\/\s*(\d+)\s*字节/],
  ['README.en.md', /^#\s*expected:\s*\d+\s*lines/, /expected:\s*(\d+)\s*lines\s*\/\s*(\d+)\s*bytes/],
]) {
  const hits = linesWith(path.join(PUB, file), re);
  ok(file + ' 行列声明存在', hits.length === 1, rel(path.join(PUB, file)));
  for (const h of hits) {
    const m = h.text.match(rx);
    ok(file + ':' + h.line + ' 行列', m && +m[1] === lineCount && +m[2] === byteCount,
      '实算 ' + lineCount + ' 行 / ' + byteCount + ' 字节，声明 ' + (m ? m[1] + ' / ' + m[2] : '无'));
  }
}
ok('SHA256SUMS 或校验文件存在且含 SHA256', exists(path.join(PUB, 'SHA256SUMS.txt'))
  ? read(path.join(PUB, 'SHA256SUMS.txt')).includes(sha)
  : exists(path.join(PUB, '校验文件.bat')));

/* 2. 版本号：以 patch.mjs 为唯一真源 */
const verCore = VER.split('-')[0];
const confPath = path.join(PUB, 'desktop/tauri/tauri.conf.json');
ok('tauri.conf.json 大版本与 VER 一致', exists(confPath) && JSON.parse(read(confPath)).version === verCore,
  'VER=' + VER + '，配置=' + (exists(confPath) ? JSON.parse(read(confPath)).version : '缺'));
const src001 = path.join(ROOT, 'src/script/001.js');
ok('001.js 含 VER_DISPLAY', exists(src001) && read(src001).includes(VER_DISPLAY), rel(src001));
for (const f of ['README.md', 'README.en.md', 'docs/包说明.md']) {
  const fp = path.join(PUB, f);
  ok(f + ' 含 VER_DISPLAY', exists(fp) && read(fp).includes(VER_DISPLAY), rel(fp));
}
for (const a of ASSETS) {
  ok('资产名 ASCII：' + a.asset, /^[\x20-\x7e]+$/.test(a.asset), a.asset);
  ok('README 下载表含 ' + a.asset, read(path.join(PUB, 'README.md')).includes(a.asset));
}

/* 3. 文档里引用的本地路径必须存在。
   运行时/构建时才会出现的文件名单列，不算仓库路径。 */
const RUNTIME_NAMES = new Set(['北风.exe', 'data/snapshot.json', 'data-dir.txt', 'index.template.html', 'LAYERS.json']);
const docFiles = ['README.md', 'README.en.md', 'docs/包说明.md'];
for (const f of docFiles) {
  const fp = path.join(PUB, f);
  if (!exists(fp)) continue;
  const text = read(fp);
  const refs = [...text.matchAll(/`([^`\n]+\.(?:md|html|bat|sh|py|js|mjs|json|zip|exe|txt|png|jpg))`/g)]
    .map((m) => m[1]).filter((s) => !/^https?:\/\//.test(s) && !s.includes('*') && !s.includes(' ') && !RUNTIME_NAMES.has(s));
  const missing = [];
  for (const r of [...new Set(refs)]) {
    const candidates = [path.join(PUB, r), path.join(ROOT, r)];
    if (!candidates.some(exists)) missing.push(r);
  }
  ok(f + ' 本地路径引用', missing.length === 0, missing.join(', '));
}

/* 4. 已有 dist 产物与清单对齐 */
const DIST = path.join(PUB, 'dist');
if (exists(DIST)) {
  const actual = fs.readdirSync(DIST).filter((f) => fs.statSync(path.join(DIST, f)).isFile()).sort();
  const expect = ASSETS.map((a) => path.basename(a.file)).sort();
  const extra = actual.filter((f) => !expect.includes(f));
  ok('dist 无清单外旧文件', extra.length === 0, extra.join(', '));
  for (const a of ASSETS) {
    const fp = path.join(PUB, a.file);
    if (exists(fp)) {
      const h = crypto.createHash('md5').update(fs.readFileSync(fp)).digest('hex');
      const sums = exists(path.join(PUB, '校验文件.bat')) ? read(path.join(PUB, '校验文件.bat')) : '';
      ok('产物 ' + rel(fp) + ' 存在', fs.statSync(fp).size > 0);
      if (sums.includes(a.asset)) ok('校验文件.bat 含 ' + a.asset, sums.includes(h));
    }
  }
}

console.log('');
if (fails.length) {
  console.log('结果：' + pass + ' 通过，' + fails.length + ' 失败');
  for (const f of fails) console.log('  - ' + f);
  process.exit(1);
}
console.log('结果：' + pass + ' 通过，0 失败');
