/* gotoChapter 的章内落点（第五轮第 1 批 P1）——
   ① 章内分数（opts.frac）落盘发生在 rAF 定位之后并带 force：原先在定位前就
      saveProgress，记下的是「章首 0」；定位后的滚动又被稳定判据当首次观察跳过，
      用户离开再回来位置从拖到的 60% 回跳章首。
   ② 分页态把 frac 折成页码：分页容器不滚动（max=0），只写 scrollTop 等于没动。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

const a = SRC.indexOf('BF.reader.gotoChapter = async function');
const b = SRC.indexOf('\n};', a) + 3;
const blk = SRC.slice(a, b);
t.check('取到 gotoChapter 全段', a > 0 && blk.length > 500);

/* ① 落盘顺序 */
const iRaf = blk.indexOf('requestAnimationFrame(function () {');
const iScroll = blk.indexOf('wrap.scrollTop = max * _frac;');
const iSave = blk.indexOf('saveProgress(true)');
t.check('saveProgress 在 rAF 内、设置 scrollTop 之后', iRaf > 0 && iScroll > iRaf && iSave > iScroll);
t.check('定位后落盘带 force（首次观察跳过的那道门不再吞掉拖动结果）', /BF\.reader\.saveProgress\(true\)/.test(blk));
t.check('无 frac 的分支仍落盘（换章进章首照旧记进度）', /} else \{\n    BF\.reader\.saveProgress\(\);\n  \}/.test(blk));
t.check('函数尾部不再有无条件 saveProgress（两处重复写会覆盖拖动结果）',
  (blk.match(/BF\.reader\.saveProgress\(/g) || []).length === 2);

/* ② 分页态 frac → 页码 */
t.check('分页态把 frac 折算成页码', /state\.pkPageIdx = Math\.min\(_pgs\.length - 1, Math\.round\(_frac \* \(_pgs\.length - 1\)\)\);/.test(blk));
t.check('折算后立刻重绘那一页', /try \{ BF\.reader\.renderPage\(\); \} catch \(e\) \{ BF\.err\.report\('goto\.pageFrac', e\); \}/.test(blk));
t.check('单页章不折算（除以 0 会得到 NaN 页码）', /if \(_pgs\.length > 1\)/.test(blk));
t.check('分页判定走既有 pageModeActive，不另立判据', /BF\.reader\.pageModeActive && BF\.reader\.pageModeActive\(\)/.test(blk));
t.check('分页折算在 rAF 之前（先定页，再让滚动那条链走空）', blk.indexOf('renderPage') < iRaf);
t.check('frac 仍被夹在 0..1', /Math\.min\(1, Math\.max\(0, opts\.frac\)\)/.test(blk));

/* ③ 落盘异常不阻断跳章 */
t.check('落盘异常有落点，不吞', /BF\.err\.report\('goto\.saveProgress', e\)/.test(blk));

process.exit(t.report('gotoChapter 章内落点与分页折算') ? 0 : 1);
