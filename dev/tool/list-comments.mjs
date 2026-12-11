#!/usr/bin/env node
/* 注释清单器（可选能力 · 只读 · 不进 selfcheck 签字链）
   把 dev/src/ 下所有注释连同精确行号提取出来，便于逐条编辑、删除、核对。

   用法（在 dev/ 下）：
     node tool/list-comments.mjs                    列出全部注释
     node tool/list-comments.mjs 044 047            只看 044.js / 047.js
     node tool/list-comments.mjs --kind block       只看块注释 /* ... * /
     node tool/list-comments.mjs --kind line        只看行注释 //
     node tool/list-comments.mjs --json             机器可读输出
     node tool/list-comments.mjs --out tmp/cmts.md  写文件（stdout 仍出前若干行）
     node tool/list-comments.mjs --files            只列文件 + 各类计数，不出正文

   为什么要单独做这个（而不是复用 scan-comments.mjs）：
     scan-comments 是「找空话」的诊断器，带分类与置信度、默认只列命中；
     本器是「全量清点」的编辑助手——不判断好坏、不打分，逐条给行号与原文，
     供人工圈选「删 #几 #几」后精确改。两者互补，互不替代。

   误报控制：字符串里的 //（https://）、正则里的 //、模板串里的注释符都不算注释；
   逐字符状态机识别 string(' " `) 与 comment 两种状态，块注释跨行记起止行。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './patch.mjs';

const SRC = path.join(ROOT, 'src');
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : d; };
const JSON_OUT = has('--json');
const OUT = has('--out') ? val('--out', 'tmp/comments.md') : null;
const KIND = val('--kind', 'all');               // all | line | block
const FILES_ONLY = has('--files');
const filters = argv.filter((a) => /^\d{3}$/.test(a) || /\.js$|\.html$|\.css$/.test(a));

function collect(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) collect(p, out);
    else if (/\.(js|css|html)$/.test(e.name)) out.push(p);
  }
  return out;
}
const allFiles = collect(SRC).sort();
const files = filters.length
  ? allFiles.filter((p) => filters.some((f) => f.includes('.') ? p.endsWith(f) : path.basename(p).startsWith(f)))
  : allFiles;

/* 逐字符扫描一个文件，返回注释数组。状态机：normal / line-comment / block-comment
   外加字符串状态（'(single) / "(double) / `(template)），字符串内不识别注释起始。 */
function scanComments(text) {
  const res = [];
  let i = 0, line = 1, state = 'normal', strQ = '', startLine = 0, buf = '';
  const n = text.length;
  const push = (kind, endLine) => res.push({ kind, line: startLine, end: endLine, text: buf.replace(/\s+$/, '') });
  while (i < n) {
    const c = text[i], c2 = text[i + 1];
    if (c === '\n') { line++; i++; if (state === 'line') { push('line', line - 1); state = 'normal'; buf = ''; } continue; }
    if (state === 'line') { buf += c; i++; continue; }
    if (state === 'block') {
      if (c === '*' && c2 === '/') { buf += '*/'; i += 2; push('block', line); state = 'normal'; buf = ''; }
      else { buf += c; i++; }
      continue;
    }
    if (state === 'str') {
      if (c === '\\') { buf += c + (c2 || ''); i += 2; continue; }
      if (c === strQ) { state = 'normal'; i++; continue; }
      buf += c; i++; continue;
    }
    // normal
    if (c === '/' && c2 === '/') { state = 'line'; startLine = line; buf = '//'; i += 2; continue; }
    if (c === '/' && c2 === '*') { state = 'block'; startLine = line; buf = '/*'; i += 2; continue; }
    if (c === "'" || c === '"' || c === '`') { state = 'str'; strQ = c; i++; continue; }
    i++;
  }
  if (state === 'line') push('line', line);
  if (state === 'block') push('block', line);
  return res;
}

const DATA = [];
let totalLine = 0, totalBlock = 0;
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  const items = scanComments(text)
    .filter((x) => KIND === 'all' || x.kind === KIND)
    .map((x, idx) => ({ ...x, id: idx + 1, file: path.relative(ROOT, f) }));
  totalLine += items.filter((x) => x.kind === 'line').length;
  totalBlock += items.filter((x) => x.kind === 'block').length;
  DATA.push({ file: path.relative(ROOT, f), count: items.length, items });
}
const grand = totalLine + totalBlock;

let linesOut = [];
linesOut.push(`注释清单 · ${files.length} 文件 · 共 ${grand} 条（行注释 ${totalLine} / 块注释 ${totalBlock}）`);
linesOut.push('行号是 dev/src 真源的精确行；改完照例 build → selfcheck。');
linesOut.push('');
for (const d of DATA) {
  linesOut.push(`── ${d.file} · ${d.count} 条`);
  if (FILES_ONLY) continue;
  for (const x of d.items) {
    const span = x.end !== x.line ? `L${x.line}-${x.end}` : `L${x.line}`;
    /* 保留块注释的多行结构，便于逐行阅读/圈选删除；每行缩进对齐到正文列。 */
    const bodyLines = x.text.split('\n').map((l) => l.trim());
    const head = bodyLines.shift() || '';
    linesOut.push(`  #${String(x.id).padStart(3)} ${span} [${x.kind}] ${head.slice(0, 160)}`);
    for (const bl of bodyLines) linesOut.push(`        ${bl.slice(0, 160)}`);
  }
  linesOut.push('');
}

if (JSON_OUT) console.log(JSON.stringify({ files: files.length, total: grand, line: totalLine, block: totalBlock, data: DATA }, null, 2));
else if (OUT) {
  const p = path.resolve(ROOT, OUT);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, linesOut.join('\n'), 'utf8');
  console.log(`写出：${p}（${grand} 条注释）`);
  console.log(linesOut.slice(0, 40).join('\n'));
} else console.log(linesOut.join('\n'));
