/* 统计与备份增强中改进组（轮12）—— 周/月自然周期汇总 / 热力图本月天数 /
   备份命名标签 / SHA-256 强校验。静态锁改动点 + 可执行桩验聚合与标签清理。只读母本。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML } from '../patch.mjs';
import fs from 'node:fs';

const SRC = readMaster(TXT);
const CSS = fs.readFileSync(HTML, 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf(b, i + a.length)); };

/* ── 静态：periodSum（082.js） ── */
const stats = between('BF.stats = (function () {', '\n/* ===');
t.check('聚合: periodSum 定义', /function periodSum\(map, mode, base\)/.test(stats));
t.check('聚合: 自然月从 1 日起', /mode === 'month'[\s\S]{0,80}getMonth\(\), 1\)/.test(stats));
t.check('聚合: 周一为首日', /\(d\.getDay\(\) \+ 6\) % 7/.test(stats));
t.check('聚合: 返回 sec/days/activeDays', /sec: sec, days: days, activeDays: activeDays/.test(stats));
t.check('聚合: 导出 periodSum', /windowSum, periodSum/.test(stats));

/* ── 静态：统计面板周/月汇总（127.js） ── */
const panel = between('BF.statsPanel = (function () {', '\nBF.statsPanel.open');
t.check('面板: 调用 periodSum week/month', /periodSum\(daily, 'week'\)/.test(panel) && /periodSum\(daily, 'month'\)/.test(panel));
t.check('面板: 自然周/本月展示', /本周（自然周）/.test(panel) && /本月 '/.test(panel));
t.check('面板: 近7天口径改名避免混淆', /分钟近7天/.test(panel));
t.check('面板: stat-periods 容器', /class="stat-periods"/.test(panel));
t.check('CSS: stat-periods', /\.stat-periods\s*\{/.test(CSS));

/* ── 静态：热力图增强（175.js） ── */
t.check('热力图: 本月天数复用 periodSum', /periodSum\(daily, 'month'\)/.test(SRC) && /本月 ' \+ _mo\.activeDays \+ ' 天/.test(SRC));

/* ── 静态：SHA-256 校验（144.js） ── */
const bk = between('BF.bk = (function () {', '\n/* ===');
const shaFn = between('async function _sha256(data)', '\n  async function _snapshot');
t.check('SHA: _sha256 用 subtle.digest', /crypto\.subtle\.digest\('SHA-256'/.test(shaFn));
t.check('SHA: 无 crypto 时返回 null', /!_hasCrypto\(\)\) return null/.test(shaFn));
t.check('SHA: 输出十六进制', /toString\(16\)\)\.slice\(-2\)/.test(shaFn));
t.check('快照: 写 sha256 字段', /out\.sha256 = await _sha256\(out\.data\)/.test(bk));
t.check('恢复: sha256 优先核对', /bk\.sha256 && _hasCrypto\(\)/.test(bk) && /_h2 !== bk\.sha256/.test(bk));
t.check('恢复: 老校验路径保留', /bk\.checksum/.test(bk) && /_ckSum\(bk\.data\)/.test(bk));
t.check('导出: 提示带校验码前缀', /bk\.sha256\.slice\(0, 8\)/.test(bk));
t.check('模块: 暴露 _sha256', /_ckSum, _sha256, snapshotObject/.test(bk));

/* ── 静态：备份命名标签（144.js + 158.js） ── */
t.check('备份: autoNow 接收 label', /async function autoNow\(label\)/.test(bk));
t.check('备份: label 清洗存 bk', /bk\.label = _lb/.test(bk));
t.check('备份: exportFull 接收 label', /async function exportFull\(passphrase, withSecrets, label\)/.test(bk));
t.check('备份: 文件名带标签', /const _fn = '北风备份_'[\s\S]{0,80}_lb/.test(bk));
t.check('备份: exportWithAsk 透传 label', /function exportWithAsk\(label\)/.test(bk) && /exportFull\(p, r === 'enc-secrets', label\)/.test(bk));
const baseui = between('BF.base = (function () {', '\n/* ===');
t.check('备份UI: 标签输入框', /id="bk-label"/.test(baseui) && /maxlength="24"/.test(baseui));
t.check('备份UI: doAction 读取标签', /document\.getElementById\('bk-label'\)/.test(baseui) && /autoNow\(_lb\)/.test(baseui));
t.check('备份UI: 历史展示标签', /bk-tag/.test(baseui) && /b\.label/.test(baseui));
t.check('备份UI: 历史展示 SHA 前缀', /b\.sha256 \? ' · SHA '/.test(baseui));
t.check('CSS: 标签行与徽标', /\.bk-label-row\s*\{/.test(CSS) && /\.bk-tag\s*\{/.test(CSS));

/* ── 可执行桩：periodSum 自然周/月聚合 ── */
function todayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function periodSum(map, mode, base) {
  map = map || {};
  const d = base ? new Date(base) : new Date();
  d.setHours(0, 0, 0, 0);
  let start;
  if (mode === 'month') start = new Date(d.getFullYear(), d.getMonth(), 1);
  else { const back = (d.getDay() + 6) % 7; start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - back); }
  let sec = 0, days = 0, activeDays = 0;
  for (let cur = new Date(start); cur <= d; cur.setDate(cur.getDate() + 1)) {
    days++;
    const v = Number(map[todayKey(cur)]) || 0;
    sec += v;
    if (v > 0) activeDays++;
  }
  return { sec: sec, days: days, activeDays: activeDays };
}
/* 基准日 2026-12-16（周三）。自然周 = 12-14(一)..12-16 = 3 天；自然月 = 12-01..12-16 = 16 天 */
const BASE = new Date(2026, 11, 16);
const map = {};
map[todayKey(new Date(2026, 11, 14))] = 3600;  // 周一
map[todayKey(new Date(2026, 11, 15))] = 1800;  // 周二
map[todayKey(new Date(2026, 11, 16))] = 600;   // 周三（今）
map[todayKey(new Date(2026, 11, 3))] = 7200;   // 月初之前一周，属本月不属本周
map[todayKey(new Date(2026, 10, 30))] = 9999;  // 上月，都不属
const wk = periodSum(map, 'week', BASE);
const mo = periodSum(map, 'month', BASE);
t.check('聚合桩: 本周3天', wk.days === 3 && wk.activeDays === 3);
t.check('聚合桩: 本周秒数=3600+1800+600', wk.sec === 6000);
t.check('聚合桩: 本月16天', mo.days === 16 && mo.activeDays === 4);
t.check('聚合桩: 本月含月初条目不含上月', mo.sec === 6000 + 7200);
t.check('聚合桩: 空账返回零', periodSum({}, 'week', BASE).activeDays === 0);

/* ── 可执行桩：备份标签清洗 ── */
function cleanLabel(label) { return String(label == null ? '' : label).replace(/[<>\r\n]/g, '').trim().slice(0, 24); }
t.check('标签桩: 去尖括号与换行', cleanLabel(' 换机<b>\n前 ') === '换机b前');
t.check('标签桩: 截断24字', cleanLabel('一二三四五六七八九十一二三四五六七八九十甲乙丙丁戊己庚辛').length === 24);
t.check('标签桩: 空标签', cleanLabel('   ') === '');

/* ── 可执行桩：SHA 十六进制格式 ── */
function hexOf(bytes) { return Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
t.check('SHA桩: 补零与拼接', hexOf(new Uint8Array([0, 15, 16, 255])) === '000f10ff');

t.report('统计与备份增强中改进组（轮12）');
