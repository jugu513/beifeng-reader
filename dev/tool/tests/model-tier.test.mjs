/* 模型规模分档回归（大/小模型兼容）—— 先红后绿，纯逻辑，不触网不写密钥。
   目标：小模型（内置 lite 等）走精简 prompt + 收紧循环 + 低预算 + 强收尾文本协议；
         大模型放开原生工具 + 多轮 + 高预算。两者共用同一白名单执行链。
   用法：node tool/tests/model-tier.test.mjs [母本路径] */
/* 母本路径从 patch.mjs 的 PKG 派生，不写死版本串（C 组判定）。
   regress-gate 以 cwd=dev/ 运行本文件，故相对路径基准是 dev/ 目录。
   2026-12-15 副本层收敛后母本唯一（原先默认指向 work/ 副本，该目录已移除）。 */
import vm from 'node:vm';
import { PKG } from '../patch.mjs';
import { readMaster, makeTally } from '../harness.mjs';

const MASTER = process.argv[2] || (PKG + '.txt');
const src = readMaster(MASTER);
const { check, report } = makeTally();

/* 从母本精确抽出 modelTier + agentProfile 两个函数块，放进最小 BF 桩里跑。
   桩给定：settings.get（模型名/显式档）、currentProvider（builtinModel）、
   BF.CONFIG 三档参数、BF.net.toolsMode/capOf（选轨）。 */
function load(opts) {
  opts = opts || {};
  const a = src.indexOf('BF.ai.modelTier = function');
  const b = a >= 0 ? src.indexOf('\n};', a) : -1;
  const c = src.indexOf('BF.ai.agentProfile = function');
  const d = c >= 0 ? src.indexOf('\n};', c) : -1;
  if (a < 0 || b < 0 || c < 0 || d < 0) return null;
  const get = opts.get || (() => null);
  const BF = {
    CONFIG: Object.assign({ AGENT_MAX_LOOP: 3, AGENT_TOKEN_BUDGET: 20000, AGENT_REPEAT_LIMIT: 3 }, opts.CONFIG || {}),
    settings: { get },
    ai: {
      currentProvider: opts.provider || (() => ({ id: 'xinghuo', builtinModel: 'lite', rec: 'lite' })),
      providerBase: () => 'https://spark-api-open.xf-yun.com/v1',
    },
    net: Object.assign({ toolsMode: () => 'auto', capOf: () => null }, opts.net || {}),
  };
  const sb = Object.assign({ BF, console, JSON, Math, Object, Array, String, Number, RegExp }, { BF });
  vm.createContext(sb);
  vm.runInContext(src.slice(a, b + 3), sb, { filename: 'modelTier' });
  vm.runInContext(src.slice(c, d + 3), sb, { filename: 'agentProfile' });
  return { BF, tier: sb.BF.ai.modelTier, profile: sb.BF.ai.agentProfile };
}

/* 1. 存在性 */
const L0 = load();
check('存在 BF.ai.modelTier 判定函数', typeof L0?.tier === 'function');
check('存在 BF.ai.agentProfile 派生函数', typeof L0?.profile === 'function');
if (!L0) { process.exit(report('模型规模分档（不存在，预期先红）') ? 0 : 1); }

/* 2. 模型名推断：小模型特征词 */
const SMALL_NAMES = ['lite', 'Spark-lite', 'doubao-lite-128k', 'qwen2.5-3b', 'Qwen1.5-7B', 'gpt-4o-mini', 'gemini-2.0-flash'];
SMALL_NAMES.forEach(function (name) {
  const L = load({ get: (k) => (k === 'aiModel' ? name : null) });
  check('小模型名 → small：' + name, L.tier() === 'small');
});
/* 3. 模型名推断：大模型特征词 */
const LARGE_NAMES = ['deepseek-chat', 'deepseek-reasoner', 'gpt-4o', 'claude-3-opus', 'qwen-plus', 'glm-4-plus', 'o1', 'R1'];
LARGE_NAMES.forEach(function (name) {
  const L = load({ get: (k) => (k === 'aiModel' ? name : null) });
  check('大模型名 → large：' + name, L.tier() === 'large');
});

/* 4. 内置免费档（无显式模型名 + builtinModel=lite）→ small */
{
  const L = load({ get: (k) => (k === 'aiModel' ? '' : null) });
  check('内置 lite 免费档 → small', L.tier() === 'small');
}
/* 5. 未知模型名保守走 small（降级不升档） */
{
  const L = load({ get: (k) => (k === 'aiModel' ? 'some-unknown-model-v9' : null) });
  check('未知模型名 → small（保守）', L.tier() === 'small');
}
/* 6. 显式档覆盖：aiModelTier=large 时即使模型是 lite 也走 large */
{
  const L = load({ get: (k) => (k === 'aiModelTier' ? 'large' : (k === 'aiModel' ? 'lite' : null)) });
  check('显式 large 覆盖 lite 模型名', L.tier() === 'large');
}
{
  const L = load({ get: (k) => (k === 'aiModelTier' ? 'small' : (k === 'aiModel' ? 'deepseek-chat' : null)) });
  check('显式 small 覆盖大模型名', L.tier() === 'small');
}

/* 7. profile 派生：小模型收紧、大模型放开 */
{
  const small = load({ get: (k) => (k === 'aiModel' ? 'lite' : null) });
  const p = small.profile();
  check('small profile tier=small', p.tier === 'small');
  check('small profile maxLoop 收紧 (<=CONFIG)', p.maxLoop <= small.BF.CONFIG.AGENT_MAX_LOOP);
  check('small profile tokenBudget 收紧', p.tokenBudget < small.BF.CONFIG.AGENT_TOKEN_BUDGET);
  check('small profile 强收尾', p.strongFinal === true);
  check('small profile promptLevel=brief', p.promptLevel === 'brief');
  check('分档不含 preferText（选轨与规模解耦）', !('preferText' in p));
}
{
  const large = load({ get: (k) => (k === 'aiModel' ? 'deepseek-chat' : null), net: { toolsMode: () => 'tools', capOf: () => null } });
  const p = large.profile();
  check('large profile tier=large', p.tier === 'large');
  check('large profile maxLoop 放开 (>=CONFIG)', p.maxLoop >= large.BF.CONFIG.AGENT_MAX_LOOP);
  check('large profile tokenBudget 放开', p.tokenBudget >= large.BF.CONFIG.AGENT_TOKEN_BUDGET);
  check('large profile promptLevel=full', p.promptLevel === 'full');
  check('large profile 不含 preferText（选轨与规模解耦）', !('preferText' in p));
}

/* 8. agentRun 按档取参数（静态接线断言：不再写死单一常量） */
const runBlock = (src.match(/BF\.ai\.agentRun = async function[\s\S]*?\n\};/) || [''])[0];
check('agentRun 调用 agentProfile 取档', /agentProfile\s*\(/.test(runBlock));
check('agentRun 用 profile.maxLoop 控循环', /profile\.maxLoop|\.maxLoop/.test(runBlock));
check('agentRun 用 profile.tokenBudget 控预算', /profile\.tokenBudget|\.tokenBudget/.test(runBlock));
check('agentRun 选轨只看能力探测（不按规模强制）', /agentNativeTools\s*\(/.test(runBlock) && !/profile\.preferText/.test(runBlock));
check('agentRun 保留原生/文本双轨', /agentNativeTools\s*\(/.test(runBlock) && /parseToolCall/.test(runBlock));
check('agentRun 有探测闭环 setCap', /setCap/.test(runBlock));
check('探测轮带 tools schema 去问模型', /_unprobed/.test(runBlock) && /_schemas/.test(runBlock));

/* 9. prompt 按档详略：agentSystemPrompt 接受档参数，brief 版明显更短 */
const pBlock = (src.match(/BF\.ai\.agentSystemPrompt = function[\s\S]*?\n\};/) || [''])[0];
check('agentSystemPrompt 接受档参数', /promptLevel|profile|level/.test(pBlock));
check('agentSystemPrompt 有 brief 分支', /brief/.test(pBlock));

process.exit(report('模型规模分档（大/小模型兼容）') ? 0 : 1);
