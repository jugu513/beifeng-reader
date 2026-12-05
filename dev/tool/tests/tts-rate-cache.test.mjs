/* 第26轮：朗读语速变更的缓存一致性 + 取值边界。
   真实缺口1：edge 引擎把语速烧进 SSML（089.js <prosody rate>），但 setRate 改语速时
   不清会话内预取缓存（096.js 按句号 idx 缓存 blob）——改速后继续播到预取过的句子
   仍是旧速音频，新速要等 LRU 淘汰才生效，用户以为"调了没用"。
   真实缺口2：setRate 用 parseFloat(v)||1，0/负数/超大值都静默吞成 1 或原样写，
   没有 clamp——误设 10x 会失真、0.1x 听不清。借鉴 lue 的 1–3x 合理区间。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

const s = SRC.indexOf('BF.tts.setRate = function (v)');
const e = SRC.indexOf('BF.tts.cycleTimer', s);
const setRate = SRC.slice(s, e > 0 ? e : s + 2500);

/* ── 缺口1：改语速清预取缓存 ── */
t.check('缓存: setRate 清预取缓存', /_pfClear\(\)/.test(setRate));

/* ── 缺口2：语速取值 clamp ── */
t.check('边界: setRate 有下限', /RATE_MIN|Math\.max\([^,]+,\s*0?\.5/.test(setRate) || /clampRate/.test(setRate));
t.check('边界: setRate 有上限', /RATE_MAX|Math\.min\([^,]+,\s*3/.test(setRate) || /clampRate/.test(setRate));
t.check('边界: clamp 后写入的是收敛值', /prefs\.set\(bid, 'ttsRate', num\)/.test(setRate) && /num *=/.test(setRate));

/* ── 不回潮：三处同源仍在 ── */
t.check('既有: 读数同步', /getElementById\('tts-speed'\)/.test(setRate));
t.check('既有: 下拉同步', /getElementById\('tts-rate'\)/.test(setRate));

process.exit(t.report('朗读语速缓存与边界（第26轮）') ? 0 : 1);
