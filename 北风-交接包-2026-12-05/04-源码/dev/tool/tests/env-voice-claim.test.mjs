/* 环境能力文案 ↔ 代码事实 对账（只读母本，不改产品）。

   起因：2026-12-04 发现 035.js 的环境警告写「在线朗读语音在 file:// 下用不了」，
   这是旧印象而非事实——代码里没有任何在线引擎按 location.protocol 判可用：
     · Edge 档 canUse() 判的是 UA 带 Edg，注释明写「file:// 也可用」（GEC v2 纯 JS）；
     · MiMo 档判的是有没有密钥；谷歌档判开关 + onLine，走本机转发解 CORS。
   一句错的「用不了」会让用户以为必须开启动器，也会指挥下一个人去加根本不需要的门禁。
   本测试把「文案不许说谎」变成会红的判据：
     ① 旧的一刀切说法不得再出现在源码与 README；
     ② 任何在线引擎 canUse/enabled 都不得拿 location.protocol 当判据；
     ③ 环境变量警告的 file:// 分支必须按引擎分别说明，而不是一刀切禁用。 */
import fs from 'node:fs';
import path from 'node:path';
import { readMaster } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);
const readme = fs.readFileSync(path.join(ROOT, '..', 'README.md'), 'utf8');
const seg = (n) => fs.readFileSync(path.join(ROOT, 'src', 'script', n + '.js'), 'utf8');
const s035 = seg('035'), s089 = seg('089'), s088 = seg('088'), s092 = seg('092');

/* ① 旧说法归零：一刀切的「file:// 下在线语音用不了」三处变体都不许留 */
const STALE = /在线朗读语音(在 file:\/\/ 下)?用不了|在线朗读语音用不了|在线语音在 file:\/\/ 下用不了/;
ok('源码无「在线朗读语音用不了」旧说法', !STALE.test(src));
ok('README 无「在线朗读语音用不了」旧说法', !/在线朗读语音用不了/.test(readme));
ok('035.js 源码段无旧说法', !STALE.test(s035));

/* ② 代码事实：在线引擎可用性不按协议门禁 */
const protocolGate = /location\s*\.\s*protocol/;
ok('Edge canUse 不按 location.protocol 门禁', !protocolGate.test(s089.slice(s089.indexOf('function canUse()'), s089.indexOf('function genConnId()'))));
/* 整段 088（MiMo + 谷歌）里出现的 protocol 只可能是文字说明，不接受作为 enabled/canUse 判据 */
const enabledBody = s088.slice(s088.indexOf('function enabled()'), s088.indexOf('function voiceId()'));
ok('MiMo enabled 不按 location.protocol 门禁', !protocolGate.test(enabledBody));
const gcan = s088.slice(s088.indexOf('function canUse()', s088.indexOf('BF.tts.google')), s088.indexOf('function buildUrl('));
ok('谷歌 canUse 不按 location.protocol 门禁', !protocolGate.test(gcan));
ok('Edge canUse 仍以 Edg UA 为真判据', /return \/Edg\/i\.test\(navigator\.userAgent\)/.test(s089));

/* ③ 文案按引擎分档说明，不再一刀切 */
const fileLine = s035.split('\n').find((l) => l.includes('msg.push') && l.includes('file://'));
ok('file:// 警告分支按「所选引擎」分别说明', fileLine && /所选引擎/.test(fileLine));
ok('file:// 警告分支点名 Edge 与谷歌/MiMo', fileLine && /Edge/.test(fileLine) && /MiMo/.test(fileLine));
ok('file:// 警告分支保留「自动退回浏览器本地语音」兜底', fileLine && /退回浏览器本地语音/.test(fileLine));
ok('CAPS 表四档引擎齐全（edge/mimo/google/offline）',
  ['edge:', 'mimo:', 'google:', 'offline:'].every((k) => s092.includes(k)));

console.log('\n=== 环境语音文案对账: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
