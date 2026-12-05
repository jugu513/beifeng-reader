/* 书架阅读状态筛选（轮14）—— 借鉴 Koodo 的「未读/在读/已读完」筛选。
   复用 shelfState 三态判定与现有筛选/清除/chip 口径，不新增判据。
   静态锁改动点 + 可执行桩验三态过滤。只读母本 + 模板。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';

const SRC = readMaster(TXT);
const TPL = fs.readFileSync(path.join(ROOT, 'src/index.template.html'), 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); const j = SRC.indexOf(b, i + a.length); return j > i ? SRC.slice(i, j) : SRC.slice(i, i + 3000); };

/* ── 静态：状态筛选控件 ── */
t.check('控件: 状态筛选条在工具条模板里', /data-shelf-state/.test(TPL));
t.check('控件: 四个档位 全部/在读/未读/读完',
  /data-shelf-state="all"/.test(TPL) && /data-shelf-state="reading"/.test(TPL) &&
  /data-shelf-state="new"/.test(TPL) && /data-shelf-state="done"/.test(TPL));

/* ── 静态：状态基数在 shelfVisible 里过滤 ── */
const vis = between('BF.library.shelfVisible = function', 'BF.library.shelfVisible.searchRange');
t.check('过滤: __stateFilter 参与可见集', /__stateFilter/.test(vis));
t.check('过滤: 用 shelfState 判三态', /shelfState\(/.test(vis));
t.check('过滤: 只筛中间态（all 早退）', /_sf !== 'all'/.test(vis));

/* ── 静态：清除与统计接线 ── */
const clearFn = between('BF.library.clearShelfFilters = function', '/* 分组下拉');
t.check('清除: clearShelfFilters 复位状态档', /__stateFilter = 'all'/.test(clearFn));
const stats = between('if (stats) {', '/* 回收站非空时');
t.check('统计: 状态筛选计入筛出态', /__stateFilter/.test(stats));
t.check('统计: 状态筛选给可清 chip', /data-clear-shelf="filter"[^>]*>.*状态|状态：/.test(stats) || /状态：/.test(stats));
/* 委托已覆盖 data-clear-shelf，新 chip 复用同一委托，无需新监听 */

/* ── 可执行桩：三态过滤 ── */
function stateOf(book, rec) {
  if (!book || !rec || rec.lastRead == null) return 'new';
  const p = rec.frac || 0;
  if (p >= 0.999) return 'done';
  if (p <= 0.0005) return 'new';
  return 'reading';
}
const books = [
  { id: 'a', rec: null },
  { id: 'b', rec: { lastRead: 1, frac: 0.5 } },
  { id: 'c', rec: { lastRead: 1, frac: 1 } },
  { id: 'd', rec: { lastRead: 1, frac: 0.0001 } },
];
function byState(list, f) {
  if (!f || f === 'all') return list;
  return list.filter(function (b) { return stateOf(b, b.rec) === f; });
}
t.check('桩: new 含没打开过与停在开头', byState(books, 'new').map(b => b.id).join('') === 'ad');
t.check('桩: reading 只含读了一半', byState(books, 'reading').map(b => b.id).join('') === 'b');
t.check('桩: done 只含读完', byState(books, 'done').map(b => b.id).join('') === 'c');
t.check('桩: all 全量', byState(books, 'all').length === 4);

t.report('书架阅读状态筛选');
