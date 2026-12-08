/* 第30轮真机渲染验证：在 vm 里真正执行 BF.help 模块，走 sheet.open 的 render
   回调拿到 manualHTML 产物，验证跳转条/锚点/分组表/最佳连续都真实渲染出来，
   而不只是源码里"有这段字"。补静态文本断言测不到的"拼装后结构对不对"。 */
import fs from 'node:fs';
import vm from 'node:vm';
import { makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = fs.readFileSync(TXT, 'utf8');
const a = SRC.indexOf('BF.help = (function ()');
const b = SRC.indexOf('/* ================= 24. 模块注册 ================= */');
if (a < 0 || b < 0) { console.error('模块边界找不到'); process.exit(1); }
const code = SRC.slice(a, b);

const t = makeTally();
let capturedHTML = '';
let capturedTab = '';

/* 最小 DOM / 依赖桩：help 模块加载时会执行 document.addEventListener，
   ensure() 里的 BF._panel 返回带 querySelector 的假元素，
   sheet.open 调 render 回调——我们在这时抓 innerHTML。 */
const fakePanel = {
  querySelector: function (sel) {
    if (sel === '.help-content') return { innerHTML: '' };
    return null;
  },
  querySelectorAll: function () { return []; },
};
const sandbox = {
  BF: {
    VERSION_DISPLAY: '0.0.1-alpha',
    dom: { esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); } },
    hotkeys: {
      list: function () {
        return [
          { id: 'nav.theme', combo: 'ctrl+t' },
          { id: 'nav.theme.mac', combo: 'meta+t' },
          { id: 'find.all', combo: 'ctrl+shift+f' },
        ];
      },
      fmt: function (c) { return String(c).toUpperCase(); },
      LABELS: { 'nav.theme': '切换外观', 'find.all': '全书搜索' },
      behaviorKeys: function () {
        return [
          ['阅读', '空格 / Shift+空格', '向下 / 向上翻一页'],
          ['阅读', 'Ctrl/⌘ + G', '跳转到指定章节'],
          ['导航', 'Esc', '关闭面板'],
          ['工具', '?', '打开速查'],
        ];
      },
    },
    _panel: function () { return { el: fakePanel }; },
    sheet: {
      open: function (id, opts) {
        capturedTab = opts.sec;
        if (opts && typeof opts.render === 'function') opts.render();
      },
      closable: function () { return false; },
      close: function () {},
    },
    settingsUI: { updateLogBlock: function () { return '<div>changelog</div>'; } },
  },
  document: {
    addEventListener: function () {},
    getElementById: function (id) {
      if (id === 'help-panel') {
        return {
          querySelector: function (sel) {
            if (sel === '#help-title') return { textContent: '' };
            if (sel === '.help-content') return {
              set innerHTML(v) { capturedHTML = v; },
              get innerHTML() { return capturedHTML; },
            };
            return null;
          },
          querySelectorAll: function () { return []; },
        };
      }
      return null;
    },
  },
  console,
};
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'BF.help' });

/* 触发手册渲染（open('manual') → sheet.open → render → helpRenderBody → manualHTML） */
sandbox.BF.help.open('manual');

t.check('渲染: 跳转条真实生成', /class="help-jump"/.test(capturedHTML));
t.check('渲染: 7 个跳转按钮', (capturedHTML.match(/data-help-jump=/g) || []).length === 7);
t.check('渲染: 7 个章节锚点', (capturedHTML.match(/id="help-sec-/g) || []).length === 7);
t.check('渲染: 快捷键分组小标题', (capturedHTML.match(/class="help-tbl__cat"/g) || []).length >= 3);
t.check('渲染: Mac 别名未重复列出', !capturedHTML.includes('切换外观(⌘)'));
t.check('渲染: 自定义/阅读/导航/工具 分组都在', /可自定义/.test(capturedHTML) && /阅读/.test(capturedHTML) && /导航/.test(capturedHTML) && /工具/.test(capturedHTML));
t.check('渲染: 统计写最佳连续', /最佳连续/.test(capturedHTML));
t.check('渲染: 无未替换转义', !/\[object Object\]|undefined/.test(capturedHTML));

/* 触发更新日志页，确认两个页签仍能切换（跳转委托重构后没弄坏 tab） */
sandbox.BF.help.open('changelog');
t.check('页签: changelog 仍可渲染', capturedTab === 'changelog' && /changelog/.test(capturedHTML));

process.exit(t.report('帮助手册真机渲染（第30轮）') ? 0 : 1);
