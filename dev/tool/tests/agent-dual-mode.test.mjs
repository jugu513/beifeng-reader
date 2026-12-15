/* Agent 双轨回归：支持工具调用的流式模型走原生 tool_calls，不支持的走文本协议，
   两条轨共用同一套白名单执行。并验证流式 onDelta 透传。先红后绿，纯逻辑。 */
import vm from 'node:vm';
import { readMaster, makeTally } from '../harness.mjs';
import { PKG } from '../patch.mjs';

/* 母本路径从 patch.mjs 的 PKG 派生，不写死版本串（C 组判定：配置与脚本里不得出现写死的版本号）。
   regress-gate 以 cwd=dev/ 运行本文件，故相对路径基准是 dev/ 目录。
   2026-12-15 副本层收敛后母本唯一（原先默认指向 work/ 副本，该目录已移除）。 */
const MASTER = process.argv[2] || (PKG + '.txt');
const src = readMaster(MASTER);
const { check, report } = makeTally();

function load(settings, net) {
  const a = src.indexOf('BF.ai.agentNativeTools = function');
  if (a < 0) return null;
  const b = src.indexOf('\n};', a);
  const c = src.indexOf('BF.ai.agentToolSchemas = function');
  const d = c >= 0 ? src.indexOf('\n};', c) : -1;
  const BF = {
    ai: { AGENT_TOOLS: ['getProgress', 'gotoChapter'], settings: {} },
    settings: settings || { get: () => null },
    net: net || { toolsMode: () => 'auto', capOf: () => null },
    CONFIG: {},
  };
  const sb = Object.assign({ BF, console, JSON, Math, Object, Array, String, Number, RegExp }, { BF });
  vm.createContext(sb);
  if (b > a) vm.runInContext(src.slice(a, b + 3), sb, { filename: 'native' });
  if (d > c) vm.runInContext(src.slice(c, d + 3), sb, { filename: 'schemas' });
  return { BF, native: sb.BF.ai.agentNativeTools, schemas: sb.BF.ai.agentToolSchemas };
}

/* 1. 能力判定三档 */
{
  const L = load({ get: (k) => (k === 'aiProvider' ? 'xinghuo' : null) }, { toolsMode: () => 'tools', capOf: () => null });
  check('存在 agentNativeTools 判定函数', typeof L?.native === 'function');
  if (typeof L?.native === 'function') {
    check('手动 tools 档 → 原生', L.native() === true);
  }
}
{
  const L = load({ get: () => null }, { toolsMode: () => 'plain', capOf: () => true });
  check('手动 plain 档 → 文本协议', typeof L?.native === 'function' && L.native() === false);
}
{
  /* 探测结论按当前端点 capOf(providerBase()) 查，桩里要给出 providerBase */
  const s = { get: () => null };
  const a = src.indexOf('BF.ai.agentNativeTools = function'), b = src.indexOf('\n};', a);
  const BF = { ai: { settings: {}, providerBase: () => 'https://x.com/v1' }, settings: s, net: { toolsMode: () => 'auto', capOf: () => true } };
  const sb = Object.assign({ BF, console, JSON, Math, Object, Array, String, Number, RegExp }, { BF });
  vm.createContext(sb); vm.runInContext(src.slice(a, b + 3), sb);
  check('auto + 探测支持 → 原生', typeof sb.BF.ai.agentNativeTools === 'function' && sb.BF.ai.agentNativeTools() === true);
}
{
  const L = load({ get: () => null }, { toolsMode: () => 'auto', capOf: () => false });
  check('auto + 探测不支持 → 文本', typeof L?.native === 'function' && L.native() === false);
}
{
  const L = load({ get: () => null }, { toolsMode: () => 'auto', capOf: () => null });
  check('auto + 未探测 → 文本（保守）', typeof L?.native === 'function' && L.native() === false);
}

/* 2. 自定义服务商的 tools 标记 */
{
  const cp = { id: 'cust_x', custom: true, tools: true };
  const BF = { ai: { PROVIDERS: [cp], settings: {}, currentProvider: () => cp }, settings: { get: (k) => (k === 'aiProvider' ? 'cust_x' : null) }, net: { toolsMode: () => 'auto', capOf: () => null } };
  const a = src.indexOf('BF.ai.agentNativeTools = function'), b = src.indexOf('\n};', a);
  const sb = Object.assign({ BF, console, JSON, Math, Object, Array, String, Number, RegExp }, { BF });
  vm.createContext(sb);
  if (a >= 0 && b > a) vm.runInContext(src.slice(a, b + 3), sb);
  check('自定义服务商 tools=true → 原生', typeof sb.BF.ai.agentNativeTools === 'function' && sb.BF.ai.agentNativeTools() === true);
}

/* 3. schema 生成：每个工具一条 function，宽松 parameters */
{
  const L = load();
  check('存在 agentToolSchemas 生成函数', typeof L?.schemas === 'function');
  if (typeof L?.schemas === 'function') {
    const s = L.schemas();
    check('schema 是数组且数量=工具数', Array.isArray(s) && s.length === 2);
    check('schema 条目形状正确', s[0].type === 'function' && s[0].function.name === 'getProgress' && !!s[0].function.description);
    check('schema parameters 是宽松 object', s[0].function.parameters && s[0].function.parameters.type === 'object');
  }
}

/* 4. agentRun 双轨接线（静态断言） */
check('agentRun 调用 agentNativeTools 选轨', /agentNativeTools\s*\(/.test((src.match(/BF\.ai\.agentRun = async function[\s\S]*?\n\};/) || [''])[0]));
check('agentRun 读 out.tool_calls', /out\.tool_calls/.test((src.match(/BF\.ai\.agentRun = async function[\s\S]*?\n\};/) || [''])[0]));
check('agentRun 透传 onDelta 流式', /onDelta/.test((src.match(/BF\.ai\.agentRun = async function[\s\S]*?\n\};/) || [''])[0]));
check('agentRun 原生轨用 role:tool 回灌', /role:\s*'tool'/.test((src.match(/BF\.ai\.agentRun = async function[\s\S]*?\n\};/) || [''])[0]));

process.exit(report('Agent 双轨兼容') ? 0 : 1);
