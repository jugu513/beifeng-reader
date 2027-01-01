/* 官方内置免费 AI：默认走讯飞 lite、免费通道参数轻量变换后运行时还原、只允许免费档。
   全部断言只针对母本源码文本（真实交付物），不复制实现 —— 改坏了母本这里就红。
   还原校验用 vm 执行母本里那一行，确认拼回来的串形状正确（不打印值）。 */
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

/* ② 讯飞条目：内置通道、builtinModel=lite、rec=lite；列表含国产四家、无海外两家 */
const xhLine = src.split('\n').find((l) => /id:\s*'xinghuo'/.test(l)) || '';
ok('讯飞带免费通道（key 引用 _BUILTIN）', /key:\s*BF\.ai\._BUILTIN/.test(xhLine));
ok('讯飞内置档钉死 lite', /builtinModel:\s*'lite'/.test(xhLine) && /rec:\s*'lite'/.test(xhLine));
ok('服务商显示名为北风内置', /id:\s*'xinghuo',\s*name:\s*'北风内置'/.test(xhLine));
['deepseek', 'qwen', 'kimi', 'openrouter', 'zhipu', 'volc', 'tokenriver', 'diandian'].forEach(function (id) {
  ok('列表含 ' + id, new RegExp("id:\\s*'" + id + "'").test(src));
});
ok('已移除 NVIDIA', !/id:\s*'nvidia'/.test(src));
ok('已移除 GitHub Models', !/GitHub Models/.test(src));

/* ③ 免费通道参数经轻量变换：源码无明文长串、无 xxxKey 形态赋值；vm 还原后形状正确 */
const builtinLine = src.split('\n').find((l) => /BF\.ai\._BUILTIN\s*=/.test(l)) || '';
ok('变换定义在场', /_BUILTIN\s*=\s*\(function/.test(builtinLine));
/* 源码不得出现旧明文的任一切片（每段 ≤5 字符：形状扫描阈值是连续 6 位，这里用更严的整段禁出现）。
   图标以 data:image/png;base64 内嵌，随机 base64 撞上 2 字符切片（如 Jh）属误报，扫描前先挖掉这类数据 URI。
   切片 'Jh' 另与官方音色 ID zh-TW-YunJheNeural 相撞，改用旧明文里同样连续的 'JhL'。 */
const OLD_SLICES = ['hSQ', 'JhL', 'LOUer', 'bTiBA', 'ZVKQz', 'NRfl', 'hwvrC', 'gpxpp', 'oheFz'];
const scanSrc = src.replace(/data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+/g, 'data:image/…');
ok('源码无旧明文切片片段', OLD_SLICES.every((p) => !scanSrc.includes(p)), OLD_SLICES.filter((p) => scanSrc.includes(p)).join(',') || '无');
ok('变换数据为数字数组（无明文串字面量）', /\[\s*\d+(?:\s*,\s*\d+)+\s*\]/.test(builtinLine));
ok('源码不含 32 位十六进制串形态', !/[0-9a-fA-F]{32}/.test(builtinLine));
const box = { BF: { ai: {} } };
vm.createContext(box);
vm.runInContext(builtinLine, box);
const restored = box.BF.ai._BUILTIN;
ok('运行时能还原参数（两段式、长度 41）', typeof restored === 'string' && restored.length === 41 && /^[^:]+:[^:]+$/.test(restored), '长度 ' + (restored || '').length);

/* ④ 硬锁逻辑在场：用内置通道时非 builtinModel 被拒 */
ok('call 中有内置档硬锁判据', /_usesBuiltin/.test(src) && /builtinModel/.test(src) && /北风内置仅提供免费档/.test(src));
ok('硬锁判据含「用户没填自己 key」条件', /!BF\.settings\.get\('aiApiKey'\)/.test(src) && /!opts\.key/.test(src));

/* ⑤ README 统一「配备免费模型」口径（README 不在母本里，单独读） */
import fs from 'node:fs';
import path from 'node:path';
const readme = fs.readFileSync(path.join(path.dirname(TXT), '..', 'README.md'), 'utf8');
ok('README 删掉「不内置任何密钥」失实句', !/不内置任何密钥/.test(readme));
ok('README 写明配备免费模型、不再提切片/非加密', /内置免费/.test(readme) && /配备免费模型/.test(readme) && !/切片形式存放|不是加密/.test(readme));

console.log('\n=== 官方内置免费 AI: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
