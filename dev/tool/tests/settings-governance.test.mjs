/* 设置治理（2026-12-08）：遥控器 / 场景下拉 / 分区更多折叠 的结构契约。
   源码文本断言，改坏即红。守四件事：
     ① 遥控器 BF.readRemote 存在、只在阅读器召唤、用同源绑定（data-set-num / readPanel）；
     ② 阅读器更多菜单有遥控器入口；
     ③ 场景预设从四按钮改成单个下拉（data-scene-select + change 绑定）；
     ④ 四个大户（reading/ai/tts/data）的"更多"折叠在场，且未新增内联 style 泄漏。 */
import fs from 'node:fs';
import path from 'node:path';
import { TXT, ROOT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const full = fs.readFileSync(TXT, 'utf8');

/* ① 遥控器 */
ok('遥控器门面存在', /BF\.readRemote\s*=\s*\(function/.test(full));
ok('遥控器只在阅读器召唤（currentPage reader 保险）', /currentPage\s*===\s*['"]reader['"]/.test(full) && /BF\.readRemote[\s\S]{0,400}currentPage/.test(full));
ok('遥控器复用统一排版面板（同源）', /readPanel\.mount\(tpBody\)/.test(full));
ok('遥控器朗读用同源全局绑定 data-set-num=ttsRate', /data-set-num="ttsRate"/.test(full));
ok('遥控器排版/朗读控件用 data-rp / data-tts 委托', /data-rp="fs"/.test(full) && /data-tts="play"/.test(full));
ok('遥控器样式类外提（.bf-remote 在样式块）', /\.bf-remote__head/.test(full));
ok('LAYERS 清单登记 190 段为 ui 层', /"n":\s*"190"[\s\S]{0,120}"layer":\s*"ui"/.test(fs.readFileSync(path.join(ROOT, 'src', 'LAYERS.json'), 'utf8')));

/* ② 菜单入口 */
ok('阅读器更多菜单有遥控器项（data-remote-open）', /readRemote[\s\S]{0,120}data-remote-open/.test(full));
ok('遥控器打开走全局委托', /closest\(['"]\[data-remote-open\]['"]\)/.test(full));

/* ③ 场景下拉 */
ok('场景预设改为下拉 select', /data-scene-select/.test(full) && /一键场景预设/.test(full));
ok('场景下拉绑定 change（非旧按钮 click）', /sceneSel\.addEventListener\(['"]change['"]/.test(full));
ok('场景占位项 value 空不误触发', /<option value="">一键场景预设/.test(full));
ok('场景快捷键命令仍在（下拉不破坏命令）', /scene\.immersive/.test(full) && /scene\.compact/.test(full));

/* ④ 分区更多折叠 */
ok('_moreFold 辅助仍存在', /_moreFold\s*=\s*function/.test(full));
ok('reading 区排版项收进"更多"（同源引导语在场）', /这些已收进阅读器的「快捷设置」/.test(full));
ok('ai 区稳定性/目标收进更多', /更多 · 稳定性、自动化与目标/.test(full));
ok('tts 区缓存体检/试听收进更多', /更多 · 缓存体检与试听/.test(full));
ok('data 区会话隐私日志收进更多', /更多 · 会话、隐私与日志/.test(full));

/* 内联 style 棘轮没被本轮新增突破：遥控器/场景都用外提类，无新增 style=" */
ok('遥控器/场景未引入内联 style 泄漏', !/bf-remote[^>]*style="/.test(full) && !/data-scene-select[^>]*style="/.test(full));

console.log('\n' + pass + ' pass / ' + fail + ' fail');
if (fail) process.exit(1);
