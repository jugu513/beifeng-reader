/* L13. EPUB 导入 —— 零依赖纯文本抽取。
   链路：手解 zip（store + deflate-raw，解压用浏览器原生 DecompressionStream）
   → META-INF/container.xml 定位 OPF → manifest/spine → 目录（EPUB3 nav 优先，NCX 回退）
   → 逐章 XHTML 剥标签、解实体，产出 [{title, content}] 直接入现有入库管线。
   取舍：不保图片不保排版——EPUB 的价值在结构（目录/章节），样式交给北风自己的排版引擎，
   图片与 CSS 一律丢弃，正文是纯文本（与 TXT 导入同一条渲染路径，划线/朗读零适配）。
   兼容：DecompressionStream('deflate-raw') 需 Chrome/Edge 103+、Firefox 113+、Safari 16.4+；
   不支持时 parse 抛错，导入通道如实报「EPUB 解析失败」，不产出半成品书。 */
BF.epub = {
  /* 命名实体表（对象内单例，随 BF.epub 一起被测试桩抽出，不依赖模块级自由变量）。
     基础实体 + 外文 EPUB 常见 Latin-1 重音字母/符号；不引外部实体表，零依赖。 */
  _ENT_MAP: {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
    mdash: '—', ndash: '–', hellip: '…', middot: '·',
    copy: '©', reg: '®', trade: '™', times: '×', divide: '÷',
    laquo: '«', raquo: '»', bull: '•',
    eacute: 'é', Eacute: 'É', egrave: 'è', Egrave: 'È', ecirc: 'ê', Ecirc: 'Ê', euml: 'ë',
    aacute: 'á', Aacute: 'Á', agrave: 'à', Agrave: 'À', acirc: 'â', Acirc: 'Â', auml: 'ä', Auml: 'Ä', aring: 'å', Aring: 'Å',
    iacute: 'í', Iacute: 'Í', igrave: 'ì', Igrave: 'Ì', icirc: 'î', Icirc: 'Î', iuml: 'ï', Iuml: 'Ï',
    oacute: 'ó', Oacute: 'Ó', ograve: 'ò', Ograve: 'Ò', ocirc: 'ô', Ocirc: 'Ô', ouml: 'ö', Ouml: 'Ö', oslash: 'ø', Oslash: 'Ø',
    uacute: 'ú', Uacute: 'Ú', ugrave: 'ù', Ugrave: 'Ù', ucirc: 'û', Ucirc: 'Û', uuml: 'ü', Uuml: 'Ü',
    ntilde: 'ñ', Ntilde: 'Ñ', ccedil: 'ç', Ccedil: 'Ç', szlig: 'ß', yuml: 'ÿ', Yuml: 'Ÿ',
    aelig: 'æ', AElig: 'Æ', oelig: 'œ', OElig: 'Œ', thorn: 'þ', Thorn: 'Þ', eth: 'ð', ETH: 'Ð',
    micro: 'µ', para: '¶', sect: '§', deg: '°', plusmn: '±', frac12: '½', frac14: '¼', frac34: '¾',
    cent: '¢', pound: '£', yen: '¥', euro: '€', not: '¬', shy: '\u00ad',
  },

  sniff: function (buf, name) {
    if (/\.epub$/i.test(String(name || ''))) return true;
    return !!(buf && buf.length > 4 && buf[0] === 0x50 && buf[1] === 0x4b &&
      (buf[2] === 3 || buf[2] === 5 || buf[2] === 7));
  },

  /* ── UTF-8 标志优先，无标志按 GBK ── */
  _zipName: function (bytes, flags) {
    if (flags & 0x0800) return new TextDecoder('utf-8').decode(bytes);
    try { return new TextDecoder('gbk').decode(bytes); }
    catch (e) { return new TextDecoder('utf-8').decode(bytes); }
  },
  /* ── zip：EOCD → ZIP64 → 中央目录 → 本地头 ── */
  _unzip: async function (bytes) {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let eocd = -1;
    const floor = Math.max(0, bytes.length - 22 - 65535);
    for (let i = bytes.length - 22; i >= floor; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('不是有效的 zip（找不到目录尾）');
    let count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    /* ZIP64：计数或偏移饱和时读 locator */
    if (count === 0xFFFF || p === 0xFFFFFFFF) {
      if (eocd >= 20 && dv.getUint32(eocd - 20, true) === 0x07064b50) {
        const z64 = Number(dv.getBigUint64(eocd - 12, true));
        if (z64 >= 0 && z64 + 56 <= bytes.length && dv.getUint32(z64, true) === 0x06064b50) {
          count = Number(dv.getBigUint64(z64 + 32, true));
          p = Number(dv.getBigUint64(z64 + 48, true));
        }
      }
    }
    if (!isFinite(count) || count > 100000 || p < 0 || p >= bytes.length) throw new Error('zip 目录偏移无效');
    const files = {};
    for (let n = 0; n < count; n++) {
      if (p + 46 > bytes.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip 中央目录损坏');
      const flags = dv.getUint16(p + 8, true);
      const method = dv.getUint16(p + 10, true);
      let csize = dv.getUint32(p + 20, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const cmtLen = dv.getUint16(p + 32, true);
      let lho = dv.getUint32(p + 42, true);
      const name = this._zipName(bytes.subarray(p + 46, p + 46 + nameLen), flags);
      /* ZIP64 extra 0x0001 */
      let ep = p + 46 + nameLen, eend = ep + extraLen;
      while (ep + 4 <= eend) {
        const hid = dv.getUint16(ep, true), hsz = dv.getUint16(ep + 2, true);
        if (hid === 0x0001) {
          let q = ep + 4, qend = Math.min(ep + 4 + hsz, eend);
          if (csize === 0xFFFFFFFF && q + 8 <= qend) { csize = Number(dv.getBigUint64(q, true)); q += 8; }
          if (lho === 0xFFFFFFFF && q + 8 <= qend) lho = Number(dv.getBigUint64(q, true));
          break;
        }
        ep += 4 + hsz;
      }
      if (lho + 30 > bytes.length || dv.getUint32(lho, true) !== 0x04034b50) throw new Error('zip 本地头损坏：' + name);
      const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
      if (start + csize > bytes.length) throw new Error('zip 数据越界：' + name);
      const comp = bytes.subarray(start, start + csize);
      if (method === 0) files[name] = comp;
      else if (method === 8) files[name] = await this._inflateRaw(comp);
      else throw new Error('不支持的压缩方式 ' + method + '：' + name);
      p += 46 + nameLen + extraLen + cmtLen;
    }
    return files;
  },

  _inflateRaw: function (bytes) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('当前浏览器不支持 DecompressionStream（deflate-raw），无法导入压缩 EPUB/DOCX/CBZ；请升级 Chrome/Edge 103+、Firefox 113+ 或 Safari 16.4+ 后重试');
    }
    let ds;
    try { ds = new DecompressionStream('deflate-raw'); }
    catch (e) {
      throw new Error('当前浏览器不支持 EPUB/DOCX/CBZ 所需的解压能力，请升级浏览器后重试');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Response(stream).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  },

  /* ── 路径归一：去 fragment、URL 解码、处理 ./ 与 ../ ── */
  _resolve: function (base, href) {
    let h = String(href || '').split('#')[0];
    try { h = decodeURIComponent(h); } catch (e) { /* 坏编码就用原样 */ }
    const out = [];
    for (const seg of (base + h).split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') out.pop();
      else out.push(seg);
    }
    return out.join('/');
  },

  /* ── 实体解码：命名实体 + 十进制/十六进制数字实体 ──
     补齐外文 EPUB 常见的 Latin-1 实体（&eacute; &agrave; &ouml; 等），原来它们
     原样显示在正文里。仍只收录常用命名实体，不引外部实体表（零依赖）。
     map 用模块级常量，避免逐章解码时反复重建对象（见 _ENT_MAP 定义处）。 */
  _ent: function (s) {
    const map = this._ENT_MAP;
    return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, function (all, m) {
      if (m.charAt(0) === '#') {
        const code = (m.charAt(1) === 'x' || m.charAt(1) === 'X') ? parseInt(m.slice(2), 16) : parseInt(m.slice(1), 10);
        if (!isFinite(code) || code <= 0 || code > 0x10ffff) return all;
        try { return String.fromCodePoint(code); } catch (e) { return all; }
      }
      return Object.prototype.hasOwnProperty.call(map, m) ? map[m] : all;
    });
  },

  _clean: function (s) {
    return this._ent(String(s).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  },

  _attr: function (tag, name) {
    const m = String(tag).match(new RegExp('\\b' + name + '\\s*=\\s*"([^"]*)"')) ||
      String(tag).match(new RegExp('\\b' + name + "\\s*=\\s*'([^']*)'"));
    return m ? m[1] : '';
  },

  /* ── XHTML → 纯文本（与墨栖 html.js 同思路：块/行分明，行内强调不换行）：
     ① 先摘 ruby 注音——<rt>/<rp> 丢弃，只留汉字本体，否则「字zì」满屏噪音；
     ② 去脚本/样式/注释；③ 块级标签换行；④ 剥余下标签、解实体、压空白。 */
  _html2Text: function (html) {
    let s = String(html);
    s = s.replace(/<rt[\s\S]*?<\/rt>/gi, '');
    s = s.replace(/<rp[\s\S]*?<\/rp>/gi, '');
    s = s.replace(/<\/?ruby>/gi, '');
    s = s.replace(/<script[\s\S]*?<\/script>/gi, ' ');
    s = s.replace(/<style[\s\S]*?<\/style>/gi, ' ');
    s = s.replace(/<!--[\s\S]*?-->/g, ' ');
    s = s.replace(/<\/(?:p|div|h[1-6]|li|tr|blockquote|section|article|table|ul|ol|dl|dd|dt|figure|figcaption|pre|header|footer|main|aside)>/gi, '\n');
    s = s.replace(/<br\s*\/?>/gi, '\n');
    s = s.replace(/<hr\s*\/?>/gi, '\n');
    s = s.replace(/<[^>]+>/g, ' ');
    s = this._ent(s);
    return s.replace(/\r/g, '').split('\n')
      .map(function (l) { return l.replace(/[ \t ]+/g, ' ').trim(); })
      .filter(Boolean).join('\n').trim();
  },

  /* ── 主链路 ── */
  parse: async function (bytes) {
    if (!bytes || bytes.length < 4) throw new Error('文件为空');
    const files = await this._unzip(bytes);
    const cont = files['META-INF/container.xml'];
    if (!cont) throw new Error('缺 META-INF/container.xml（不是 EPUB）');
    const td = new TextDecoder('utf-8');
    /* DRM / 加密友好拒绝（任务书 P1）：有 encryption.xml 且声明了 EncryptedData，
       说明章节被加密。程序不破解 DRM，也不把密文当正文解出一本乱码书——
       在解析任何章节之前就明确拒绝，附一句「需要你自己先解密」的出路。
       注意只拒绝"确实声明加密"的，不因文件名含 encryption 就误杀普通 EPUB。 */
    const encXml = files['META-INF/encryption.xml'];
    if (encXml && /<[A-Za-z0-9]*:?EncryptedData\b/i.test(td.decode(encXml))) {
      throw new Error('这是受 DRM/加密保护的 EPUB，暂不支持打开。请用你自己的方式先解密，再导入解密后的文件（本程序不破解 DRM）');
    }
    const contXml = td.decode(cont);
    const opfPath = (contXml.match(/<rootfile[^>]*full-path="([^"]+)"/) || [])[1];
    if (!opfPath || !files[opfPath]) throw new Error('缺 OPF 清单：' + (opfPath || '未声明 rootfile'));
    const opf = td.decode(files[opfPath]);
    const base = opfPath.indexOf('/') >= 0 ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
    const title = this._clean((opf.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/) || [])[1] || '') ||
      this._clean((opf.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1] || '');
    const creator = this._clean((opf.match(/<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/) || [])[1] || '');

    /* manifest：id → {href, type, props} */
    const man = {};
    const itemRe = /<item\b[^>]*\/?>/g;
    let m;
    while ((m = itemRe.exec(opf))) {
      const id = this._attr(m[0], 'id');
      const href = this._attr(m[0], 'href');
      if (id && href) man[id] = { href: href, type: this._attr(m[0], 'media-type'), props: this._attr(m[0], 'properties') };
    }
    /* spine：阅读顺序；href 为绝对 URL 的条目跳过 */
    const spine = [];
    const sr = /<itemref\b[^>]*\/?>/g;
    while ((m = sr.exec(opf))) {
      const it = man[this._attr(m[0], 'idref')];
      if (it && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(it.href)) spine.push(it);
    }
    if (!spine.length) throw new Error('OPF spine 为空');

    /* 目录映射：相对路径（去 fragment）→ 标签。EPUB3 nav 优先，EPUB2 NCX 回退。 */
    const tocMap = {};
    const manList = Object.keys(man).map(function (k) { return man[k]; });
    const navItem = manList.filter(function (i) { return /(^|\s)nav(\s|$)/.test(i.props); })[0];
    const ncxId = (opf.match(/<spine[^>]*\btoc="([^"]+)"/) || [])[1];
    const ncxItem = manList.filter(function (i) { return /dtbncx/.test(i.type); })[0] || (ncxId ? man[ncxId] : null);
    const navPath = navItem ? this._resolve(base, navItem.href) : '';
    const ncxPath = ncxItem ? this._resolve(base, ncxItem.href) : '';
    if (navPath && files[navPath]) {
      const xml = td.decode(files[navPath]);
      const tb = navPath.slice(0, navPath.lastIndexOf('/') + 1);
      const re = /<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
      while ((m = re.exec(xml))) {
        const p = this._resolve(tb, m[1]);
        if (files[p] && !tocMap[p]) tocMap[p] = this._clean(m[2]);
      }
    } else if (ncxPath && files[ncxPath]) {
      const xml = td.decode(files[ncxPath]);
      const tb = ncxPath.slice(0, ncxPath.lastIndexOf('/') + 1);
      const re = /<navPoint[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content[^>]*src="([^"]+)"/g;
      while ((m = re.exec(xml))) tocMap[this._resolve(tb, m[2])] = this._clean(m[1]);
    }

    /* 逐章抽取：spine 顺序，只取 html 类型；空章过滤；标题 = 目录标签 → 首个 h1-h3 → 序号 */
    const chapters = [];
    for (const it of spine) {
      const isHtml = /html/.test(it.type) || /\.x?html$/i.test(it.href);
      if (!isHtml) continue;
      const path = this._resolve(base, it.href);
      const data = files[path];
      if (!data) continue;
      const html = td.decode(data);
      /* <head>（含 <title>）不进正文：否则 .xhtml 的 <title>第二章</title> 会被抽成首行「第二章」，
         与 h1「第二章 落雨」拼成「第二章 第二章 落雨」，下面那行「首行恰是标题」的去重也就对不上号了。 */
      let text = this._html2Text(html.replace(/<head[\s\S]*?<\/head>/i, ''));
      if (!text) continue;
      const head = (html.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/) || [])[1];
      const cTitle = tocMap[path] || (head ? this._clean(head) : '') || ('第 ' + (chapters.length + 1) + ' 章');
      /* 首行恰是标题（h1 抽出来的）就不在正文里留一份重复 */
      const firstLine = text.split('\n')[0];
      if (firstLine && firstLine.trim() === cTitle && text.indexOf('\n') > 0) text = text.slice(text.indexOf('\n') + 1);
      chapters.push({ title: cTitle, content: text });
    }
    if (!chapters.length) throw new Error('没有可读章节');
    return { title: title, creator: creator, chapters: chapters };
  },
};
/* EPUB 段结束 */
