/* 书架选中态局部刷新（第五轮第 1 批 P2）——
   锁住两件事：① 点一下勾选不再整架重绘（主路径只切类）；② 局部刷新覆盖不到
   已渲染卡片时回落整架渲染（否则「状态变了画面没变」）。
   桩里求值的是母本里的 paintSelectState 原文，不复制一份实现。 */
import vm from 'node:vm';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* —— 静态：主路径不再整架重绘 —— */
const fnA = SRC.indexOf('BF.app.toggleSelect = function');
const fnB = SRC.indexOf('BF.app.deleteBookConfirm', fnA);
const toggleBlk = SRC.slice(fnA, fnB > fnA ? fnB : fnA + 900);
t.check('toggleSelect 主路径先局部刷新', /if \(BF\.app\.paintSelectState\(\)\) \{ BF\.app\.updateBatch\(\); return; \}/.test(toggleBlk));
t.check('toggleSelect 局部刷新失败才回落整架渲染', /paintSelectState\(\)\) \{ BF\.app\.updateBatch\(\); return; \}\n  BF\.app\.renderBookshelf\(\);/.test(toggleBlk));
t.check('selectAll 走局部刷新', /paintSelectState\(\)\) \{ BF\.app\.updateBatch\(\); return; \}/.test(SRC.slice(SRC.indexOf("if (act === 'selectAll')"), SRC.indexOf("} else if (act === 'star')"))));
t.check('clear 走局部刷新', /selectedBooks\.clear\(\); BF\.app\.updateBatch\(\);\n    try \{ if \(BF\.app\.paintSelectState\(\)\) return; \}/.test(SRC));

/* —— 可执行桩：paintSelectState 按 selectedBooks 切类 —— */
const pa = SRC.indexOf('BF.app.paintSelectState = function');
const pb = SRC.indexOf('\n};', pa) + 3;
const paintSrc = SRC.slice(pa, pb);

function mkCard(id) {
  const set = new Set();
  return {
    id,
    cls: set,
    getAttribute(k) { return k === 'data-open-book' ? id : null; },
    classList: { toggle(c, on) { if (on) set.add(c); else set.delete(c); } },
  };
}
function runPaint(cards, sel) {
  const grid = { querySelectorAll: () => cards };
  const box = {
    document: { getElementById: (id) => (id === 'books-grid' ? grid : null) },
    BF: { app: {}, appState: { selectedBooks: new Set(sel) } },
    console, Set, Math,
  };
  vm.createContext(box);
  vm.runInContext(paintSrc, box);
  const hit = box.BF.app.paintSelectState();
  return { hit, cards };
}

/* ① 已选中的卡挂上 checked，未选中的摘掉 */
const cards = [mkCard('a'), mkCard('b'), mkCard('c')];
cards[1].cls.add('checked');            /* 旧画面的脏类，应被清掉 */
let r = runPaint(cards, ['a']);
t.check('已渲染卡按 selectedBooks 对齐（选中的加类）', r.cards[0].cls.has('checked'));
t.check('未选中的脏类被摘掉（画面与状态不两张皮）', !r.cards[1].cls.has('checked'));
t.check('无勾选的卡保持干净', !r.cards[2].cls.has('checked'));
t.check('改到了卡即返回 true（调用方据此不重绘）', r.hit === true);

/* ② 全不选：全部摘类 */
r = runPaint(cards, []);
t.check('清空选择后所有卡摘类', cards.every((c) => !c.cls.has('checked')) && r.hit === true);

/* ③ 虚拟窗口外（DOM 里没卡）：返回 false，交给调用方回落整架渲染 */
r = runPaint([], ['a']);
t.check('网格里没有卡时返回 false（回落整架渲染）', r.hit === false);

/* ④ 没有网格元素：返回 false，不抛错 */
{
  const box = { document: { getElementById: () => null }, BF: { app: {}, appState: { selectedBooks: new Set() } }, console, Set, Math };
  vm.createContext(box);
  vm.runInContext(paintSrc, box);
  let ok = false;
  try { ok = box.BF.app.paintSelectState() === false; } catch (e) { ok = false; }
  t.check('书架页不在场时返回 false 且不抛错', ok);
}

process.exit(t.report('书架选中态局部刷新') ? 0 : 1);
