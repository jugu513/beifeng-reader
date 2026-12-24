/* L19. FB2 导入 —— 俄罗斯站点最常见的电子书格式，纯 XML。
   链路：.fb2.zip 先解包（复用 BF.epub._unzip）→ 按 XML 声明选解码器
   （先试严格 UTF-8，失败才信声明的 windows-1251 之类）→ 取 <book-title> 作书名
   → 第一个 <body> 里的顶层 <section> 各成一章（嵌套 section 不重复计，
     其 <p>/<line>/<subtitle> 按文档顺序并进本章）。
   取舍：只取文字——<image>、脚注链接、样式一律丢；诗体 <verse> 的 <line>
   按行保留，读得出分行，读不出缩进。 */
BF.fb2 = {
  sniff: function (buf, name) {
    if (/\.fb2(?:\.zip)?$/i.test(String(name || ''))) return true;
    if (!buf || buf.length < 16) return false;
    if (buf[0] === 0x50 && buf[1] === 0x4b) return false;   /* zip 归 .fb2.zip 扩展名认 */
    let head = '';
    for (let i = 0; i < Math.min(1024, buf.length); i++) head += String.fromCharCode(buf[i]);
    return head.indexOf('<FictionBook') >= 0;
  },

  /* 解码：严格 UTF-8 先行——FB2 的 XML 声明常写 windows-1251 但文件其实是 UTF-8，
     信声明会把西里尔文解成方块。严格解不出来才退回声明的编码，再不行就宽松 UTF-8。 */
  _decode: function (bytes) {
    let decl = '';
    for (let i = 0; i < Math.min(bytes.length, 256); i++) {
      const c = bytes[i];
      if (c === 0) break;
      decl += String.fromCharCode(c);
    }
    const em = decl.match(/encoding\s*=\s*["']([\w-]+)["']/i);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { /* 走声明 */ }
    if (em && !/^utf-?8$/i.test(em[1])) {
      try { return new TextDecoder(em[1]).decode(bytes); } catch (e2) { /* 落到宽松 UTF-8 */ }
    }
    return new TextDecoder('utf-8').decode(bytes);
  },

  _inline: function (s) {
    return BF.epub._ent(String(s).replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
  },

  /* 顶层 section：深度计数，只在回到 0 时收一段，嵌套的并进父段不另起一章 */
  _topSections: function (s) {
    const out = [];
    const re = /<\/?section\b[^>]*>/g;
    let depth = 0, start = -1, m;
    while ((m = re.exec(s))) {
      if (m[0][1] === '/') {
        depth--;
        if (depth <= 0 && start >= 0) { out.push(s.slice(start, m.index)); start = -1; depth = 0; }
      } else {
        if (depth === 0) start = m.index;
        depth++;
      }
    }
    return out;
  },

  /* 一章的正文：先摘掉本章 <title>（它就是章题），再按文档顺序取 p / line / subtitle */
  _sectionText: function (sec) {
    let body = String(sec).replace(/<title[\s\S]*?<\/title>/i, '');
    /* 脚注（轮8）：原来 <note> 整段丢掉，正文里只剩一个孤零零的 <reference> 链接，
       读者看不到注文。先把 note 摘走暂存（避免其内部 <p> 被下面的 re 重复抓），
       章末以「〔注〕…」追加，信息不丢也不打乱正文顺序。 */
    const notes = [];
    const self = this;
    body = body.replace(/<note\b[^>]*>([\s\S]*?)<\/note>/gi, function (all, inner) {
      const one = self._inline(inner).trim();
      if (one) notes.push(one);
      return '';
    });
    const re = /<(p|line|subtitle)\b[^>]*>([\s\S]*?)<\/\1>/g;
    const lines = [];
    let m;
    while ((m = re.exec(body))) {
      const one = this._inline(m[2]);
      if (one) lines.push(one);
    }
    if (notes.length) lines.push('〔注〕' + notes.join('；'));
    return lines.join('\n');
  },

  _sectionTitle: function (sec) {
    const t = String(sec).match(/<title[\s\S]*?<\/title>/i);
    if (!t) return '';
    const re = /<p\b[^>]*>([\s\S]*?)<\/p>/g;
    const parts = [];
    let m;
    while ((m = re.exec(t[0]))) { const one = this._inline(m[1]); if (one) parts.push(one); }
    return parts.join(' ');
  },

  parse: async function (bytes) {
    if (!bytes || bytes.length < 4) throw new Error('文件为空');
    let data = bytes;
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      const files = await BF.epub._unzip(bytes);
      const names = Object.keys(files).filter(function (k) { return /\.fb2$/i.test(k); });
      const key = names[0] || Object.keys(files)[0];
      if (!key || !files[key]) throw new Error('压缩包里没有 .fb2 文件');
      data = files[key];
    }
    const xml = this._decode(data);
    if (xml.indexOf('<FictionBook') < 0) throw new Error('不是 FB2（缺 <FictionBook> 根元素）');
    const bt = xml.match(/<book-title[^>]*>([\s\S]*?)<\/book-title>/);
    const title = bt ? this._inline(bt[1]) : '';
    /* 作者：FB2 的 <title-info><author> 由 last/first/middle-name 三段拼成。
       中文书惯例姓在前、名在后（「刘慈欣」= last 刘 + first 慈欣），西文反过来，按是否含 CJK 决定顺序。 */
    let creator = '';
    try {
      const am = xml.match(/<title-info[\s\S]*?<author[\s>][\s\S]*?<\/author>/);
      if (am) {
        const pick = function (tag) { const mm = am[0].match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)<\\/' + tag + '>')); return mm ? mm[1].replace(/<[^>]+>/g, '').trim() : ''; };
        const last = pick('last-name'), first = pick('first-name'), mid = pick('middle-name');
        const _cjk = /[\u4e00-\u9fff]/.test(last + first);
        creator = _cjk ? (last + mid + first) : [first, mid, last].filter(Boolean).join(' ');
        creator = creator.replace(/\s+/g, ' ').trim();
      }
    } catch (eMeta) { creator = ''; }

    const bAt = xml.search(/<body[\s>]/);
    let bodyXml = '';
    if (bAt >= 0) {
      const end = xml.indexOf('</body>', bAt);
      bodyXml = xml.slice(bAt, end < 0 ? xml.length : end);
    }
    const secs = bodyXml ? this._topSections(bodyXml) : [];
    const chapters = [];
    const self = this;
    secs.forEach(function (sec) {
      const content = self._sectionText(sec);
      if (!content) return;
      chapters.push({ title: self._sectionTitle(sec) || ('第 ' + (chapters.length + 1) + ' 章'), content: content });
    });
    if (chapters.length) return { title: title, creator: creator, chapters: chapters };
    /* 没有 section 的 FB2（罕见）：整篇取段落，交统一分章器 */
    const all = [];
    const re = /<(p|line)\b[^>]*>([\s\S]*?)<\/\1>/g;
    let m;
    while ((m = re.exec(xml))) { const one = this._inline(m[2]); if (one) all.push(one); }
    if (!all.length) throw new Error('没有可读正文');
    return { title: title, creator: creator, text: all.join('\n') };
  },
};
/* FB2 段结束 */
/* ================= ODT 导入（轮7）—— OpenDocument Text，ZIP + content.xml =================
   参照 foliate-js 的「格式模块化：sniff→parse→分章」接口思路自写实现，零外部依赖。
   ODT 是 LibreOffice 原生格式，与 DOCX 同为 zip+xml，复用 BF.epub._unzip 解包：
   · mimetype=application/vnd.oasis.opendocument.text 定案（比扩展名更可靠）；
   · content.xml 里 <text:h text:outline-level="N"> 是标题分章，<text:p> 是段落；
   · 只取文字：<text:span>/<text:s>/<text:tab/> 做内联归一，样式/元数据一律丢；
   · 无 DOMParser 的测试环境走正则回退（仍是同一套章节语义）。 */
BF.odt = {
  sniff: function (buf, name) {
    if (/\.odt$/i.test(String(name || ''))) return true;
    if (!buf || buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) return false;
    /* 无扩展名 zip：扫前 2KB 找 mimetype 串（ODT 的 mimetype 必须是最先且未压缩的条目） */
    const td = new TextDecoder('utf-8');
    const head = td.decode(buf.subarray(0, Math.min(2048, buf.length)));
    return head.indexOf('application/vnd.oasis.opendocument.text') >= 0;
  },

  /* 内联文本归一：去标签、实体解码（复用 BF.epub._ent 若可用）、空白折叠但保留段落边界。
     用 textContent 语义：跨 <text:span> 的文字要连起来，不能只取直接文本节点。 */
  _inline: function (node) {
    if (!node) return '';
    let s = '';
    if (node.nodeType === 3) s = node.nodeValue || '';       /* 文本节点 */
    else if (node.nodeType === 1) {
      const ln = (node.localName || node.nodeName || '').toLowerCase();
      if (ln === 's') s = ' ';                                 /* <text:s> 空格 */
      else if (ln === 'tab') s = '\t';                         /* <text:tab/> */
      else if (ln === 'line-break') s = '\n';
      for (let i = 0; i < node.childNodes.length; i++) s += BF.odt._inline(node.childNodes[i]);
    }
    return s;
  },
  _ent: function (s) {
    if (BF.epub && BF.epub._ent) return BF.epub._ent(s);
    return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  },

  /* 解析 content.xml → 章节数组。用 DOMParser 保结构；回退路径用正则按 <text:h>/<text:p> 切。 */
  parse: async function (buf) {
    const files = await BF.epub._unzip(buf);
    let xml = files['content.xml'];
    if (!xml) throw new Error('不是有效的 ODT（缺 content.xml）');
    xml = new TextDecoder('utf-8').decode(xml);
    const chapters = [];
    let title = '';
    if (typeof DOMParser === 'function') {
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      /* 元数据标题：<dc:title> 或 <text:h> 首个；取前者作书名 */
      const dts = doc.getElementsByTagName('dc:title');
      if (dts.length && dts[0].textContent) title = dts[0].textContent.trim();
      const office = doc.getElementsByTagName('office:text')[0] || doc.documentElement;
      let cur = null;
      const nodes = office.children;
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        const ln = (el.localName || el.nodeName || '').toLowerCase();
        if (ln === 'h') {
          const txt = BF.odt._ent(BF.odt._inline(el)).trim();
          if (txt) { cur = { title: txt, content: '' }; chapters.push(cur); }
        } else if (ln === 'p') {
          const txt = BF.odt._ent(BF.odt._inline(el)).trim();
          if (!txt) continue;
          if (!cur) { cur = { title: title || ('第 ' + (chapters.length + 1) + ' 章'), content: '' }; chapters.push(cur); }
          cur.content += (cur.content ? '\n' : '') + txt;
        }
      }
    } else {
      /* 回退：无 DOMParser（测试桩）时用正则，语义与上面一致。 */
      const dts = xml.match(/<dc:title[^>]*>([\s\S]*?)<\/dc:title>/);
      if (dts) title = BF.odt._ent(dts[1]).trim();
      const re = /<(text:h|text:p)\b[^>]*>([\s\S]*?)<\/\1>/g;
      let m;
      while ((m = re.exec(xml))) {
        const isH = m[1] === 'text:h';
        const txt = BF.odt._ent(m[2].replace(/<[^>]+>/g, '')).trim();
        if (!txt) continue;
        if (isH) { chapters.push({ title: txt, content: '' }); }
        else {
          if (!chapters.length) chapters.push({ title: title || '第 1 章', content: '' });
          const cur = chapters[chapters.length - 1];
          cur.content += (cur.content ? '\n' : '') + txt;
        }
      }
    }
    if (!chapters.length) throw new Error('ODT 没有可读正文');
    return { title: title, chapters: chapters.filter(function (c) { return c.content.trim(); }) };
  },
};
/* ODT 段结束（仍在 187.js 段内，不新增段号） */
