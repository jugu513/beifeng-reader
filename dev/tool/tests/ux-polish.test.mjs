/* 视觉/交互打磨回归 —— 格式提示统一到真相源 + 换章清选区 + 既有体验保险在位。
   静态核对（这些是结构性约束，纯逻辑测试适合锁定）。 */
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
let pass = 0, fail = 0;
const T = (n, c, d) => { if (c) { pass++; } else { fail++; console.log('  FAIL ' + n + (d ? ' :: ' + d : '')); } };

/* 格式提示真相源 */
T('FORMAT_HINT 从 BOOK_EXTS 派生且补齐 Kindle/Palm 家族', /FORMAT_HINT = \(function \(\)/.test(SRC) && /BOOK_EXTS\.forEach/.test(SRC) && /\['MOBI\/AZW3'/.test(SRC) && /\['PDB\/PRC'/.test(SRC) && /\['RTF'/.test(SRC));

/* 5 处界面文案都引用 FORMAT_HINT，不再硬编码 */
const hints = (SRC.match(/BF\.library\.FORMAT_HINT/g) || []).length;
T('所有格式文案统一引用 FORMAT_HINT（≥6 处）', hints >= 6, '引用数 ' + hints);
T('无遗留硬编码格式串（除真相源自身）', !/把 TXT\/EPUB/.test(SRC) && !/导入 TXT\/EPUB/.test(SRC));

/* 换章/开书清选区（防脏标注）—— 主路径已调用 */
const goto = SRC.slice(SRC.indexOf('BF.reader.gotoChapter = async function'), SRC.indexOf('BF.reader.gotoChapter = async function') + 1800);
T('主换章路径调用 clearSelState', /clearSelState\(\)/.test(goto));
T('clearSelState 清空三项备份', /__lastSelText = ''/.test(SRC) && /__lastRange = null/.test(SRC) && /__lastLoc = null/.test(SRC));

/* 研读报告 P0 的三条体验保险确实在位（不重复造轮子，只锁定不回潮） */
T('rAF 后台兜底存在', /rafFallthru\s*\(/.test(SRC));
T('骨架屏不盖空书架（书少/空态早退）', /opts\.skeleton && books\.length >= 5/.test(SRC));
T('复制提示等 writeText 落定', /BF\.copyText\(t\)\.then/.test(SRC));

console.log('=== 交互打磨（轮8）: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
