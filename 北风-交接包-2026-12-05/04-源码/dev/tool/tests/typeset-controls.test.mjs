/* 排版控制中改进组（轮1）—— 静态锁 schema/预设/对齐/CSS 变量，
   可执行桩验 _fgForBg 亮度对比与 _autoTheme 时段切换。参照 re-ink Aa 面板 / WCAG 1.4.3。
   只读母本，不改文件。 */
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT, HTML } from '../patch.mjs';
import fs from 'node:fs';

const SRC = readMaster(TXT);
const CSS = fs.readFileSync(HTML, 'utf8');   /* CSS 内联在 HTML 成品里，deploy 后与 TXT 同源 */
const t = makeTally();

/* ── 静态：schema 新键 ── */
const defs = SRC.slice(SRC.indexOf('const DEFAULTS = {'), SRC.indexOf('const DEFAULTS = {') + 4200);
t.check('schema: typesetPreset', /typesetPreset:\s*'custom'/.test(defs));
t.check('schema: measureMax', /measureMax:\s*0/.test(defs));
t.check('schema: textAlign', /textAlign:\s*''/.test(defs));
t.check('schema: mrBgCustom + mrThemeAuto', /mrBgCustom:\s*'#ffffff'/.test(defs) && /mrThemeAuto:\s*false/.test(defs));
t.check('RANGES: measureMax 加夹取', /measureMax:\s*\{\s*min:\s*0,\s*max:\s*80\s*\}/.test(SRC));
t.check('HOT_GROUPS readerType 纳入新键', /'measureMax',\s*'textAlign'/.test(SRC));

const between = (a, b) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf(b, i + a.length)); };
/* ── 静态：applyStyles 落地 ── */
const apply = between('BF.reader.applyStyles = function () {', '\n/* ===');
t.check('applyStyles: --rd-measure 行宽变量', /setProperty\('--rd-measure'/.test(apply));
t.check('applyStyles: measureMax=0 清变量', /removeProperty\('--rd-measure'/.test(apply));
t.check('applyStyles: textAlign 优先 justify 回退', /s\.get\('textAlign'\)\s*\|\|\s*\(s\.get\('justify'\)/.test(apply));
t.check('applyStyles: 微读走 _autoTheme', /BF\.mr\._autoTheme\(s\.get\('mrTheme'\)/.test(apply));
t.check('applyStyles: wr-custom 前景按亮度', /_fgForBg\(bg\)/.test(apply));

/* ── 静态：readPanel 控件 ── */
const rp = between('BF.readPanel = (function () {', 'BF.mr.openTypeset');
t.check('readPanel: 三档预设表', /compact:.*fs:\s*15/.test(rp) && /standard:.*fs:\s*17/.test(rp) && /relaxed:.*fs:\s*19/.test(rp));
t.check('readPanel: 预设 chips 渲染', /data-rp-preset/.test(rp));
t.check('readPanel: 对齐四选', /data-rp="align"/.test(rp) && /'居中'/.test(rp) && /'右对齐'/.test(rp));
t.check('readPanel: 行宽滑块', /data-rp="measure"/.test(rp));
t.check('readPanel: 自定义底色 color + 时段开关', /type="color"/.test(rp) && /data-rp="themeAuto"/.test(rp));
t.check('readPanel: 自定义色块走 element.style（不撞内联闸门）', /dot\.style\.background/.test(rp));
t.check('readPanel: 手动细项标 custom', /markCustom\(\)/.test(rp));

/* ── 静态：CSS ── */
t.check('CSS: .reader-main 行宽用变量带兜底', /max-width:\s*var\(--rd-measure,\s*min\(40em,\s*760px\)\)/.test(CSS));
t.check('CSS: 微读行宽带兜底', /max-width:\s*var\(--rd-measure,\s*min\(38em,\s*720px\)\)/.test(CSS));
t.check('CSS: 预设 chips 样式', /\.mr-ts-chip\[aria-pressed="true"\]/.test(CSS));
t.check('CSS: wr-custom 色点', /\.mr-ts-dot\[data-wr="wr-custom"\]/.test(CSS));

/* ── 可执行桩：_fgForBg / _autoTheme ── */
const vm = await import('node:vm');
/* 函数体内无 `};`，故起点后首次 `\n};` 即函数结尾（注释在起点之前，不干扰）。 */
const fnBlock = (a) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf('\n};', i) + 3); };
const themeTable = fnBlock('BF.MR_THEMES = {');
const fgFn = fnBlock('BF.mr._fgForBg = function');
const autoFn = fnBlock('BF.mr._autoTheme = function');
let sandbox = vm.createContext({ BF: { mr: {}, settings: { get: function () { return true; } } }, Date, console, Math, String, parseInt, isNaN, RegExp });
vm.runInContext(themeTable, sandbox, { filename: 'theme' });
vm.runInContext(fgFn, sandbox, { filename: 'fg' });
vm.runInContext(autoFn, sandbox, { filename: 'auto' });
const MR = sandbox.BF.mr;

/* _fgForBg：亮底深字、暗底浅字、脏值回退 */
const light = MR._fgForBg('#ffffff');
const dark = MR._fgForBg('#000000');
t.check('_fgForBg: 白底→深字', light.fg === '#262626', JSON.stringify(light));
t.check('_fgForBg: 黑底→浅字', dark.fg === '#e8e8e8', JSON.stringify(dark));
t.check('_fgForBg: 中间灰 0.179 阈值上→深字', MR._fgForBg('#777777').fg === '#262626');
t.check('_fgForBg: 脏值回退安全', MR._fgForBg('not-a-color').fg === '#262626');

/* _autoTheme：白天/夜间，且不覆盖偏好色 */
function atHour(h, cur) {
  const FakeDate = function () { this.getHours = function () { return h; }; };
  const sb = vm.createContext({ BF: { mr: {}, settings: { get: function () { return true; } } }, Date: FakeDate, console });
  vm.runInContext(autoFn, sb, { filename: 'auto' });
  return sb.BF.mr._autoTheme(cur);
}
t.check('_autoTheme: 13:00 wr-white', atHour(13, 'wr-white') === 'wr-white');
t.check('_autoTheme: 22:00 → wr-night', atHour(22, 'wr-white') === 'wr-night');
t.check('_autoTheme: 05:00 → wr-night', atHour(5, 'wr-white') === 'wr-night');
t.check('_autoTheme: 不覆盖羊皮纸偏好', atHour(22, 'wr-sepia') === 'wr-sepia');

t.report('排版控制中改进组（轮1）');
