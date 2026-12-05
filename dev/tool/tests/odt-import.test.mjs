/* ODT 新格式导入（轮7）—— 参照 foliate-js 格式模块化接口自写实现，零依赖。
   构造 store-zip 的 ODT，验 sniff / zipKind / parse（正则回退路径），
   并确认格式提示四处一致。只读母本/成品。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';

const SRC = readMaster(TXT);
const HTMLSRC = fs.readFileSync(HTML, 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); const j = SRC.indexOf(b, i + a.length); return j > i ? SRC.slice(i, j) : SRC.slice(i, i + 5000); };
const enc = (s) => new TextEncoder().encode(s);

/* ── 静态：注册与格式提示 ── */
const fmtHead = between('BF.fmt = {', 'zipKind: function');
t.check('注册: order 含 odt 且在 epub 前', /'docx', 'odt', 'cbz', 'fb2', 'epub'/.test(fmtHead));
t.check('注册: labels 含 odt', /odt:\s*'ODT'/.test(fmtHead));
const zipKind = between('zipKind: function (buf)', 'sniff: function (buf, name)');
t.check('zipKind: content.xml 认 odt', /nm === 'content.xml'/.test(zipKind) && /return 'odt'/.test(zipKind));
t.check('格式提示: FORMAT_HINT 派生含 ODT', /odt-import|ODT/.test(SRC) && /FORMAT_HINT = \(function \(\)/.test(SRC) && /\['ODT', \['odt'\]\]/.test(SRC));
t.check('格式提示: accept 含 .odt', /accept="[^"]*\.odt/.test(fs.readFileSync(path.join(ROOT, 'src', 'index.template.html'), 'utf8')));
t.check('格式提示: 拖放提示含 ODT', /DOCX \/ ODT/.test(SRC));
t.check('格式提示: 帮助含 ODT', /DOCX \/ ODT \/ HTML/.test(SRC));

/* ── 可执行桩：BF.odt + BF.fmt ── */
const vm = await import('node:vm');
const odtBlock = between('BF.odt = {', '/* ODT 段结束');
const fmtObj = between('BF.fmt = {', '/* 导入格式注册表 段结束');

/* 简化 unzip：store(0) 直接返回 {name: Uint8Array}；测试 zip 全 store。 */
const simpleUnzip = `BF.epub = { _unzip: async function(bytes){
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let eocd=-1; for(let i=bytes.length-22;i>=0;i--){ if(dv.getUint32(i,true)===0x06054b50){eocd=i;break;} }
  const count=dv.getUint16(eocd+10,true); let p=dv.getUint32(eocd+16,true); const td=new TextDecoder(); const files={};
  for(let n=0;n<count;n++){ const method=dv.getUint16(p+10,true); const csize=dv.getUint32(p+20,true);
    const nl=dv.getUint16(p+28,true); const xl=dv.getUint16(p+30,true); const cl=dv.getUint16(p+32,true);
    const lho=dv.getUint32(p+42,true); const name=td.decode(bytes.subarray(p+46,p+46+nl));
    const start=lho+30+dv.getUint16(lho+26,true)+dv.getUint16(lho+28,true);
    files[name]=bytes.subarray(start,start+csize); p+=46+nl+xl+cl; }
  return files; } };`;
const sb = vm.createContext({ BF: {}, console, TextDecoder, TextEncoder, DataView, Uint8Array, String, Number, Error, RegExp, Promise });
vm.runInContext(simpleUnzip, sb, { filename: 'unzip' });
vm.runInContext(odtBlock, sb, { filename: 'odt' });
vm.runInContext(fmtObj, sb, { filename: 'fmt' });
const ODT = sb.BF.odt, FMT = sb.BF.fmt;

/* makeZip（同 zip-sniff.test.mjs） */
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
    local.set(nb, 30); local.set(db, 30 + nb.length); locals.push(local);
    const cen = new Uint8Array(46 + nb.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint32(20, db.length, true); cv.setUint32(24, db.length, true);
    cv.setUint16(28, nb.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
    cv.setUint32(42, offset, true); cen.set(nb, 46); centrals.push(cen);
    offset += local.length;
  });
  const centralSize = centrals.reduce((a, c) => a + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + 22);
  let p = 0;
  locals.forEach(l => { out.set(l, p); p += l.length; });
  centrals.forEach(c => { out.set(c, p); p += c.length; });
  out.set(eocd, p);
  return out;
}

const CONTENT = `<?xml version="1.0"?><office:document-content xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:text>` +
  `<text:h>第一章 初见</text:h><text:p>他走进房间，看见月光。</text:p><text:p>第二段落在此。</text:p>` +
  `<text:h>第二章 远行</text:h><text:p>第二天启程，走向远方。</text:p>` +
  `</office:text></office:body></office:document-content>`;
const odtZip = makeZip([['mimetype', 'application/vnd.oasis.opendocument.text'], ['content.xml', CONTENT], ['META-INF/manifest.xml', 'x']]);

/* sniff */
t.check('ODT: .odt 扩展名识别', ODT.sniff(enc('x'), 'book.odt') === true);
t.check('ODT: mimetype 串识别（无扩展名）', ODT.sniff(odtZip, 'noext') === true);
t.check('ODT: 普通 txt 不误认', ODT.sniff(enc('hello'), 'a.txt') === false);
t.check('fmt.sniff: .odt 分流', FMT.sniff(odtZip, 'book.odt') === 'odt');
t.check('fmt.zipKind: 无扩展名 ODT 认出', FMT.zipKind(odtZip) === 'odt');

/* parse（无 DOMParser 走正则回退） */
const parsed = await ODT.parse(odtZip);
t.check('ODT: 抽两章', parsed.chapters.length === 2, JSON.stringify(parsed.chapters.map(c => c.title)));
t.check('ODT: 章标题正确', parsed.chapters[0].title === '第一章 初见' && parsed.chapters[1].title === '第二章 远行');
t.check('ODT: 段落并入本章', /月光/.test(parsed.chapters[0].content) && /第二段落/.test(parsed.chapters[0].content));
t.check('ODT: 章间不串', !/远方/.test(parsed.chapters[0].content));
t.check('ODT: 缺 content.xml 报错', await ODT.parse(makeZip([['mimetype', 'x']])).then(() => false).catch(() => true));

t.report('ODT 新格式导入（轮7）');
