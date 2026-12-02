/* 代码写法优化等价性回归 —— 优化前后输出必须逐项一致。
   ① isDuplicate 预计算容差；② 搜索排序 Schwartzian transform。 */
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* ---- ① isDuplicate：加载优化后实现，与旧实现逐项对比 ---- */
const dupBlock = extract(SRC, 'BF.library.isDuplicate = function', '/* 书 id 的唯一生成入口');
let BOOKS = [];
const sb = vm.createContext({
  BF: { library: {}, store: { K: { BOOKS_META: 'meta' }, lsGetArray: () => BOOKS } },
  console, String, Math, Object, Array,
});
vm.runInContext('BF.library.isDuplicate = function' + dupBlock, sb, { filename: 'dup' });
const newDup = sb.BF.library.isDuplicate;

/* 旧实现（逐本重算容差） */
function oldDup(name, size, opt) {
  const _sizes = [];
  if (size != null) _sizes.push(size);
  if (opt && typeof opt.legacyChars === 'number') _sizes.push(opt.legacyChars);
  return BOOKS.find(function (b) {
    if (opt && opt.src && String(b.src || '') !== opt.src) return false;
    if (!b || b.title !== name) return false;
    if (!_sizes.length) return true;
    return _sizes.some(function (sz) { return Math.abs((b.size || 0) - sz) < Math.max(sz * 0.05, 1); });
  });
}

BOOKS = [
  { title: '甲', size: 1000, src: 'file' },
  { title: '乙', size: 5000, src: 'url' },
  { title: '丙', size: 0 },
  { title: '丁', size: 12345, src: 'file' },
  { title: '甲', size: 1030, src: 'file' },  // 边界内
];
const cases = [
  ['甲', 1000, undefined], ['甲', 1040, undefined], ['甲', 1100, undefined],
  ['乙', 5000, { src: 'url' }], ['乙', 5000, { src: 'file' }],
  ['丁', 12345, { legacyChars: 12000 }], ['无', 100, undefined],
  ['丙', 0, undefined], ['甲', null, undefined],
];
let same = true;
cases.forEach(([n, s, o]) => {
  const a = oldDup(n, s, o), b = newDup(n, s, o);
  if (a !== b) { same = false; console.log('  DIFF', n, s, JSON.stringify(o), 'old=', a && a.title, 'new=', b && b.title); }
});
t.check('isDuplicate 优化前后逐项等价', same);

/* ---- ② Schwartzian 排序：与比较器内重复打分的旧写法的输出顺序一致 ---- */
function score(ctx, q) {
  const c = String(ctx), k = String(q);
  let n = 0, from = 0, at;
  while ((at = c.indexOf(k, from)) >= 0) { n++; from = at + k.length; }
  return n;
}
const hits = [
  { idx: 0, ctx: '无关内容' },
  { idx: 1, ctx: '北风 北风 北风' },
  { idx: 2, ctx: '提到北风一次' },
  { idx: 3, ctx: '北风，北风' },
  { idx: 4, ctx: '还是无关' },
  { idx: 1, ctx: '北风 北风' },  // 与 idx1 同分，测稳定
];
const q = '北风';
/* 旧写法：比较器内重复打分 */
const oldOrder = hits.slice().sort(function (a, b) {
  const d = score(b.ctx, q) - score(a.ctx, q);
  return d !== 0 ? d : (a.idx - b.idx);
});
/* 新写法：分数预计算 + 原始序号稳定兜底 */
const newOrder = hits.map(function (h, i) { return { h: h, i: i, s: score(h.ctx, q) }; }).sort(function (a, b) {
  const d = b.s - a.s;
  return d !== 0 ? d : (a.h.idx - b.h.idx || a.i - b.i);
}).map(function (e) { return e.h; });
t.check('排序优化前后顺序完全一致', oldOrder.length === newOrder.length && oldOrder.every((h, i) => h === newOrder[i]));
t.check('最高词频排最前', newOrder[0].ctx.includes('北风 北风 北风'));

/* 静态：确认优化写法在位 */
t.check('isDuplicate 用预计算 pairs', /const _pairs = _sizes\.map/.test(SRC));
t.check('排序用 Schwartzian（分数先算一次）', /s: BF\.library\.searchScore\(h\.ctx, q\)/.test(SRC));
t.check('比较器不再重复打分', !/searchScore\(b\.ctx[\s\S]{0,40}searchScore\(a\.ctx/.test(SRC.slice(SRC.indexOf('const _ranked ='), SRC.indexOf('const _ranked =') + 500)));

process.exit(t.report('写法优化等价性（轮9）') ? 0 : 1);
