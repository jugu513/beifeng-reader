/* 导入上限分级（P1）：纯文本类放宽到 128MB（Worker 分章，满足 ≥50MB TXT），
   二进制容器保持 64MB（主线程解析）。从母本抽 importSizeLimit 纯函数验证。 */
import vm from 'node:vm';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const box = vm.createContext({ BF: { library: {} }, console });
/* 抽 importSizeLimit（依赖两个常量定义紧邻其前） */
const s = SRC.indexOf('BF.library.FILE_IMPORT_MAX_BYTES = ');
const e = SRC.indexOf('/* T1：单文件重名确认共用入口');
vm.runInContext(SRC.slice(s, e), box, { filename: 'import-limits:block' });
const L = box.BF.library;
const MB = 1024 * 1024;

t.check('TXT 上限 128MB（满足 ≥50MB TXT）', L.importSizeLimit('book.txt') === 128 * MB, String(L.importSizeLimit('book.txt') / MB) + 'MB');
t.check('Markdown 纳入纯文本档', L.importSizeLimit('novel.markdown') === 128 * MB);
t.check('HTML 纳入纯文本档', L.importSizeLimit('page.html') === 128 * MB);
t.check('PDF 保持 64MB（主线程解析）', L.importSizeLimit('book.pdf') === 64 * MB);
t.check('EPUB 保持 64MB', L.importSizeLimit('book.epub') === 64 * MB);
t.check('MOBI 保持 64MB', L.importSizeLimit('book.mobi') === 64 * MB);
t.check('大写扩展名也识别', L.importSizeLimit('BOOK.TXT') === 128 * MB);
t.check('无扩展名按容器档（保守）', L.importSizeLimit('README') === 64 * MB);
t.check('50MB TXT 在上限内', 50 * MB < L.importSizeLimit('big.txt'));
t.check('100MB PDF 超上限（如实拒）', 100 * MB > L.importSizeLimit('big.pdf'));

process.exit(t.report('导入上限分级（P1）') ? 0 : 1);
