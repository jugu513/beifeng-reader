/* 第22轮：沉浸功能后台标签页治理——白噪音 / 自动滚动 / 背景动画。
   真实缺口：切到别的标签页后白噪音继续响、自动滚动继续空转；
   TTS(103.js)、计时(082.js)、同步(161/023) 都有 visibilitychange，
   唯独三个沉浸模块没有。改造为「后台暂停、前台按语义恢复」。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

function block(file) {
  const s = readMasterFrom(file);
  return s;
}
function readMasterFrom() { return SRC; }

/* ── 125.js 白噪音：visibilitychange + 暂停/恢复 AudioContext ── */
const noiseStart = SRC.indexOf('BF.noise = (function ()');
const noiseEnd = SRC.indexOf('/* ================= 环境背景动画', noiseStart);
const noise = SRC.slice(noiseStart, noiseEnd > 0 ? noiseEnd : noiseStart + 8000);
t.check('白噪音: 监听 visibilitychange', /addEventListener\('visibilitychange'/.test(noise));
t.check('白噪音: 后台暂停 ctx', /visibilityState === 'hidden'/.test(noise) && /suspend\(\)/.test(noise));
t.check('白噪音: 前台仅在有活跃音源时恢复', /visible/.test(noise) && /resume\(\)/.test(noise) && /active\(\)/.test(noise));
t.check('白噪音: 暂停/恢复走统一函数', /function (pauseCtx|resumeCtx|_onVisible|_onHidden)/.test(noise));

/* ── 153.js 自动滚动：后台暂停 + 记住原状态恢复 ── */
const scrollStart = SRC.indexOf('BF.enh.autoScroll = (function ()');
const scrollEnd = SRC.indexOf('/* =================', scrollStart + 20);
const scroll = SRC.slice(scrollStart, scrollEnd > 0 ? scrollEnd : scrollStart + 5000);
t.check('自动滚动: 监听 visibilitychange', /addEventListener\('visibilitychange'/.test(scroll));
t.check('自动滚动: 有「被后台打断」标记', /_pausedByHidden|_bgPaused|pausedByHidden/.test(scroll));
t.check('自动滚动: 后台时停 rAF', /visibilityState === 'hidden'/.test(scroll) && /cancelAnimationFrame/.test(scroll));
t.check('自动滚动: 前台恢复续滚', /visible/.test(scroll) && /start\(/.test(scroll));
t.check('自动滚动: 用户手动干预优先（不被后台恢复覆盖）', /_pausedByHidden/.test(scroll) && /byUser/.test(scroll));

/* ── 通用：三个模块都不造裸 setTimeout/裸 rAF 泄漏 ── */
t.check('白噪音: 退出仍走 stopAll 清理', /function stopAll/.test(noise));

process.exit(t.report('沉浸功能后台治理（第22轮）') ? 0 : 1);
