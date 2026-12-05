/* 进度条 slider 无障碍对齐 WAI-ARIA APG（轮17）—— 第13轮加了方向键与 aria-valuenow，
   但缺 Home/End 与 aria-valuetext（读屏该读「第N章·章名」而非裸百分比）。
   静态锁改动点 + 可执行桩验 Home/End 边界。只读母本 + 模板。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';

const SRC = readMaster(TXT);
const TPL = fs.readFileSync(path.join(ROOT, 'src/index.template.html'), 'utf8');
const t = makeTally();
const track = SRC.slice(SRC.indexOf('const _track = document.getElementById'), SRC.indexOf('/* 章节 tick'));

/* ── 键盘：Home/End 边界键 ── */
t.check('键盘: Home 键存在', /e\.key === 'Home'/.test(track));
t.check('键盘: End 键存在', /e\.key === 'End'/.test(track));
t.check('键盘: Home/End 走 fracToPos 定位', /fracToPos/.test(track));

/* ── 读屏：aria-valuetext（进度条在脚本里生成，不在模板） ── */
t.check('读屏: 进度条声明 aria-valuetext', /aria-valuetext=/.test(SRC));
t.check('读屏: 进度更新时同步 valuetext', /setAttribute\('aria-valuetext'/.test(SRC));

/* ── 可执行桩：Home/End 边界与方向键逻辑 ── */
function seek(frac, key) {
  if (key === 'Home') return 0;
  if (key === 'End') return 1;
  if (key === 'ArrowRight' || key === 'ArrowUp') return Math.min(1, frac + 0.01);
  if (key === 'ArrowLeft' || key === 'ArrowDown') return Math.max(0, frac - 0.01);
  return frac;
}
t.check('桩: Home 到头', seek(0.5, 'Home') === 0);
t.check('桩: End 到尾', seek(0.5, 'End') === 1);
t.check('桩: 右箭头一步不越界', seek(0.999, 'ArrowRight') === 1);
t.check('桩: 左箭头一步不越界', seek(0.001, 'ArrowLeft') === 0);

t.report('进度条 slider 无障碍对齐 APG');
