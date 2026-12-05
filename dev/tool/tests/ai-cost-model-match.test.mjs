/* 第27轮：AI 成本估算的模型匹配修正。
   真实bug1：内置免费模型名是 lite（105.js builtinModel='lite'），但 PRICES 表里
   没有 lite 键（只有 glm-4.7-flash），costOf('lite', usage) 落到表外估档 ¥2/¥8，
   免费模型被显示成收费，与「内置免费零成本」承诺矛盾。
   真实bug2：匹配用 for..in + indexOf 子串，PRICES 里 gpt-4o 在 gpt-4o-mini 之前，
   模型名 gpt-4o-mini 先命中 gpt-4o（¥18/¥72 而非 ¥1.1/¥4.3），成本高估 16 倍。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 价格表 + costOf 一起抽出来执行（真跑，不只正则） */
const priceStart = SRC.indexOf('BF.ai.PRICES = {');
let d1 = 0, st1 = false, pe = -1;
for (let i = priceStart; i < SRC.length; i++) {
  const c = SRC[i];
  if (c === '{') { d1++; st1 = true; }
  else if (c === '}') { d1--; if (st1 && d1 === 0) { pe = i + 1; break; } }
}
const pricesSrc = SRC.slice(priceStart, pe);
const cfStart = SRC.indexOf('BF.ai.costOf = function (model, usage)');
let d2 = 0, st2 = false, ce = -1;
for (let i = cfStart; i < SRC.length; i++) {
  const c = SRC[i];
  if (c === '{') { d2++; st2 = true; }
  else if (c === '}') { d2--; if (st2 && d2 === 0) { ce = i + 1; break; } }
}
const costFnSrc = SRC.slice(cfStart, ce);

const sandbox = {
  BF: { ai: {}, settings: { get: () => 'gpt-3.5' } },
  Number, String, Object, Math,
};
vm.createContext(sandbox);
vm.runInContext(pricesSrc + '\n' + costFnSrc, sandbox);
const ai = sandbox.BF.ai;

/* ── bug1：内置免费 lite 应为 0 ── */
t.check('价格表: 含免费 lite 档', 'lite' in ai.PRICES, Object.keys(ai.PRICES).join(','));
const liteCost = ai.costOf('lite', { prompt_tokens: 1000, completion_tokens: 1000 });
t.check('内置免费: lite 成本为 0', liteCost && liteCost.cost === 0, JSON.stringify(liteCost));
t.check('内置免费: lite 标记为表内', liteCost && liteCost.known === true);

/* ── bug2：精确匹配优先，gpt-4o-mini 不被 gpt-4o 抢 ── */
const miniCost = ai.costOf('gpt-4o-mini', { prompt_tokens: 1000000, completion_tokens: 0 });
/* 期望 1.1（gpt-4o-mini 入价），若被 gpt-4o 抢会是 18 */
t.check('精确匹配: gpt-4o-mini 用自己价', miniCost && Math.abs(miniCost.cost - 1.1) < 0.001, JSON.stringify(miniCost));
const oCost = ai.costOf('gpt-4o', { prompt_tokens: 1000000, completion_tokens: 0 });
t.check('精确匹配: gpt-4o 用自己价', oCost && Math.abs(oCost.cost - 18) < 0.001, JSON.stringify(oCost));

/* ── 不回潮：表外模型仍走估档并标 known:false ── */
const unknown = ai.costOf('some-random-model', { prompt_tokens: 1000000, completion_tokens: 0 });
t.check('表外: 仍走估档且标记', unknown && unknown.known === false && unknown.cost === 2, JSON.stringify(unknown));

process.exit(t.report('AI 成本模型匹配（第27轮）') ? 0 : 1);
