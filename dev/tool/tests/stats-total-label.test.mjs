/* V4 B4：累计时长展示 —— 不足 1 小时按分钟报（旧口径 total() 取整小时，读 40 分钟显示「累计 0 小时」）。
   逻辑：把 082.js 的 BF.stats 放进沙箱，用不同 DAILY 秒数核对 totalMinutes / totalLabel；
   静态：我的页 / 统计卡 / AI getStats 都走 totalLabel，不再直接拼「小时」。 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from '../patch.mjs';

const SRC = path.join(path.dirname(ROOT), 'dev', 'src', 'script');
const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => {
  if (cond) { t.pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { t.fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

let DAILY = {};
const sandbox = {
  BF: { store: { K: { DAILY: 'daily' }, lsGet: (k, d) => (k === 'daily' ? DAILY : d) }, err: { report: () => {} }, log: { info: () => {}, warn: () => {} }, timers: {} },
  Date, Math, Object, Number, String, Array, JSON, isFinite, console,
};
vm.runInNewContext(fs.readFileSync(path.join(SRC, '082.js'), 'utf8'), sandbox);
const S = sandbox.BF.stats;
ok('导出 totalMinutes / totalLabel', typeof S.totalMinutes === 'function' && typeof S.totalLabel === 'function');

DAILY = { '2026-12-20': 40 * 60 };
ok('40 分钟 → 40 分钟（旧口径 total()=0 小时）', S.totalLabel() === '40 分钟', S.totalLabel() + ' / total()=' + S.total());
DAILY = { '2026-12-20': 59 * 60 + 59 };
ok('59 分 59 秒 → 60 分钟（进位不跳成 0 分钟）', S.totalLabel() === '1 小时', S.totalLabel());
DAILY = { '2026-12-20': 3600, '2026-12-21': 1920 };
ok('1h32m → 1 小时 32 分钟', S.totalLabel() === '1 小时 32 分钟', S.totalLabel());
DAILY = { '2026-12-20': 7200 };
ok('整 2 小时 → 2 小时（不拖 0 分）', S.totalLabel() === '2 小时', S.totalLabel());
DAILY = {};
ok('空账 → 0 分钟', S.totalLabel() === '0 分钟', S.totalLabel());
DAILY = { '2026-12-20': 30 };
ok('30 秒 → 1 分钟（四舍五入到分钟）', S.totalLabel() === '1 分钟', S.totalLabel());

const s029 = fs.readFileSync(path.join(SRC, '029.js'), 'utf8');
const s034 = fs.readFileSync(path.join(SRC, '034.js'), 'utf8');
const s116 = fs.readFileSync(path.join(SRC, '116.js'), 'utf8');
ok('029.js 我的页走 totalLabel', s029.includes('BF.stats.totalLabel') && s029.includes("累计 ' + totalTxt"));
ok('034.js 两处累计卡片都走 totalLabel', (s034.match(/totalLabel\) \? BF\.stats\.totalLabel\(\)/g) || []).length === 2 && !s034.includes("totalH + ' 时'</b>"));
ok('116.js getStats 走 totalLabel', /getStats:[^\n]*totalLabel/.test(s116) && s116.includes("累计 ' + (BF.stats.totalLabel"));
console.log('累计时长分钟口径：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
