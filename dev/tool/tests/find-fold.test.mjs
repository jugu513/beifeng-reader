/* 章内查找口径统一 + 切章失效回归（轮1）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽 081.js 的 findInPage 整块（从定义到模块尾，取到下一个 BF.* 定义前） */
const start = SRC.indexOf('BF.findInPage = (function () {');
const end = SRC.indexOf('/* ====', start);
const blk = SRC.slice(start, end > start ? end : start + 9000);

/* 折叠口径：章内查找四处 toLowerCase 全改为 _foldSearch */
const foldCalls = (blk.match(/BF\.library\._foldSearch\(/g) || []).length;
t.check('章内查找用 _foldSearch 五处（内存段/查询/DOM/重扫/第二段）', foldCalls >= 5, '实际 ' + foldCalls + ' 处');
/* 只查代码行，不查注释（注释里说明「原用 toLowerCase」不算残留） */
const codeLines = blk.split('\n').filter(function (l) { return !/^\s*(\/\/|\/\*|\*)/.test(l); }).join('\n');
t.check('章内查找代码不再用 toLowerCase', !/\.toLowerCase\(\)/.test(codeLines));

/* 切章失效：invalidate 定义 + 暴露 + gotoChapter 调用 */
t.check('定义 invalidate()', /function invalidate\(\)/.test(blk));
t.check('暴露 invalidate', /return \{[^}]*invalidate/.test(blk));
t.check('invalidate 内按新章重扫', /if \(_q\) scan\(\)/.test(blk));
const gcAt = SRC.indexOf('BF.reader.gotoChapter = async function');
const gc = SRC.slice(gcAt, gcAt + 3200);
t.check('切章收尾调用 invalidate', /findInPage\.invalidate\(\)/.test(gc));

process.exit(t.report('章内查找口径统一（轮1）') ? 0 : 1);
