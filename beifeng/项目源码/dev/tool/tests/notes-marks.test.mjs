/* 笔记标注管理中改进组（轮10）—— 便签按章分组 / 标注筛选 chips /
   HTML 导出(打印即 PDF) / 导出入口与帮助文案 / 筛选后索引同步防错位。
   静态锁改动点 + 可执行桩验分组与筛选纯逻辑。只读母本。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML } from '../patch.mjs';
import fs from 'node:fs';

const SRC = readMaster(TXT);
const CSS = fs.readFileSync(HTML, 'utf8');   /* CSS 内联在 HTML 成品里，与 TXT 同源 */
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf(b, i + a.length)); };

/* ── 静态：便签按章分组（157.js） ── */
const notes = between('BF.notes = (function () {', '\n/* ===');
t.check('便签: _groupBy 视图态默认 time', /let _groupBy = 'time'/.test(notes));
t.check('便签: 按章分桶按 chapterIdx', /n\.chapterIdx != null.*第.*章/.test(notes));
t.check('便签: 无章归「其他」不编造', /'其他'/.test(notes) && /n\.chapterIdx != null/.test(notes));
t.check('便签: 分组标题项 __group', /n\.__group/.test(notes) && /__group:\s*k/.test(notes));
t.check('便签: 按章排序「其他」沉底', /a === '其他'.*return 1/.test(notes));
t.check('便签: 按时间档保持原顺序', /_groupBy === 'chapter'\s*\n?\s*\?.*: list/.test(notes) || /: list;\s*$/m.test(notes));
t.check('便签: 分组切换按钮 data-bn-group', /data-bn-group="time"/.test(notes) && /data-bn-group="chapter"/.test(notes));
t.check('便签: 分组点击事件改 _groupBy', /_groupBy = b\.getAttribute\('data-bn-group'\)/.test(notes));
t.check('便签: sticky 分组标题', /data-bn-grouphead/.test(notes) && /position:sticky/.test(notes));

/* ── 静态：HTML 笔记导出（148.js） ── */
const exp = between('BF.enh.exportNotes = function (fmt) {', '\n};');
t.check('导出: html 分支存在', /fmt === 'html'/.test(exp));
t.check('导出: DOCTYPE + lang zh-CN', /<!DOCTYPE html><html lang="zh-CN">/.test(exp));
t.check('导出: @media print 打印友好', /@media print/.test(exp));
t.check('导出: 文本全走 BF.dom.esc', /_e\(h\.text/.test(exp) && /_e\(title\)/.test(exp));
t.check('导出: html MIME text/html', /'text\/html;charset=utf-8'/.test(exp));
t.check('导出: 无 CSS 令牌谎报兜底（改系统字体）', !/var\(--sans/.test(exp) && /system-ui,sans-serif/.test(exp));
t.check('导出: 空类占位（无划线/书签/便签）', /class="none"/.test(exp));

/* ── 静态：导出入口/help 文案同步（163/116） ── */
const more = between('BF.uiMenu = (function () {', '\n/* ===');
t.check('菜单: noteHtml 导出入口', /data-export-notes="html"/.test(more) && /noteHtml/.test(more));
t.check('帮助: exportNotes 增加 html', /exportNotes\(md\/csv\/html\/w3c\)/.test(SRC));

/* ── 静态：标注筛选 chips（079.js） ── */
const marks = between('BF.reader.renderMarks = function (c) {', '\n};');
t.check('标注: 筛选态挂 BF.reader._marksFilter', /BF\.reader\._marksFilter \|\| 'all'/.test(marks));
t.check('标注: 四类 chip 由 kinds 生成', /\['hl', '划线'/.test(marks) && /\['bm', '书签'/.test(marks) && /\['voc', '生词'/.test(marks) && /\['note', '便签'/.test(marks));
t.check('标注: data-marks-filter="all"', /data-marks-filter="all"/.test(marks));
t.check('标注: shown 由筛选态过滤', /const shown = _mf === 'all' \? items : items\.filter/.test(marks));
t.check('标注: 渲染基于 shown 非 items', /const rows = shown\.map/.test(marks));
t.check('标注: 跳原文索引取 shown', /shown\[parseInt\(btn\.dataset\.marksGoto/.test(marks));
t.check('标注: 问 AI 索引取 shown', /shown\[parseInt\(btn\.dataset\.marksAsk/.test(marks));
t.check('标注: 筛选点击重绘', /BF\.reader\._marksFilter =/.test(marks) && /BF\.reader\.renderMarks\(c\)/.test(marks));
t.check('标注: 显示 X/Y 计数', /shown\.length \+ ' \/ ' \+ total/.test(marks));
t.check('标注: 空筛选提示', /emptyFiltered/.test(marks) && /该分类暂无标注/.test(marks));
t.check('标注 CSS: .marks-bar / .marks-filter', /\.marks-bar\s*\{/.test(CSS) && /\.marks-filter\.on\s*\{/.test(CSS));

/* ── 可执行桩：便签按章分组纯逻辑 ── */
function groupByChapter(list) {
  const buckets = {};
  list.forEach(function (n) {
    const k = n.chapterIdx != null ? ('第' + (n.chapterIdx + 1) + '章') : '其他';
    (buckets[k] = buckets[k] || []).push(n);
  });
  const keys = Object.keys(buckets).sort(function (a, b) {
    if (a === '其他') return 1; if (b === '其他') return -1;
    const na = parseInt(a.replace(/\D/g, ''), 10) || 0, nb = parseInt(b.replace(/\D/g, ''), 10) || 0;
    return na - nb;
  });
  const seq = [];
  keys.forEach(function (k) { seq.push({ __group: k }); buckets[k].forEach(function (n) { seq.push(n); }); });
  return seq;
}
const gList = [
  { id: 'a', chapterIdx: 2 }, { id: 'b', chapterIdx: 0 },
  { id: 'c', chapterIdx: 2 }, { id: 'd' }, { id: 'e', chapterIdx: 1 },
];
const gSeq = groupByChapter(gList);
const gHeads = gSeq.filter(x => x.__group).map(x => x.__group);
t.check('分组桩: 章号升序且其他沉底', gHeads.join(',') === '第1章,第2章,第3章,其他');
t.check('分组桩: 其他沉底', gSeq[gSeq.length - 2].__group === '其他' && gSeq[gSeq.length - 1].id === 'd');
t.check('分组桩: 同章条目聚拢', (function () {
  const i3 = gSeq.findIndex(x => x.__group === '第3章');
  return gSeq[i3 + 1].id === 'a' && gSeq[i3 + 2].id === 'c';
})());
t.check('分组桩: 分组头与条目数守恒', gSeq.filter(x => x.__group).length === 4 && gSeq.filter(x => x.id).length === 5);
t.check('分组桩: 空列表零产出', groupByChapter([]).length === 0);

/* ── 可执行桩：标注筛选 + 索引同步 ── */
function filterShown(items, mf) {
  const shown = mf === 'all' ? items.slice() : items.filter(function (it) { return it.kind === mf; });
  shown.sort(function (a, b2) { return (b2.t || 0) - (a.t || 0); });
  return shown;
}
const annItems = [
  { kind: 'hl', t: 100, text: '划线甲' },
  { kind: 'note', t: 300, text: '便签乙' },
  { kind: 'hl', t: 200, text: '划线丙' },
  { kind: 'bm', t: 150, text: '书签丁' },
];
const allShown = filterShown(annItems, 'all');
t.check('筛选桩: all 全量按时间倒序', allShown.length === 4 && allShown[0].text === '便签乙' && allShown[3].text === '划线甲');
const hlShown = filterShown(annItems, 'hl');
t.check('筛选桩: hl 只留划线且倒序', hlShown.length === 2 && hlShown[0].text === '划线丙' && hlShown[1].text === '划线甲');
t.check('筛选桩: 索引同步——shown[1] 对应筛选后第2条', hlShown[1] === annItems[0]);
t.check('筛选桩: 若误用 items[1] 会是书签（错位证据）', annItems[1].kind === 'note' && annItems[1].text === '便签乙');
t.check('筛选桩: 空分类返回空', filterShown(annItems, 'voc').length === 0);

/* ── 可执行桩：HTML 导出转义 ── */
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
const evil = "甲<b>&\"乙'";
const escaped = esc(evil);
t.check('HTML桩: 尖括号与 & 转义', /&lt;b&gt;/.test(escaped) && /&amp;/.test(escaped));
t.check('HTML桩: 引号转义', /&quot;/.test(escaped) && /&#39;/.test(escaped));

t.report('笔记标注管理中改进组（轮10）');
