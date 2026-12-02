/* 段落边界智能分节回归 —— wordBounds 落刀优先在空行后，且不丢字/守恒。
   从母本抽 _regexRisk.._splitBounds 整块，在沙箱跑纯逻辑。 */
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽 [function _regexRisk .. _splitBounds 结束] */
const a = SRC.indexOf('function _regexRisk(src)');
const b = SRC.indexOf('BF.library._buildChapters');
const block = SRC.slice(a, b);
const BF = {
  library: {
    RE_CHAPTER: /^(?:第\s*[0-9一二三四五六七八九十百千万]+\s*[章节回卷])|^(?:Chapter\s+\d+)/,
  },
  log: { warn() {} },
  noti: { warn() {} },
  err: { report() {} },
};
const sb = vm.createContext({ BF, console, RegExp, String, Math, Number, Object, Array, Set, Promise });
vm.runInContext(block, sb, { filename: 'split' });
const split = sb.BF.library._splitBounds;

/* 构造一本无章标题的长文：段落之间空行分隔，每段约 200 字 */
function makeText(paras) {
  return paras.map((p) => p).join('\n\n');
}
const para = (n) => '这是第' + n + '段的正文内容，'.repeat(14);  // ~ 每para 80+ 字
const text = makeText(Array.from({ length: 40 }, (_, i) => para(i + 1)));
const wc = 1000;   // 小阈值便于测试：每段 ~120 字，约每 8 段落一刀
const bounds = split(text, { strategy: 'wordcount', chapterWordCount: wc });

/* 守恒：bounds 单调、首尾钉死 */
t.check('bounds 首为0', bounds[0] === 0);
t.check('bounds 尾为N', bounds[bounds.length - 1] === text.length);
let mono = true;
for (let i = 1; i < bounds.length; i++) if (bounds[i] <= bounds[i - 1]) mono = false;
t.check('bounds 严格递增', mono, JSON.stringify(bounds));
t.check('切出了多章', bounds.length >= 3, '章数 ' + (bounds.length - 1));

/* 零丢失：按 bounds 切片拼回 == 原文 */
let rebuilt = '';
for (let i = 0; i < bounds.length - 1; i++) rebuilt += text.slice(bounds[i], bounds[i + 1]);
t.check('切片拼回 == 原文（零丢失）', rebuilt === text);

/* 关键改进：每个刀口（除首尾）应落在空行之后——即 bounds[i] 处或其前紧邻是空行。
   判据：cut 位置的前一个字符是 '\n' 且再往前是空行（text[cut-2] == '\n'），
   或 cut == 0。落刀在段落起点。 */
let onParagraph = 0, totalCuts = 0;
for (let i = 1; i < bounds.length - 1; i++) {
  totalCuts++;
  const at = bounds[i];
  /* 段落起点：at==0 或 前面是 "\n\n"（空行分隔） */
  if (at === 0 || text.slice(Math.max(0, at - 2), at) === '\n\n') onParagraph++;
}
t.check('刀口落在段落边界（空行后）', totalCuts > 0 && onParagraph === totalCuts,
  onParagraph + '/' + totalCuts + ' :: ' + JSON.stringify(bounds));

/* 无空行的长文仍能切（兜底不失效） */
const noBlank = Array.from({ length: 60 }, (_, i) => '第' + i + '行' + '这是一行很长的正文内容，'.repeat(20)).join('\n');
const b2 = split(noBlank, { strategy: 'wordcount', chapterWordCount: 1000 });
t.check('无空行文本仍能切', b2.length >= 3, '章数 ' + (b2.length - 1));
let r2 = '';
for (let i = 0; i < b2.length - 1; i++) r2 += noBlank.slice(b2[i], b2[i + 1]);
t.check('无空行文本零丢失', r2 === noBlank);

/* Worker 兼容：函数体内不引用 BF（会被 .toString() 注入） */
const fnSrc = split.toString();
const bfRefs = [...fnSrc.matchAll(/\bBF\.[A-Za-z_.]+/g)].map((m) => m[0]);
const unexpected = bfRefs.filter((r) => r !== 'BF.library.RE_CHAPTER');
t.check('Worker 注入兼容（改动未新增 BF 引用）', unexpected.length === 0,
  JSON.stringify(bfRefs));

process.exit(t.report('段落智能分节（轮7）') ? 0 : 1);
