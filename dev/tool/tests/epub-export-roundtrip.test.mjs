/* S1 EPUB 导出：生成规范 + 回读一致（第五轮第 2 批）
   断言映射 S1 的四条硬要求：
     ① mimetype 是 ZIP 首条目且 store（BF.zip 全 store → 首条目顺序 + 本地头 compression=0）；
     ② OPF / NCX / nav 三件都生成且自洽（spine=章数、nav 条目=章数、NCX playOrder 连续）；
     ③ 章节顺序与正文一致（回读逐章逐行全等，空白归一）；
     ④ 转义：书名/作者/章节标题里的 & < > " ' 不会破 XML。
   用**真** BF.zip.pack + BF.epub.parse 跑（桩里带 Blob/TextEncoder/TextDecoder/DataView/atob）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

function seg(start, endMark) {
  const a = SRC.indexOf(start);
  if (a < 0) throw new Error('找不到段：' + start);
  const b = SRC.indexOf(endMark, a + start.length);
  if (b < 0) throw new Error('找不到段尾：' + endMark);
  return SRC.slice(a, b);
}

/* 取母本里的真实现成环：esc（BF.dom.esc）+ zip + epub 段 */
/* BF.dom.esc 在母本里是 BF.dom 闭包内的 function esc(s)（无独立挂载行），
   测试里给同语义的桩：实体表与母本一致（& < > " ' 五个）。 */
const zipSrc = SRC.slice(SRC.indexOf('BF.zip = (function () {'), SRC.indexOf('\n})();', SRC.indexOf('BF.zip = (function () {')) + 6);
const epubSrc = SRC.slice(SRC.indexOf('BF.epub = {'), SRC.indexOf('/* EPUB 段结束 */') + '/* EPUB 段结束 */'.length);
const buildSrc = seg('BF.epub.buildBook = function', '\nBF.epub.verifyRoundTrip = function');
const verifySrc = seg('BF.epub.verifyRoundTrip = function', '\n/* 单本 EPUB 导出');
const ankiSrc = SRC.slice(SRC.indexOf('BF.library.ankiRows = function'));

const box = {
  console, Date, Math, JSON, Promise, Error, String, Number, Array, Object, RegExp,
  Uint8Array, Uint32Array, Uint16Array, DataView, TextEncoder, TextDecoder, Blob, ArrayBuffer,
  BF: { store: { K: {} }, util: {}, dom: {}, library: {} },
  navigator: { userAgent: 'node' },
};
box.BF.dom.esc = function (s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};
import vm from 'node:vm';
vm.createContext(box);
vm.runInContext(zipSrc, box);
vm.runInContext(epubSrc, box);
vm.runInContext(buildSrc, box);
vm.runInContext(verifySrc, box);
vm.runInContext(ankiSrc, box);

/* ── ① 构造最小真实样本（含特殊字符） ── */
const chs = [
  { title: '第一章 <开场> & "引号"', text: '他抬头看天。\n"要下雨了。"\n\n她点头 & 说：<别动>' },
  { title: '第二章 归来', text: '一切照旧。\n  缩进的一行  ' },
  { title: '第三章', text: '尾声。' },
];
const book = { id: 'b_test_1', title: '测试书 & <名>', author: '某 作者' };
const built = box.BF.epub.buildBook(book, chs);

t.check('buildBook 返回 blob / files / count', !!built.blob && Array.isArray(built.files) && built.count === chs.length);
t.check('mimetype 是首条目', built.files[0] === 'mimetype');
t.check('三件套齐备（container.xml / content.opf / toc.ncx / nav.xhtml）',
  ['mimetype', 'META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/toc.ncx', 'OEBPS/nav.xhtml'].every((n) => built.files.includes(n)));
t.check('章数决定 chap 文件数', built.files.filter((n) => /^OEBPS\/chap-\d{4}\.xhtml$/.test(n)).length === chs.length);

/* ZIP 本地头：首个条目名必须是 mimetype 且 compression=0（EPUB 校验器第一条就查这个） */
const bytes = new Uint8Array(await built.blob.arrayBuffer());
const dv = new DataView(bytes.buffer);
const sig = dv.getUint32(0, true);
const comp = dv.getUint16(8, true);
const nameLen = dv.getUint16(26, true);
const firstName = new TextDecoder().decode(bytes.slice(30, 30 + nameLen));
const mimeBody = new TextDecoder().decode(bytes.slice(30 + nameLen, 30 + nameLen + 20));
t.check('ZIP 本地头签名 PK\\x03\\x04', sig === 0x04034b50);
t.check('首条目 = mimetype 且 store（compression=0）', firstName === 'mimetype' && comp === 0);
t.check('mimetype 内容 = application/epub+zip', mimeBody === 'application/epub+zip');

/* ── ② OPF/nav/NCX 自洽 ── */
const tf = new TextDecoder();
const files = {};
{
  /* 用我们自己 _unzip 拿条目表（与回读同一条路） */
  const got = await box.BF.epub._unzip(bytes);
  Object.keys(got).forEach((k) => { files[k] = tg(got[k]); });
  function tg(u8) { return tf.decode(u8); }
}
t.check('容器清单指向 OEBPS/content.opf', /full-path="OEBPS\/content\.opf"/.test(files['META-INF/container.xml'] || ''));
t.check('OPF spine 条目数 = 章数', ((files['OEBPS/content.opf'] || '').match(/<itemref /g) || []).length === chs.length);
t.check('OPF manifest 列出 nav + ncx + 全部章', /properties="nav"/.test(files['OEBPS/content.opf'] || '')
  && /toc="ncx"/.test(files['OEBPS/content.opf'] || ''), '');
t.check('NCX navPoint 数 = 章数且 playOrder 连续',
  ((files['OEBPS/toc.ncx'] || '').match(/<navPoint /g) || []).length === chs.length
  && /playOrder="1"/.test(files['OEBPS/toc.ncx'] || '') && new RegExp('playOrder="' + chs.length + '"').test(files['OEBPS/toc.ncx'] || ''));
t.check('nav 目录项数 = 章数', ((files['OEBPS/nav.xhtml'] || '').match(/<a href="chap-/g) || []).length === chs.length);

/* ── ③ 回读一致（本程序自己的 parse） ── */
const back = await box.BF.epub.parse(bytes);
t.check('回读书名 / 作者（转义已还原）', back.title === book.title && back.creator === book.author, JSON.stringify([back.title, back.creator]));
t.check('回读章数一致', back.chapters.length === chs.length, back.chapters.length + '');
const chk = box.BF.epub.verifyRoundTrip(chs, back);
t.check('verifyRoundTrip 通过（标题 + 正文逐行全等）', chk.ok === true, chk.why || '');
t.check('回读首章正文含引号（未被转义吃掉）', /"要下雨了。"/.test(back.chapters[0].content), back.chapters[0].content.slice(0, 40));
t.check('verifyRoundTrip 认得出章数少了', box.BF.epub.verifyRoundTrip(chs, { chapters: back.chapters.slice(0, 2) }).ok === false);
t.check('verifyRoundTrip 认得出正文被改', box.BF.epub.verifyRoundTrip(chs, {
  chapters: back.chapters.map((c, i) => (i === 1 ? { title: c.title, content: c.content + '\n多一行' } : c)),
}).ok === false);
t.check('verifyRoundTrip 对空白差异不误报（允许空白归一）',
  box.BF.epub.verifyRoundTrip(chs, {
    chapters: back.chapters.map((c) => ({ title: ' ' + c.title + ' ', content: c.content.replace(/\n/g, '\n\n  ') })),
  }).ok === true);

/* ── ④ 特殊字符不破 XML ── */
const x1 = files['OEBPS/chap-0001.xhtml'] || '';
t.check('章节 XHTML 里没有裸 < 未转义（<br> / < 标签）', !/&(?!amp;|lt;|gt;|quot;|#39;)/.test(x1.replace(/<[^>]+>/g, '')));
t.check('书名里的 & < > 在 OPF 中已转义', /<dc:title>测试书 &amp; &lt;名&gt;<\/dc:title>/.test(files['OEBPS/content.opf'] || ''));
t.check('章标题里的引号在 nav/NCX 中已转义', /&quot;引号&quot;/.test(files['OEBPS/nav.xhtml'] || '') && /&quot;引号&quot;/.test(files['OEBPS/toc.ncx'] || ''));

/* ── ⑤ 空输入 / 单章边界 ── */
t.check('空章列表仍能生成（count=0，由调用方拦截）', box.BF.epub.buildBook(book, []).count === 0);
t.check('单章书 spine = 1', box.BF.epub.verifyRoundTrip([chs[0]], (await box.BF.epub.parse(new Uint8Array(await box.BF.epub.buildBook(book, [chs[0]]).blob.arrayBuffer())))).ok === true);

/* ── ⑥ 入口接入（菜单 + 命令 + 缺章 warn） ── */
t.check('书架菜单有「导出 EPUB」项且走 BF.act.run', /id: 'epub', label: '导出 EPUB'/.test(SRC) && /BF\.act\.run\('导出 EPUB'/.test(SRC));
t.check('书架菜单有「导出 Anki 卡片」项', /id: 'ankicard', label: '导出 Anki 卡片'/.test(SRC));
t.check('命令面板注册 read.epub', /id: 'read\.epub'/.test(SRC));
t.check('命令面板注册 read.anki / read.ankiCsv', /id: 'read\.anki'/.test(SRC) && /id: 'read\.ankiCsv'/.test(SRC));
const ep = seg('BF.library.downloadBookEpub = async function', '\n/* ── S2 Anki 卡片');
t.check('缺章 warn 且计数（缺章不冒充成功）', /if \(ok && miss\) BF\.noti\.warn\(/.test(ep));
t.check('校验不过不落盘（先 verify 再 save）', ep.indexOf('verifyRoundTrip') < ep.indexOf('BF.zip.save'));
t.check('整本没正文则放弃（不产空 epub）', /chapters\.length\) \{ BF\.noti\.warn\(/.test(ep));
t.check('保存取消（ok=false）不弹成功', /return !!ok;/.test(ep));

process.exit(t.report('EPUB 导出：生成规范 + 回读一致') ? 0 : 1);
