/* 今日时长口径判据（只读母本，不改产品）。
   BF.stats.todayInclFocus 是底栏/我的页/统计栏/报告/目标环的唯一入口：
   goalIncludeFocus 关时 = todayDisplay()，开时加今日专注分钟，
   且所有显示处都带「含专注」标注，避免同一屏出现两个「今日」。 */
import vm from 'node:vm';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);
const A = src.indexOf('  function todayDisplay() {');
const B = src.indexOf('  function streak() {', A);
if (A < 0 || B < 0) { console.error('找不到今日口径段（母本结构变了？）'); process.exit(2); }
const statBody = src.slice(A, B);
const G = src.indexOf('  function _focusTodayMin() {');
const H = src.indexOf('  function noGoal() {', G);
if (G < 0 || H < 0) { console.error('找不到目标口径段（母本结构变了？）'); process.exit(2); }
const goalBody = src.slice(G, H);

function build(flag) {
  const BF = {
    store: { K: { DAILY: 'DAILY', FOCUS_DAILY: 'FOCUS_DAILY' },
      lsGet: (k, d) => (k === 'DAILY' ? { '2027-01-01': 600 } : k === 'FOCUS_DAILY' ? { '2027-01-01': 900 } : d) },
    settings: { get: (k) => (k === 'goalIncludeFocus' ? flag : false), num: () => 30 },
    stats: {},
  };
  const sb = { BF, console, Math, Number, String, Object, JSON,
    todayKey: () => '2027-01-01', today: () => 10, pending: () => 2 };
  vm.createContext(sb);
  vm.runInContext(statBody + '\nthis.__s = { todayDisplay, focusToday, todayInclFocus };', sb);
  BF.stats = sb.__s;
  vm.runInContext(goalBody + '\nthis.__g = { todayMin, _focusTodayMin };', sb);
  return { BF, S: sb.__s, G: sb.__g };
}
const off = build(false), on = build(true);
ok('开关关：todayInclFocus = todayDisplay', off.S.todayInclFocus() === off.S.todayDisplay(),
  off.S.todayInclFocus() + ' / ' + off.S.todayDisplay());
ok('开关关：目标口径同源', off.G.todayMin() === off.S.todayInclFocus(), String(off.G.todayMin()));
ok('开关关：专注分钟不计入', off.S.focusToday() === 15 && off.S.todayInclFocus() === 12);
ok('开关开：todayInclFocus = todayDisplay + focusToday', on.S.todayInclFocus() === on.S.todayDisplay() + on.S.focusToday(),
  on.S.todayInclFocus() + ' = ' + on.S.todayDisplay() + ' + ' + on.S.focusToday());
ok('开关开：目标口径同源', on.G.todayMin() === on.S.todayInclFocus(), String(on.G.todayMin()));
ok('开关开：_focusTodayMin 与 stats.focusToday 同源', on.G._focusTodayMin() === on.S.focusToday());
ok('落盘 + 未落盘口径保留', off.S.todayDisplay() === 12 && off.S.focusToday() === 15);

/* 源码契约：所有「今日时长」展示处走统一入口，开关开启时标「含专注」 */
const calls = (src.match(/BF\.stats\.todayDisplay\(\)/g) || []).length;
ok('直读 todayDisplay() 仅剩专注结束的「今日阅读」提示', calls === 1 && /今日阅读约/.test(src.slice(src.indexOf('BF.stats.todayDisplay()'), src.indexOf('BF.stats.todayDisplay()') + 400)),
  '出现 ' + calls + ' 次');
const tags = (src.match(/含专注/g) || []).length;
ok('母本含「含专注」标注', tags >= 6, '出现 ' + tags + ' 处');
ok('目标文件走统一入口', src.includes('function todayMin() { return BF.stats.todayInclFocus(); }'));
ok('统计入口带开关标注', statBody.includes('goalIncludeFocus') && statBody.includes('focusToday'));

console.log('\n' + pass + ' pass / ' + fail + ' fail');
process.exit(fail ? 1 : 0);
