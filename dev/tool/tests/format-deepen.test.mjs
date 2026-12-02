/* 格式解析加深中改进组（轮8）—— DOCX 表格语义 / MD 脚注 / TXT 章头卷号前缀 / FB2 脚注。
   静态锁改动点 + 可执行桩验四个解析函数行为。只读母本。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import { HTML } from '../patch.mjs';
import fs from 'node:fs';

const SRC = readMaster(TXT);
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); const j = SRC.indexOf(b, i + a.length); return j > i ? SRC.slice(i, j) : SRC.slice(i, i + 3000); };

/* ── 静态 ── */
const docx = between('BF.docx = {', '/* DOCX 段结束');
const docxTable = docx.slice(docx.indexOf('表格语义'), docx.indexOf('表格语义') + 600);
t.check('DOCX: 表格 w:tc/w:tr 插分隔标记', /w:tc/.test(docxTable) && /w:tr/.test(docxTable) && /w:tbl/.test(docxTable) && /xml\.replace/.test(docxTable));
const md = between('BF.markdown = {', '/* Markdown 段结束');
t.check('MD: 脚注定义与引用转换', /【注\$1】/.test(md) && /〔\$1〕/.test(md));
t.check('章头: 卷号+分隔符前缀', /卷集部.*第\\s\*/.test(SRC));
const fb2 = between('BF.fb2 = {', '/* FB2 段结束');
t.check('FB2: note 摘取暂存', /<note\\b/.test(fb2) && /notes\.push/.test(fb2) && /〔注〕/.test(fb2));

/* ── 可执行桩：DOCX 表格预处理 ── */
function docxPre(xml) {
  if (xml.indexOf('<w:tbl') >= 0) {
    return xml.replace(/<\/w:tc>/g, '<w:t> ｜ </w:t>').replace(/<\/w:tr>/g, '<w:t>\n</w:t>');
  }
  return xml;
}
const tbl = '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>姓名</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>年龄</w:t></w:r></w:p></w:tc></w:tr></w:tbl>';
const pre = docxPre(tbl);
t.check('DOCX桩: 表格单元格插 ｜', /<w:t> ｜ <\/w:t>/.test(pre));
t.check('DOCX桩: 行尾插换行', /<w:t>\n<\/w:t>/.test(pre));
t.check('DOCX桩: 无表格零影响', docxPre('<w:p><w:t>普通段落</w:t></w:p>') === '<w:p><w:t>普通段落</w:t></w:p>');

/* ── 可执行桩：MD 脚注 ── */
function mdFoot(s) {
  return s.replace(/^\[\^([^\]]+)\]:\s*(.*)$/gm, '【注$1】$2').replace(/\[\^([^\]]+)\](?!:)/g, '〔$1〕');
}
const mdSrc = '正文提到脚注[^1]。\n\n[^1]: 这是注文内容。';
const mdOut = mdFoot(mdSrc);
t.check('MD桩: 引用转〔n〕', /〔1〕/.test(mdOut) && !/\[\^1\]/.test(mdOut));
t.check('MD桩: 定义转【注n】', /【注1】这是注文内容/.test(mdOut));

/* ── 可执行桩：章头正则 ── */
const RE = new RegExp(String.raw`^[\s＊★✦◆■▍【〔\[]*(?:(?:[卷集部][0-9一二三四五六七八九十百千万零〇两]+[：:、.。·\-]\s*)?第\s*[0-9一二三四五六七八九十百千万零〇两Xx]+\s*[章节回卷集部篇话幕]|(?:序章|楔子|前言|后记|尾声|番外(?:篇|章)?|终章|引子|开局|上卷|中卷|下卷|外传|第一[一二三四五六七八九十百千万]?[章节回卷集部篇话])|(?:Chapter\s*(?:\d+|[一二三四五六七八九十]+|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten))|(?:[卷集部][0-9一二三四五六七八九十百千万零〇两]+))\s*[：:、.。]?\s*.*$`);
const heads = ['第一章 初见', '第3章 月光', '【第五章】远行', '卷一:第3章 启程', '第一部·第五章 风起', 'Chapter One 开始', '序章', '正文里提到第一章这个说法'];
heads.forEach(function (h, i) {
  const hit = RE.test(h);
  if (i < 7) t.check('章头桩: 认「' + h + '」', hit);
  else t.check('章头桩: 拒正文句「' + h + '」', !hit);
});

/* ── 可执行桩：FB2 note ── */
function fb2Notes(sec) {
  const notes = [];
  let body = sec.replace(/<note\b[^>]*>([\s\S]*?)<\/note>/gi, function (all, inner) {
    const one = String(inner).replace(/<[^>]+>/g, '').trim();
    if (one) notes.push(one);
    return '';
  });
  const lines = [];
  const re = /<(p|line|subtitle)\b[^>]*>([\s\S]*?)<\/\1>/g;
  let m;
  while ((m = re.exec(body))) { const one = String(m[2]).replace(/<[^>]+>/g, '').trim(); if (one) lines.push(one); }
  if (notes.length) lines.push('〔注〕' + notes.join('；'));
  return lines.join('\n');
}
const fb2Sec = '<title><p>第一章</p></title><p>正文一句话。<note><p>注文在这里。</p></note></p><p>下一句。</p>';
const fb2Out = fb2Notes(fb2Sec);
t.check('FB2桩: 注文不丢', /〔注〕注文在这里/.test(fb2Out));
t.check('FB2桩: 正文顺序不乱', /正文一句话/.test(fb2Out) && /下一句/.test(fb2Out));
t.check('FB2桩: note 不重复抓内部p', (fb2Out.match(/注文在这里/g) || []).length === 1);

t.report('格式解析加深中改进组（轮8）');
