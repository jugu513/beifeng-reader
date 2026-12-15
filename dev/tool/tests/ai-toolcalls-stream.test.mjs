/* 网关 tool_calls 解析回归：非流式从 message.tool_calls 提、流式增量拼接 delta.tool_calls，
   两者同形返回。针对「支持工具调用的流式模型」（如 DeepSeek 系）。先红后绿，纯逻辑。 */
/* 母本路径从 patch.mjs 的 PKG 派生，不写死版本串（C 组判定）。
   regress-gate 以 cwd=dev/ 运行本文件，故相对路径基准是 dev/ 目录。
   2026-12-15 副本层收敛后母本唯一（原先默认指向 work/ 副本，该目录已移除）。 */
import vm from 'node:vm';
import { PKG } from '../patch.mjs';
import { readMaster, makeTally } from '../harness.mjs';

const MASTER = process.argv[2] || (PKG + '.txt');
const src = readMaster(MASTER);
const { check, report } = makeTally();

/* 抽网关模块里的纯函数 _mergeToolDelta（流式增量拼接）与 _toolCallsOf（非流式提取） */
function load() {
  const a = src.indexOf('BF.ai.gateway = (function');
  if (a < 0) return null;
  const b = src.indexOf('\n})();', a);
  if (b < 0) return null;
  const code = src.slice(a, b + 6);
  const BF = { ai: {}, settings: { get: () => null } };
  const sb = Object.assign({ BF, console, JSON, Math, Object, Array, String, Number, Date, RegExp }, { BF });
  vm.createContext(sb);
  try { vm.runInContext(code, sb, { filename: 'gateway' }); } catch (e) { return { err: e.message }; }
  return { G: sb.BF.ai.gateway };
}

const L = load();
const G = L && L.G;
check('网关模块可加载', !!G && !L.err);

/* 1. 非流式提取：从完整 message.tool_calls 提到统一字段 */
if (G && typeof G._toolCallsOf === 'function') {
  const msg = { content: '', tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'getProgress', arguments: '{}' } }] };
  const tc = G._toolCallsOf(msg);
  check('非流式提取 tool_calls', Array.isArray(tc) && tc.length === 1 && tc[0].function.name === 'getProgress');
  check('非流式无 tool_calls 返回空数组', G._toolCallsOf({ content: 'hi' }).length === 0);
  check('非流式 tool_calls 非数组时安全', G._toolCallsOf({ content: '', tool_calls: {} }).length === 0);
} else check('存在 _toolCallsOf 纯函数', false);

/* 2. 流式增量拼接：arguments 分片按 index 累加 */
if (G && typeof G._mergeToolDelta === 'function') {
  const out = { toolCalls: [] };
  G._mergeToolDelta(out, [{ index: 0, id: 'c1', type: 'function', function: { name: 'goto', arguments: '' } }]);
  G._mergeToolDelta(out, [{ index: 0, function: { arguments: '{"ch":' } }]);
  G._mergeToolDelta(out, [{ index: 0, function: { arguments: '5}' } }]);
  check('流式拼接成 1 个工具调用', out.toolCalls.length === 1);
  check('流式拼出 name', out.toolCalls[0].function.name === 'goto');
  check('流式拼出完整 arguments', out.toolCalls[0].function.arguments === '{"ch":5}');
  check('流式拼出 id', out.toolCalls[0].id === 'c1');

  /* 多个工具调用按 index 分开 */
  const out2 = { toolCalls: [] };
  G._mergeToolDelta(out2, [{ index: 0, id: 'a', function: { name: 'f1', arguments: '' } }, { index: 1, id: 'b', function: { name: 'f2', arguments: '' } }]);
  G._mergeToolDelta(out2, [{ index: 0, function: { arguments: '1' } }, { index: 1, function: { arguments: '2' } }]);
  check('多工具按 index 分开', out2.toolCalls.length === 2 && out2.toolCalls[0].function.name === 'f1' && out2.toolCalls[1].function.name === 'f2');
  check('多工具 arguments 各自正确', out2.toolCalls[0].function.arguments === '1' && out2.toolCalls[1].function.arguments === '2');

  /* 空 delta 安全 */
  const out3 = { toolCalls: [] };
  G._mergeToolDelta(out3, undefined);
  G._mergeToolDelta(out3, []);
  check('空 delta 安全', out3.toolCalls.length === 0);
} else check('存在 _mergeToolDelta 纯函数', false);

/* 3. 网关返回结构同形：call 返回里要带 tool_calls 字段（静态断言，避开真发请求） */
check('非流式返回带 tool_calls 字段', /tool_calls:\s*_toolCallsOf|tool_calls:\s*msg\.tool_calls/.test(src));
check('流式调用 _mergeToolDelta', /_mergeToolDelta\s*\(/.test(src));
check('流式返回带 tool_calls', /out\.tool_calls\s*=/.test(src));

process.exit(report('网关 tool_calls 流式解析') ? 0 : 1);
