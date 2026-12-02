/* 快捷键与面板整合中改进组（轮13）—— 速查面板搜索/计数/手势条目 /
   设置折叠记忆。静态锁改动点 + 可执行桩验过滤与折叠存取。只读母本。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML } from '../patch.mjs';
import fs from 'node:fs';

const SRC = readMaster(TXT);
const CSS = fs.readFileSync(HTML, 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf(b, i + a.length)); };

/* ── 静态：速查面板搜索（175.js） ── */
const cheat = between('function cheatGroups()', '\n  /* ---------- 2.');
t.check('速查: 手势分组加入', /\['手势', \[\]\]/.test(cheat));
t.check('速查: 读 swipeEnabled/turnZone/direction', /swipeEnabled/.test(cheat) && /turnZone/.test(cheat) && /turnDirection/.test(cheat));
t.check('速查: 手势说明含阈值', /阈值 ' \+ gTh/.test(cheat));
t.check('速查: cheatGridHTML 接收 q', /function cheatGridHTML\(q\)/.test(cheat));
t.check('速查: 按标签+键位过滤', /String\(r\[1\]\) \+ ' ' \+ String\(r\[0\]\)/.test(cheat));
t.check('速查: 匹配计数', /'匹配 ' \+ matched \+ ' \/ ' \+ total/.test(cheat));
t.check('速查: 空态提示', /v4-cheat-empty/.test(cheat) && /没有匹配/.test(cheat));
t.check('速查: 手势行类型标记', /v4-cheat-hint">手势/.test(cheat) && /r\[0\] \?/.test(cheat));
t.check('速查: 搜索框元素', /data-cheat-search/.test(cheat) && /type="search"/.test(cheat));
t.check('速查: input 事件重渲染', /cheatGridHTML\(search\.value\)/.test(cheat));
t.check('速查: 打开聚焦搜索框', /search\.focus\(\)/.test(cheat));
t.check('速查: show 后再聚焦（无 TDZ）', cheat.indexOf('const show =') < cheat.indexOf('search.focus()'));
t.check('CSS: 搜索/计数/空态/手势标记', /\.v4-cheat-search\s*\{/.test(CSS) && /\.v4-cheat-cnt\s*\{/.test(CSS) && /\.v4-cheat-empty\s*\{/.test(CSS) && /\.v4-cheat-hint\s*\{/.test(CSS));

/* ── 静态：折叠记忆（013.js + 135.js） ── */
t.check('K表: UI_EXPAND 定义', /UI_EXPAND: 'ui_expand'/.test(SRC));
t.check('UGC 排除: UI_EXPAND', /_UGC_EXCLUDE = new Set\(\[[^\]]*K\.UI_EXPAND/.test(SRC));
const plugins = between('BF.pluginCenter = (function () {', '\n/* ===');
t.check('折叠: _loadExpand 读 store', /function _loadExpand\(\)/.test(plugins) && /BF\.store\.K\.UI_EXPAND/.test(plugins));
t.check('折叠: _saveExpand 写 store', /function _saveExpand\(v\)/.test(plugins));
t.check('折叠: 初始从记忆读', /let _expanded = _loadExpand\(\)/.test(plugins));
t.check('折叠: 切换时落盘', /_saveExpand\(_expanded\)/.test(plugins) && /显式操作才落盘/.test(plugins));
t.check('折叠: 复位清记忆', /_resetExpand: function \(\) \{ _expanded = null; _saveExpand\(null\)/.test(plugins));

/* ── 可执行桩：速查搜索过滤 ── */
const rows = [
  ['Ctrl+T', '切换主题'],
  ['Space', '翻页'],
  ['', '滑动翻页：左右滑（阈值 50px）'],
  ['Ctrl+G', '跳转章节'],
  ['?', '速查面板'],
];
function filterRows(rows, q) {
  const needle = String(q || '').trim().toLowerCase();
  if (!needle) return rows;
  return rows.filter(function (r) { return (String(r[1]) + ' ' + String(r[0])).toLowerCase().indexOf(needle) >= 0; });
}
t.check('过滤桩: 空词全量', filterRows(rows, '').length === 5);
t.check('过滤桩: 中文标签命中', filterRows(rows, '翻页').length === 2);
t.check('过滤桩: 手势说明命中', filterRows(rows, '滑动')[0][1].indexOf('滑动翻页') === 0);
t.check('过滤桩: 键位命中', filterRows(rows, 'ctrl+t').length === 1 && filterRows(rows, 'ctrl+t')[0][1] === '切换主题');
t.check('过滤桩: 大小写不敏感', filterRows(rows, 'SPACE').length === 1);
t.check('过滤桩: 无命中空', filterRows(rows, 'zzzz').length === 0);

/* ── 可执行桩：折叠记忆存取 ── */
function makeStore() {
  const d = {};
  return {
    lsGet: function (k, dv) { return d[k] === undefined ? dv : d[k]; },
    lsSet: function (k, v) { d[k] = JSON.parse(JSON.stringify(v)); },
    _d: d,
  };
}
function makeExpand(store) {
  let _expanded = (function () { try { const o = store.lsGet('ui_expand', {}) || {}; return typeof o.plugins === 'boolean' ? o.plugins : null; } catch (e) { return null; } })();
  function save(v) { const o = store.lsGet('ui_expand', {}) || {}; if (v == null) delete o.plugins; else o.plugins = v; store.lsSet('ui_expand', o); }
  return {
    get: function () { return _expanded; },
    toggle: function () { const cur = _expanded == null ? false : _expanded; _expanded = !cur; save(_expanded); },
    reset: function () { _expanded = null; save(null); },
  };
}
const st = makeStore();
const e1 = makeExpand(st);
t.check('折叠桩: 初始无记忆', e1.get() === null);
e1.toggle();
t.check('折叠桩: 切换后展开', e1.get() === true && st._d.ui_expand.plugins === true);
const e2 = makeExpand(st);
t.check('折叠桩: 新实例读回记忆', e2.get() === true);
e2.toggle();
t.check('折叠桩: 再切回收起', e2.get() === false);
e2.reset();
t.check('折叠桩: 复位清记忆', e2.get() === null && st._d.ui_expand.plugins === undefined);

/* ── 可执行桩：手势条目生成 ── */
function gestureEntries(s) {
  const out = [];
  const on = s.swipeEnabled !== false;
  const dir = s.turnDirection === 'vertical' ? '上下滑' : '左右滑';
  const th = Number(s.swipeThreshold) || 50;
  out.push(on ? '滑动翻页：' + dir + '（阈值 ' + th + 'px）' : '滑动翻页：已关闭');
  return out;
}
t.check('手势桩: 开启左右滑', gestureEntries({ swipeEnabled: true, turnDirection: 'horizontal', swipeThreshold: 50 })[0] === '滑动翻页：左右滑（阈值 50px）');
t.check('手势桩: 关闭态', gestureEntries({ swipeEnabled: false })[0] === '滑动翻页：已关闭');
t.check('手势桩: 上下滑+阈值兜底', gestureEntries({ swipeEnabled: true, turnDirection: 'vertical' })[0] === '滑动翻页：上下滑（阈值 50px）');

t.report('快捷键与面板整合中改进组（轮13）');
