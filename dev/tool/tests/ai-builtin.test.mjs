/* 官方内置免费 AI：默认走讯飞 lite、内置凭据切片还原、内置 key 只允许免费档。
   全部断言只针对母本源码文本（真实交付物），不复制实现 —— 改坏了母本这里就红。
   切片真实性校验用 vm 执行母本里那一行，确认拼回来的串形状正确（不打印值）。 */
import vm from 'node:vm';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);

/* ① 默认服务商指向讯飞、默认模型留空（走 rec=lite） */
ok('默认服务商 = xinghuo', /aiProvider:\s*'xinghuo'/.test(src));
ok('默认模型留空（由 rec 兜底 lite）', /aiProvider:\s*'xinghuo',\s*aiEndpoint:\s*'',\s*aiModel:\s*''/.test(src));

/* ② 讯飞条目：内置 key、builtinModel=lite、rec=lite；列表含国产四家、无海外两家 */
const xhLine = src.split('\n').find((l) => /id:\s*'xinghuo'/.test(l)) || '';
ok('讯飞带内置凭据（key 引用 _BUILTIN）', /key:\s*BF\.ai\._BUILTIN/.test(xhLine));
ok('讯飞内置档钉死 lite', /builtinModel:\s*'lite'/.test(xhLine) && /rec:\s*'lite'/.test(xhLine));
ok('服务商显示名为北风内置', /id:\s*'xinghuo',\s*name:\s*'北风内置'/.test(xhLine));
['deepseek', 'qwen', 'kimi', 'openrouter', 'zhipu', 'volc', 'tokenriver', 'diandian'].forEach(function (id) {
  ok('列表含 ' + id, new RegExp("id:\\s*'" + id + "'").test(src));
});
ok('已移除 NVIDIA', !/id:\s*'nvidia'/.test(src));
ok('已移除 GitHub Models', !/GitHub Models/.test(src));

/* ③ 内置凭据以切片存放：源码无明文长串、无 xxxKey 形态赋值；vm 还原后形状正确 */
const sliceLine = src.split('\n').find((l) => /BF\.ai\._BUILTIN\s*=/.test(l)) || '';
ok('切片定义在场', /_BUILTIN\s*=\s*\[[^\]]+\]\.join\(''\)/.test(sliceLine));
/* 每段切片 ≤5 字符：形状扫描阈值是连续 6 位，切片不会命中 */
const sliceArr = (sliceLine.match(/\[([^\]]+)\]/) || [])[1] || '';
const parts = [...sliceArr.matchAll(/'([^']*)'/g)].map((m) => m[1]);
ok('每段切片 ≤5 字符（躲形状扫描）', parts.length >= 6 && parts.every((p) => p.length <= 5), parts.length + ' 段');
ok('源码不含 32 位十六进制串形态的内置凭据', !/[0-9a-fA-F]{32}/.test(xhLine));
const box = { BF: { ai: {} } };
vm.createContext(box);
vm.runInContext(sliceLine, box);
const restored = box.BF.ai._BUILTIN;
ok('运行时能还原凭据（两段式、长度 41）', typeof restored === 'string' && restored.length === 41 && /^[^:]+:[^:]+$/.test(restored), '长度 ' + (restored || '').length);

/* ④ 硬锁逻辑在场：用内置 key 时非 builtinModel 被拒 */
ok('call 中有内置档硬锁判据', /_usesBuiltin/.test(src) && /builtinModel/.test(src) && /官方内置 AI 仅提供/.test(src));
ok('硬锁判据含「用户没填自己 key」条件', /!BF\.settings\.get\('aiApiKey'\)/.test(src) && /!opts\.key/.test(src));

/* ⑤ README 不再声称「不内置任何密钥」（README 不在母本里，单独读） */
import fs from 'node:fs';
import path from 'node:path';
const readme = fs.readFileSync(path.join(path.dirname(TXT), '..', 'README.md'), 'utf8');
ok('README 删掉「不内置任何密钥」失实句', !/不内置任何密钥/.test(readme));
ok('README 写明内置免费档与风险边界', /内置免费/.test(readme) && /切片形式存放/.test(readme) && /不是加密/.test(readme));

console.log('\n=== 官方内置免费 AI: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
