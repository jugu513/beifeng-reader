/* bookFrac 前缀和优化的等价性验证：把母本里的 _prefixOf + bookFrac 抽出来，
   与朴素 O(n) 逐年累加逐项对比，覆盖随机章数/章内分数/边界 ch。语义必须完全一致。 */
import fs from 'node:fs';
import vm from 'node:vm';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);
const fracStart = src.indexOf('BF.reader.bookFrac = function');
const end = src.indexOf('/* bookFrac 的反函数');
ok('母本含 bookFrac 实现', fracStart >= 0 && end > fracStart);
ok('前缀和缓存自包含（函数属性 _pw）', /f\._pw = new WeakMap/.test(src.slice(fracStart, end)));
const seg = src.slice(fracStart, end);

const ctx = { BF: { reader: {} }, WeakMap, Array, Math, isFinite };
vm.createContext(ctx);
vm.runInContext(seg, ctx);
const bookFrac = ctx.BF.reader.bookFrac;
ok('bookFrac 可执行', typeof bookFrac === 'function');

/* 朴素参照实现：与优化前逐字等价的 O(n) 累加 */
function naive(book, rec) {
  if (!book || !rec) return 0;
  if (rec.currentChapter == null && rec.chapterFrac == null && rec.lastRead == null) return 0;
  const total = Math.max(1, book.totalChapters || 1);
  let ch = (typeof rec.currentChapter === 'number') ? rec.currentChapter : 0;
  ch = Math.min(Math.max(0, ch), total - 1);
  let frac = (typeof rec.chapterFrac === 'number' && isFinite(rec.chapterFrac)) ? rec.chapterFrac : (rec.lastRead != null ? 1 : 0);
  frac = Math.min(1, Math.max(0, frac));
  const cw = book.chapterWords;
  if (Array.isArray(cw) && cw.length && book.wordCount) {
    let before = 0;
    for (let i = 0; i < ch && i < cw.length; i++) before += (cw[i] || 0);
    const cur = cw[ch] || 0;
    return Math.min(1, (before + cur * frac) / book.wordCount);
  }
  return Math.min(1, (ch + frac) / total);
}

/* 固定种子伪随机，保证每次跑同一批数据 */
let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

let cases = 0, mismatch = 0;
for (let t = 0; t < 400; t++) {
  const n = 1 + Math.floor(rnd() * 80);
  const cw = Array.from({ length: n }, () => Math.floor(rnd() * 5000));
  const wordCount = cw.reduce((a, b) => a + b, 0) || 1;
  const totalChapters = n;
  const book = { chapterWords: cw, wordCount, totalChapters };
  for (let k = 0; k < 6; k++) {
    const rec = {
      currentChapter: Math.floor(rnd() * (n + 4)) - 2,  // 含负数与越界
      chapterFrac: rnd(),
      lastRead: rnd() > 0.2 ? Date.now() : null,
    };
    const a = bookFrac(book, rec);
    const b = naive(book, rec);
    cases++;
    if (Math.abs(a - b) > 1e-12) { mismatch++; if (mismatch <= 3) console.log('    差异', JSON.stringify(rec), a, b); }
  }
}
ok('随机 400 书 × 6 读数与朴素算法逐项一致', mismatch === 0, cases + ' 例 · 差异 ' + mismatch);

/* 边界：无 chapterWords / 无 wordCount / 空记录 */
const edge = [
  [{ totalChapters: 10 }, { currentChapter: 3, chapterFrac: 0.5 }],
  [{ chapterWords: [], wordCount: 100, totalChapters: 10 }, { currentChapter: 3, chapterFrac: 0.5 }],
  [{ chapterWords: [10, 20], wordCount: 30, totalChapters: 2 }, {}],
  [{ chapterWords: [10, 20], wordCount: 30, totalChapters: 2 }, { lastRead: 1 }],
  [null, { currentChapter: 1 }],
];
let edgeOk = true;
edge.forEach(function ([b, r]) { if (bookFrac(b, r) !== naive(b, r)) edgeOk = false; });
ok('边界用例一致（空库/空记录/无字数）', edgeOk);

/* 缓存键变更：同一数组引用改长度后必须重建（前缀和不能陈旧） */
const cw = [10, 20, 30];
const book = { chapterWords: cw, wordCount: 60, totalChapters: 3 };
const before = bookFrac(book, { currentChapter: 2, chapterFrac: 0 });
cw.push(40);  // 原地变长，应触发重建
book.wordCount = 100; book.totalChapters = 4;
const after = bookFrac(book, { currentChapter: 2, chapterFrac: 0 });
ok('数组变长后缓存重建（结果随新内容变化）', after !== before && Math.abs(after - naive(book, { currentChapter: 2, chapterFrac: 0 })) < 1e-12);

console.log('\n=== bookFrac 前缀和等价: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
