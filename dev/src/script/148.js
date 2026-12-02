/* ================= 笔记导出 CSV / MD ================= */
BF.enh.exportNotes = function (fmt) {
  fmt = fmt || 'md';
  /* W3C JSON-LD 标注导出走 BF.ann 统一实现
     （四类标注 + 三层锚点 + charOffset/color/status）；
     md/csv 由本函数渲染。 */
  if (fmt === 'w3c') { BF.ann.exportAnnotations(); return; }
  const b = BF.reader.state.book;
  if (!b) { BF.noti.warn('请先打开一本书'); return; }
  const hls = BF.store.lsGetArray(BF.store.K.HIGHLIGHTS, []).filter(x => x.bookId === b.id);
  const bms = BF.store.lsGetArray(BF.store.K.BOOKMARKS, []).filter(x => x.bookId === b.id);
  const notes = BF.store.lsGetArray(BF.store.K.NOTES, []).filter(x => x.bookId === b.id);
  /* 导出按正文顺序排：存储顺序是「添加时间」而非「章节位置」，对照阅读时
     划线/书签跳来跳去。稳定排序：同章内保持原添加顺序（JS 排序稳定）。 */
  const byCh = function (a, c) { return (a.chapterIdx || 0) - (c.chapterIdx || 0); };
  hls.sort(byCh); bms.sort(byCh); notes.sort(byCh);
  const _chap = function (n) { return '第' + ((n.chapterIdx || 0) + 1) + '章'; };
  const title = b.title;
  let out = '';
  if (fmt === 'csv') {
    /* 字段级转义（RFC 4180）：划线/备注文本含逗号/双引号/换行时
       用双引号包裹并倍增双引号，字段内换行才不会截断 CSV 记录
       （只转义双引号挡不住换行破行）。 */
    const _f = BF.exportBlob.csvField;
    out = '类型,章节,内容,备注\n';
    hls.forEach(h => { out += [_f('划线'), _f('第' + ((h.chapterIdx || 0) + 1) + '章'), _f(h.text || ''), _f(h.note || '')].join(',') + '\n'; });
    bms.forEach(m => { out += [_f('书签'), _f('第' + ((m.chapterIdx || 0) + 1) + '章'), _f(m.text || '位置书签'), _f('')].join(',') + '\n'; });
    /* 便签原来章节列留空：导出后无法定位到正文哪一章。有 chapterIdx 就补上，
       老便签无该字段时仍留空（不编造位置）。 */
    notes.forEach(n => { out += [_f('笔记'), _f(n.chapterIdx != null ? _chap(n) : ''), _f(n.text || ''), _f('')].join(',') + '\n'; });
  } else if (fmt === 'html') {
    /* HTML 导出（轮10）：浏览器打开即可「打印为 PDF」，给需要分享/归档的人一条路。
       纯静态、零依赖、转义全部走 BF.dom.esc；不内联花哨样式，打印样式用 @media print。 */
    const _e = BF.dom.esc;
    const li = function (arr, fn) { return arr.map(fn).join('') || '<li class="none">（无）</li>'; };
    out = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>' + _e(title) + ' · 笔记</title>' +
      '<style>body{font:15px/1.8 system-ui,sans-serif;max-width:780px;margin:40px auto;padding:0 20px;color:#222}h1{font-size:24px}h2{font-size:18px;margin-top:28px;border-bottom:1px solid #ddd;padding-bottom:6px}li{margin:6px 0}.none{color:#999}@media print{body{margin:0}}</style></head><body>' +
      '<h1>' + _e(title) + ' · 笔记</h1>' +
      '<h2>划线</h2><ul>' + li(hls, h => '<li>' + _e(_chap(h)) + '：' + _e(h.text || '') + (h.note ? '（' + _e(h.note) + '）' : '') + '</li>') + '</ul>' +
      '<h2>书签</h2><ul>' + li(bms, m => '<li>' + _e(_chap(m)) + '：' + _e(m.text || '位置书签') + '</li>') + '</ul>' +
      '<h2>便签</h2><ul>' + li(notes, n => '<li>' + (n.chapterIdx != null ? _e(_chap(n)) + '：' : '') + _e(n.text || '') + '</li>') + '</ul>' +
      '</body></html>';
  } else {
    out = '# ' + title + ' 笔记\n\n';
    out += '## 划线\n\n';
    hls.forEach(h => { out += '- 第' + ((h.chapterIdx || 0) + 1) + '章：' + (h.text || '') + (h.note ? '（' + h.note + '）' : '') + '\n'; });
    out += '\n## 书签\n\n';
    bms.forEach(m => { out += '- 第' + ((m.chapterIdx || 0) + 1) + '章：' + (m.text || '位置书签') + '\n'; });
    out += '\n## 便签\n\n';
    notes.forEach(n => { out += '- ' + (n.chapterIdx != null ? _chap(n) + '：' : '') + (n.text || '') + '\n'; });
  }
  /* 按 exportBlob 返回值门控（同步站点走
     .then，对齐阅读笔记导出的门控模式；取消
     保存选择器不弹成功） */
  BF.exportBlob(title + '_笔记.' + fmt, out, { mime: fmt === 'csv' ? 'text/csv;charset=utf-8' : (fmt === 'html' ? 'text/html;charset=utf-8' : 'text/markdown;charset=utf-8'), csv: fmt === 'csv' })
    .then(function (ok) { if (ok) BF.noti.success('笔记已导出（' + fmt.toUpperCase() + '）'); });
};

