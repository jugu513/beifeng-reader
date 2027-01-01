/* 续读锚点判据（只读母本，不改产品）。
   锚 = (段号 vi, 段内字符 vo)：把 paras 在锚处劈开再 _chunkPages，
   于是第 0 页首项就是锚点那一行，换字号/视口不漂。
   反证：用「章内百分比」重算页码，字号一变首项就落到别处。 */
import vm from 'node:vm';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);
const A = src.indexOf('BF.reader._paraCutAt = function');
const B = src.indexOf('BF.reader._pageSig = function', A);
if (A < 0 || B < 0) { console.error('找不到分页切段段（母本结构变了？）'); process.exit(2); }

const BF = { reader: {}, settings: { num: (k, d) => (k === 'paraSpacing' ? 1 : d) } };
const sandbox = { BF, console, Math, Number, String, Array, Object, JSON };
vm.createContext(sandbox);
sandbox.BF = BF;
vm.runInContext(src.slice(A, B) + '\nthis.__r = BF.reader;', sandbox);
const R = sandbox.__r;
R._pageMetrics = function () { return 40; };

/* 造一章：20 段，每段 120 字，段尾带句号 */
const para = (i) => ('第' + i + '段' + '甲乙丙丁戊己庚辛壬癸'.repeat(12)).slice(0, 120);
const PARAS = Array.from({ length: 20 }, (_, i) => para(i));
const FS = 16, LH = 1.9, VH = 600;
const anchor = { vi: 7, vo: 38 };
const pages = R._chunkFromAnchor(PARAS, VH, FS, LH, anchor);
const first = (pages[0] || [])[0] || {};
ok('锚点落在第 0 页首项', first.i === 0 && first.o === anchor.vo && first.c === 1,
  'i=' + first.i + ' o=' + first.o + ' c=' + first.c);
ok('首项文字等于锚点起的源段切片', first.t === PARAS[anchor.vi].slice(anchor.vo));
ok('页内源下标从锚点段开始', first.i === 0 && pages[0].every((it) => it.i >= 0));

/* 幂等：从切完后的首项再切一次，结果逐页逐项相同 */
const again = R._chunkFromAnchor(PARAS, VH, FS, LH, { vi: anchor.vi + first.i, vo: first.o });
ok('二次切分幂等', JSON.stringify(pages) === JSON.stringify(again));

/* 换字号/视口：锚点仍在第 0 页首项（按显示层坐标 i=0,o=vo） */
for (const [fs, vh] of [[20, 600], [16, 900], [13, 420]]) {
  const p2 = R._chunkFromAnchor(PARAS, vh, fs, LH, anchor);
  const f2 = (p2[0] || [])[0] || {};
  ok('字号 ' + fs + ' / 视口 ' + vh + ' 首项仍是锚点', f2.i === 0 && f2.o === anchor.vo && f2.t === first.t);
}

/* 反证：旧算法按页码/比例换算，字号变后页首漂走 */
const base = R._chunkPages(PARAS, VH, FS, LH);
const targetPage = Math.floor(base.length * 0.37);
const oldHead = (base[targetPage] || [])[0] || {};
const changed = R._chunkPages(PARAS, VH, 20, LH);
const oldHeadAfter = (changed[Math.min(changed.length - 1, Math.floor(changed.length * 0.37))] || [])[0] || {};
ok('反证：百分比换页码在字号变化后会漂', oldHead.i !== oldHeadAfter.i || oldHead.o !== oldHeadAfter.o,
  '原 ' + oldHead.i + ':' + oldHead.o + ' → 新 ' + oldHeadAfter.i + ':' + oldHeadAfter.o);

/* 异常输入退回原样 */
ok('无 anchor 退回 _chunkPages', JSON.stringify(R._chunkFromAnchor(PARAS, VH, FS, LH, null)) === JSON.stringify(base));
ok('vi 越界退回 _chunkPages', JSON.stringify(R._chunkFromAnchor(PARAS, VH, FS, LH, { vi: 999, vo: 3 })) === JSON.stringify(base));
ok('vo 越界被夹到段尾', R._chunkFromAnchor(PARAS, VH, FS, LH, { vi: 3, vo: 9999 })[0][0].t === '');

/* 源码契约：老数据仍走 savedPage / 滚动比例，且 saveProgress 写 anchor */
ok('renderPageMode 保留无锚点回退', /_anchor \? 0 : \(\(typeof savedPage/.test(src));
ok('saveProgress 写 anchor 字段', /_rec\.anchor = _anchor/.test(src));
ok('滚动恢复优先 anchor', /if \(a && a\.ch === BF\.appState\.currentChapterIdx/.test(src));

console.log('  ' + pass + ' pass / ' + fail + ' fail');
process.exit(fail ? 1 : 0);
