/* 模型能力画像回归（先红后绿，纯逻辑，不触网不写密钥）。
   覆盖：画像按 provider:model 持久化、TTL 过期、负证据阈值才落定 false、
   手动声明、选轨优先级（画像 > 自定义标记 > 内存cap > 文本）、自定义模型兜底。 */
/* 母本路径从 patch.mjs 的 PKG 派生，不写死版本串（C 组判定）。
   regress-gate 以 cwd=dev/ 运行本文件，故相对路径基准是 dev/ 目录。
   2026-12-15 副本层收敛后母本唯一（原先默认指向 work/ 副本，该目录已移除）。 */
import vm from 'node:vm';
import { PKG } from '../patch.mjs';
import { readMaster, makeTally } from '../harness.mjs';

const MASTER = process.argv[2] || (PKG + '.txt');
const src = readMaster(MASTER);
const { check, report } = makeTally();

/* 抽出 capProbe IIFE 块（从赋值到 IIFE 结尾 `})();`）与 agentNativeTools 函数块 */
function load(opts) {
  opts = opts || {};
  const store = opts.store || {};
  const get = (k) => (k === 'aiModel' ? (opts.model || '') : (k === 'aiModelTier' ? (opts.tier || '') : store[k]));
  const set = (k, v) => { store[k] = v; };
  const BF = {
    CONFIG: {},
    settings: { get, set },
    ai: {
      currentProvider: opts.provider || (() => ({ id: 'xinghuo', builtinModel: 'lite', rec: 'lite' })),
      providerBase: () => opts.base || 'https://spark-api-open.xf-yun.com/v1',
    },
    net: Object.assign({ toolsMode: () => 'auto', capOf: () => null, setCap: () => {} }, opts.net || {}),
  };
  const sb = Object.assign({ BF, console, JSON, Math, Object, Array, String, Number, RegExp, Date }, { BF });
  vm.createContext(sb);
  const a = src.indexOf('BF.ai.capProbe = (function');
  const b = a >= 0 ? src.indexOf('\n})();', a) : -1;
  if (a < 0 || b < 0) return null;
  vm.runInContext(src.slice(a, b + 6), sb, { filename: 'capProbe' });
  const c = src.indexOf('BF.ai.agentNativeTools = function');
  const d = c >= 0 ? src.indexOf('\n};', c) : -1;
  if (d > c) vm.runInContext(src.slice(c, d + 3), sb, { filename: 'agentNativeTools' });
  return { BF, sb, store };
}

const L0 = load();
check('存在 BF.ai.capProbe', typeof L0?.sb?.BF?.ai?.capProbe === 'object');
if (!L0) { process.exit(report('模型能力画像（不存在，预期先红）') ? 0 : 1); }
const CP = L0.sb.BF.ai.capProbe;

/* 1. key 形状 provider:model */
check('keyOf 形状 provider:model', CP.keyOf('deepseek', 'deepseek-chat') === 'deepseek:deepseek-chat');
check('currentKey 取内置 rec', CP.currentKey() === 'xinghuo:lite');

/* 2. 观测到 tool_calls → 一次落定 tools=true 并持久化 */
{
  const L = load();
  const cp = L.sb.BF.ai.capProbe;
  cp.observe('deepseek:deepseek-chat', { tools: true });
  const p = cp.get('deepseek:deepseek-chat');
  check('tools=true 一次落定', p && p.tools === true);
  check('observed 来源标记', p && p.src === 'observed');
  check('写入 settings.aiModelCaps', !!(L.store.aiModelCaps && L.store.aiModelCaps['deepseek:deepseek-chat']));
  check('持久化不含密钥字段', !/key|secret|token/i.test(JSON.stringify(L.store.aiModelCaps)));
}

/* 3. 负证据阈值：连续 NEG_CONFIRM 次没回 tool_calls 才落定 false */
{
  const L = load();
  const cp = L.sb.BF.ai.capProbe;
  const k = 'xinghuo:lite';
  cp.observe(k, { tools: false });
  check('第一次负证据不落定', cp.get(k).tools === undefined && cp.get(k).toolsNeg === 1);
  cp.observe(k, { tools: false });
  check('第二次负证据落定 false', cp.get(k).tools === false);
}

/* 4. 流式观测 */
{
  const L = load();
  const cp = L.sb.BF.ai.capProbe;
  cp.observe('xinghuo:lite', { stream: true });
  check('stream=true 记录', cp.get('xinghuo:lite').stream === true);
}

/* 5. 手动声明（自定义服务商 tools 勾选） */
{
  const L = load();
  const cp = L.sb.BF.ai.capProbe;
  const k = 'cust_x:my-model';
  cp.declare(k, { tools: true, stream: false, note: '用户勾选' });
  const p = cp.get(k);
  check('declare tools=true', p.tools === true && p.src === 'manual');
  check('declare 保留 note', p.note === '用户勾选');
}

/* 6. TTL 过期：freshOnly 时过期的当没有 */
{
  const L = load();
  const cp = L.sb.BF.ai.capProbe;
  const k = 'k:old';
  cp.declare(k, { tools: true });
  L.store.aiModelCaps[k].at = Date.now() - cp.TTL - 1000;   /* 造一条过期画像 */
  check('过期画像 get() 仍可读', !!cp.get(k));
  check('过期画像 get(freshOnly) 视为无', cp.get(k, true) === null);
  check('过期后 toolsKnown=false', cp.toolsKnown(k) === false);
}

/* 7. toolsOf 三态 */
{
  const L = load();
  const cp = L.sb.BF.ai.capProbe;
  check('未探明 toolsOf=null', cp.toolsOf('none:none') === null);
  cp.declare('yes:y', { tools: true });
  check('探明支持 toolsOf=true', cp.toolsOf('yes:y') === true);
}

/* 8. 选轨优先级：画像 > 自定义标记 > 内存cap > 文本 */
function nativeOf(opts) {
  const L = load(opts);
  return L && L.sb.BF.ai.agentNativeTools ? L.sb.BF.ai.agentNativeTools() : null;
}
{
  /* 画像 tools=true（看当前 key xinghuo:lite），即使 net cap=null 也应原生 */
  const L = load({ model: 'lite' });
  L.sb.BF.ai.capProbe.declare('xinghuo:lite', { tools: true });
  check('画像 tools=true → 原生', L.sb.BF.ai.agentNativeTools() === true);
  /* 画像 tools=false 覆盖内存 cap=true */
  const L2 = load({ model: 'lite', net: { toolsMode: () => 'auto', capOf: () => true } });
  L2.sb.BF.ai.capProbe.declare('xinghuo:lite', { tools: false });
  check('画像 tools=false 覆盖 cap=true → 文本', L2.sb.BF.ai.agentNativeTools() === false);
  /* 手动 tools 档最高优先 */
  check('手动 tools 档 → 原生', nativeOf({ model: 'lite', net: { toolsMode: () => 'tools', capOf: () => null } }) === true);
  /* 手动 plain 档强制文本 */
  check('手动 plain 档 → 文本', nativeOf({ model: 'lite', net: { toolsMode: () => 'plain', capOf: () => true } }) === false);
  /* 自定义服务商 tools 标记（无画像时） */
  const cp = { id: 'cust_x', custom: true, tools: true };
  check('自定义 tools=true → 原生', nativeOf({ model: 'x', provider: () => cp, net: { toolsMode: () => 'auto', capOf: () => null } }) === true);
  /* 全无 → 文本 */
  check('无画像无标记无cap → 文本', nativeOf({ model: 'unknown', net: { toolsMode: () => 'auto', capOf: () => null } }) === false);
}

/* 9. gateway 统一观察：源码接线静态断言 */
const gwBlock = (src.match(/async function call\(messages, opts\)[\s\S]*?\n    \} catch \(e\) \{/) || [''])[0];
check('gateway 有 _observeCaps helper', /_observeCaps/.test(gwBlock));
check('仅带 tools 才记工具位', /_askedTools/.test(gwBlock) && /_askedTools/.test(gwBlock));
check('观察按 provider:model 落画像', /capProbe\.observe\(BF\.ai\.capProbe\.keyOf/.test(gwBlock));

/* 10. 自定义兜底：清画像后走未探明，下次会重探 */
{
  const L = load();
  const cp = L.sb.BF.ai.capProbe;
  cp.declare('xinghuo:lite', { tools: false });
  cp.clear('xinghuo:lite');
  check('clear 后 toolsOf=null（会重探）', cp.toolsOf('xinghuo:lite') === null);
}

process.exit(report('模型能力画像（自动探测 + 持久化 + 自定义兜底）') ? 0 : 1);
