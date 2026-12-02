/* 新格式 PDB/PRC + PDF 书签目录中改进组（轮14）——
   PDB/PRC（PalmDOC 纯文本，复用 MOBI 解析器）真实 fixture 解析 +
   PDF /Outlines 书签树提取与按书签分章。只读母本。 */
import vm from 'node:vm';
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT, HTML } from '../patch.mjs';
import fs from 'node:fs';

const SRC = readMaster(TXT);
const CSS = fs.readFileSync(HTML, 'utf8');
const t = makeTally();

/* ── 可执行环境：取出 MOBI 段（含 PDB 模块，因 PDB 追加在 MOBI 段结束标记前） ── */
const ctx = vm.createContext({
  BF: {}, console, JSON, Math, Date, Object, Array, String, Number, Boolean,
  RegExp, Error, Promise, Uint8Array, ArrayBuffer, DataView, TextDecoder,
  parseInt, parseFloat, isNaN, isFinite,
});
vm.runInContext('BF.epub = ' + extract(SRC, 'BF.epub = ', '/* EPUB 段结束 */'), ctx, { filename: 'epub' });
vm.runInContext('BF.mobi = ' + extract(SRC, 'BF.mobi = ', '/* MOBI 段结束 */'), ctx, { filename: 'mobi+pdb' });
const pdb = ctx.BF.pdb;

/* ── PalmDB fixture：头 78B + 记录表 + 每条记录（PalmDOC 头 + 正文记录） ── */
function buildPdb(name, type, records) {
  const head = Buffer.alloc(78);
  head.write(name, 0, 32, 'utf8');
  head.write(type, 60, 'ascii');
  head.writeUInt16BE(records.length, 76);
  const table = Buffer.alloc(records.length * 8);
  let off = 78 + records.length * 8;
  records.forEach(function (r, i) {
    table.writeUInt32BE(off, i * 8);
    off += r.length;
  });
  return Buffer.concat([head, table].concat(records));
}
function palmDocRec(compression, textRecCount, textRecords) {
  const h = Buffer.alloc(16);
  h.writeUInt16BE(compression, 0);
  h.writeUInt32BE(textRecords.join('').length, 4);
  h.writeUInt16BE(textRecCount, 8);
  h.writeUInt16BE(4096, 10);
  h.writeUInt16BE(0, 12); // encryption=0
  return [h].concat(textRecords);
}
/* 无压缩 PDB：正文是纯文本，含 < > 符号（验证不过 _html2Text，尖括号要保留） */
const plainText = '第一章 启程\n他看见 <光芒> 从东方升起。\n第二章 远行\n路途遥远 & 漫长。';
const pdbPlain = buildPdb('我的掌上书', 'TEXtREAd', palmDocRec(1, 2, [
  Buffer.from(plainText.slice(0, 20), 'utf8'),
  Buffer.from(plainText.slice(20), 'utf8'),
]));
/* 压缩 PDB（compression=2）：用 MOBI 的字面量编码 */
function litCompress(text) {
  const raw = Buffer.from(text, 'utf8');
  const out = [];
  for (let i = 0; i < raw.length; i += 8) { const c = raw.subarray(i, i + 8); out.push(c.length, ...c); }
  return Buffer.from(out);
}
const compText = '第一章春天来了。\n第二章夏天去了。';
const pdbComp = buildPdb('压缩书', 'TEXtREAd', palmDocRec(2, 2, [
  litCompress(compText.slice(0, 12)),
  litCompress(compText.slice(12)),
]));

let plainRes = null, compRes = null;
try {
  plainRes = await pdb.parse(new Uint8Array(pdbPlain));
  t.check('PDB桩: 无压缩纯文本解析成功', !!plainRes && !!plainRes.text);
  t.check('PDB桩: 尖括号保留（不过 html2Text）', plainRes.text.indexOf('<光芒>') >= 0);
  t.check('PDB桩: 书名取 PDB 库名', plainRes.title === '我的掌上书');
  t.check('PDB桩: 两段拼接完整', plainRes.text.indexOf('第一章') >= 0 && plainRes.text.indexOf('第二章') >= 0);
} catch (e) { t.check('PDB桩: 无压缩纯文本解析成功', false, e && e.message); }
try {
  compRes = await pdb.parse(new Uint8Array(pdbComp));
  t.check('PDB桩: PalmDOC 压缩解析成功', !!compRes && compRes.text.indexOf('第一章') >= 0 && compRes.text.indexOf('第二章') >= 0);
} catch (e) { t.check('PDB桩: PalmDOC 压缩解析成功', false, e && e.message); }
t.check('PDB桩: sniff 扩展名 .pdb', pdb.sniff(null, 'book.pdb') === true);
t.check('PDB桩: sniff 扩展名 .prc', pdb.sniff(null, 'book.prc') === true);
t.check('PDB桩: sniff 魔数 TEXtREAd', pdb.sniff(new Uint8Array(pdbPlain), 'x.bin') === true);
t.check('PDB桩: sniff 排除 .mobi', pdb.sniff(new Uint8Array(pdbPlain), 'x.mobi') === false);
const encBuf = buildPdb('enc', 'TEXtREAd', palmDocRec(1, 1, [Buffer.from('abc')]));
const encDv = new DataView(encBuf.buffer, encBuf.byteOffset, encBuf.byteLength);
encDv.setUint16(78 + 2 * 8 + 12, 1, false);   /* palmDocRec 生成 [头,正文] 两条记录 */
const encRejected = await pdb.parse(new Uint8Array(encBuf)).then(function () { return false; }, function (e) { return /加密/.test(e.message); });
t.check('PDB桩: 加密拒收', encRejected);

/* ── 静态：PDF /Outlines 注册 ── */
const pdf = extract(SRC, 'BF.pdf = ', '/* PDF 段结束 */');
t.check('PDF: _outlines 函数存在', /_outlines: function \(objects, rootBody, pageNums\)/.test(pdf));
t.check('PDF: 沿 /First→/Next 遍历', pdf.indexOf('/First\\s+') >= 0 && pdf.indexOf('/Next\\s+') >= 0);
t.check('PDF: 解析 /Dest 与 /D 目标页', /\/ \(?:Dest\|D\)/.test(pdf) || pdf.indexOf('(?:Dest|D)') >= 0);
t.check('PDF: 标题解转义与 hex', pdf.indexOf('FEFF') >= 0 && pdf.indexOf('\\\\([()\\\\])') >= 0);
t.check('PDF: 页对象号记录', /pageNums\.push\(String\(num\)\)/.test(pdf));
t.check('PDF: 文本页索引记录', /pageTextIdx\.push\(pIdx\)/.test(pdf));
t.check('PDF: 按书签切章', /uniq\[i\]\.title/.test(pdf) && /chapters\.push/.test(pdf));
t.check('PDF: 少于2书签退回统一分章', /valid\.length >= 2/.test(pdf) && /chapters = null/.test(pdf));
t.check('PDF: 返回 chapters 字段', /chapters: chapters/.test(pdf));

/* ── 静态：格式注册表 + accept ── */
t.check('注册: order 含 pdb 且在 mobi 前', /'epub', 'pdb', 'mobi'/.test(SRC));
t.check('注册: labels 含 PDB/PRC', /pdb: 'PDB\/PRC'/.test(SRC));
t.check('注册: fmtOfName 映射 pdb/prc', /pdb: 'PDB', prc: 'PDB'/.test(SRC));
t.check('accept: file-input 含 .pdb,.prc', /\.pdb,\.prc/.test(CSS));

/* ── 可执行桩：PDF 书签树提取（纯逻辑） ── */
function outlines(objects, rootBody, pageNums) {
  const out = [];
  try {
    const olM = rootBody && rootBody.match(/\/Outlines\s+(\d+)\s+\d+\s+R/);
    if (!olM) return out;
    const olBody = objects[olM[1]];
    if (!olBody) return out;
    const firstM = olBody.match(/\/First\s+(\d+)\s+\d+\s+R/);
    if (!firstM) return out;
    const pageIndex = {};
    pageNums.forEach(function (num, i) { pageIndex[num] = i; });
    let cur = firstM[1];
    const seen = {};
    for (let guard = 0; cur && !seen[cur] && guard < 500; guard++) {
      seen[cur] = 1;
      const body = objects[cur];
      if (!body) break;
      let title = '';
      const tm = body.match(/\/Title\s*\(((?:\\.|[^\\)])*)\)/);
      if (tm) title = tm[1].replace(/\\([()\\])/g, '$1').replace(/\\n/, ' ');
      let page = -1;
      const dm = body.match(/\/(?:Dest|D)\s*\[\s*(\d+)\s+\d+\s+R/);
      if (dm && pageIndex[dm[1]] !== undefined) page = pageIndex[dm[1]];
      if (title.trim()) out.push({ title: title.trim(), page: page });
      const nm = body.match(/\/Next\s+(\d+)\s+\d+\s+R/);
      cur = nm ? nm[1] : null;
    }
  } catch (e) {}
  return out;
}
const objects = {
  '1': '/Type /Catalog /Outlines 2 0 R /Pages 9 0 R',
  '2': '/First 3 0 R /Last 5 0 R /Count 3',
  '3': '/Title (第一章) /Dest [10 0 R /Fit] /Next 4 0 R',
  '4': '/Title (第二章) /Dest [11 0 R /Fit] /Next 5 0 R',
  '5': '/Title (第三章\\(终\\)) /Dest [12 0 R /Fit]',
};
const pageNums = ['10', '11', '12'];
const ol = outlines(objects, objects['1'], pageNums);
t.check('书签桩: 抽出3条', ol.length === 3);
t.check('书签桩: 页号映射', ol[0].page === 0 && ol[1].page === 1 && ol[2].page === 2);
t.check('书签桩: 标题反转义', ol[2].title === '第三章(终)');
t.check('书签桩: 无 Outlines 返回空', outlines(objects, '/Type /Catalog', pageNums).length === 0);
t.check('书签桩: 循环 Next 不死循环', (function () {
  const cyc = { '1': '/Outlines 2 0 R', '2': '/First 3 0 R', '3': '/Title (A) /Next 3 0 R' };
  return outlines(cyc, cyc['1'], ['10']).length === 1;
})());

/* ── 可执行桩：按书签切章 ── */
function splitByOutlines(pageTexts, pageTextIdx, valid) {
  const segOf = function (p) { let best = -1; for (let i = 0; i < pageTextIdx.length; i++) { if (pageTextIdx[i] <= p) best = i; else break; } return best; };
  const bounds = valid.map(function (o) { return { title: o.title, seg: segOf(o.page) }; }).filter(function (b) { return b.seg >= 0; });
  const uniq = [];
  for (const b of bounds) { if (!uniq.length || b.seg > uniq[uniq.length - 1].seg) uniq.push(b); }
  if (uniq.length < 2) return null;
  const chs = [];
  for (let i = 0; i < uniq.length; i++) {
    const from = uniq[i].seg, to = i + 1 < uniq.length ? uniq[i + 1].seg : pageTexts.length;
    chs.push({ title: uniq[i].title, content: pageTexts.slice(from, to).join('\n\n') });
  }
  return chs.filter(function (c) { return c.content; });
}
const pTexts = ['甲页', '乙页', '丙页', '丁页'];
const pIdx = [0, 1, 2, 3];
const chs = splitByOutlines(pTexts, pIdx, [{ title: '上', page: 0 }, { title: '下', page: 2 }]);
t.check('切章桩: 书签切成2章', chs.length === 2 && chs[0].title === '上' && chs[1].title === '下');
t.check('切章桩: 内容按页分配', chs[0].content === '甲页\n\n乙页' && chs[1].content === '丙页\n\n丁页');
t.check('切章桩: 单书签返回null', splitByOutlines(pTexts, pIdx, [{ title: '唯一', page: 0 }]) === null);

t.report('新格式 PDB/PRC + PDF 书签目录中改进组（轮14）');
