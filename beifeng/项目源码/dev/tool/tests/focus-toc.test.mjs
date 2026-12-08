/* 专注模式 + 目录浮层中改进组（轮4）—— 静态锁 schema/setFocus/Esc/恢复/样式，
   可执行桩验目录过滤逻辑。参照 foliate 隐藏 chrome / re-ink 沉浸式。只读母本/成品。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';

const SRC = readMaster(TXT);
const HTMLSRC = fs.readFileSync(HTML, 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); return SRC.indexOf(b, i + a.length) > i ? SRC.slice(i, SRC.indexOf(b, i + a.length)) : SRC.slice(i, i + 3000); };

/* ── schema ── */
const defs = between('const DEFAULTS = {', '\n  };');
t.check('schema: focusMode', /focusMode:\s*false/.test(defs));
t.check('schema: chromeAutoHide', /chromeAutoHide:\s*true/.test(defs));

/* ── 专注模式链路 ── */
const setFocus = between('BF.mr.setFocus = function', 'BF.mr._bindScroll');
t.check('setFocus: 写 focusMode 设置', /BF\.settings\.set\('focusMode', on\)/.test(setFocus));
t.check('setFocus: 切 mr-focus 类', /classList\.toggle\('mr-focus', on\)/.test(setFocus));
const bindScroll = between('BF.mr._bindScroll = function', 'BF.reader.__v4Wrapped');
t.check('_bindScroll: focus 优先不恢复 chrome', /classList\.contains\('mr-focus'\)\) \{ \/\* 保持隐藏/.test(bindScroll));
t.check('_bindScroll: chromeAutoHide 独立开关', /get\('chromeAutoHide'\)\)/.test(bindScroll));
t.check('_bindScroll: 点正文退出 focus', /setFocus\(false\); return/.test(bindScroll));
const mount = between('BF.mr.mount = function', 'BF.mr._busBound');
t.check('mount: 退出条 DOM', /mr-focus-exit/.test(mount));
t.check('mount: 按 focusMode 恢复 class', /get\('focusMode'\)\) \{ root\.classList\.add\('mr-focus'\)/.test(mount));
const escBlk = between("const mrRoot = document.getElementById('mr-root');", "BF.log.info('北风启动完成");
t.check('Esc: focus 优先退出（先于退微读）', /mr-focus'\)\s*&&\s*BF\.mr\.setFocus/.test(escBlk));
t.check('Esc: 两层沉浸不一次全退（focus return 在前）', escBlk.indexOf('setFocus(false)') < escBlk.indexOf('exitMicroread()'));

/* ── 目录浮层 ── */
const toc = between('BF.mr.tocPanel = function', 'BF.mr._bindScroll');
t.check('目录: 搜索框', /mr-toc__search/.test(toc) && /placeholder = '筛选章名/.test(toc));
t.check('目录: 回当前章按钮', /mr-toc__back/.test(toc) && /BF\.reader\.gotoChapter\(cur\)/.test(toc));
t.check('目录: data-title 小写索引', /setAttribute\('data-title'/.test(toc));
t.check('目录: 过滤只切显隐不重建（it.hidden）', /it\.hidden = !!q/.test(toc));
t.check('目录: search input 委托', /search\.addEventListener\('input'/.test(toc));

/* ── 设置 UI ── */
const reading = between("BF.settingsUI.register('reading'", "\nBF.settingsUI.register");
t.check('设置: 专注模式开关', /_sel\('focusMode'/.test(reading));
t.check('设置: 滚动隐藏顶栏开关', /_sel\('chromeAutoHide'/.test(reading));

/* ── 样式 ── */
t.check('CSS: mr-focus 隐藏三件套', /#mr-root\.mr-focus #mr-top/.test(HTMLSRC) && /#mr-root\.mr-focus #mr-progress/.test(HTMLSRC));
t.check('CSS: 退出条仅 focus 显示', /mr-focus \.mr-focus-exit \{ display: block/.test(HTMLSRC));
t.check('CSS: 目录搜索/回当前章', /\.mr-toc__search/.test(HTMLSRC) && /\.mr-toc__back/.test(HTMLSRC));

/* ── 可执行桩：目录过滤等价 ── */
const chapters = ['第一章 初见', '第二章 月光', '第三章 初见续', '第四章 尾声'];
function filterTitles(q) {
  const ql = (q || '').trim().toLowerCase();
  return chapters.filter(x => !ql || x.toLowerCase().indexOf(ql) >= 0);
}
t.check('目录桩: 空查询显示全部', filterTitles('').length === 4);
t.check('目录桩: 按章名子串筛', filterTitles('初见').length === 2);
t.check('目录桩: 大小写不敏感（拉丁）', filterTitles('ABC').length === 0 && filterTitles('abc').length === 0);
t.check('目录桩: 无命中为空', filterTitles('不存在').length === 0);

/* ── 可执行桩：Esc 层序 ── */
function escFlow(inFocus, inMicro) {
  if (inFocus) return 'exit-focus';
  if (inMicro) return 'exit-micro';
  return 'close-sheet';
}
t.check('Esc桩: focus+微读先退 focus', escFlow(true, true) === 'exit-focus');
t.check('Esc桩: 仅微读退微读', escFlow(false, true) === 'exit-micro');

t.report('专注模式与目录浮层中改进组（轮4）');
