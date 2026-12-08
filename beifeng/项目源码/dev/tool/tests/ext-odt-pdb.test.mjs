/* 扩展名真相源补齐 odt/pdb/prc 回归：cleanName 剥后缀 + 拖放/URL 正则放行。 */
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import vm from 'node:vm';
import fs from 'node:fs';

const SRC = readMaster(TXT);
const t = makeTally();
const block046 = extract(SRC, 'BF.library.BOOK_EXTS', '/* 去重检测');
const sb = vm.createContext({ BF: { library: {} }, String, RegExp });
vm.runInContext('BF.library.BOOK_EXTS' + block046, sb, { filename: 'ext:046' });
const L = sb.BF.library;

/* ① 三种漏网格式进入真相源 */
['odt', 'pdb', 'prc'].forEach(function (e) {
  t.check('BOOK_EXTS 含 ' + e, L.BOOK_EXTS.indexOf(e) >= 0);
});
/* ② cleanName 派生自真相源，后缀被剥掉 */
['a.odt', 'b.pdb', 'c.prc'].forEach(function (f) {
  t.check('cleanName 剥掉 ' + f, L.cleanName(f) === f[0], L.cleanName(f));
});
/* ③ BOOK_EXT_RE 匹配这三种（拖放/URL 过滤放行） */
['x.odt', 'x.pdb', 'x.prc', 'X.ODT'].forEach(function (f) {
  t.check('BOOK_EXT_RE 匹配 ' + f, L.BOOK_EXT_RE.test(f));
});
/* ④ 不放行裸 doc 的既有纪律没被破坏 */
t.check('BOOK_EXTS 仍不含裸 doc', L.BOOK_EXTS.indexOf('doc') < 0);
t.check('cleanName 不剥裸 doc', L.cleanName('book.doc') === 'book.doc');

/* ⑤ 三格式确实有解析模块（不是往清单塞空名字） */
['187.js', '182.js'].forEach(function (f) {
  const s = fs.readFileSync(ROOT + '/src/script/' + f, 'utf8');
  t.check(f + ' 有对应解析模块', /BF\.(odt|pdb|mobi) =/.test(s));
});
/* ⑥ 模板 accept 与真相源仍一致（每种 EXTS 都在 accept 里） */
const tpl = fs.readFileSync(ROOT + '/src/index.template.html', 'utf8');
const accept = (tpl.match(/id="file-input" accept="([^"]+)"/) || [])[1] || '';
L.BOOK_EXTS.forEach(function (e) {
  t.check('accept 含 .' + e, accept.split(',').includes('.' + e));
});

t.report('扩展名真相源补齐 ODT/PDB/PRC');
