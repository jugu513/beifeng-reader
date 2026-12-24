/* V4 交互强化回归：选中工具条视口感知定位（E 选区工具条项）。
   修复点：①先显示再量尺寸（display:none 下 offsetWidth/Height 恒 0）；
   ②纵向三段式（上→下→贴底），选中首行不再被工具条压住、选中末行工具条不再出视口底；
   ③横向钳制，窄屏（工具条比视口宽）不再左右溢出。
   定位数学为纯函数式表达式，静态断言锁定形状；运行态证据见 PERF-BASELINE/交回记录。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../patch.mjs';

const r = (p) => fs.readFileSync(p, 'utf8');
const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => {
  if (cond) { t.pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { t.fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const s080 = r(path.join(ROOT, 'src', 'script', '080.js'));

/* ① 先显示再量尺寸：classList.add('show') 必须先于 offsetWidth 读取 */
{
  const show = s080.indexOf("bar.classList.add('show')");
  const measure = s080.indexOf('bar.offsetWidth');
  ok('080：先 add show 再量尺寸（display:none 下量不出宽高）', show >= 0 && measure > show);
}
/* ② 纵向三段式 */
ok('080：默认放选区上方（rect.top - bh - 8）', s080.includes('let top = rect.top - bh - 8;'));
ok('080：上方放不下退到下方（rect.bottom + 8）', s080.includes('if (top < 10) top = rect.bottom + 8;'));
ok('080：下方也出界贴底钳制（vh - bh - 10）', s080.includes('if (top + bh > vh - 10) top = Math.max(10, vh - bh - 10);'));
ok('080：旧实现 rect.top - 46 已移除', !s080.includes('rect.top - 46'));
/* ③ 横向钳制：JS 直接定位左缘（CSS 不再用 translateX——入场动画期间
   animation 接管 transform，-50% 消失，动画结束工具条会跳半宽） */
ok('080：横向锚点按工具条宽钳制进视口（窄屏不溢出）',
  s080.includes('const cx = Math.max(bw / 2 + 8, Math.min(vw / 2, vw - bw / 2 - 8));') && s080.includes("bar.style.left = (cx - bw / 2) + 'px';"));
/* CSS：居中改由 JS 左缘定位，CSS 不再带 translateX（两主题一致） */
{
  const css01 = r(path.join(ROOT, 'src', 'styles', '01.css'));
  const css10 = r(path.join(ROOT, 'src', 'styles', '10.css'));
  const sel01 = css01.match(/\.selbar \{[^}]*\}/);
  ok('01.css：.selbar 已移除 translateX(-50%)（跳位根因）', sel01 ? !/translateX\(-50%\)/.test(sel01[0]) : false);
  const sel10 = css10.match(/body\[data-ui="gazette"\] \.selbar \{[^}]*\}/);
  ok('10.css：gazette 主题 .selbar 同步移除 translateX(-50%)', sel10 ? !/translateX\(-50%\)/.test(sel10[0]) : false);
  ok('01.css：窄屏限宽换行（max-width: calc(100vw - 16px) + flex-wrap）', /@media \(max-width: 600px\) \{\s*\.selbar \{ max-width: calc\(100vw - 16px\); flex-wrap: wrap;/.test(css01));
}
/* 安全网：备份状态生命周期不变（clearSelState/hideSel 仍存在） */
ok('080：clearSelState / hideSel 出口保留（切章清理语义不回归）',
  s080.includes('BF.reader.clearSelState = function ()') && s080.includes('BF.reader.hideSel = function ()'));

console.log('选中工具条视口定位（E 选区项）：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
