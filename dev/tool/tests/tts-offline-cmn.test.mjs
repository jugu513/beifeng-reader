/* 浏览器语音档选声逻辑（Chrome 增强）先红后绿测试。
   把选声判据抽成纯函数 BF.tts.offline.pickVoice(voices, savedName)，独立验证：
   中文语言码 zh/cmn 都认、本地音色优先、网络音色不误当离线保底、
   已保存音色被尊重、空表返回 null。 */
/* 母本路径从 patch.mjs 的 PKG 派生，不写死版本串（C 组判定）。
   regress-gate 以 cwd=dev/ 运行本文件，故相对路径基准是 dev/ 目录。
   2026-12-15 副本层收敛后母本唯一（原先默认指向 work/ 副本，该目录已移除）。 */
import vm from 'node:vm';
import { PKG } from '../patch.mjs';
import fs from 'node:fs';
const src = fs.readFileSync(process.argv[2] || (PKG + '.txt'), 'utf8');
let pass = 0, fail = 0;
const ck = (n, c, extra) => { if (c) pass++; else { fail++; console.log('FAIL ' + n + (extra !== undefined ? ' :: ' + extra : '')); } };

/* 抽 zhPool + pickVoice 两个局部函数（085.js 内，跨段 IIFE 的局部声明）
   从「function zhPool」起到 pickVoice 的结束「}」。 */
const za = src.indexOf('function zhPool(voices)');
if (za < 0) { console.log('FAIL 未找到局部函数 zhPool'); process.exit(1); }
const pa = src.indexOf('function pickVoice(voices, savedName)');
const pend = src.indexOf('\n}', pa);
const zcode = src.slice(za, pend + 2);
const BF = { tts: { offline: {} } };
const sb = Object.assign({ BF, console, JSON, Math, Object, Array, String, RegExp, Date }, { BF });
vm.createContext(sb);
vm.runInContext(zcode + '\nBF.tts.offline.pickVoice = pickVoice;', sb);
const pick = sb.BF.tts.offline.pickVoice;

const V = (name, lang, local) => ({ name, lang, localService: local });

/* ① zh-CN 与 cmn-Hans-CN 都是中文 */
const onlyCmn = pick([V('English', 'en-US', true), V('普通话', 'cmn-Hans-CN', true)], '');
ck('cmn 音色优于英文音色（中文优先）', onlyCmn && /普通话/.test(onlyCmn.name), onlyCmn && onlyCmn.name);
const onlyZh = pick([V('English', 'en-US', true), V('中文', 'zh-CN', true)], '');
ck('zh-CN 音色优于英文音色（中文优先）', onlyZh && /中文/.test(onlyZh.name), onlyZh && onlyZh.name);

/* ② 本地音色优先于网络音色（localService=false 不误当离线保底） */
const net = V('Google 普通话', 'zh-CN', false);
const loc = V('系统中文', 'zh-CN', true);
ck('本地中文音色优先于网络中文音色', pick([net, loc], '') === loc);
const netOnly = pick([net, V('English', 'en-US', false)], '');
ck('全是网络音色时仍挑中文（不空手）', netOnly && /Google/.test(netOnly.name), netOnly && netOnly.name);

/* ③ 已保存音色被尊重（即便它是网络音色，用户显式选了就照用） */
ck('保存的音色优先', pick([loc, net], 'Google 普通话') === net);
ck('保存音色不在表里则忽略', pick([loc, net], '不存在的音色') === loc);

/* ④ 空表 / 无中文时兜底 */
ck('空表返回 null', pick([], '') === null);
ck('无中文时取第一个本地音色', (function () {
  const e = V('English Local', 'en-US', true);
  return pick([V('English Net', 'en-US', false), e], '') === e;
})());

/* ⑤ 非中文本地音色保底（表中只有网络英文 + 本地英文时取本地） */
ck('本地英文保底', (function () {
  const localEn = V('Local EN', 'en-US', true);
  return pick([V('Net EN', 'en-US', false), localEn], '') === localEn;
})());

console.log(`=== 浏览器语音选声（cmn/网络音色）: ${pass} pass / ${fail} fail ===`);
process.exit(fail ? 1 : 0);
