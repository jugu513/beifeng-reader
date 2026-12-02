/* 翻页手势中改进组（轮2）—— 静态锁 schema/手势消费点/设置档位，
   可执行桩验热区判定（左右 1/3、1/4、镜像）与阈值方向逻辑。参照 KOReader 手势。
   只读母本/成品，不改文件。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf(b, i + a.length)); };

/* ── schema ── */
const defs = between('const DEFAULTS = {', '\n  };');
t.check('schema: swipeEnabled', /swipeEnabled:\s*true/.test(defs));
t.check('schema: swipeThreshold', /swipeThreshold:\s*50/.test(defs));
t.check('schema: turnZone/turnDirection/swipeMirror', /turnZone:\s*'off'/.test(defs) && /turnDirection:\s*'horizontal'/.test(defs) && /swipeMirror:\s*false/.test(defs));
t.check('RANGES: swipeThreshold', /swipeThreshold:\s*\{\s*min:\s*30,\s*max:\s*120\s*\}/.test(SRC));

/* ── 手势消费点（083.js，母本里在 reader.core install 内） ── */
const gest = between("/* ===== 手势三件套", "/* ③ 选中右键菜单");
t.check('手势: swipeEnabled 总开关把关 touchmove', /swipeEnabled'\)\s*===\s*false/.test(gest));
t.check('手势: 阈值读 swipeThreshold（非硬编码50）', /Number\(BF\.settings\.get\('swipeThreshold'\)\)/.test(gest));
t.check('手势: 滑动方向纵/横可选', /turnDirection'\)\s*===\s*'vertical'/.test(gest));
t.check('手势: 纵向模式 main=dy/cross=dx 对调', /const main = vertical \? dy : dx/.test(gest));
t.check('手势: 镜像翻转 next/prev', /swipeMirror'\)\)\s*dir = dir === 'next' \? 'prev' : 'next'/.test(gest));
t.check('手势: _turnHit 热区函数在场', /const _turnHit = function/.test(gest));
t.check('手势: 单击热区 250ms 让位双击', /\}, 250\)/.test(gest));
t.check('手势: 单击翻页 ttsTap 时让位朗读', /get\('ttsTap'\)\)\s*return/.test(gest));
t.check('手势: turnZone off 不触发单击翻页', /zone === 'off' \|\| BF\.appState\.currentPage/.test(gest));

/* ── 设置 UI（136.js） ── */
const reading = between("BF.settingsUI.register('reading'", "\nBF.settingsUI.register");
t.check('设置: 对齐四选（替换旧 justify）', /_sel\('textAlign'/.test(reading) && /'居中'/.test(reading));
t.check('设置: 滑动翻页开关', /_sel\('swipeEnabled'/.test(reading));
t.check('设置: 滑动方向横/纵', /_sel\('turnDirection'/.test(reading) && /上下滑切章/.test(reading));
t.check('设置: 触发距离滑块', /data-set-num="swipeThreshold"/.test(reading));
t.check('设置: 单击边距三档', /_sel\('turnZone'/.test(reading) && /左右 1\/3/.test(reading) && /左右 1\/4/.test(reading));
t.check('设置: 左右手互换', /_sel\('swipeMirror'/.test(reading));

/* ── 可执行桩：热区判定（与 083.js _turnHit 同逻辑复刻，验边界） ── */
function hit(x, w, zone, mirror) {
  if (zone === 'off') return null;
  const edge = zone === 'full' ? 0.25 : 1 / 3;
  let d = x < w * edge ? 'prev' : (x > w * (1 - edge) ? 'next' : null);
  if (d && mirror) d = d === 'next' ? 'prev' : 'next';
  return d;
}
t.check('热区: off 档任意位置不翻', hit(10, 1000, 'off', false) === null && hit(990, 1000, 'off', false) === null);
t.check('热区: third 左1/3 → prev', hit(200, 1000, 'third', false) === 'prev');
t.check('热区: third 右1/3 → next', hit(800, 1000, 'third', false) === 'next');
t.check('热区: third 中间不翻', hit(500, 1000, 'third', false) === null);
t.check('热区: full 档边界 0.25', hit(249, 1000, 'full', false) === 'prev' && hit(260, 1000, 'full', false) === null);
t.check('热区: 镜像翻转', hit(200, 1000, 'third', true) === 'next' && hit(800, 1000, 'third', true) === 'prev');

/* 阈值/方向等价判定 */
function swiped(main, cross, th, vertical) {
  if (Math.abs(main) < th || Math.abs(main) <= Math.abs(cross) * 1.2) return null;
  return main > 0 ? 'prev' : 'next';
}
t.check('滑动: 横向未达阈值不翻', swiped(40, 0, 50, false) === null);
t.check('滑动: 横滑达阈值 → next（左滑）', swiped(-60, 10, 50, false) === 'next');
t.check('滑动: 纵滑模式上滑 → next', swiped(-60, 10, 50, true) === 'next');
t.check('滑动: 斜滑被拒（横向分量不足）', swiped(60, 55, 50, false) === null);

t.report('翻页手势中改进组（轮2）');
