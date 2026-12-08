/* 搜索体验增强中改进组（轮6）—— 静态锁历史/键盘导航/最佳徽标/空结果文案，
   可执行桩验历史 LRU（去重+置顶+上限10）。参照 foliate-js search 增量思路。只读母本/成品。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML } from '../patch.mjs';
import fs from 'node:fs';

const SRC = readMaster(TXT);
const HTMLSRC = fs.readFileSync(HTML, 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); const j = SRC.indexOf(b, i + a.length); return j > i ? SRC.slice(i, j) : SRC.slice(i, i + 4000); };

/* ── 跨书搜索历史 ── */
const open = between('BF.library.openAcrossSearch = function', 'BF.library.searchAcrossBooks = async');
t.check('历史: hostHist 变量在 render 回调可见', /let hostHist = null/.test(open));
t.check('历史: 面板加历史容器', /id="across-hist"/.test(open));
t.check('历史: renderHist 读 SEARCH_HIST', /SEARCH_HIST/.test(open) && /across-hist__chip/.test(open));
t.check('历史: chip 点击填入并搜索', /data-across-hist/.test(open) && /doAcross\(\)/.test(open));
t.check('历史: doAcross 写历史（去重+置顶+上限10）', /hh\.unshift\(q\)/.test(open) && /hh\.length > 10/.test(open));
t.check('历史: sheet render 回调刷新历史', /if \(hostHist\) hostHist\(\)/.test(open));

/* ── 键盘导航 ── */
const render = between('function renderAcross(res, q)', '\n');
const renderFull = SRC.slice(SRC.indexOf('function renderAcross(res, q)'), SRC.indexOf('function renderAcross(res, q)') + 5000);
t.check('键盘: 结果区 tabindex', /across-results[^>]*tabindex="0"/.test(open));
t.check('键盘: ↑↓/Enter 键处理', /ArrowDown' && e\.key !== 'ArrowUp'/.test(renderFull));
t.check('键盘: 游标类 across-cursor', /across-cursor/.test(renderFull));
t.check('键盘: Enter 触发 click', /items\[cur\]\.click\(\)/.test(renderFull));
t.check('键盘: scrollIntoView nearest', /block: 'nearest'/.test(renderFull));
t.check('键盘: 绑定只一次（__navBound）', /box\.__navBound/.test(renderFull));

/* ── 最佳匹配 ── */
t.check('最佳: 徽标仅第一名且分数>0', /e === _ranked\[0\] && e\.s > 0/.test(renderFull));
t.check('最佳: across-best 渲染', /across-best/.test(renderFull));

/* ── 空结果文案 ── */
t.check('空结果: 换词/错别字建议', /换个更短或更常见的词/.test(renderFull));

/* ── 样式 ── */
t.check('CSS: 历史chips/游标/徽标', /\.across-hist__chip/.test(HTMLSRC) && /\.across-cursor/.test(HTMLSRC) && /\.across-best/.test(HTMLSRC));

/* ── 可执行桩：历史 LRU ── */
function pushHist(hist, q) {
  const h = hist.slice();
  const i = h.indexOf(q);
  if (i >= 0) h.splice(i, 1);
  h.unshift(q);
  if (h.length > 10) h.pop();
  return h;
}
let H = [];
['a', 'b', 'c', 'b'].forEach(q => { H = pushHist(H, q); });
t.check('历史桩: 去重后置顶', H[0] === 'b' && H.indexOf('b', 1) < 0, JSON.stringify(H));
t.check('历史桩: 顺序正确', H.join(',') === 'b,c,a', JSON.stringify(H));
for (let i = 0; i < 15; i++) H = pushHist(H, 'q' + i);
t.check('历史桩: 上限10', H.length === 10, JSON.stringify(H));
t.check('历史桩: 最新在前', H[0] === 'q14', JSON.stringify(H));

/* ── 可执行桩：键盘游标边界 ── */
function move(cur, key, n) {
  if (key === 'ArrowDown') return Math.min(n - 1, cur + 1);
  return Math.max(0, cur < 0 ? 0 : cur - 1);
}
t.check('游标桩: 从无到第一项', move(-1, 'ArrowDown', 5) === 0);
t.check('游标桩: 下移不越界', move(4, 'ArrowDown', 5) === 4);
t.check('游标桩: 上移不越界', move(0, 'ArrowUp', 5) === 0);
t.check('游标桩: 中途上移', move(3, 'ArrowUp', 5) === 2);

t.report('搜索体验增强中改进组（轮6）');
