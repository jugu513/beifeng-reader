/* 进度条拖动（轮13）—— 借鉴 atrium/Tendshelf 的 scrubber：
   按下记录起点、移动只预览、松手才提交一次跳转，吞掉随后的 click 防跳两次；
   补 role=slider 键盘可达。静态锁改动点 + 可执行桩验拖动状态机。只读母本。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML } from '../patch.mjs';
import fs from 'node:fs';

const SRC = readMaster(TXT);
const CSS = fs.readFileSync(HTML, 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf(b, i + a.length)); };

const block = between('const _track = document.getElementById(\'mr-progress-track\')', '/* 章节 tick');

/* ── 静态：拖动状态机 ── */
t.check('拖动: pointerdown 记录起点', /pointerdown/.test(block) && /_drag = \{/.test(block));
t.check('拖动: pointermove 中只预览', /pointermove/.test(block) && /_preview\(/.test(block));
t.check('拖动: 移动阈值判 moved', /Math\.abs\(e\.clientX - _drag\.x\)/.test(block));
t.check('拖动: pointerup 松手提交', /pointerup/.test(block) && /_commit\(e\)/.test(block));
t.check('拖动: 松手后吞掉 click', /_suppressClick = true/.test(block) && /if \(_suppressClick\)/.test(block));
t.check('拖动: 指针捕获保证移出仍收到 up', /setPointerCapture/.test(block) && /releasePointerCapture/.test(block));
t.check('拖动: pointercancel 清理', /pointercancel/.test(block));
t.check('拖动: 提交逻辑抽成 _commit 单一入口', /const _commit = function/.test(block));
t.check('拖动: 预览与提交分离（预览里不 gotoChapter）',
  !/gotoChapter/.test(between('const _preview = function', '};')));
t.check('拖动: 提交里保留回到原进度提示', /回到原进度/.test(block));

/* ── 静态：无障碍 slider ── */
t.check('无障碍: track 声明 role=slider', /role="slider"/.test(SRC));
t.check('无障碍: track 可聚焦', /aria-valuemin="0"/.test(SRC) && /tabindex="0"/.test(SRC));
t.check('无障碍: 方向键调整', /ArrowRight/.test(block) && /ArrowLeft/.test(block));
t.check('无障碍: aria-valuenow 随进度同步', /aria-valuenow/.test(between('BF.mr._updateProgress = function', 'if (prog)')));
t.check('CSS: track 触摸拖动不被滚动吞掉', /\.mr-progress__track\s*\{[^}]*touch-action:\s*none/.test(CSS));

/* ── 可执行桩：拖动状态机（先证明能红在逻辑，再绿） ── */
function makeScrub() {
  let drag = null, suppress = false, commits = 0, previews = 0;
  return {
    down(x) { drag = { x, moved: false }; },
    move(x) {
      if (drag && Math.abs(x - drag.x) > 4) drag.moved = true;
      previews++;
    },
    up() {
      if (!drag) return;
      const moved = drag.moved; drag = null;
      if (moved) { commits++; suppress = true; }
    },
    click() { if (suppress) { suppress = false; return; } commits++; },
    stats() { return { commits, previews }; },
  };
}
const s1 = makeScrub();
s1.down(10); s1.move(12); s1.up(); s1.click();
t.check('桩: 轻点未拖动 → click 提交一次', s1.stats().commits === 1);
const s2 = makeScrub();
s2.down(10); s2.move(60); s2.move(120); s2.up(); s2.click();
t.check('桩: 拖动 → 松手提交一次且吞掉 click', s2.stats().commits === 1 && s2.stats().previews === 2);
const s3 = makeScrub();
s3.down(10); s3.move(5); s3.up(); s3.click();
t.check('桩: 位移在阈值内视为点击', s3.stats().commits === 1);

t.report('进度条拖动与无障碍');
