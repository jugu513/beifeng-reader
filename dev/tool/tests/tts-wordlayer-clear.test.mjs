/* 逐词高亮词层生命周期（第五轮第 1 批 P3）——
   旧词层必须在定位之前摘掉：段定位失败 / 目标段不在当前 DOM / 换章后索引过期
   三条早退路径原先都把上一条下划线留在旧段上（读到的词变了，划线钉在原地）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

const a = SRC.indexOf('BF.tts.wordHighlight = function');
const b = SRC.indexOf('BF.tts._clearWordLayer = function');
const blk = SRC.slice(a, b);
t.check('取到 wordHighlight 全段', a > 0 && b > a && /function/.test(blk));

/* —— 顺序：摘层在定位之前 —— */
const iClear = blk.indexOf('BF.tts._clearWordLayer()');
const iLoc = blk.indexOf('BF.tts._segLoc(');
const iFirstRet = blk.indexOf('if (!L || !L.text) return;');
t.check('摘旧词层发生在段定位之前', iClear > 0 && iLoc > 0 && iClear < iLoc);
t.check('摘层在「段定位失败」早退之前', iFirstRet > 0 && iClear < iFirstRet);
t.check('全段只有一处 _clearWordLayer（入口摘一次，不在尾部再摘）',
  (blk.match(/BF\.tts\._clearWordLayer\(\)/g) || []).length === 1);
t.check('摘层之前仍守住「用户刚滚动 600ms 内不动层」的门', /_userScrollAt < 600\) return;/.test(blk)
  && blk.indexOf('_userScrollAt < 600') < iClear);
t.check('摘层之前仍守住设置开关与容器空判', /ttsWordHighlight'\) === false\) return;/.test(blk) && /if \(!rm \|\| !seg\) return;/.test(blk));

/* —— 还原路径仍在（摘层不能只剩清空、忘了还原文本节点） —— */
const ca = SRC.indexOf('BF.tts._clearWordLayer = function');
const cblk = SRC.slice(ca, ca + 900);
t.check('_clearWordLayer 还原节点并 normalize（不移走文字）', /replaceChild|removeChild/.test(cblk) && /normalize\(\)/.test(cblk));
t.check('_clearWordLayer 清空当前词缓存', /_curWord\s*=\s*null/.test(cblk));
t.check('目标段缺失时仍有兜底早退（不新增段落误划）', /if \(!targetP\) return;/.test(blk));

/* —— 兜底路径不越界 —— */
t.check('前缀兜底扫描仍限 8 段（不扫全文）', /slice\(0, 8\)/.test(blk));

process.exit(t.report('逐词高亮词层生命周期') ? 0 : 1);
