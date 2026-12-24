/* L21. CBZ 导入 —— 漫画 / 画册的 zip 图片包，北风的第一种「图片书」。
   链路：解包（复用 BF.epub._unzip）→ 过滤图片条目（丢掉 __MACOSX 与点开头的垃圾）
   → 自然排序（p2 要排在 p10 前面，纯字典序会把页码排乱）→
   每张图一章，正文槽留空、图片以 dataURL 存进章节记录的 img 字段。
   为什么图片不进正文：正文槽一旦塞进 base64，搜索 / 朗读 / AI 摘要 / 导出
   全都会去啃几十万字符的图片码；留空则这些通路自动跳过，阅读器单独走
   getChapterImage 取图（见 049 / 064 两段）。
   取舍：不保原文件字节（转成 dataURL），不支持多页 PDF 与 CBZ 里的文字层。 */
BF.cbz = {
  _IMG: /\.(jpe?g|png|gif|webp|avif|bmp|svg)$/i,
  _MIME: {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
    webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml',
  },

  sniff: function (buf, name) { return /\.cbz$/i.test(String(name || '')); },

  /* 自然排序：把连续数字当一个数比，页码才不会 p10 排在 p2 前面 */
  _nat: function (a, b) {
    const ra = String(a).match(/\d+|\D+/g) || [];
    const rb = String(b).match(/\d+|\D+/g) || [];
    const n = Math.min(ra.length, rb.length);
    for (let i = 0; i < n; i++) {
      if (ra[i] === rb[i]) continue;
      const na = /^\d/.test(ra[i]), nb = /^\d/.test(rb[i]);
      if (na && nb) { const d = Number(ra[i]) - Number(rb[i]); if (d) return d < 0 ? -1 : 1; }
      return ra[i] < rb[i] ? -1 : 1;
    }
    return ra.length - rb.length;
  },

  /* 字节 → dataURL：分块走 fromCharCode（一次 apply 上限约 65k 参数），再 btoa */
  _b64: function (bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + 0x8000, bytes.length)));
    }
    return btoa(s);
  },

  parse: async function (bytes) {
    if (!bytes || bytes.length < 4) throw new Error('文件为空');
    const files = await BF.epub._unzip(bytes);
    const names = Object.keys(files).filter(function (n) {
      if (n.indexOf('__MACOSX/') >= 0) return false;
      const base = n.slice(n.lastIndexOf('/') + 1);
      if (!base || base.charAt(0) === '.') return false;
      return BF.cbz._IMG.test(base) && files[n] && files[n].length > 0;
    });
    if (!names.length) throw new Error('压缩包里没有图片（只支持 jpg/png/gif/webp/avif/bmp/svg）');
    names.sort(function (a, b) { return BF.cbz._nat(a, b); });

    const chapters = [];
    for (let i = 0; i < names.length; i++) {
      const nm = names[i];
      const ext = ((nm.match(/\.([a-z0-9]+)$/i) || [])[1] || 'jpg').toLowerCase();
      chapters.push({
        title: '第 ' + (i + 1) + ' 页',
        content: '',
        img: 'data:' + (BF.cbz._MIME[ext] || 'image/jpeg') + ';base64,' + BF.cbz._b64(files[nm]),
      });
    }
    const first = names[0];
    const rawTitle = first.slice(first.lastIndexOf('/') + 1).replace(/\.[a-z0-9]+$/i, '');
    let title = rawTitle;
    try { title = decodeURIComponent(rawTitle); } catch (e) { /* 坏编码保留原文件名，不能整本拒收 */ }
    return { title: title, chapters: chapters };
  },
};
/* CBZ 段结束 */

/* L22. RTF 导入 —— 零依赖 RTF 文本抽取。
   老资料 / 外文小说里 RTF 很常见；把它当纯文本导入会得到满屏 {\rtf1\ansi 控制字，
   所以单列一种格式：认 {\rtf 魔数与 .rtf 扩展名，抽正文后交统一分章器。
   支持：\uN（含负数补码，紧跟的单个替代字符要吃掉）、\'hh 十六进制字节（按 \ansi/\ansicpg
   猜测的编码解码)、\par \line \tab 换行 tab、目的地组(\fonttbl 等)整组跳过、花括号平衡。
   只留可读文字：字体/颜色/样式控制字一律不进正文。 */
BF.rtf = {
  sniff: function (buf, name) {
    if (/\.rtf$/i.test(String(name || ''))) return true;
    if (!buf || buf.length < 6) return false;
    const head = String.fromCharCode.apply(null, buf.slice(0, 6));
    return head === '{\\rtf1';
  },

  /* \ansicpgN → TextDecoder 标签；只认常见码页，其余交给默认 utf-8/
     中文优先策略。RTF 中文多为 \uN，\'hh 只在老文件里成段出现。 */
  _cpLabel: function (n) {
    n = Number(n) || 0;
    if (n === 1252 || n === 1250) return 'windows-1252';
    if (n === 936 || n === 950) return 'gb18030';
    if (n === 932) return 'shift_jis';
    if (n === 949) return 'euc-kr';
    if (n === 65001) return 'utf-8';
    return '';
  },

  /* 把正文抽成纯文本。s 已是解码后的字符串（RTF 控制结构全是 ASCII，
     先用 latin1 解码最稳——\uN / \'hh 都能原样保留字节语义）。 */
  _extract: function (s) {
    /* 目的地：这些组里的内容不是正文，整组跳过。
       \*\xxx 的 xxx 也算（RTF 用 \* 标记新版本才懂的目的地）。 */
    const SKIP = /^(?:fonttbl|colortbl|stylesheet|info|pict|object|header|footer|footnote|annotation|listtable|listoverridetable|generator|rsidtbl|xmlnstbl|themedata|colorschememapping|mmathpr|datastore|bkmkstart|bkmkend|fldinst|fldrslt)$/i;
    let out = [];
    let depth = 0;                       /* 花括号深度 */
    const skipStack = [false];           /* skipStack[d]=深度 d 是否处于跳过组；根层恒 false */
    const skipping = function () { return !!skipStack[depth]; };
    let i = 0, n = s.length;
    let hexBuf = [];               /* 连续 \'hh 先攒着，遇非 hex 时一次性解码 */
    let cpLabel = 'windows-1252';  /* \ansicpg 默认值 */
    const flushHex = function () {
      if (!hexBuf.length) return;
      let txt = '';
      try { txt = new TextDecoder(cpLabel, { fatal: false }).decode(new Uint8Array(hexBuf)); }
      catch (e) { txt = new TextDecoder('windows-1252', { fatal: false }).decode(new Uint8Array(hexBuf)); }
      out.push(txt);
      hexBuf = [];
    };
    while (i < n) {
      const c = s[i];
      if (c === '{') {
        flushHex();
        depth++;
        skipStack[depth] = skipStack[depth - 1];  /* 继承父级跳过状态；若本组是目的地会在控制字处置 true */
        i++; continue;
      }
      if (c === '}') {
        flushHex();
        if (depth > 0) depth--;
        i++; continue;
      }
      if (c === '\\') {
        /* 连续 \'hh 构成一个字节序列：遇到 \\' 不能先 flush，
           否则中文双字节（如 GBK）会被拆成两个单字节分别解码，整段变乱码。 */
        if (s[i + 1] !== "'") flushHex();
        i++;
        if (i >= n) break;
        const d = s[i];
        /* 控制符号：\' \u \* \{ \} \\ \~ 等 */
        if (d === "'") {
          if (i + 2 < n) {
            const hh = parseInt(s.substr(i + 1, 2), 16);
            if (!isNaN(hh)) hexBuf.push(hh);
            i += 3;
          } else i++;
          continue;
        }
        if (d === 'u') {
          i++;
          let num = '';
          /* RTF 规范里 \uN 是有符号 16 位：Word 对 U+8000 以上（大部分汉字）一律写负数
             （如「起」U+8D77 → \u-29321?）。原实现只吃数字、不吃负号，会把 "-29321?" 原样当正文吐出来，
             中文 RTF 整页变乱码 —— 样本 sample.rtf 实测复现，故此处补负号。 */
          if (i < n && s[i] === '-') { num += '-'; i++; }
          while (i < n && /[0-9]/.test(s[i])) { num += s[i]; i++; }
          if (num) {
            let code = parseInt(num, 10);
            if (code < 0) code += 65536;
            if (!skipping()) out.push(String.fromCharCode(code));
            /* \uN 后紧跟一个替代字符（ASCII 近似字），吃掉它，
               否则中文里会多出一个 '?'。仅当它是单个可打印 ASCII 时吃。 */
            if (i < n && s.charCodeAt(i) < 128 && s[i] !== '\\' && s[i] !== '{' && s[i] !== '}') i++;
            /* 也可能跟一个 \'hh 替代字节，吃掉 */
            if (i + 3 < n && s[i] === '\\' && s[i + 1] === "'" && /^[0-9a-f]{2}$/i.test(s.substr(i + 2, 2))) i += 3;
          }
          continue;
        }
        if (d === '*') { i++; continue; }
        if (d === '{' || d === '}' || d === '\\') {
          if (!skipping()) out.push(d);
          i++; continue;
        }
        if (d === '~') { if (!skipping()) out.push('\u00A0'); i++; continue; }
        if (d === '-') { if (!skipping()) out.push('\u00AD'); i++; continue; }
        if (d === '_') { if (!skipping()) out.push('\u2011'); i++; continue; }
        /* 普通控制字：读字母，然后读可选整数参数 */
        let word = '';
        while (i < n && /[a-z]/i.test(s[i])) { word += s[i]; i++; }
        let param = '';
        if (i < n && s[i] === '-') { param += s[i]; i++; }
        while (i < n && /[0-9]/.test(s[i])) { param += s[i]; i++; }
        /* 控制字后跟的一个空格是分隔符，不属于正文 */
        if (i < n && s[i] === ' ') i++;
        const lw = word.toLowerCase();
        /* 组开始标记：遇到 \fonttbl 等，把当前深度标记为跳过。
           \* 之后的第一个控制字才是目的地名（上面已吃 '*'）。 */
        if (SKIP.test(lw)) skipStack[depth] = true;
        if (lw === 'ansicpg') {
          const lab = this._cpLabel(param);
          if (lab) cpLabel = lab;
        }
        if (skipping()) continue;
        if (lw === 'par' || lw === 'line' || lw === 'sect' || lw === 'page') out.push('\n');
        else if (lw === 'tab') out.push('\t');
        else if (lw === 'emdash') out.push('\u2014');
        else if (lw === 'endash') out.push('\u2013');
        else if (lw === 'lquote') out.push('\u2018');
        else if (lw === 'rquote') out.push('\u2019');
        else if (lw === 'ldblquote') out.push('\u201C');
        else if (lw === 'rdblquote') out.push('\u201D');
        /* 其余控制字（b/i/fs/cf/...）都是格式标志，不进正文 */
        continue;
      }
      /* 普通字符 */
      flushHex();
      if (skipping()) { i++; continue; }
      if (c === '\r' || c === '\n') {
        flushHex();
        /* RTF 源码里的换行通常只是排版折行，不是段落；规整成一个空格，
           真正的段落靠 \par。但若连续换行可能仍有段落意义——保守起见压成空格。 */
        out.push(' ');
        i++; continue;
      }
      out.push(c);
      i++;
    }
    flushHex();
    return out.join('');
  },

  parse: async function (bytes) {
    if (!bytes || bytes.length < 6) throw new Error('文件为空');
    /* 控制结构全 ASCII，用 latin1 解码保住每个字节；\uN 与 \'hh 由抽取器处理 */
    let s;
    /* RTF 控制结构全是 ASCII（与 UTF-8 兼容）；正文若由现代编辑器直接写 UTF-8 中文，
       严格 UTF-8 解最准。非法 UTF-8（老式单字节 RTF）才回退 cp1252，由 \'hh 逐字节处理。 */
    try { s = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { s = new TextDecoder('windows-1252', { fatal: false }).decode(bytes); }
    const text = this._extract(s)
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^[\s\u00A0]+|[\s\u00A0]+$/g, '');
    if (!text || text.replace(/[\s\n\r]*/g, '').length < 20) throw new Error('RTF 里没有可读正文（可能是纯格式文档）');
    /* 不自带章节结构，交统一分章器认「第X章」或按篇幅分节。 */
    return { title: '', text: text };
  },
};
/* RTF 段结束 */
