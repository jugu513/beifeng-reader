/* L16. 导入格式注册表 —— 文件与在线两条通道共用的唯一分流点。
   以前 EPUB / MOBI / PDF 在 importFile 与 importURL 里各写一条三元嗅探链，
   再各写一份中文标签与解析分支：加一种格式要改两处，漏一处的表现是
   「拖进去没反应」或「进度条写着 PDF 其实在解 HTML」。这里把
   「认得什么（sniff）／怎么解（parse）／叫什么（label）／解出来怎么分章（chapterize）」
   收成一张表，两条通道只负责取字节与报错。 */
BF.fmt = {
  /* 顺序即优先级：扩展名能定死的排前面。EPUB 的 sniff 认 PK(zip) 魔数，
     会把所有 zip 容器都认领走，所以 DOCX / CBZ / FB2(.zip) 必须排在 epub 之前。 */
  order: ['docx', 'odt', 'cbz', 'fb2', 'epub', 'pdb', 'mobi', 'pdf', 'html', 'markdown', 'rtf'],
  labels: { docx: 'DOCX', odt: 'ODT', cbz: 'CBZ', fb2: 'FB2', epub: 'EPUB', pdb: 'PDB/PRC', mobi: 'MOBI', pdf: 'PDF', html: 'HTML', markdown: 'Markdown', rtf: 'RTF' },

  /* 无扩展名（或扩展名不在表内）的 zip：靠中央目录里的条目名分辨类型，
     否则会被 EPUB 的「PK 魔数即认领」抢走，报成「EPUB 解析失败」误导用户。
     只读条目名、不解压，同步完成；有扩展名时一律以扩展名为准（下方循环先跑）。 */
  zipKind: function (buf) {
    try {
      if (!buf || buf.length < 22 || buf[0] !== 0x50 || buf[1] !== 0x4b) return '';
      const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      let eocd = -1;
      const floor = Math.max(0, buf.length - 22 - 65535);
      for (let i = buf.length - 22; i >= floor; i--) {
        if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      }
      if (eocd < 0) return '';
      const count = dv.getUint16(eocd + 10, true);
      let p = dv.getUint32(eocd + 16, true);
      const td = new TextDecoder('utf-8');
      let docx = false, cbz = 0, epub = false, odt = false, entries = 0;
      for (let n = 0; n < count && p + 46 <= buf.length; n++) {
        if (dv.getUint32(p, true) !== 0x02014b50) break;
        const nameLen = dv.getUint16(p + 28, true);
        const extraLen = dv.getUint16(p + 30, true);
        const cmtLen = dv.getUint16(p + 32, true);
        const nm = td.decode(buf.subarray(p + 46, p + 46 + nameLen)).toLowerCase();
        entries++;
        if (nm === 'word/document.xml' || nm.indexOf('word/') === 0) docx = true;
        if (nm === 'content.xml' && nm !== 'meta-inf/container.xml') odt = true;   /* content.xml 是 ODT 独有（EPUB 用 .xhtml） */
        if (nm === 'meta-inf/container.xml' || /\.opf$/i.test(nm)) epub = true;
        if (/\.(?:jpe?g|png|gif|webp|avif|bmp|svg)$/i.test(nm)) cbz++;
        p += 46 + nameLen + extraLen + cmtLen;
      }
      /* 判据互斥、优先级明确：docx 的 word/ > odt 的 content.xml > epub 的 opf/container > 图片占比高的 cbz */
      if (docx) return 'docx';
      if (odt) return 'odt';
      if (epub) return 'epub';
      if (cbz > 0 && cbz >= entries * 0.6) return 'cbz';
      return '';
    } catch (e) { return ''; }
  },

  sniff: function (buf, name) {
    const nm = String(name || '');
    /* ① 扩展名能定死的先定，保持原有行为。
       注意 EPUB 的 sniff 带「PK 魔数即认领」兜底，会抢走所有无扩展名 zip；
       这里对它只认扩展名，魔数那条路交给 ② 的 zipKind 细分。 */
    for (let i = 0; i < this.order.length; i++) {
      const f = this.order[i];
      const ns = BF[f];
      if (!ns || typeof ns.sniff !== 'function') continue;
      if (f === 'epub') { if (/\.epub$/i.test(nm)) return 'epub'; continue; }
      if (ns.sniff(buf, name)) return f;
    }
    /* ② 扩展名未定案：若是 zip，按中央目录条目名细分（docx/cbz/epub），
       避免无扩展名的 DOCX/CBZ 被误报成「EPUB 解析失败」。 */
    if (buf && buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b) {
      const kind = this.zipKind(buf);
      if (kind && BF[kind]) return kind;
      return 'epub';   /* 认不出的 zip 仍按 epub 兜底，报错文案不变 */
    }
    return '';
  },

  label: function (fmt) { return this.labels[fmt] || String(fmt || '').toUpperCase(); },

  parse: function (fmt, buf) {
    const ns = BF[fmt];
    if (!ns || typeof ns.parse !== 'function') return Promise.reject(new Error('不支持的格式：' + fmt));
    try { return Promise.resolve(ns.parse(buf)); }
    catch (e) { return Promise.reject(e); }
  },

  /* 解析产物 → 章节。两条路：
     ① 结构路 —— DOCX 的标题样式、HTML 的 h1-h3、FB2 的 section、Markdown 的 #、
        CBZ 的图页，解析器自己就认得章界，直接交出去（与 EPUB 同一条待遇）；
     ② 文本路 —— 只抽出纯文本的（MOBI / PDF，以及没分出结构的那几种），
        统一交 BF.smart.chapters：与 TXT 导入同一条分章路，划线 / 朗读 / 搜索 /
        坐标换算零适配，不为新格式另造一套分章。
     乱码判据也收在这里：文本路必过（扫描件 PDF、坏编码 HTML 都靠它拦），
     结构路与 CBZ 没有「乱码」可言，不白跑一遍。 */
  chapterize: async function (fmt, parsed, what) {
    const raw = (parsed && Array.isArray(parsed.chapters)) ? parsed.chapters.filter(function (c) {
      /* 图片章没有文本正文，靠 img 字段认；文本章必须非空 */
      return c && (c.img || String(c.content || '').trim());
    }) : [];
    if (raw.length) return raw;
    const text = parsed && parsed.text;
    if (!text || !String(text).trim()) throw new Error('没有可读正文');
    const g = BF.library.garbleCheck(String(text), what || '内容');
    if (g.blocked) throw new Error(g.report);
    if (g.suspect) BF.library.garbleNotice(g.report);
    const chs = await BF.smart.chapters(text);
    if (!chs.length) throw new Error('分章结果为空');
    return chs;
  },
};
/* 导入格式注册表 段结束 */
