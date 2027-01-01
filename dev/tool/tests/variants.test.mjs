/* 同书多格式判据（只读母本，不改产品）。
   主书挂 variants、从属书记 mergedInto；书架只出一张卡；
   删主书提升从属书、删从属书只摘 variants 项。 */
import vm from 'node:vm';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);
const A = src.indexOf('BF.library.FORMAT_QUALITY =');
const B = src.indexOf('BF.library.importFile =', A);
if (A < 0 || B < 0) { console.error('找不到多格式段（母本结构变了？）'); process.exit(2); }
let table = [
  { id: 'b1', title: '同一本书', size: 100, sourceFormat: 'book.txt' },
  { id: 'b2', title: '同一本书', size: 200, sourceFormat: 'book.epub' },
];
const BF = { library: {}, store: { K: { BOOKS_META: 'books_meta' }, mutate: async function (k, fn) { table = fn(table); return true; } } };
const sandbox = { BF, console, Math, Number, String, Array, Object, JSON, Set, Map, Promise };
vm.createContext(sandbox);
sandbox.BF = BF;
vm.runInContext(src.slice(A, B) + '\nthis.__L = BF.library;', sandbox);
const L = sandbox.__L;

const quality = L.FORMAT_QUALITY;
ok('质量分 EPUB > TXT > PDF', quality.epub > quality.txt && quality.txt > quality.pdf);
ok('formatOf 从文件名取格式', L.formatOf({ sourceFormat: 'x.epub' }) === 'epub');
ok('formatOf 老书退回 category', L.formatOf({ category: 'TXT' }) === 'txt');

await L.attachVariant(table[0], table[1], 'epub');
ok('主书挂 variants 两项', Array.isArray(table[0].variants) && table[0].variants.length === 2);
ok('从属书记 mergedInto 指向主书', table[1].mergedInto === 'b1');
ok('variants 含 bookId 与质量分', table[0].variants.some((v) => v.bookId === 'b1' && v.quality === quality.txt)
  && table[0].variants.some((v) => v.bookId === 'b2' && v.quality === quality.epub));

/* 删从属书：主书 variants 只剩一项，mergedInto 不残留 */
const afterSub = L.detachVariants(table, ['b2']);
ok('删从属书后主书 variants 摘除', afterSub.length === 1 && afterSub[0].variants.length === 1 && afterSub[0].variants[0].bookId === 'b1');

/* 删主书：提升第一个从属书 */
const three = [
  { id: 'b1', title: '同一本书', variants: [{ bookId: 'b1' }, { bookId: 'b2' }, { bookId: 'b3' }] },
  { id: 'b2', title: '同一本书', mergedInto: 'b1' },
  { id: 'b3', title: '同一本书', mergedInto: 'b1' },
];
const afterMain = L.detachVariants(three, ['b1']);
ok('删主书后提升从属书', !afterMain[0].mergedInto && afterMain[0].id === 'b2');
ok('其余从属书改指新主书', afterMain[1].mergedInto === 'b2');
ok('variants 不含已删主书', afterMain[0].variants.every((v) => v.bookId !== 'b1'));

/* 老书（无 variants）不受影响 */
const old = [{ id: 'o1', title: '老书' }, { id: 'o2', title: '另一本' }];
ok('老书无 variants 原样保留', JSON.stringify(L.detachVariants(old, ['o2'])) === JSON.stringify([old[0]]));
ok('去重确认有三选项', /data-dup-merge>作为另一格式并入/.test(src));
ok('书架过滤 mergedInto', /b\.id && !b\.mergedInto/.test(src));
ok('打开失败自动换格式', /已改用 ' \+ String\(_v\.format/.test(src));

console.log('  ' + pass + ' pass / ' + fail + ' fail');
process.exit(fail ? 1 : 0);
