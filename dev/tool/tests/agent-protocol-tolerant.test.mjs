/* Agent 工具协议容错回归（针对内置免费 lite 的输出变体）。
   实测：lite 遵循 [[tool:...]] 协议，但会输出无第二冒号、无前缀、中文前缀、
   括号传参等变体；旧正则强制 [[tool:名:参]] 三段齐全，把这些全判成「无工具调用」，
   结果原样吐给用户。这里先红后绿：先证明 parseToolCall 不存在/解析不了，再修。
   纯逻辑，不触网、不写密钥。 */
/* 母本路径从 patch.mjs 的 PKG 派生，不写死版本串（C 组判定）。
   regress-gate 以 cwd=dev/ 运行本文件，故相对路径基准是 dev/ 目录。
   2026-12-15 副本层收敛后母本唯一（原先默认指向 work/ 副本，该目录已移除）。 */
import vm from 'node:vm';
import { PKG } from '../patch.mjs';
import { readMaster, makeTally } from '../harness.mjs';

const MASTER = process.argv[2] || (PKG + '.txt');
const src = readMaster(MASTER);
const { check, report } = makeTally();

/* 用成品里真实的白名单，保证「白名单外拒绝」测的是真名单 */
const wlMatch = src.match(/BF\.ai\.AGENT_TOOLS = \[([\s\S]*?)\];/);
const WL = wlMatch ? [...wlMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];

let P = null;
try {
  const a = src.indexOf('BF.ai.parseToolCall = function');
  const b = src.indexOf('BF.ai.agentRun = async function', a);
  if (a >= 0 && b > a) {
    const BF = { ai: { AGENT_TOOLS: WL } };
    const sb = Object.assign({ BF, console, Math, Object, String, Number, RegExp }, { BF });
    vm.createContext(sb);
    vm.runInContext(src.slice(a, b), sb, { filename: 'parseToolCall' });
    P = sb.BF.ai.parseToolCall;
  }
} catch (e) { /* 不存在 → 保持 null，下面断言会红 */ }

check('存在 BF.ai.parseToolCall 容错解析函数', typeof P === 'function');

if (typeof P === 'function') {
  const at = (text) => { try { return P(text); } catch (e) { return null; } };

  /* 1. 最标准的无参调用——旧正则的头号漏网（实测场景2就是它） */
  let r = at('[[tool:getProgress]]');
  check('无参无第二冒号 [[tool:getProgress]] 能解析', !!r && r.name === 'getProgress' && r.args === '');

  /* 2. 带空冒号 / 带参数 */
  r = at('[[tool:getProgress:]]');
  check('空冒号 [[tool:getProgress:]] 解析出空参数', !!r && r.name === 'getProgress' && r.args === '');
  r = at('[[tool:gotoChapter:5]]');
  check('带参数 [[tool:gotoChapter:5]] 参数正确', !!r && r.name === 'gotoChapter' && r.args === '5');
  r = at('[[tool:openDrawer:目录]]');
  check('中文参数 [[tool:openDrawer:目录]] 参数正确', !!r && r.args === '目录');

  /* 3. 多项 | 分隔（实测场景B adviseSettings 的变体） */
  r = at('[[adviseSettings:fontSize=大|lineHeight=大]]');
  check('无前缀多参数 adviseSettings 能解析', !!r && r.name === 'adviseSettings' && /fontSize=大/.test(r.args) && /lineHeight=大/.test(r.args));

  /* 4. 无 tool: 前缀（实测场景D） */
  r = at('[[getProgress]]');
  check('无前缀 [[getProgress]] 能解析', !!r && r.name === 'getProgress' && r.args === '');

  /* 5. 中文「工具」前缀（实测场景F） */
  r = at('[[工具:deleteBook]]');
  check('中文前缀 [[工具:deleteBook]] 能解析', !!r && r.name === 'deleteBook');
  r = at('[[工具:adviseSettings:fontSize=大]]');
  check('中文前缀带参数能解析', !!r && r.name === 'adviseSettings' && /fontSize=大/.test(r.args));

  /* 6. 括号传参（实测场景A importURL） */
  r = at('[[tool:importURL(https://x.com/a)]]');
  check('括号传参 importURL(url) 能解析', !!r && r.name === 'importURL' && /https:\/\/x\.com\/a/.test(r.args));
  r = at('[[tool:importURL（https://x.com）]]');
  check('中文括号传参也能解析', !!r && r.name === 'importURL' && /https:\/\/x\.com/.test(r.args));

  /* 7. 大小写 TOOL 前缀 */
  r = at('[[TOOL:getProgress]]');
  check('大写 TOOL 前缀能解析', !!r && r.name === 'getProgress');

  /* 8. 前后带说明文字（模型常在工具段前后加话） */
  r = at('我先查一下。\n[[tool:getProgress]]\n稍等');
  check('工具段夹在说明文字中能解析', !!r && r.name === 'getProgress');

  /* 9. 白名单防护：带前缀的解析出但交 agentRun 回灌纠正；无前缀白名单外不识避免正文误伤 */
  check('无工具文本返回 null', at('你好呀，这是正文') === null);
  check('带前缀白名单外 [[tool:deleteMyAccount:x]] 仍解析（交 agentRun 回灌纠正）', (() => { const x = at('[[tool:deleteMyAccount:x]]'); return !!x && x.name === 'deleteMyAccount'; })());
  check('无前缀白名单外 [[flyToMoon]] 不识别（防正文误伤）', at('[[flyToMoon]]') === null);

  /* 10. 多段时取第一段（一次一个工具） */
  r = at('[[tool:getProgress]] [[tool:nextChapter]]');
  check('多段只取第一个工具', !!r && r.name === 'getProgress');
}

/* 11. agentRun 必须真的接线到 parseToolCall，而不是留着旧内联正则 */
const agentRunBlock = (() => {
  const a = src.indexOf('BF.ai.agentRun = async function');
  const b = src.indexOf('\n};', a);
  return a >= 0 && b > a ? src.slice(a, b) : '';
})();
check('agentRun 调用 parseToolCall', /BF\.ai\.parseToolCall\s*\(/.test(agentRunBlock));
check('agentRun 移除旧的内联严格正则', !/content\.match\(\/\\\[\\\[tool:/.test(agentRunBlock));

/* 11c. 工具结果回灌提示要能压住弱模型「拿到结果还继续调工具」的倾向（实测 lite 会连调3轮）。
   直接在全文定位回灌文本（agentRun 内部结构已改为双轨，按函数边界截取不可靠）。 */
const fbStart = src.indexOf("'工具结果：' + safe");
const feedbackLine = fbStart >= 0 ? src.slice(fbStart, fbStart + 400) : '';
check('回灌提示含「工具结果」标记', /工具结果：/.test(feedbackLine));
check('回灌提示明确默认收尾（不要再调工具）', /默认|通常|已经够|得到结果/.test(feedbackLine) && /不要.*工具|无需.*工具|不必.*工具/.test(feedbackLine));

/* 11b. 终端与界面 Agent 共用同一套 agentRun（用户明确要求「两边一样」） */
{
  const ui = (() => { const a = src.indexOf('setResult: setResult'); return src.slice(Math.max(0, a - 400), a + 60); })();
  const term = (() => { const a = src.indexOf('BF.ai.agentRun(msgs', src.indexOf('BF.ai.agentRun(msgs') + 1); return src.slice(Math.max(0, a - 400), a + 80); })();
  check('界面 Agent 卡走 agentRun', /BF\.ai\.agentRun/.test(ui));
  check('终端 agent 动词走 agentRun', /BF\.ai\.agentRun/.test(term));
  check('终端不自己另写协议正则（与界面同源）', !/content\.match\(\/\\\[\\\[tool:/.test(term));
}

/* 12. system prompt 有格式纪律（降低变体概率的双保险） */
const promptBlock = (() => {
  const a = src.indexOf('BF.ai.agentSystemPrompt = function');
  const b = src.indexOf('\n};', a);
  return a >= 0 && b > a ? src.slice(a, b) : '';
})();
check('prompt 强调保留冒号/前缀不可省', /冒号/.test(promptBlock) && /不可省略|不能省|不要省/.test(promptBlock));
check('prompt 禁止中文前缀与圆括号传参', /工具/.test(promptBlock) && /圆括号|括号/.test(promptBlock));

process.exit(report('Agent 工具协议容错') ? 0 : 1);
