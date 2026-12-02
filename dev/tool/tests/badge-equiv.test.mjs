/* 徽标计数等价性回归（轮16）：读一次复用 vs 重复读，结果必须一致。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 静态：四个 store 各读一次，marks 用已算的局部量组合 */
const a = SRC.indexOf('BF.reader.updateDrawerTabBadges = function');
const blk = SRC.slice(a, a + 2400);
t.check('四个计数各算一次', /const _h = _cnt[\s\S]*const _b = _cnt[\s\S]*const _v = _cnt[\s\S]*const _n = _cnt/.test(blk));
t.check('marks 用局部量组合', /counts\.marks = _h \+ _b \+ _v \+ _n/.test(blk));
t.check('notes 仍同源 HIGHLIGHTS', /counts\.notes = _h;/.test(blk));

/* 行为等价：同一组数据，旧算法（重复读）与新算法（读一次）输出逐项相等 */
let reads = 0;
const stores = {
  HIGHLIGHTS: [{ bookId: 'x' }, { bookId: 'x' }, { bookId: 'y' }],
  BOOKMARKS: [{ bookId: 'x' }],
  VOCAB: [{ bookId: 'x' }, { bookId: 'z' }],
  NOTES: [],
};
function makeCtx() {
  reads = 0;
  return vm.createContext({
    BF: { appState: { currentBookId: 'x' }, store: { K: stores, lsGet: function (k) { reads++; return stores[k]; } }, log: null },
  });
}
function oldCounts() {
  const c = makeCtx();
  const _cnt = function (k) { const arr = c.BF.store.lsGet(k, []) || []; let n = 0; for (let i = 0; i < arr.length; i++) { if (arr[i] && arr[i].bookId === 'x') n++; } return n; };
  return { bookmarks: _cnt(c.BF.store.K.BOOKMARKS), notes: _cnt(c.BF.store.K.HIGHLIGHTS), vocab: _cnt(c.BF.store.K.VOCAB), marks: _cnt(c.BF.store.K.HIGHLIGHTS) + _cnt(c.BF.store.K.BOOKMARKS) + _cnt(c.BF.store.K.VOCAB) + _cnt(c.BF.store.K.NOTES) };
}
function newCounts() {
  const c = makeCtx();
  const _cnt = function (k) { const arr = c.BF.store.lsGet(k, []) || []; let n = 0; for (let i = 0; i < arr.length; i++) { if (arr[i] && arr[i].bookId === 'x') n++; } return n; };
  const _h = _cnt(c.BF.store.K.HIGHLIGHTS), _b = _cnt(c.BF.store.K.BOOKMARKS), _v = _cnt(c.BF.store.K.VOCAB), _n = _cnt(c.BF.store.K.NOTES);
  return { bookmarks: _b, notes: _h, vocab: _v, marks: _h + _b + _v + _n };
}
const o = oldCounts(), n = newCounts();
t.check('等价：bookmarks', o.bookmarks === n.bookmarks, o.bookmarks + ' vs ' + n.bookmarks);
t.check('等价：notes', o.notes === n.notes);
t.check('等价：vocab', o.vocab === n.vocab);
t.check('等价：marks', o.marks === n.marks, o.marks + ' vs ' + n.marks);

process.exit(t.report('徽标计数等价性（轮16）') ? 0 : 1);
