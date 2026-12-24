/* 书架进度环：未读书不挂空环（0 长度 dash + round linecap 会留下孤立圆点）。
   抽取真实母本里的 _ring 生成代码，在最小桩里按三态求值，改坏就红。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽取进度环定义到 sel 变量之前——涵盖 _state==='new' 守卫与 dasharray 计算 */
const ringExpr = "const _ring = _state === 'new' ? '' :" +
  SRC.slice(
    SRC.indexOf("const _ring = _state === 'new' ? '' :") + "const _ring = _state === 'new' ? '' :".length,
    SRC.indexOf('const sel = BF.appState.selectedBooks.has')
  );

/* 弧长公式与母本同源：从母本抽出 BF.util.ringDash 的定义在桩里求值。
   卡面现在写的是 BF.util.ringDash(progress)（首页最近在读卡与书卡共用这一份），
   所以桩里必须真的是母本那段代码，不能由测试另抄一份 81.68 的算式。 */
const _ds = SRC.indexOf('BF.util.ringDash = function');
const _de = SRC.indexOf('};', _ds) + 2;
if (_ds < 0 || _de < 4) { console.error('找不到 BF.util.ringDash（弧长公式的唯一实现）'); process.exit(2); }
const dashSrc = SRC.slice(_ds, _de);

function evalRing(state, pct) {
  const sandbox = { _state: state, progress: pct, Math, BF: { util: {} } };
  vm.createContext(sandbox);
  vm.runInContext(dashSrc + '\n' + ringExpr + '\nglobalThis.__ring = _ring;', sandbox, { filename: 'shelf-ring' });
  return sandbox.__ring;
}

/* ① 未读（new）：不渲染任何环，避免空环 + 孤立圆点 */
t.check('未读书不渲染进度环', evalRing('new', 0) === '', 'new 输出=' + JSON.stringify(evalRing('new', 0)));
t.check('未读书无 ring-fg 圆点', !/ring-fg/.test(evalRing('new', 0)));

/* ② 在读（reading）：渲染环，弧长按进度算 */
const ring30 = evalRing('reading', 30);
t.check('在读渲染进度环', /shelf-ring/.test(ring30));
t.check('在读弧长按百分比', /stroke-dasharray="24\.5 81\.7"/.test(ring30), 'ring30=' + ring30);
t.check('环对无障碍隐藏（文字在 meta 行）', /aria-hidden="true"/.test(ring30));

/* ③ 读完（done）：满环 */
const ring100 = evalRing('done', 100);
t.check('读完渲染满环', /stroke-dasharray="81\.7 81\.7"/.test(ring100), 'ring100=' + ring100);

/* ④ 进度为 0 但在读（边界：刚翻开）仍画环壳，不等于 new */
t.check('在读零进度仍有环壳', /shelf-ring/.test(evalRing('reading', 0)));

/* ⑤ 三态分支完备：只有 new 走空串 */
t.check('仅 new 分支产出空串', evalRing('new', 0) === '' && evalRing('reading', 0) !== '' && evalRing('done', 100) !== '');

const ok = t.report('shelf-ring-unread');
if (!ok) process.exit(1);
