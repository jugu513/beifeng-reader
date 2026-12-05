/* 第21轮：最佳连续天数（best streak）——数据面 + 可见化成组回归。
   借鉴 KOReader reading insights / Readest 0.12.26 把 current 与 best 并列的口径，
   改造为项目自己的 BF.stats 实现（自包含、可对拍、不依赖外部状态）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* ── 数据面：bestStreak 存在且导出 ── */
const bs = SRC.indexOf('function bestStreak(');
t.check('bestStreak: 已实现', bs >= 0);
const statsExport = (SRC.match(/return \{ todayKey, add, addBook[^\n]*/) || [''])[0];
t.check('bestStreak: 已从 BF.stats 导出', /bestStreak/.test(statsExport));
t.check('streakInfo: 已实现并导出', /function streakInfo\(/.test(SRC) && /streakInfo/.test(statsExport));

/* 抽出 bestStreak 函数体，在最小沙箱里真跑（不是只看正则） */
function loadBestStreak() {
  const a = SRC.indexOf('function bestStreak(');
  if (a < 0) return null;
  /* 括号配平找函数结束 */
  let depth = 0, started = false, end = -1;
  for (let i = a; i < SRC.length; i++) {
    const c = SRC[i];
    if (c === '{') { depth++; started = true; }
    else if (c === '}') { depth--; if (started && depth === 0) { end = i + 1; break; } }
  }
  const code = SRC.slice(a, end);
  const sandbox = { Date, Number, Math, Object, Array, todayKey: function () { return '2026-12-04'; } };
  vm.createContext(sandbox);
  vm.runInContext(code + '\n;globalThis.__f = bestStreak;', sandbox);
  return sandbox.__f;
}

const f = loadBestStreak();
t.check('bestStreak: 可加载执行', typeof f === 'function');
if (typeof f === 'function') {
  /* 空账 */
  t.check('bestStreak: 空账为 0', f({}, 0) === 0);
  /* 单日 */
  t.check('bestStreak: 单日为 1', f({ '2026-12-04': 600 }, 0) === 1);
  /* 连续 3 天 */
  t.check('bestStreak: 连续3天为 3', f({ '2026-12-02': 600, '2026-12-03': 600, '2026-12-04': 600 }, 0) === 3);
  /* 断签取最长段：2-3 连 + 5-7 连 → 3 */
  t.check('bestStreak: 断签取最长段', f({
    '2026-12-02': 600, '2026-12-03': 600,
    '2026-12-05': 600, '2026-12-06': 600, '2026-12-07': 600,
  }, 0) === 3);
  /* 今天未落盘（pending>0）也算一个阅读日，接上昨天 → 3 */
  t.check('bestStreak: 今日pending接上历史', f({ '2026-12-02': 600, '2026-12-03': 600 }, 120) === 3);
  /* 0 秒的键不算阅读日 */
  t.check('bestStreak: 0秒键不算', f({ '2026-12-02': 600, '2026-12-03': 0, '2026-12-04': 600 }, 0) === 1);
  /* 乱序输入仍正确（内部排序） */
  t.check('bestStreak: 乱序输入正确', f({ '2026-12-07': 600, '2026-12-05': 600, '2026-12-06': 600 }, 0) === 3);
  /* 跨月连续 */
  t.check('bestStreak: 跨月连续', f({ '2026-11-30': 600, '2026-12-01': 600, '2026-12-02': 600 }, 0) === 3);
  /* 跨年连续 */
  t.check('bestStreak: 跨年连续', f({ '2025-12-31': 600, '2026-01-01': 600, '2026-01-02': 600 }, 0) === 3);
}

/* ── 可见化：统计面板数字区 ── */
const numsBlk = SRC.slice(SRC.indexOf('function render()'), SRC.indexOf('if (days)'));
t.check('可见化: 统计面板用 streakInfo', /streakInfo\(\)/.test(numsBlk));
t.check('可见化: 同时显示当前与最佳', /当前连续/.test(numsBlk) && /最佳/.test(numsBlk));

/* ── 可见化：热力图脚注 ── */
const heatBlk = SRC.slice(SRC.indexOf('v4-heat-tip">共 '), SRC.indexOf('v4-heat-tip">共 ') + 220);
t.check('可见化: 热力图脚注补最佳', /当前连续/.test(heatBlk) && /最佳/.test(heatBlk));

/* ── CSV 汇总行 ── */
const csvBlk = SRC.slice(SRC.indexOf('function exportCsv()'), SRC.indexOf('function setRange('));
t.check('CSV: 导出含连续天数汇总', /连续/.test(csvBlk) && /streakInfo|bestStreak|streak\(\)/.test(csvBlk));

process.exit(t.report('最佳连续天数（第21轮）') ? 0 : 1);
