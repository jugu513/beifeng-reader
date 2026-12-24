/* 第三轮 AI/Agent 审查：BF.ai._parseChapNo 章号参数解析 + 工具入口契约（静态）。
   实测故障：模型写「[[tool:gotoChapter:第12章]]」→ 旧 parseInt 得 NaN → ||1 → 跳到了第 1 章
   却在回执里说「已跳转第12章」。测试锁住：各种写法都能解出正确章号；gotoChapter 必须
   await 跳转并按 chapNo 口径回执实际落点。 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from '../patch.mjs';

const SRC = path.join(path.dirname(ROOT), 'dev', 'src', 'script');
const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => {
  if (cond) { t.pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { t.fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const s116 = fs.readFileSync(path.join(SRC, '116.js'), 'utf8');
const a = s116.indexOf('BF.ai._parseChapNo = function');
const b = s116.indexOf('BF.ai.tools = {');
ok('116.js 含 _parseChapNo 且位于 tools 之前', a > 0 && b > a);
const sandbox = { BF: { ai: {} } };
vm.runInNewContext(s116.slice(a, b), sandbox);
const P = sandbox.BF.ai._parseChapNo;

const cases = [[5, 5], ['5', 5], ['第12章', 12], ['12章', 12], [' 第 3 章 ', 3], ['十二', 12], ['二十', 20], ['二十三', 23], ['第三', 3], ['第十章', 10], ['两', 2], ['3-5', 3], [99, 99]];
for (const [inp, exp] of cases) ok('parseChapNo(' + JSON.stringify(inp) + ') = ' + exp, P(inp) === exp, 'got ' + P(inp));
for (const bad of ['', null, undefined, 'abc', '第章']) ok('parseChapNo(' + JSON.stringify(bad) + ') 认不出 → 0', P(bad) === 0, 'got ' + P(bad));

ok('gotoChapter 已改 async 且 await 跳转', /gotoChapter:\s*async function/.test(s116) && s116.includes('await BF.reader.gotoChapter(_n)'));
ok('gotoChapter 按 pseudoOffset 换算原始索引（伪章不占章号）', s116.includes('_want - 1 + _off') && s116.includes('pseudoOffset(_titles, _book)'));
ok('gotoChapter 回执读实际落点，不再直接复述请求章号', s116.includes('BF.appState.currentChapterIdx | 0') && s116.includes("'已跳转，但实际落在第'"));
ok('addNote 剥掉模型前缀（内容=…）', s116.includes('(?:内容|正文|便签|text|content|note)'));
console.log('Agent 参数解析与章号跳转：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
