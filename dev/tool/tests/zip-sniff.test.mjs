/* 无扩展名 zip 类型细分回归 —— EPUB 魔数不再抢走 DOCX/CBZ。
   自包含构造 store 模式 zip（只含中央目录+本地头，够 zipKind 读条目名）。 */
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽 BF.fmt 块；给齐各格式 sniff 桩（只按扩展名，模拟真模块） */
const block = 'BF.fmt = {' + extract(SRC, 'BF.fmt = {', '/* 导入格式注册表 段结束 */').trim();
const BF = {};
['epub', 'docx', 'cbz', 'markdown', 'rtf', 'fb2', 'mobi', 'pdf', 'html'].forEach((f) => {
  const re = f === 'epub' ? /\.epub$/i : f === 'docx' ? /\.docx$/i : f === 'cbz' ? /\.cbz$/i :
    f === 'markdown' ? /\.md$/i : f === 'rtf' ? /\.rtf$/i : /$a^/;
  BF[f] = { sniff: (b, n) => re.test(String(n || '')) };
});
const sb = vm.createContext({ BF, console, DataView, TextDecoder, Uint8Array, String, RegExp });
vm.runInContext(block, sb, { filename: 'fmt' });
const fmt = sb.BF.fmt;

/* 构造一个 store zip：entries = [{name, data}]，返回 Uint8Array。
   只写本地文件头 + 中央目录 + EOCD，够 zipKind 解析条目名。 */
function makeZip(entries) {
  const enc = new TextEncoder();
  const locals = [], centrals = [];
  let offset = 0;
  entries.forEach(([name, data]) => {
    const nb = enc.encode(name), db = enc.encode(data);
    const local = new Uint8Array(30 + nb.length + db.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true); dv.setUint16(6, 0, true); dv.setUint16(8, 0, true);
    dv.setUint32(14, 0, true); dv.setUint32(18, db.length, true); dv.setUint32(22, db.length, true);
    dv.setUint16(26, nb.length, true); dv.setUint16(28, 0, true);
    local.set(nb, 30); local.set(db, 30 + nb.length);
    locals.push(local);
    const cen = new Uint8Array(46 + nb.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint32(20, db.length, true); cv.setUint32(24, db.length, true);
    cv.setUint16(28, nb.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
    cv.setUint32(42, offset, true);
    cen.set(nb, 46);
    centrals.push(cen);
    offset += local.length;
  });
  const centralSize = centrals.reduce((a, c) => a + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
  const total = offset + centralSize + 22;
  const out = new Uint8Array(total);
  let p = 0;
  locals.forEach((l) => { out.set(l, p); p += l.length; });
  centrals.forEach((c) => { out.set(c, p); p += c.length; });
  out.set(eocd, p);
  return out;
}

const docx = makeZip([['[Content_Types].xml', 'x'], ['word/document.xml', 'hello'], ['word/styles.xml', 'x']]);
const cbz = makeZip([['001.jpg', 'x'], ['002.jpg', 'x'], ['003.png', 'x'], ['004.jpg', 'x']]);
const epub = makeZip([['mimetype', 'x'], ['META-INF/container.xml', 'x'], ['OEBPS/content.opf', 'x'], ['OEBPS/c1.xhtml', 'x']]);

/* zipKind 细分 */
t.check('zipKind: docx（word/document.xml）', fmt.zipKind(docx) === 'docx', fmt.zipKind(docx));
t.check('zipKind: cbz（图片占比高）', fmt.zipKind(cbz) === 'cbz', fmt.zipKind(cbz));
t.check('zipKind: epub（container.opf）', fmt.zipKind(epub) === 'epub', fmt.zipKind(epub));
t.check('zipKind: 非 zip 返回空', fmt.zipKind(new Uint8Array([1, 2, 3])) === '');

/* 无扩展名 sniff */
t.check('无扩展名 docx → docx（不再误报 epub）', fmt.sniff(docx, 'book') === 'docx', fmt.sniff(docx, 'book'));
t.check('无扩展名 cbz → cbz（不再误报 epub）', fmt.sniff(cbz, 'book') === 'cbz', fmt.sniff(cbz, 'book'));
t.check('无扩展名 epub → epub', fmt.sniff(epub, 'book') === 'epub', fmt.sniff(epub, 'book'));

/* 扩展名优先不被破坏 */
t.check('.docx 扩展名优先', fmt.sniff(epub, 'fake.docx') === 'docx', fmt.sniff(epub, 'fake.docx'));
t.check('.epub 扩展名优先', fmt.sniff(docx, 'fake.epub') === 'epub', fmt.sniff(docx, 'fake.epub'));
t.check('.cbz 扩展名优先', fmt.sniff(epub, 'fake.cbz') === 'cbz', fmt.sniff(epub, 'fake.cbz'));

/* 非 zip 文件不误判 */
t.check('非 zip 无扩展名 → 空', fmt.sniff(new Uint8Array([1, 2, 3]), 'book') === '');
t.check('无扩展名非 zip 文本 → 空', fmt.sniff(new TextEncoder().encode('plain text'), 'book') === '');

process.exit(t.report('zip 类型细分（轮3）') ? 0 : 1);
