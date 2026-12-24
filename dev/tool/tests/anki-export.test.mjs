/* S2 Anki 卡片导出（第五轮第 2 批）
   锁住四件事：
     ① 三类数据（划线 / 划线批注 / 便签）都能成卡片，且带出处（书名 · 章号 · 前后文）；
     ② 字段转义复用 BF.exportBlob.tsvField / csvField —— tab 不错列、换行不截断、HTML 被转义、
        公式前缀被中和（Anki 会把字段按 HTML 渲染，`<img onerror>` 会在别人机器上执行）；
     ③ 空数据给明确提示，不生成 0 条的空文件；导出前有「条数摘要」；
     ④ 与 078.js 的 JSON 全量备份同一组存储表，本段只读不写（静态断言）。 */
import vm from 'node:vm';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* ── 取母本实现：BF.exportBlob（含 csvField / tsvField）+ 本批 Anki 段 ── */
const expSrc = SRC.slice(SRC.indexOf('BF.exportBlob = function'), SRC.indexOf('BF.library.downloadBook = async function'));
const ankiSrc = SRC.slice(SRC.indexOf('BF.library.ankiRows = function'));

const captured = [];
const notis = [];
const store = {
  BOOKS_META: 'books_meta', HIGHLIGHTS: 'highlights', NOTES: 'notes', BOOKMARKS: 'bookmarks', VOCAB: 'vocab',
};
let DATA = {};
const box = {
  console, Date, Math, JSON, Promise, Error, String, Number, Array, Object, RegExp, Blob, TextEncoder,
  BF: {
    store: { K: store, lsGetArray: (k) => DATA[k] || [] },
    dom: { esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;') },
    download: async (fn, blob) => {
      let text = ''; try { text = await blob.text(); } catch (e) {}
      let head = []; try { head = Array.from(new Uint8Array(await blob.arrayBuffer()).slice(0, 3)); } catch (e2) {}
      captured.push({ fn, text, mime: blob.type, head });
      return true;
    },
    noti: {
      info: (m, o) => notis.push(['info', m, o]), warn: (m) => notis.push(['warn', m]),
      success: (m) => notis.push(['success', m]), error: (m) => notis.push(['error', m]),
    },
    err: { report: (w, e) => notis.push(['err', w, String(e && e.message)]) },
    sanitizeFilename: (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '_'),
    library: {},
  },
};
vm.createContext(box);
vm.runInContext(expSrc, box);
vm.runInContext(ankiSrc, box);

const A = box.BF.library;

/* ── ① 构造数据（含需要转义的字符） ── */
DATA = {
  books_meta: [{ id: 'b1', title: '测试书<1>' }],
  highlights: [
    { id: 'h1', bookId: 'b1', chapterIdx: 2, text: '他抬头看天。', note: '批注里有\ttab 和\n换行', created: 100,
      loc: { si: 3, so: 4, text: '他抬头看天。', before: '前文二十字', after: '后文片段', len: 6 } },
    { id: 'h2', bookId: 'b1', chapterIdx: 0, text: '<img src=x onerror=alert(1)>', note: '', created: 200 },
    { id: 'h3', bookId: 'b9', chapterIdx: 1, text: '另一本书的划线', note: '', created: 300 },
  ],
  notes: [
    { id: 'n1', bookId: 'b1', chapterIdx: 1, text: '便签：这里是读书想法', created: 150 },
    { id: 'n2', bookId: 'b6', text: '无章号的便签', created: 50 },
  ],
};

const r1 = A.ankiRows('b1');
t.check('按书过滤：b1 得 2 划线 + 1 便签', r1.hl === 2 && r1.note === 1 && r1.total === 3, JSON.stringify({ hl: r1.hl, note: r1.note }));
t.check('每行三列（正/背/出处）齐备', r1.rows.every((r) => typeof r.front === 'string' && typeof r.back === 'string' && typeof r.source === 'string'));
const h1 = r1.rows.find((r) => r.front === '他抬头看天。');
t.check('划线批注进「背面」', h1 && h1.back.indexOf('批注里有') === 0);
t.check('出处含书名 + 章号（chapterIdx+1）', h1 && h1.source.indexOf('测试书<1>') === 0 && h1.source.indexOf('第 3 章') > 0, h1 && h1.source);
t.check('出处带前后文（loc.before / after）', h1 && h1.source.indexOf('前文二十字') > 0 && h1.source.indexOf('后文片段') > 0, h1 && h1.source);
t.check('无批注的划线背面留空（不编造）', r1.rows.find((r) => r.front.indexOf('<img') === 0).back === '');
t.check('便签成卡：正面=便签正文，背面留空', r1.rows.some((r) => r.kind === 'note' && r.front === '便签：这里是读书想法' && r.back === ''));
const rAll = A.ankiRows(null);
t.check('不限书时合并全部（含另一本书与无章号便签）', rAll.total === 5 && rAll.rows.some((r) => r.front === '另一本书的划线'), String(rAll.total));
t.check('无章号的便签出处不含「第 N 章」', rAll.rows.find((r) => r.front === '无章号的便签').source === '测试书<1>' || !/第 \d+ 章/.test(rAll.rows.find((r) => r.front === '无章号的便签').source), rAll.rows.find((r) => r.front === '无章号的便签').source);
t.check('未知书籍的划线出处回落「未知书籍」', /^未知书籍/.test(rAll.rows.find((r) => r.front === '另一本书的划线').source));

/* ── ② TSV 导出：字段转义 ── */
captured.length = 0; notis.length = 0;
const okT = await A.exportAnkiCards('b1');
const tsv = captured[0];
const lines = tsv.text.split('\r\n').filter(Boolean);
t.check('TSV 写出 3 行（无表头行，Anki 直接映射两/三列）', okT === true && lines.length === 3, String(lines.length));
t.check('TSV 每行 2 个制表符（三列不错列）', lines.every((l) => (l.split('\t').length - 1) === 2));
const tsvH1 = lines.find((l) => l.indexOf('他抬头看天。') === 0);
t.check('字段内 tab 转空格（不错列）', tsvH1.indexOf('批注里有 tab 和') > 0, tsvH1);
t.check('字段内换行转 <br/>（不截断记录）', tsvH1.indexOf('<br/>') > 0);
t.check('HTML 被转义：<img … onerror> 变成 &lt;img …', lines.some((l) => l.indexOf('&lt;img') === 0), lines.find((l) => l.indexOf('img') >= 0));
t.check('书名里的 < > 在出处列被转义', tsvH1.indexOf('测试书&lt;1&gt;') > 0);
t.check('mime = text/tab-separated-values', /tab-separated-values/.test(tsv.mime));
t.check('文件名 = <书名>_Anki.tsv', /_Anki\.tsv$/.test(tsv.fn), tsv.fn);
t.check('导出前有「条数摘要」（silent 不进历史）', notis.some((n) => /准备导出 3 张卡片（划线 2 \/ 便签 1）/.test(n[1]) && n[2] && n[2].silent === true));
t.check('成功后回执带条数', notis.some((n) => n[0] === 'success' && /3 张卡片/.test(n[1])));

/* ── ③ CSV 导出：引号倍增 + BOM + 公式中和 ── */
captured.length = 0; notis.length = 0;
DATA.highlights.push({ id: 'h4', bookId: 'b1', chapterIdx: 0, text: '=CMD("calc")', note: '有"引号"的批注', created: 400 });
const okC = await A.exportAnkiCards('b1', { csv: true });
const csv = captured[0];
t.check('CSV 写出 4 行', okC === true && csv.text.trim().split('\r\n').length === 4, String(csv.text.split('\r\n').length));
/* 按字节判 BOM：Blob.text() 按规范会吃掉 UTF-8 BOM，拿 text 判会假阴 */
t.check('CSV 带 BOM（EF BB BF，Excel 打开不乱码）', csv.head.join(',') === '239,187,191', csv.head.join(','));
t.check('CSV 字段内引号倍增', /"有""引号""的批注"/.test(csv.text), csv.text.slice(0, 200));
t.check('CSV 公式前缀被中和（= 开头前加单引号）', /"'=CMD\(""calc""\)"/.test(csv.text) || /'=CMD/.test(csv.text), csv.text);
t.check('CSV 文件名 .csv', /_Anki\.csv$/.test(csv.fn));

/* ── ④ 空数据：明确提示、不产生空文件 ── */
captured.length = 0; notis.length = 0;
const okEmpty = await A.exportAnkiCards('b_empty');
t.check('空数据返回 false 且不写文件', okEmpty === false && captured.length === 0);
t.check('空数据给明确提示（不是空文件）', notis.some((n) => n[0] === 'warn' && /还没有划线或便签/.test(n[1])), JSON.stringify(notis));

/* ── ⑤ 保存被取消时不谎报成功 ── */
box.BF.download = async () => false;
notis.length = 0;
const okCancel = await A.exportAnkiCards('b1');
t.check('取消保存（download=false）时不弹成功回执', okCancel === false && !notis.some((n) => n[0] === 'success'), JSON.stringify(notis));

/* ── ⑥ 不改 078.js 的 JSON 全量备份 / 只读存储 ── */
t.check('Anki 段不写存储（无 setCritical / mutate / lsSet）', !/setCritical|\.mutate\(|lsSet\(/.test(ankiSrc));
t.check('078.js 的 JSON 导出/导入仍在（本批未动）', /buildW3C|exportAnnotations|importAnnotations/.test(SRC) && /_mergeNoDup/.test(SRC));
t.check('078.js 里仍包含 HIGHLIGHTS/NOTES 四类表（备份口径未变）', /ok\.hl = _mergeNoDup\(K\.HIGHLIGHTS/.test(SRC) && /ok\.note = _mergeNoDup\(K\.NOTES/.test(SRC));
t.check('导出复用 exportBlob.tsvField / csvField（不另造第二套转义）', /BF\.exportBlob\.tsvField/.test(ankiSrc) && /BF\.exportBlob\.csvField/.test(ankiSrc));

process.exit(t.report('Anki 卡片导出（TSV / CSV）') ? 0 : 1);
