/* 扩展名清单一致性回归 —— 单一真相源 + 旧版 .doc 友好拒绝。
   从母本抽 046/047 块在沙箱跑纯逻辑，并静态核对各清单与真相源同步。 */
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import path from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 加载 046.js 里的真相源 + cleanName + isDuplicate 块 */
const block046 = extract(SRC, 'BF.library.BOOK_EXTS', '/* 去重检测');
const sb = vm.createContext({ BF: { library: {}, store: { lsGetArray: () => [] } }, console, RegExp, String });
vm.runInContext('BF.library.BOOK_EXTS' + block046, sb, { filename: 'ext:046' });
const L = sb.BF.library;

/* 1. 真相源覆盖 mkd 系列与 rtf */
['md', 'markdown', 'mdown', 'mkd', 'mkdn', 'rtf', 'docx'].forEach((e) =>
  t.check('EXTS 含 .' + e, L.BOOK_EXTS.indexOf(e) >= 0));
t.check('EXTS 不含裸 .doc（旧版二进制解不开）', L.BOOK_EXTS.indexOf('doc') < 0);

/* 2. cleanName 派生自真相源：所有扩展名都被剥掉，书名干净 */
['a.txt', 'b.mkd', 'c.mdown', 'd.mkdn', 'e.rtf', 'f.docx', 'g.epub'].forEach((f) =>
  t.check('cleanName 去掉 .' + f.split('.').pop(), L.cleanName(f) === f[0], L.cleanName(f)));

/* 3. 裸 .doc 不被 cleanName 剥离（因为它不放行，由 importFile 拦截提示）——
   实际 cleanName 不该把它当合法扩展名去掉后静默进纯文本路；这里记录现状：
   BOOK_EXTS 不含 doc ⇒ cleanName('book.doc') 保留 'book.doc' */
t.check('cleanName 不悄悄处理裸 .doc（留给 importFile 提示）', L.cleanName('book.doc') === 'book.doc', L.cleanName('book.doc'));

/* 4. 静态核对：所有清单都含 mkd 系列、都不含裸 doc 放行 */
const fsa = (SRC.match(/'text\/plain': \[([^\]]+)\]/) || [])[1] || '';
['mdown', 'mkd', 'mkdn'].forEach((e) => t.check('FSA accept 含 .' + e, fsa.includes("'." + e + "'")));
const dragLine = (SRC.match(/\.filter\(f =>[^\n]*BOOK_EXT_RE[^\n]*/) || [])[0] || '';
t.check('拖放过滤改用真相源 BOOK_EXT_RE', dragLine.includes('BOOK_EXT_RE'));
const urlLine = (SRC.match(/u\.pathname[^\n]*BOOK_EXT_RE[^\n]*/) || [])[0] || '';
t.check('URL 导入改用真相源 BOOK_EXT_RE', !!urlLine);

/* 5. 裸 .doc 友好提示在 importFile 里 */
const impBlock = extract(SRC, 'BF.library.importFile = async function', '/* 体积上限：解码要整本进内存');
t.check('importFile 拦截裸 .doc', /legacy-doc/.test(impBlock) && /另存为 \.docx/.test(impBlock));
t.check('importFile 不误伤 .docx', /!\/\\\.docx\$\/i\.test\(rawName\)/.test(impBlock));

/* 6. template accept 与真相源同步（静态） */
const tpl = fs.readFileSync(path.join(ROOT, 'src', 'index.template.html'), 'utf8');
const accept = (tpl.match(/id="file-input" accept="([^"]+)"/) || [])[1] || '';
L.BOOK_EXTS.forEach((e) => t.check('template accept 含 .' + e, accept.split(',').includes('.' + e)));

process.exit(t.report('扩展名一致性（轮2）') ? 0 : 1);
