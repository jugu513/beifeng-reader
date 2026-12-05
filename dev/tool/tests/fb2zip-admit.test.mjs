/* FB2.ZIP 放行补强（轮19）—— FB2 解析器已支持 .fb2.zip（sniff 认、parse 复用 _unzip），
   但 BOOK_EXT_RE 只放单行扩展名，结尾 .zip 不在清单 ⇒ 拖放/选择器把 .fb2.zip 拒之门外。
   解析器与放行清单分家的真伤。补：放行 .fb2.zip 复合后缀，cleanName 也剥掉它。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const TPL = fs.readFileSync(path.join(ROOT, 'src/index.template.html'), 'utf8');
const t = makeTally();

/* ── 静态：放行正则认得 .fb2.zip ── */
const reLine = (SRC.match(/BF\.library\.BOOK_EXT_RE = new RegExp\([^\n]*/) || [''])[0];
/* 源码字符串是 'fb2\\.zip'（JS 里两个反斜杠表示一个字面反斜杠），断言按源码文本匹配。 */
t.check('放行: BOOK_EXT_RE 含 fb2\\.zip 复合后缀', /fb2\\\\\.zip/.test(reLine));
t.check('放行: 保留原单行扩展名清单', /BOOK_EXTS\.join/.test(reLine));
t.check('解析: FB2 sniff 认 .fb2.zip', /\\\.fb2\(\?:\\\.zip\)\?\$/.test(SRC) || /\.fb2(?:\.zip)?\$/.test(SRC));
/* 选择器 accept 手写清单也要同步，否则拖放放行、点「选择文件」却看不到 .fb2.zip */
const accept = (TPL.match(/id="file-input" accept="([^"]*)"/) || ['', ''])[1];
t.check('放行: 文件选择器 accept 含 .fb2.zip', /\.fb2\.zip/.test(accept));

/* ── 可执行：放行正则与 cleanName 行为 ── */
function makeLib(srcRegion) {
  const ctx = { BF: { library: {} }, console, String, RegExp, Object };
  vm.createContext(ctx);
  vm.runInContext(srcRegion, ctx);
  return ctx.BF.library;
}
/* 抽取 BOOK_EXTS → BOOK_EXT_RE → cleanName 一段（含 FORMAT_HINT 无关，跳过） */
const seg = SRC.slice(SRC.indexOf('BF.library.BOOK_EXTS ='), SRC.indexOf('/* 去重检测'));
const L = makeLib(seg);
function admit(name) { return L.BOOK_EXT_RE.test(name); }
t.check('行为: .fb2.zip 被放行', admit('book.fb2.zip'));
t.check('行为: .FB2.ZIP 大小写不敏感', admit('book.FB2.ZIP'));
t.check('行为: 普通 .zip 仍不放行（不是漫画/文档容器入口）', !admit('book.zip'));
t.check('行为: .fb2 仍放行', admit('book.fb2'));
t.check('行为: .txt 仍放行', admit('book.txt'));
t.check('行为: 清洗 .fb2.zip 书名不带后缀', L.cleanName('战争与和平.fb2.zip') === '战争与和平');
t.check('行为: 清洗 .fb2 书名不带后缀', L.cleanName('战争与和平.fb2') === '战争与和平');

t.report('FB2.ZIP 放行补强');
