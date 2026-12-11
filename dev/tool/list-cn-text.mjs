#!/usr/bin/env node
/* 中文文案清单器（可选能力 · 只读 · 不进 selfcheck 签字链）
   把 dev/src/ 下所有「用户可见中文」连同精确行号提取出来，便于：
     · 改用户见得到的文字（措辞、术语、口径）
     · 辨认并清理 AI 合成痕迹（套话、协作叙事、过度工整的句子）
   注释里的中文不算（那是给维护者看的，归 list-comments.mjs）；
   抓的是字符串字面量 '…' / "…" / 模板串 `…` 里含中日韩汉字的片段，以及
   HTML 模板里的文本节点。JSX 式属性中文本、正则里的汉字也一并收。

   用法（在 dev/ 下）：
     node tool/list-cn-text.mjs                  列出全部中文文案
     node tool/list-cn-text.mjs 128 145          只看 128.js / 145.js
     node tool/list-cn-text.mjs --min 4          只列汉字数 ≥4 的（滤掉单字标签）
     node tool/list-cn-text.mjs --grep 已为你    只看含指定子串的文案
     node tool/list-cn-text.mjs --json           机器可读
     node tool/list-cn-text.mjs --out tmp/cn.md  写文件（stdout 出前若干行）
     node tool/list-cn-text.mjs --files          只列文件 + 计数

   误报控制：注释状态不抓；字符串按引号状态机识别，转义字符跳过；
   只收含 [\u4e00-\u9fff] 的字符串，纯 ASCII/事件名/键名不收。
   —— 这是「便于人工定位」的清单，不是判定器，宁可多列一行也不漏一处用户可见字。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './patch.mjs';

const SRC = path.join(ROOT, 'src');
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const val = (f, d) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : d; };
const JSON_OUT = has('--json');
const OUT = has('--out') ? val('--out', 'tmp/cn-text.md') : null;
const MIN = Number(val('--min', '1'));
const GREP = has('--grep') ? val('--grep', '') : '';
const FILES_ONLY = has('--files');
const filters = argv.filter((a) => /^\d{3}$/.test(a) || /\.(js|html|css)$/.test(a));
const CJK = /[\u4e00-\u9fff]/;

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

/* 逐字符扫描：跳过 // 与 /* * / 注释；在 ' " ` 字符串内累积原文，
   遇到带中文的串按「起行」记录。模板串里的 ${...} 表达式不单独拆，
   整串原文带行号给出，人工看得懂即可。 */
function scanCn(text) {
  const res = [];
  let i = 0, line = 1, state = 'normal', strQ = '', startLine = 0, buf = '', bufLine = 0;
  const n = text.length;
  const flush = () => {
    if (CJK.test(buf)) {
      const hanzi = (buf.match(/[\u4e00-\u9fff]/g) || []).length;
      res.push({ line: startLine, kind: strQ === '`' ? 'tpl' : 'str', hanzi, text: buf.slice(0, 300) });
    }
    buf = '';
  };
  while (i < n) {
    const c = text[i], c2 = text[i + 1];
    if (c === '\n') { line++; i++; continue; }
    if (state === 'line') { if (c === '\r') { i++; continue; } state = 'normal'; i++; continue; }
    if (state === 'block') { if (c === '*' && c2 === '/') { state = 'normal'; i += 2; } else i++; continue; }
    if (state === 'str') {
      if (c === '\\') { buf += c2 || ''; i += 2; continue; }
      if (c === strQ) { flush(); state = 'normal'; i++; continue; }
      buf += c; i++; continue;
    }
    // normal
    if (c === '/' && c2 === '/') { state = 'line'; i += 2; continue; }
    if (c === '/' && c2 === '*') { state = 'block'; i += 2; continue; }
    if (c === "'" || c === '"' || c === '`') { state = 'str'; strQ = c; buf = ''; startLine = line; i++; continue; }
    // HTML 文本节点：标签之间裸中文没收进字符串，这里按「< > 之外的中文块」抓
    if (c === '>') { i++; continue; }
    i++;
  }
  return res;
}

/* HTML 模板的文本节点（标签外中文）：单独一遍，按 <tag> 切分抓标签之间的中文。 */
function scanHtmlText(text) {
  const res = [];
  const re = />([^<]*)</g;
  let m;
  while ((m = re.exec(text))) {
    const seg = m[1];
    if (!CJK.test(seg)) continue;
    const line = text.slice(0, m.index).split('\n').length;
    const clean = seg.replace(/\s+/g, ' ').trim();
    if (clean) res.push({ line, kind: 'html', hanzi: (clean.match(/[\u4e00-\u9fff]/g) || []).length, text: clean.slice(0, 300) });
  }
  return res;
}

const DATA = [];
let total = 0;
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  let items = f.endsWith('.html') ? scanCn(text).concat(scanHtmlText(text)) : scanCn(text);
  items = items
    .filter((x) => x.hanzi >= MIN)
    .filter((x) => !GREP || x.text.includes(GREP))
    .map((x, idx) => ({ ...x, id: idx + 1 }))
    .sort((a, b) => a.line - b.line);
  total += items.length;
  DATA.push({ file: path.relative(ROOT, f), count: items.length, items });
}

let out = [];
out.push(`中文文案清单 · ${files.length} 文件 · 共 ${total} 处（汉字数 ≥${MIN}${GREP ? ' · 含「' + GREP + '」' : ''}）`);
out.push('行号是 dev/src 真源精确行；注释内中文不计（用 list-comments.mjs 查）。');
out.push('');
for (const d of DATA) {
  if (!d.count) continue;   // grep/min 过滤后为空的文件不列，避免刷屏
  out.push(`── ${d.file} · ${d.count} 处`);
  if (FILES_ONLY) continue;
  for (const x of d.items) out.push(`  #${String(x.id).padStart(3)} L${x.line} [${x.kind}·${x.hanzi}字] ${x.text}`);
  out.push('');
}

if (JSON_OUT) console.log(JSON.stringify({ files: files.length, total, data: DATA }, null, 2));
else if (OUT) {
  const p = path.resolve(ROOT, OUT);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, out.join('\n'), 'utf8');
  console.log(`写出：${p}（${total} 处中文文案）`);
  console.log(out.slice(0, 40).join('\n'));
} else console.log(out.join('\n'));
