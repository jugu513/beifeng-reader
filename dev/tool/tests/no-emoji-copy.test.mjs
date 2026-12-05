/* 去 AI 味：用户可见文案不用彩色 emoji（全站图标统一走 BF.dom.ic 内联 SVG）。
   曾发现章末卡漏网一个 🎉，与「全站 SVG 图标替换 emoji」的口径冲突，看着像拼贴。
   本测试锁定：脚本源码的用户可见字符串里不出现"彩色emoji码位"，章末卡用图标 helper。
   注：✓ ✗ ★ ⚠ ✎ 等单色符号是刻意的轻量标记，不在禁止之列（与彩色 emoji 不同）。 */
import fs from 'node:fs';
import path from 'node:path';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);

/* U+1F300–U+1FAFF 彩色 emoji 主区；U+2600–U+27BF 里有大量单色符号故不整体禁。 */
const COLOR_EMOJI = /[\u{1F300}-\u{1FAFF}]/u;
const hits = [];
src.split('\n').forEach(function (line, i) {
  if (COLOR_EMOJI.test(line)) hits.push((i + 1) + ': ' + line.trim().slice(0, 90));
});
ok('用户可见脚本无彩色 emoji', hits.length === 0, hits.length ? hits.slice(0, 3).join(' | ') : '');

/* 章末卡：全书读完用 SVG 图标 helper，不再是 🎉 拼在文案里 */
ok('章末卡用 BF.dom.ic 图标', /全书读完/.test(src) && /BF\.dom\.ic\('star'\)/.test(src));
const chapCard = src.slice(src.indexOf("'全书读完'") - 120, src.indexOf("'全书读完'") + 40);
ok('章末卡文案不含彩色 emoji', !COLOR_EMOJI.test(chapCard));
ok('章末文案不啰嗦（无「你把它读完了」）', !/你把它读完了/.test(src));

console.log('\n=== 去 AI 味文案: ' + pass + ' pass / ' + fail + ' fail ===');
if (fail) process.exit(1);
