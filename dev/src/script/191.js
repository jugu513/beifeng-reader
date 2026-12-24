/* ================= L22. 导出扩展：EPUB 生成（回读校验）+ Anki 卡片 =================
   第五轮第 2 批 S1 / S2。

   S1 EPUB：BF.zip 是 store 模式，恰好满足 EPUB 的「mimetype 必须是 ZIP 首条目且不压缩」；
   仍要自己保证「首条目」「不压缩」「OPF / NCX / nav 规范」三件事——顺序错、把 mimetype 压了，
   严格阅读器会直接判「不是 EPUB」。

   回读校验：导出前用**本程序自己的** BF.epub.parse（与导入同一读路、同一个 _unzip）把刚生成的
   字节解回来，比对章数 / 单元标题 / 单元正文（空白归一）。校验不通过就不落盘——宁可报错，
   也不把半成品 epub 交出去（用户拿去分享，坏的是别人的阅读器）。

   S2 Anki：字段用 BF.exportBlob.tsvField / csvField（tab 换空格、换行转 <br/>、HTML 转义、
   公式前缀中和都在那一处），本段只负责拼「正面 / 背面 / 出处」三列的口径。
   ================================================================================ */

BF.epub.buildBook = function (book, chapters) {
  const enc = new TextEncoder();
  const esc = BF.dom.esc;
  const now = new Date();
  const iso = now.toISOString().replace(/\.\d+Z$/, 'Z');
  const title = String((book && book.title) || '未命名');
  const author = String((book && book.author) || '');
  const uid = 'urn:uuid:bf-' + String((book && book.id) || 'book').replace(/[^A-Za-z0-9_-]/g, '') + '-' + now.getTime();
  const files = [];
  /* ① mimetype 必须第一个、且 store（BF.zip.pack 全 store，这里靠顺序） */
  files.push({ name: 'mimetype', data: enc.encode('application/epub+zip') });
  files.push({
    name: 'META-INF/container.xml',
    data: enc.encode('<?xml version="1.0" encoding="utf-8"?>\n' +
      '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n' +
      '  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>\n' +
      '</container>\n'),
  });

  const man = [], spine = [], navLi = [], ncxPts = [];
  chapters.forEach(function (c, i) {
    const n = String(i + 1).padStart(4, '0');
    const href = 'chap-' + n + '.xhtml';
    const ct = String((c && c.title) || ('第 ' + (i + 1) + ' 章'));
    const lines = String((c && c.text) || '').replace(/\r/g, '').split('\n')
      .map(function (l) { return l.replace(/[ \t\u00a0]+/g, ' ').trim(); }).filter(Boolean);
    const body = lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('\n');
    const xhtml = '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n' +
      '<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="zh-CN" lang="zh-CN">\n' +
      '<head><meta charset="utf-8"/><title>' + esc(ct) + '</title></head>\n<body>\n' +
      '<h2>' + esc(ct) + '</h2>\n' + body + '\n</body>\n</html>\n';
    files.push({ name: 'OEBPS/' + href, data: enc.encode(xhtml) });
    man.push('    <item id="c' + (i + 1) + '" href="' + href + '" media-type="application/xhtml+xml"/>');
    spine.push('    <itemref idref="c' + (i + 1) + '"/>');
    navLi.push('        <li><a href="' + href + '">' + esc(ct) + '</a></li>');
    ncxPts.push('    <navPoint id="np' + (i + 1) + '" playOrder="' + (i + 1) + '">' +
      '<navLabel><text>' + esc(ct) + '</text></navLabel><content src="' + href + '"/></navPoint>');
  });

  /* nav（EPUB3）与 NCX（EPUB2 回退）都写：本程序解析器优先 nav、老阅读器只认 NCX */
  files.push({
    name: 'OEBPS/nav.xhtml',
    data: enc.encode('<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n' +
      '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">\n' +
      '<head><meta charset="utf-8"/><title>目录</title></head>\n<body>\n' +
      '<nav epub:type="toc" id="toc"><h2>目录</h2>\n      <ol>\n' + navLi.join('\n') + '\n      </ol>\n</nav>\n</body>\n</html>\n'),
  });
  files.push({
    name: 'OEBPS/toc.ncx',
    data: enc.encode('<?xml version="1.0" encoding="utf-8"?>\n' +
      '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="zh-CN">\n' +
      '  <head><meta name="dtb:uid" content="' + esc(uid) + '"/><meta name="dtb:depth" content="1"/></head>\n' +
      '  <docTitle><text>' + esc(title) + '</text></docTitle>\n  <navMap>\n' + ncxPts.join('\n') + '\n  </navMap>\n</ncx>\n'),
  });
  files.push({
    name: 'OEBPS/content.opf',
    data: enc.encode('<?xml version="1.0" encoding="utf-8"?>\n' +
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="zh-CN">\n' +
      '  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n' +
      '    <dc:identifier id="bookid">' + esc(uid) + '</dc:identifier>\n' +
      '    <dc:title>' + esc(title) + '</dc:title>\n' +
      '    <dc:creator>' + esc(author) + '</dc:creator>\n' +
      '    <dc:language>zh-CN</dc:language>\n' +
      '    <meta property="dcterms:modified">' + iso + '</meta>\n' +
      '  </metadata>\n  <manifest>\n' +
      '    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n' +
      '    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>\n' +
      man.join('\n') + '\n  </manifest>\n' +
      '  <spine toc="ncx">\n' + spine.join('\n') + '\n  </spine>\n</package>\n'),
  });

  const blob = BF.zip.pack(files);
  return { blob: blob, files: files.map(function (f) { return f.name; }), count: chapters.length };
};

/* 回读比对：章数 / 标题 / 正文（空白归一后逐行全等）。
   只比「空白归一后的行序列」——EPUB 的 XHTML 换行与缩进本来就不可见，
   若拿原始字符串比就会把「排版换行」误判成内容丢失。 */
BF.epub.verifyRoundTrip = function (srcChapters, back) {
  const norm = function (s) {
    return String(s == null ? '' : s).replace(/\r/g, '').split('\n')
      .map(function (l) { return l.replace(/[ \t\u00a0]+/g, ' ').trim(); })
      .filter(Boolean).join('\n');
  };
  if (!back || !Array.isArray(back.chapters)) return { ok: false, why: '回读没有章节（解析器返回空）' };
  if (back.chapters.length !== srcChapters.length) {
    return { ok: false, why: '章数不一致：源 ' + srcChapters.length + ' / 回读 ' + back.chapters.length };
  }
  for (let i = 0; i < srcChapters.length; i++) {
    const a = srcChapters[i], b = back.chapters[i];
    if (norm(a.title) !== norm(b.title)) {
      return { ok: false, why: '第 ' + (i + 1) + ' 章标题不一致：「' + norm(a.title).slice(0, 30) + '」vs「' + norm(b.title).slice(0, 30) + '」' };
    }
    if (norm(a.text) !== norm(b.content)) {
      const x = norm(a.text).split('\n'), y = norm(b.content).split('\n');
      let k = 0; while (k < x.length && k < y.length && x[k] === y[k]) k++;
      return { ok: false, why: '第 ' + (i + 1) + ' 章正文不一致（第 ' + (k + 1) + ' 行起）：源' + x.length + '行/回读' + y.length + '行' };
    }
  }
  return { ok: true, n: srcChapters.length };
};

/* 单本 EPUB 导出：读章 → 生成 → 回读校验 → 才落盘。缺章 warning、校验失败不写文件。 */
BF.library.downloadBookEpub = async function (id) {
  const books = BF.store.lsGetArray(BF.store.K.BOOKS_META, []);
  const b = (books || []).find(function (x) { return x && x.id === id; });
  if (!b) { BF.noti.warn('书籍不存在'); return false; }
  const total = b.totalChapters || 0;
  if (!total) { BF.noti.warn('《' + (b.title || '未命名') + '》没有章节可导出'); return false; }
  BF.noti.info('正在生成《' + (b.title || '未命名') + '》EPUB...', { silent: true });
  try {
    const titles = await BF.library.getChapterTitles(id);
    const chapters = [];
    let miss = 0;
    for (let i = 0; i < total; i++) {
      const title = (titles && titles[i]) || ('第 ' + (i + 1) + ' 章');
      const r = await BF.library.exportChapterText(b, i, title);
      if (!r || !r.ok) { miss++; continue; }   /* 缺章跳过但计数，不把空壳充当正文 */
      chapters.push({ title: title, text: String(r.text || '') });
    }
    if (!chapters.length) { BF.noti.warn('整本都没有读到正文，已放弃导出（不产生空 epub）'); return false; }
    const built = BF.epub.buildBook(b, chapters);
    const bytes = new Uint8Array(await built.blob.arrayBuffer());
    const back = await BF.epub.parse(bytes);
    const chk = BF.epub.verifyRoundTrip(chapters, back);
    if (!chk.ok) { BF.noti.error('EPUB 回读校验未通过，未写出文件：' + chk.why); return false; }
    const safe = BF.sanitizeFilename ? BF.sanitizeFilename(b.title || '未命名') : (b.title || '未命名');
    const ok = await BF.zip.save(built.blob, safe + '.epub');
    if (ok && miss) BF.noti.warn('已导出《' + b.title + '》EPUB（' + chapters.length + ' 章，回读校验通过）；有 ' + miss + ' 章缺失未包含');
    else if (ok) BF.noti.success('已导出《' + b.title + '》EPUB：' + chapters.length + ' 章（回读校验通过）');
    return !!ok;
  } catch (e) { BF.err.report('downloadBookEpub', e); BF.noti.error('导出 EPUB 失败'); return false; }
};

/* ── S2 Anki 卡片 ──
   数据源与 078.js 的 JSON 全量备份同一组表（HIGHLIGHTS / NOTES），只读不改；
   三者对应：正面=划线文本 / 背面=批注（无批注留空）/ 出处=书名·章号·前后文指纹。
   便签（K.NOTES）没有划线文本，正面取便签正文，背面留空，出处书名 + 章号。 */
BF.library.ankiRows = function (bookId) {
  const K = BF.store.K;
  const books = BF.store.lsGetArray(K.BOOKS_META, []) || [];
  const bmap = {};
  books.forEach(function (b) { if (b && b.id) bmap[b.id] = b; });
  const hls = (BF.store.lsGetArray(K.HIGHLIGHTS, []) || []).filter(function (x) { return x && x.bookId && (!bookId || x.bookId === bookId); });
  const notes = (BF.store.lsGetArray(K.NOTES, []) || []).filter(function (x) { return x && x.bookId && (!bookId || x.bookId === bookId); });
  const src = function (r, withCtx) {
    const b = bmap[r.bookId] || {};
    let s = (b.title || '未知书籍');
    if (typeof r.chapterIdx === 'number') s += ' · 第 ' + (r.chapterIdx + 1) + ' 章';
    if (withCtx && r.loc) {
      const before = String(r.loc.before || '').trim(), after = String(r.loc.after || '').trim();
      if (before) s += '\n…' + before;
      if (after) s += (before ? ' ｜ ' : '\n') + after + '…';
    }
    return s;
  };
  const rows = [];
  hls.slice().sort(function (x, y) { return (y.created || 0) - (x.created || 0); }).forEach(function (r) {
    rows.push({ kind: 'hl', front: String(r.text || ''), back: String(r.note || ''), source: src(r, true), bookId: r.bookId });
  });
  notes.slice().sort(function (x, y) { return (y.created || 0) - (x.created || 0); }).forEach(function (r) {
    rows.push({ kind: 'note', front: String(r.text || ''), back: '', source: src(r, false), bookId: r.bookId });
  });
  return { rows: rows, hl: hls.length, note: notes.length, total: rows.length };
};

/* 导出驱动：先给条数摘要（空数据给明确提示、不产生空文件），再写 TSV 或 CSV。
   csv=true 时走 CSV（带 BOM，表格软件直接打开），否则 TSV（Anki「制表符分隔文本」导入）。
   字段转义统一用 BF.exportBlob.tsvField / csvField —— 本段不自己造第二套。 */
BF.library.exportAnkiCards = async function (bookId, opts) {
  opts = opts || {};
  let data;
  try { data = BF.library.ankiRows(bookId); } catch (e) { BF.err.report('ankiRows', e); BF.noti.error('读取标注失败'); return false; }
  if (!data.total) { BF.noti.warn('还没有划线或便签可导出（先选中正文划线，或在笔记里写便签）'); return false; }
  const csv = !!opts.csv;
  const esc = csv ? BF.exportBlob.csvField : BF.exportBlob.tsvField;
  const sep = csv ? ',' : '\t';
  let out = '';
  data.rows.forEach(function (r) {
    out += esc(r.front) + sep + esc(r.back) + sep + esc(r.source) + '\r\n';
  });
  const b = bookId ? ((BF.store.lsGetArray(BF.store.K.BOOKS_META, []) || []).find(function (x) { return x && x.id === bookId; }) || {}) : null;
  const base = b ? (BF.sanitizeFilename ? BF.sanitizeFilename(b.title || '未命名') : (b.title || '未命名')) + '_Anki' : '全部书籍_Anki';
  BF.noti.info('准备导出 ' + data.total + ' 张卡片（划线 ' + data.hl + ' / 便签 ' + data.note + '）', { silent: true });
  const ok = await BF.exportBlob(base + (csv ? '.csv' : '.tsv'), out, { mime: csv ? 'text/csv;charset=utf-8' : 'text/tab-separated-values;charset=utf-8', csv: csv });
  if (ok) BF.noti.success('已导出 Anki ' + (csv ? 'CSV' : 'TSV') + '：' + data.total + ' 张卡片（划线 ' + data.hl + ' / 便签 ' + data.note + '）');
  return !!ok;
};
