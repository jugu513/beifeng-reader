/* 页数缓存判据（只读母本，不改产品）。
   按「书 + 章 + 排版签名 + 视口 + 分段结构 + 锚点」哈希缓存页骨架 [i,o,c]，
   显示文字 t 从 paras 现场还原；同版式二次开书命中即返回，改字号/视口/锚点自动失配。 */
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
if (A < 0 || B < 0) { console.error('找不到分页段（母本结构变了？）'); process.exit(2); }
const store = new Map();
const localStorage = {
  get length() { return store.size; },
  key: (i) => [...store.keys()][i] || null,
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const BF = { reader: {}, settings: { num: (k, d) => (k === 'paraSpacing' ? 1 : d), get: () => null }, appState: {} };
const sb = { BF, console, localStorage, Math, Number, String, Array, Object, JSON };
vm.createContext(sb);
vm.runInContext(src.slice(A, B) + '\nthis.__r = BF.reader;', sb);
const R = sb.__r;
R._pageMetrics = function () { return 40; };
const para = (i) => ('第' + i + '段' + '甲乙丙丁戊己庚辛壬癸'.repeat(12)).slice(0, 120);
const PARAS = Array.from({ length: 20 }, (_, i) => para(i));
const FS = 16, LH = 1.9, VH = 600;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const k1 = R._pageCacheKey(PARAS, VH, FS, LH, null);
const p1 = R._chunkPages(PARAS, VH, FS, LH, null);
ok('首次计算落缓存', store.size === 1 && store.has('bf_pages_' + k1), '键 ' + k1);
const p2 = R._chunkPages(PARAS, VH, FS, LH, null);
ok('同版式二次命中逐页相同', eq(p1, p2), p1.length + ' 页');
ok('缓存不含整章原文', store.get('bf_pages_' + k1).length < p1.length * 300);

const CHANGED = PARAS.slice(); CHANGED[7] = '换过的段落';
ok('改段落内容键变化', R._pageCacheKey(CHANGED, VH, FS, LH, null) !== k1);
ok('改字号键变化', R._pageCacheKey(PARAS, VH, 20, LH, null) !== k1);
ok('改视口键变化', R._pageCacheKey(PARAS, 500, FS, LH, null) !== k1);
ok('锚点参与键', R._pageCacheKey(PARAS, VH, FS, LH, { vi: 7, vo: 38 }) !== R._pageCacheKey(PARAS, VH, FS, LH, { vi: 7, vo: 39 }));
ok('无锚点与有锚点缓存不串', !store.has('bf_pages_' + R._pageCacheKey(PARAS, VH, FS, LH, { vi: 7, vo: 38 })));

const a1 = R._chunkFromAnchor(PARAS, VH, FS, LH, { vi: 7, vo: 38 });
const a2 = R._chunkFromAnchor(PARAS, VH, FS, LH, { vi: 7, vo: 38 });
ok('锚点分页二次命中一致', eq(a1, a2));
ok('锚点首项文字 = 源段锚点后切片', a1[0][0].t === PARAS[7].slice(38, PARAS[7].length) || a1[0][0].t.startsWith(PARAS[7].slice(38)));
/* 长段被切开时，续页 t 必须从上一个 o 起，不重复上文 */
let cutOk = true;
for (const pg of a1) for (let i = 0; i < pg.length; i++) {
  const it = pg[i], next = pg[i + 1];
  if (next && next.i === it.i && !PARAS[it.i].slice(it.o).startsWith(it.t)) cutOk = false;
}
ok('续段切片 t 与源段对齐', cutOk);

/* 超 24 章自动清理 */
for (let n = 0; n < 30; n++) {
  BF.appState.currentChapterIdx = n;
  R._chunkPages(PARAS, VH, FS, LH, null);
}
ok('缓存保留不超过 24 项', store.size <= 24, '现有 ' + store.size + ' 项');

/* 源码契约：重排静默 + 停手后写一次 */
ok('repaginate 置静默标记', src.includes('BF.reader._repaginating = true;') && src.includes('BF.reader._repaginating = false;'));
const g = src.indexOf('BF.reader.saveProgress = async function');
ok('saveProgress 有静默闸门', g > 0 && src.slice(g, g + 200).includes('if (BF.reader._repaginating) return;'));

console.log('\n' + pass + ' pass / ' + fail + ' fail');
process.exit(fail ? 1 : 0);
