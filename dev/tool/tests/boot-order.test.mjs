/* 启动顺序回归闸（2026-12-02 新增）—— 防止"命名空间在用之前未初始化"导致整段
   脚本中途抛错、其后所有模块静默缺失的严重 bug 复发。

   背景：曾出现 BF.mr._fgForBg 在 BF.mr = BF.mr||{} 之前赋值，浏览器按序同步执行
   时在第 18184 行抛 TypeError 中断，导致 BF.findInPage / BF.noti / BF.pdb / BF.pdf
   等晚期模块全部未定义（逻辑单测按标记抽块执行，抓不到这种跨段顺序问题）。
   本测试把整段内联 <script> 放进 vm 沙箱完整执行，断言所有关键模块都成功定义，
   并对 BF.mr 的初始化/首次使用做静态顺序检查。只读母本，不改产物。 */
import fs from 'node:fs';
import vm from 'node:vm';
import { makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import path from 'node:path';

const t = makeTally();
const src = fs.readFileSync(TXT, 'utf8');
const SM = src.match(/<script>([\s\S]*)<\/script>/);
const code = SM ? SM[1] : '';

/* ── 静态：BF.mr 初始化必须早于首次成员赋值 ── */
const initRe = /BF\.mr\s*=\s*BF\.mr\s*\|\|\s*\{\}/;
const initIdx = code.search(initRe);
const firstUseIdx = code.search(/BF\.mr\.[A-Za-z_$][\w$]*\s*=/);
t.check('母本可抽出整段 script', !!SM && code.length > 100000);
t.check('BF.mr 存在幂等初始化', initIdx >= 0);
t.check('BF.mr 初始化早于首次成员赋值', initIdx >= 0 && firstUseIdx >= 0 && initIdx < firstUseIdx,
  'init=' + initIdx + ' firstUse=' + firstUseIdx);

/* ── 动态：整段脚本在 vm 沙箱里跑到底 ── */
function makeStub(name) {
  const f = function () { return stub; };
  const stub = new Proxy(f, {
    get: function (t, k) {
      if (k === Symbol.toPrimitive || k === 'toString') return function () { return ''; };
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      return makeStub(name + '.' + String(k));
    },
    set: function () { return true; },
    apply: function () { return makeStub(name + '()'); },
    construct: function () { return makeStub('new ' + name); },
  });
  return stub;
}
const sandbox = {
  BF: {}, console: { log() {}, warn() {}, error() {}, info() {}, debug() {} },
  JSON, Math, Date, Object, Array, String, Number, Boolean, RegExp, Error, TypeError, RangeError,
  Promise, Uint8Array, Uint8ClampedArray, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array,
  Float32Array, Float64Array, ArrayBuffer, DataView, Map, Set, WeakMap, WeakSet, Symbol, BigInt,
  Proxy, Reflect, Function, isNaN, isFinite, parseInt, parseFloat, Intl,
  setTimeout: function () { return 0; }, clearTimeout: function () {},
  setInterval: function () { return 0; }, clearInterval: function () {},
  queueMicrotask: function (f) { try { f && f(); } catch (e) {} },
  TextDecoder: typeof TextDecoder !== 'undefined' ? TextDecoder : makeStub('TextDecoder'),
  TextEncoder: typeof TextEncoder !== 'undefined' ? TextEncoder : makeStub('TextEncoder'),
  DecompressionStream: makeStub('DecompressionStream'), CompressionStream: makeStub('CompressionStream'),
  Blob: makeStub('Blob'), Response: makeStub('Response'), Request: makeStub('Request'), URL: makeStub('URL'),
  AbortController: makeStub('AbortController'), MutationObserver: makeStub('MutationObserver'),
  document: makeStub('document'), navigator: makeStub('navigator'),
  location: makeStub('location'), localStorage: makeStub('localStorage'),
  crypto: makeStub('crypto'), indexedDB: makeStub('indexedDB'),
  performance: makeStub('performance'), requestAnimationFrame: makeStub('rAF'),
};
sandbox.globalThis = sandbox; sandbox.self = sandbox; sandbox.window = sandbox;
['addEventListener', 'removeEventListener', 'matchMedia', 'getComputedStyle', 'open', 'close',
 'focus', 'blur', 'scrollTo', 'alert', 'confirm', 'prompt', 'postMessage'].forEach(function (k) {
  sandbox[k] = function () { return (k === 'matchMedia' || k === 'getComputedStyle') ? makeStub(k) : undefined; };
});
vm.createContext(sandbox);
let bootErr = null;
try { vm.runInContext(code, sandbox, { filename: 'bf-boot', timeout: 20000 }); }
catch (e) { bootErr = e; }

const BF = sandbox.BF || {};
t.check('整段脚本无运行时中断', !bootErr, bootErr ? String(bootErr.message) : '');
t.check('命名空间数量充足（≥100）', Object.keys(BF).length >= 100, 'keys=' + Object.keys(BF).length);
/* 这些是历史上因 BF.mr 中断而缺失的晚期模块，逐一锁定 */
const late = {
  'BF.noti': !!(BF.noti && BF.noti.info),
  'BF.findInPage': !!(BF.findInPage && BF.findInPage.open),
  'BF.disk': !!(BF.disk && BF.disk.status),
  'BF.pdb': !!(BF.pdb && BF.pdb.parse),
  'BF.pdf': !!(BF.pdf && BF.pdf._outlines),
  'BF.sheet': !!(BF.sheet && BF.sheet.open),
  'BF.settings': !!(BF.settings && BF.settings.set),
  'BF.theme': !!(BF.theme && BF.theme.apply),
};
Object.keys(late).forEach(function (k) { t.check('晚期模块 ' + k + ' 已定义', late[k]); });

/* 顺带确认 065.js 源码里就有幂等初始化（防父段被重构时漏掉） */
t.check('065.js 段首有 BF.mr 幂等初始化',
  /BF\.mr\s*=\s*BF\.mr\s*\|\|\s*\{\}/.test(fs.readFileSync(path.join(ROOT, 'src', 'script', '065.js'), 'utf8')));

t.report('启动顺序回归闸（整段 vm 执行）');
