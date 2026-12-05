/* 第30轮：首页 / 快捷键 / 帮助中心成组打磨。
   缺口来自用户视角走查：
   - 工坊站「使用手册」卡实际绑 help.changelog（打开更新日志），点手册却见更新日志；
   - 手册近 90 行没有目录，找「快捷键」「朗读没声音」要滚很久；
   - behaviorKeys 带分类字段（阅读/导航/工具），快捷键表却平铺不分组；
   - 第21轮加了「最佳连续」，手册统计说明没同步。
   借鉴 Readest Advanced 文档的分类导航 + KOReader 用户指南的分节目录。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
const SRC = readMaster(TXT);
const t = makeTally();

const between = function (a, b) {
  const s = SRC.indexOf(a);
  if (s < 0) return '';
  const e = b ? SRC.indexOf(b, s) : -1;
  return SRC.slice(s, e > 0 ? e : s + 4000);
};

/* ── A. 首页工坊站「使用手册」卡命令修正 ── */
const vFang = between('function vFang()', '/* —— 手记站 —— */');
t.check('首页手册卡: 标题与命令同页', /t: '使用手册'/.test(vFang) && /cmd: 'help\.manual'/.test(vFang));
t.check('首页手册卡: 不再误指 changelog', !/t: '使用手册'[\s\S]{0,60}help\.changelog/.test(vFang));
const allScript = SRC;
t.check('命令注册: help.manual 在场', /id: 'help\.manual'/.test(allScript));

/* ── B. 帮助手册可跳转目录 ── */
const helpMod = between('BF.help = (function ()', 'BF.modules.autoregister()');
t.check('手册: 有快捷跳转导航条', /help-jump/.test(helpMod) && /快速跳转|目录/.test(helpMod));
t.check('手册: 章节带 id 锚点', /id="help-sec-/.test(helpMod));
t.check('手册: 跳转点击委托', /data-help-jump|help-jump/.test(helpMod) && /scrollIntoView|scrollTop/.test(helpMod));

/* ── C. 快捷键表按分类分组 ── */
const skHTML = between('function shortcutsHTML()', 'function manualHTML()');
t.check('快捷键表: 读分类字段', /bk\[[a-z]+\]\[0\]/.test(skHTML));
t.check('快捷键表: 渲染分组标题', /help-tbl__cat|shortcut-cat|分组/.test(skHTML));

/* ── D. 统计说明同步「最佳连续」 ── */
t.check('手册统计: 连续打卡提到最佳', /连续[\s\S]{0,20}最佳|最佳连续/.test(helpMod));

/* ── 不回潮：三处快捷键表仍同源 behaviorKeys ── */
t.check('同源: 帮助手册仍读 behaviorKeys', /BF\.hotkeys\.behaviorKeys\(\)/.test(helpMod));

process.exit(t.report('首页/快捷键/帮助中心打磨（第30轮）') ? 0 : 1);
