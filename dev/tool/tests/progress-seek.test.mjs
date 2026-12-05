/* 进度条按字数定位中改进组（轮5）—— 静态锁 fracToPos/gotoChapter opts/预览/刻度/chip，
   可执行桩验 fracToPos 与 bookFrac 互逆（字数加权 + 章数回退）。参照 foliate-js progress.js。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';

const SRC = readMaster(TXT);
const HTMLSRC = fs.readFileSync(HTML, 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); const j = SRC.indexOf(b, i + a.length); return j > i ? SRC.slice(i, j) : SRC.slice(i, i + 3000); };

/* ── 静态：fracToPos ── */
t.check('fracToPos 定义在场', /BF\.reader\.fracToPos = function \(book, p\)/.test(SRC));
const fracFn = between('BF.reader.fracToPos = function', 'BF.library.shelfState');
t.check('fracToPos: 字数加权反查', /p \* book\.wordCount/.test(fracFn));
t.check('fracToPos: 章内线性映射', /\(p \* book\.wordCount - acc\) \/ w/.test(fracFn));
t.check('fracToPos: 无 chapterWords 章数回退', /p \* total/.test(fracFn));

/* ── 静态：进度条定位 ── */
const trackBlk = between('const _track = document.getElementById', 'BF.mr._busBound');
t.check('进度条: _posAt 用 fracToPos', /BF\.reader\.fracToPos\(b, p\)/.test(trackBlk));
t.check('进度条: gotoChapter 带 frac', /gotoChapter\(r\.pos\.chapter, \{ frac: r\.pos\.frac \}\)/.test(trackBlk));
/* 悬停预览从 mousemove 迁到 pointermove（一套事件同时吃鼠标与触摸），两者都算命中。 */
t.check('进度条: 悬停预览气泡', /mr-prog-bubble/.test(trackBlk) && /(pointermove|mousemove)/.test(trackBlk));
t.check('进度条: 章边界 tick', /mr-prog-tick/.test(trackBlk));
t.check('进度条: 回到当前 chip', /_back\.addEventListener\('click'/.test(trackBlk) && /bookFrac\(b, rec\)/.test(trackBlk));

/* ── 静态：gotoChapter opts.frac ── */
const gc = between('BF.reader.gotoChapter = async function', 'BF.mr.tocPanel');
t.check('gotoChapter: 支持 opts.frac', /typeof opts\.frac === 'number'/.test(gc));
t.check('gotoChapter: rAF 后按 frac 滚动', /wrap\.scrollTop = max \* _frac/.test(gc));

/* ── 样式 ── */
t.check('CSS: 气泡/刻度/回当前', /\.mr-prog-bubble/.test(HTMLSRC) && /\.mr-prog-tick/.test(HTMLSRC) && /\.mr-prog-back/.test(HTMLSRC));

/* ── 可执行桩：fracToPos 与 bookFrac 互逆 ── */
const vm = await import('node:vm');
const bfBlock = between('BF.reader.bookFrac = function', 'BF.reader.fracToPos');
const ftpBlock = fracFn;
const sb = vm.createContext({ BF: { reader: {} }, console, Math, Number, isFinite });
vm.runInContext('BF.reader.bookFrac = ' + bfBlock.trim().replace(/^BF\.reader\.bookFrac = /, '') + ';', sb);
vm.runInContext('BF.reader.fracToPos = ' + ftpBlock.trim().replace(/^BF\.reader\.fracToPos = /, '') + ';', sb);
const R = sb.BF.reader;

const book = { totalChapters: 4, wordCount: 1000, chapterWords: [100, 200, 300, 400] };
/* bookFrac({currentChapter:ch, chapterFrac:f}) → fracToPos 应还原 ch 与近似 f */
const cases = [
  { ch: 0, f: 0 }, { ch: 0, f: 0.5 }, { ch: 1, f: 0.25 },
  { ch: 2, f: 0.8 }, { ch: 3, f: 1 },
];
cases.forEach(function (c) {
  const p = R.bookFrac(book, { currentChapter: c.ch, chapterFrac: c.f, lastRead: 1 });
  const pos = R.fracToPos(book, p);
  t.check('互逆: ch' + c.ch + ' f' + c.f + ' → 章还原', pos.chapter === c.ch, JSON.stringify(pos) + ' p=' + p);
  t.check('互逆: ch' + c.ch + ' f' + c.f + ' → 章内分数近似', Math.abs(pos.frac - c.f) < 0.02, 'got ' + pos.frac + ' want ' + c.f);
});
/* 章数回退（无 chapterWords） */
const book2 = { totalChapters: 4 };
const p2 = R.bookFrac(book2, { currentChapter: 2, chapterFrac: 0.5, lastRead: 1 });
const pos2 = R.fracToPos(book2, p2);
t.check('回退互逆: 章数口径章还原', pos2.chapter === 2, JSON.stringify(pos2));
t.check('回退互逆: 章内分数近似', Math.abs(pos2.frac - 0.5) < 0.02, JSON.stringify(pos2));
/* 边界 */
t.check('边界: p=0 → 0章0位', R.fracToPos(book, 0).chapter === 0 && R.fracToPos(book, 0).frac === 0);
t.check('边界: p=1 → 末章满', R.fracToPos(book, 1).chapter === 3 && Math.abs(R.fracToPos(book, 1).frac - 1) < 0.01);

t.report('进度条按字数定位中改进组（轮5）');
