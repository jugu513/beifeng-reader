#!/usr/bin/env node
/* M4 扫描器（V4）：列出 src/script 里写 DOM 的「危险汇点」，并按「同行/邻近是否有转义」粗分两类。
   用法：node tool/xss-scan.mjs [--json] [--all]
   判定口径（启发式，不是证明）：
     · 干净：同一赋值里出现 esc( / escAttr( / BF.dom.esc / t( / escHtml( 之一，或右侧只是字符串字面量 / '' / 数字拼接；
     · 待人工：其余（尤其 innerHTML = 变量 / .innerHTML = html / insertAdjacentHTML('…', x) / document.write / eval / new Function）。
   注意：跨行的 html 变量在别处拼好并已转义时，本扫描也会列为「待人工」——它只负责收敛清单，不负责证明安全。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'src', 'script');
const JSON_OUT = process.argv.includes('--json');
const SHOW_ALL = process.argv.includes('--all');
const ESC = ['esc(', 'escAttr(', 'BF.dom.esc', 'escHtml(', 'BF.dom.escAttr', 'encodeURIComponent('];

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).sort();
const sinkRe = /(\.innerHTML\s*\+?=\s*[^;]+|insertAdjacentHTML\s*\([^)]*\)|document\.write\s*\(|outerHTML\s*=\s*[^;]+|new Function\s*\(|\beval\s*\()/;
const rows = [];
let total = 0;
for (const f of files) {
  const lines = fs.readFileSync(path.join(DIR, f), 'utf8').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!sinkRe.test(line) || /^\s*(\/\/|\*)/.test(line)) continue;
    total++;
    const rhs = line.slice(line.search(sinkRe));
    const cleanStr = /=\s*(''|"[^"]*"|`[^`$]*`)\s*;?\s*$/.test(rhs) || /=\s*'';?\s*$/.test(rhs);
    const cleanEsc = ESC.some((k) => rhs.includes(k));
    /* 变量名以 HTML 结尾（…HTML / html）且来自模板函数的，标为「间接」供人工看调用点 */
    const indirect = /=\s*[A-Za-z_$][\w$]*\s*;?\s*$/.test(rhs) && /HTML\s*;|html\s*;/.test(rhs);
    if (cleanEsc || cleanStr) continue;
    rows.push({ file: f, line: i + 1, kind: /new Function|\beval\s*\(|document\.write/.test(line) ? 'EXEC' : (indirect ? 'INDIRECT' : 'SINK'), text: line.trim().slice(0, 150) });
  }
}
const byKind = rows.reduce((a, r) => { a[r.kind] = (a[r.kind] || 0) + 1; return a; }, {});
const byFile = rows.reduce((a, r) => { a[r.file] = (a[r.file] || 0) + 1; return a; }, {});
if (JSON_OUT) {
  console.log(JSON.stringify({ total, suspect: rows.length, byKind, byFile }, null, 2));
} else {
  console.log('危险汇点扫描：总命中 ' + total + ' 处；同行有转义/纯字面量 ' + (total - rows.length) + ' 处；待人工 ' + rows.length + ' 处（' + JSON.stringify(byKind) + '）');
  const list = SHOW_ALL ? rows : rows.filter((r) => r.kind !== 'INDIRECT').slice(0, 40);
  for (const r of list) console.log('  ' + r.file + ':' + r.line + ' [' + r.kind + '] ' + r.text);
  if (!SHOW_ALL) console.log('  （仅列前 40 条非 INDIRECT；--all 看全部）');
}
