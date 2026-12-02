/* RTF 导入回归 —— 从母本抽出 BF.rtf 块，在最小沙箱里验纯解析逻辑。
   真机导入走浏览器验证；这里锁住解析器的确定性行为，防止后续改动回潮。 */
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const enc = (s) => new TextEncoder().encode(s);

/* 从母本抽 RTF 块，连 BF.rtf = 前缀一起拼回，在沙箱求值 */
const block = 'BF.rtf = {' + extract(SRC, 'BF.rtf = {', '/* RTF 段结束 */').trim();
const vm = await import('node:vm');
const sandbox = vm.createContext({ BF: {}, console, TextDecoder, Uint8Array, parseInt, isNaN, String, Number, Math, RegExp });
vm.runInContext(block, sandbox, { filename: 'rtf:block' });
const RTF = sandbox.BF.rtf;

/* sniff */
t.check('RTF: .rtf 扩展名识别', RTF.sniff(enc('x'), 'book.rtf') === true);
t.check('RTF: {\\rtf1 魔数识别（无扩展名）', RTF.sniff(enc('{\\rtf1\\ansi hi'), 'noext') === true);
t.check('RTF: 普通 txt 不误认', RTF.sniff(enc('hello world'), 'a.txt') === false);

/* 文本抽取 */
async function extractText(rtf) { const r = await RTF.parse(enc(rtf)); return r.text; }

let out = await extractText('{\\rtf1\\ansi 第一章 初见\\par 他走进房间，看见窗外的月光洒在地上像薄霜。\\par}');
t.check('RTF: \\par 换行 + 正文保留', out.includes('第一章 初见') && out.includes('月光'), JSON.stringify(out));

out = await extractText('{\\rtf1\\ansi{\\fonttbl\\f0\\froman Times New Roman;\\f1\\fswiss Arial;}\\f0 正文内容在这里，超过二十个字符以确保通过最小长度检查啊啊啊。}');
t.check('RTF: fonttbl 目的地整组跳过', !out.includes('Times New Roman') && !out.includes('Arial') && out.includes('正文内容'), JSON.stringify(out));

out = await extractText('{\\rtf1\\ansi \\u20320?\\u22909? 世界，这是一段足够长的测试文本用于验证unicode解码是否正确无误啊啊啊。}');
t.check('RTF: \\uN 正数 Unicode + 吃替代符', out.includes('你好'), JSON.stringify(out));

out = await extractText("{\\rtf1\\ansi Hello\\'20World\\'21 this is a long enough ascii text for the parser test to pass the length check ok.}");
t.check("RTF: \\'hh 十六进制 + 紧跟字符不乱序", out.includes('Hello World!'), JSON.stringify(out));

out = await extractText('{\\rtf1\\ansi\\b\\fs24 粗体文字\\b0 普通文字，这里有一段足够长的中文正文内容来完成最小长度的检查验证工作啊啊。}');
t.check('RTF: 格式控制字去除', !out.includes('\\b') && !out.includes('fs24') && out.includes('粗体文字') && out.includes('普通文字'), JSON.stringify(out));

out = await extractText('{\\rtf1\\ansi 左\\{括号\\}右，这是一段足够长的中文正文用于测试花括号转义是否正确处理啊啊啊。}');
t.check('RTF: \\{ \\} 花括号转义', out.includes('{括号}'), JSON.stringify(out));

/* 嵌套目的地：info 组内嵌 fonttbl，整组内容都不能泄漏 */
out = await extractText('{\\rtf1\\ansi{\\info{\\author 张三{\\company 某公司}}}\\f0 正文必须保留，篇幅足够长以越过最小长度的门槛验证啊啊啊啊。}');
t.check('RTF: 嵌套 info 目的地不泄漏', !out.includes('张三') && !out.includes('某公司') && out.includes('正文必须保留'), JSON.stringify(out));

/* 过短正文拒绝 */
let threw = false;
try { await RTF.parse(enc('{\\rtf1\\ansi 短}')); } catch (e) { threw = true; }
t.check('RTF: 空/过短正文抛错', threw);

/* 接入点断言：order/labels/accept/cleanName 都含 rtf */
const hasOrder = /order:[^\]]*\brtf\b/.test(SRC);
const hasLabel = /labels:[^\n]*\brtf:\s*'RTF'/.test(SRC);
t.check('RTF: 已注册到 BF.fmt.order', hasOrder);
t.check('RTF: 已注册到 BF.fmt.labels', hasLabel);

process.exit(t.report('RTF 导入（轮1）') ? 0 : 1);
