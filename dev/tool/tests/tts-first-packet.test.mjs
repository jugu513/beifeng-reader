/* V4 / G1-B3：TTS 首包超时（默认 6s）接线断言。
   行为已由 CDP 脚本实测（测试记录/tts-first-packet-cdp.log：假语音 speak 不触发 onstart → 7.2s 后 playing=false、
   phase=error、提示「首包超时（6s 内没有收到可播放的音频）」）；这里是静态+配置回归，防止后续改动拆掉任一环。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../patch.mjs';

const SRC = path.join(path.dirname(ROOT), 'dev', 'src', 'script');
const r = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => {
  if (cond) { t.pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { t.fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const s002 = r('002.js'), s092 = r('092.js'), s094 = r('094.js'), s095 = r('095.js'), s087 = r('087.js'), s098 = r('098.js');
ok('002.js TTS_STAB 定义 FIRST_PACKET_MS = 6000', /FIRST_PACKET_MS:\s*6000/.test(s002));
ok('092.js 定义 firstPacketArm / firstPacketOk / firstPacketCancel 并导出', s092.includes('function firstPacketArm(') && s092.includes('function firstPacketOk(') && s092.includes('function firstPacketCancel(') && s092.includes('firstPacketArm: firstPacketArm, firstPacketOk: firstPacketOk, firstPacketCancel: firstPacketCancel'));
ok('092.js 超时回调走 handleFailure（自动档下探/显式档复位都复用现有阶梯）', /_fpT = BF\.timers\.timeout\(function \(\) \{[\s\S]{0,900}handleFailure\(ctx\.eng, mkErr\('D', '首包超时/.test(s092));
ok('092.js 超时回调先判 playing/stopIntent（已停止/已切会话不误杀）', s092.includes("if (!ctx || !st.playing || st._stopIntent) return;"));
ok('092.js handleFailure 入口撤旧定时器', s092.includes('firstPacketCancel();     /* 这一轮的失败已落定'));
ok('094.js 发起播放前 arm', s094.indexOf('BF.tts.stab.firstPacketArm(eng, segs, from)') > 0 && s094.indexOf('firstPacketArm(eng, segs, from)') < s094.indexOf("if (_c && _c.native) _c.playNative(segs, from);"));
ok('095.js 在线档 src.start() 后 firstPacketOk', s095.indexOf('src.start();') < s095.indexOf('firstPacketOk'));
ok('087.js 离线档 onstart 里 firstPacketOk', /u\.onstart = function \(\) \{ BF\.tts\.stab\.watchdogFeed\(\); if \(BF\.tts\.stab\.firstPacketOk\) BF\.tts\.stab\.firstPacketOk\(\); \}/.test(s087));
ok('098.js stop() 撤首包定时器', s098.includes("if (BF.tts.stab && BF.tts.stab.firstPacketCancel) BF.tts.stab.firstPacketCancel();"));
ok('显式档失败复位：playing=false / phase=error / setPlayIcon(false)（既有 handleFailure 分支）', s092.includes("BF.tts.state.playing = false;\n      BF.tts._setPhase('error');\n      BF.tts.setPlayIcon(false);"));
ok('阶梯耗尽文案存在（…→none 已耗尽）', s092.includes("已耗尽"));
console.log('TTS 首包超时接线：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
