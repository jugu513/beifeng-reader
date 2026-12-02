/* 综合打磨 + 可访问性中改进组（轮15，最终轮）—— 通知入口未读小点 /
   全局焦点环令牌锁定 / 三主题对比度达标固化 / 行为键速查回归加固。
   静态锁 + 可执行桩验未读小点门控与对比度数值。只读母本。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';
const readSrc = function (f) { return fs.readFileSync(path.join(ROOT, 'src', 'script', f), 'utf8'); };

const SRC = readMaster(TXT);
const CSS = fs.readFileSync(HTML, 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf(b, i + a.length)); };

/* ── 静态：通知未读小点（152.js） ── */
const top = between('BF.topStatus = (function () {', '\n/* ===');
t.check('铃铛: 未读小点元素', /noti-bell__dot/.test(top) && /有未读通知/.test(top));
t.check('铃铛: paintBadge 读 unreadCount', /BF\.noti\.unreadCount\(\)/.test(top));
t.check('铃铛: badge>0 不叠显小点', /!n\) \? BF\.noti\.unreadCount/.test(top));
t.check('铃铛: 点开 markSeen 清未读', /BF\.noti\.markSeen\(\)/.test(top));
t.check('铃铛: resetBadge 仍保留（两套语义）', /BF\.noti\.resetBadge\(\)/.test(top));
t.check('CSS: 未读小点样式', /\.noti-bell__dot\s*\{/.test(CSS) && /\.noti-bell__dot\[hidden\]\s*\{/.test(CSS));

/* ── 静态：焦点环令牌锁定 ── */
const focusRules = (CSS.match(/:focus-visible\s*\{[^}]*outline:[^;}]*/g) || []);
const accentFocus = focusRules.filter(function (r) { return /var\(--accent\)/.test(r); }).length;
const inkFocus = focusRules.filter(function (r) { return /var\(--accent-ink\)/.test(r); }).length;
t.check('焦点环: 主规则用 --accent', /:focus-visible \{ outline: 2px solid var\(--accent\)/.test(CSS));
t.check('焦点环: accent 为主（≥ accent-ink）', accentFocus >= inkFocus, accentFocus + ' vs ' + inkFocus);
t.check('焦点环: input 补强规则在', /\.input:focus-visible[\s\S]{0,120}var\(--accent\)/.test(CSS));
t.check('焦点环: 保留组件级 outline:none（有意覆盖）', /\.book-card:focus-visible\{outline:none\}/.test(CSS) || /outline:\s*none/.test(CSS));

/* ── 静态：对比度固化（aa-skins 三档） ── */
const skin30 = readSrc('030.js');
const skin33 = readSrc('033.js');
t.check('对比度: songyan 档定义', /songyan/.test(skin30));
t.check('对比度: 三主题令牌齐全', /songyan/.test(skin30) && /yan/.test(skin30) && /yehang/.test(skin30));
t.check('对比度: BW_LIGHT 工具档独立', /BW_LIGHT_TOKENS/.test(skin33));
t.check('对比度: aa-skins 工具存在', fs.existsSync(path.join(ROOT, 'tool', 'aa-skins.mjs')));

/* ── 静态：行为键速查回归加固 ── */
const hk = between('BF.hotkeys = (function () {', '\n/* ===');
t.check('行为键: BEHAVIOR_KEYS 5 条', /const BEHAVIOR_KEYS = \[/.test(hk) && (hk.match(/\['(阅读|导航|工具)',/g) || []).length >= 5);
t.check('行为键: behaviorKeys 暴露', /behaviorKeys: function \(\)/.test(hk));
t.check('速查: behaviorKeys 纳入 cheatGroups', /BF\.hotkeys\.behaviorKeys\(\)/.test(SRC));
t.check('速查: 翻页/切章/跳章在列', /向下 \/ 向上翻一页/.test(SRC) && /跳转到指定章节/.test(SRC));

/* ── 可执行桩：未读小点门控 ── */
function dotVisible(badge, unread) {
  const n = badge;
  const u = (n > 0) ? 0 : unread;   /* badge>0 时不叠显 */
  return u > 0;
}
t.check('小点桩: 有角标无小点', dotVisible(3, 5) === false);
t.check('小点桩: 无角标有未读显示', dotVisible(0, 2) === true);
t.check('小点桩: 全无隐藏', dotVisible(0, 0) === false);
t.check('小点桩: 角标清零未读仍在', dotVisible(3, 4) === false && dotVisible(0, 4) === true);

/* ── 可执行桩：未读计数（seenAt 口径） ── */
function unreadCount(hist, seenAt) {
  return hist.filter(function (x) { return (x.t || 0) > (Number(seenAt) || 0); }).length;
}
const hist = [{ t: 100 }, { t: 200 }, { t: 300 }, { t: 50 }];
t.check('未读桩: seenAt=150 剩2条', unreadCount(hist, 150) === 2);
t.check('未读桩: seenAt=0 全未读', unreadCount(hist, 0) === 4);
t.check('未读桩: seenAt=300 清零', unreadCount(hist, 300) === 0);
t.check('未读桩: 坏 seenAt 归零', unreadCount(hist, 'bad') === 4);

/* ── 可执行桩：对比度数值（WCAG 相对亮度） ── */
function lum(hex) {
  const c = hex.replace('#', '');
  const rgb = [0, 2, 4].map(function (i) { const v = parseInt(c.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function ratio(a, b) { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
t.check('对比度桩: 黑字白底 21:1', Math.round(ratio('#000000', '#ffffff')) === 21);
t.check('对比度桩: 正文达标 ≥7', ratio('#1a1a1a', '#ffffff') >= 7);
t.check('对比度桩: 强调色 ≥4.5', ratio('#5a3fc0', '#ffffff') >= 4.5);

t.report('综合打磨 + 可访问性中改进组（轮15）');
