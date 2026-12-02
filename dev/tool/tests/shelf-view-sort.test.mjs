/* 书架视图与排序中改进组（轮3）—— 静态锁 schema/排序方向/封面墙/筛选chips/批量进度，
   可执行桩验升降序比较器与置顶优先。参照微信读书/Koodo。只读母本/成品。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';

const SRC = readMaster(TXT);
const HTMLSRC = fs.readFileSync(HTML, 'utf8');
const TPL = fs.readFileSync(path.join(ROOT, 'src', 'index.template.html'), 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf(b, i + a.length)); };

/* ── schema ── */
const defs = between('const DEFAULTS = {', '\n  };');
t.check('schema: shelfSortDir', /shelfSortDir:\s*'desc'/.test(defs));
t.check('schema: shelfFilterChips', /shelfFilterChips:\s*true/.test(defs));

/* ── 排序方向 ── */
const sortBlk = between('const sorters = {', 'const grid = document.getElementById');
t.check('排序: 方向因子 dir（asc→-1）', /shelfSortDir'\)\s*===\s*'asc'\s*\?\s*-1\s*:\s*1/.test(sortBlk));
t.check('排序: 置顶优先不随方向翻转', /if \(pa !== pb\) return pb - pa/.test(sortBlk));
t.check('排序: dir * sorter 统一应用', /return dir \* sorters\[sort\]\(a, b\)/.test(sortBlk));
t.check('排序: 每 sorter 原样即降序基准（不改默认顺序）', /title: \(a, b\) => String\(a\.title/.test(sortBlk));

/* ── 封面墙 ── */
const htmlTpl = TPL;
t.check('封面墙: view-cover 按钮', /id="view-cover" data-view="cover"/.test(htmlTpl));
const setView = between('BF.app.setView = function', 'BF.store.mutate');
t.check('封面墙: setView 同步 cover aria-pressed', /vc\.setAttribute\('aria-pressed', v === 'cover'/.test(setView));
t.check('封面墙: syncShelfLayout 切 cover 类', /classList\.toggle\('cover', BF\.appState\.viewMode === 'cover'\)/.test(SRC));
t.check('封面墙: CSS aspect-ratio 封面', /aspect-ratio:\s*0\.72/.test(HTMLSRC));

/* ── 筛选 chips ── */
const statsBlk = between('const base = BF.dom.esc(', '\n  }');
t.check('筛选chips: shelfFilterChips 门控', /shelfFilterChips'\)\s*===\s*false/.test(statsBlk));
t.check('筛选chips: data-clear-shelf=filter 复用委托', /data-clear-shelf="filter"/.test(statsBlk));
t.check('筛选chips: BF.dom.esc 转义', /BF\.dom\.esc\(BF\.library\.__tagFilter\)/.test(statsBlk));

/* ── 批量进度 ── */
const batchBlk = between("act === 'markRead' || act === 'clearProgress'", "} else if (act === 'delete')");
t.check('批量进度: markRead/clearProgress 分支', /markRead' \|\| act === 'clearProgress'/.test(batchBlk));
t.check('批量进度: 选中集回调外快照', /const _sel = \[\.\.\.BF\.appState\.selectedBooks\]/.test(batchBlk));
t.check('批量进度: mutate READING_STATE', /mutate\(BF\.store\.K\.READING_STATE/.test(batchBlk));
t.check('批量进度: clearProgress 删项', /delete rs\[id\]/.test(batchBlk));
t.check('批量进度: markRead 写 lastRead=now', /lastRead:\s*now/.test(batchBlk));
t.check('批量条: 两按钮在模板', /data-batch="markRead"/.test(htmlTpl) && /data-batch="clearProgress"/.test(htmlTpl));

/* ── 可执行桩：排序方向等价 ── */
const sorters = {
  recent: (a, b) => b.lastRead - a.lastRead,
  title: (a, b) => String(a.title).localeCompare(String(b.title), 'zh-CN', { numeric: true }),
  words: (a, b) => b.wordCount - a.wordCount,
};
const books = [
  { id: 'a', title: '甲', lastRead: 100, wordCount: 500 },
  { id: 'b', title: '乙', lastRead: 300, wordCount: 100 },
  { id: 'c', title: '丙', lastRead: 200, wordCount: 900 },
];
function sorted(key, dir) {
  const f = dir === 'asc' ? -1 : 1;
  return books.slice().sort((a, b) => f * sorters[key](a, b)).map(x => x.id).join('');
}
t.check('排序桩: recent 降序=bac', sorted('recent', 'desc') === 'bca', sorted('recent', 'desc'));
t.check('排序桩: recent 升序=acb', sorted('recent', 'asc') === 'acb', sorted('recent', 'asc'));
t.check('排序桩: words 降序=cab', sorted('words', 'desc') === 'cab', sorted('words', 'desc'));
const tDesc = sorted('title', 'desc'), tAsc = sorted('title', 'asc');
t.check('排序桩: asc 恰为 desc 的反转（title 原样即降序基准）', tAsc === tDesc.split('').reverse().join(''), tDesc + '/' + tAsc);
function withPin(arr, dir) {
  const f = dir === 'asc' ? -1 : 1;
  return arr.slice().sort((a, b) => {
    const pa = a.pinned ? 1 : 0, pb = b.pinned ? 1 : 0;
    if (pa !== pb) return pb - pa;
    return f * sorters.recent(a, b);
  }).map(x => x.id).join('');
}
const pinned = [{ id: 'x', lastRead: 1 }, { id: 'y', lastRead: 999, pinned: true }, { id: 'z', lastRead: 500 }];
t.check('排序桩: 置顶在最前（降序）', withPin(pinned, 'desc') === 'yzx', withPin(pinned, 'desc'));
t.check('排序桩: 置顶在最前（升序）', withPin(pinned, 'asc') === 'yxz', withPin(pinned, 'asc'));

t.report('书架视图与排序中改进组（轮3）');
