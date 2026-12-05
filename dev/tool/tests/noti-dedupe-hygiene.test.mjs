/* 第24轮：通知去重表卫生 + 反馈通道一致性。
   真实缺口：165.js 通知超上限摘最旧卡片时只取消定时器、从 DOM 移除，
   但没删 _live[type+message] 键——去重表残留 parentNode=null 的陈旧引用，
   长期批量操作（导出几十本/批量导入）下累积泄漏。
   另：去重命中若原卡已在退场动画（_removed），仍会累加计数，出现"×2 的幽灵卡"。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

const s = SRC.indexOf('BF.noti = (function ()');
const e = SRC.indexOf('/* =================', s + 20);
const noti = SRC.slice(s, e > 0 ? e : s + 9000);

/* ── 超上限摘卡的去重表清理（真实 bug） ── */
const evictStart = noti.indexOf('while (wrap.children.length >= MAX_VISIBLE)');
const evictBlk = noti.slice(evictStart, evictStart + 700);
t.check('摘卡: 摘最旧时删 _live 键',
  /delete _live\[/.test(evictBlk) || /_live\[[^\]]*\] *= *null/.test(evictBlk));

/* ── 去重命中跳过退场中的卡片 ── */
const dedupStart = noti.indexOf('if (_live[_key]');
const dedupBlk = noti.slice(dedupStart, dedupStart + 200);
t.check('去重: 跳过 _removed 退场卡', /_removed/.test(dedupBlk));

/* ── 反馈通道唯一：act 失败走 feedback.fail，且 quiet 不双响 ── */
const actStart = SRC.indexOf('BF.act = (function ()');
const actEnd = SRC.indexOf('/* =================', actStart + 20);
const act = SRC.slice(actStart, actEnd > 0 ? actEnd : actStart + 5000);
t.check('反馈: act 失败走 feedback.fail', /feedback\.fail/.test(act));
t.check('反馈: quiet 抑制双响', /quiet/.test(act) && /!quiet/.test(act));
t.check('反馈: 成功需显式 opts.success', /opts\.success/.test(act));

/* ── 通知去重的既有能力不回潮 ── */
t.check('既有: 同文案去重计数在场', /_n\s*=\s*\(ec\._n \|\| 1\) \+ 1/.test(noti));
t.check('既有: 错误卡 15s 长停留', /type === 'err' \? 15000/.test(noti));
t.check('既有: 去重路径 _tail 记历史', /_tail\(\);/.test(noti.slice(dedupStart, dedupStart + 1800)));

process.exit(t.report('通知去重卫生（第24轮）') ? 0 : 1);
