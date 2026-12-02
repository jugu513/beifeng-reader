/* 快捷键 + 键捕获回归（轮11）：捕获→解析→命中 round-trip。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽 BF.hotkeys IIFE，把 parse/comboFromEvent/hit 追加进 return 以便测 round-trip */
const a = SRC.indexOf('BF.hotkeys = (function () {');
const b = SRC.indexOf('})();', a) + 5;
let blk = SRC.slice(a, b);
blk = blk.replace('bind, list:', 'bind, parse, comboFromEvent, hit, list:');
const stubEl = { addEventListener: function () {}, classList: { contains: function () { return false; } } };
const ctx = vm.createContext({
  BF: { store: { lsGet: function () { return {}; }, K: {} }, appState: {}, settings: { get: function () { return null; } } },
  console, String, Map, RegExp, Array, Object, Number, Boolean, Date, Math,
  document: { addEventListener: function () {}, getElementById: function () { return null; }, body: stubEl },
  window: { addEventListener: function () {} },
});
vm.runInContext(blk.replace(/^BF\.hotkeys = /, 'HK = '), ctx, { filename: 'hk' });
const H = ctx.HK;

const ev = function (key, mods) { return Object.assign({ key: key, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false }, mods || {}); };

/* 捕获 '+' 键归一为 plus，解析回 '+'，命中一致 */
const c1 = H.comboFromEvent(ev('+', { shiftKey: true }));
t.check('捕获 + 键生成 shift+plus', c1 === 'shift+plus', String(c1));
t.check('解析 shift+plus 还原为 +', H.parse(c1).key === '+');
t.check('hit 命中 + 键', H.hit(ev('+', { shiftKey: true }), c1) === true);
/* 减号归一为 minus */
const c2 = H.comboFromEvent(ev('-', { ctrlKey: true }));
t.check('捕获 - 键生成 ctrl+minus', c2 === 'ctrl+minus', String(c2));
t.check('解析 ctrl+minus 还原为 -', H.parse(c2).key === '-');
/* 普通键不受影响 */
t.check('普通字母键正常', H.comboFromEvent(ev('k', { ctrlKey: true })) === 'ctrl+k');
t.check('空格键归一 space', H.comboFromEvent(ev(' ')) === 'space');
t.check('纯修饰键忽略', H.comboFromEvent(ev('Shift', { shiftKey: true })) === null);

process.exit(t.report('快捷键+键捕获（轮11）') ? 0 : 1);
