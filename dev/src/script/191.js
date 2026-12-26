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

/* ================= L23. 内置示例书 + 读书卡片 =================
   示例书：五篇公版古文，给空书架一个「不准备文件也能先读起来」的入口，
   导入走既有 BF.library.importFile（分章、编码、入库、回执全同一条路），不另开写口。
   读书卡片：选中一段正文 → Canvas 画成 1080×1440 竖版 PNG（书名、篇名、朱砂印章、
   页脚出处），纯本地生成、不联网，走 BF.download 保存。 */

BF.library.SAMPLE_BOOK = {
  title: '古文小品五篇',
  author: '陶渊明 等',
  chapters: [
    { title: '第一篇 桃花源记', text: [
      '晋太元中，武陵人捕鱼为业。缘溪行，忘路之远近。忽逢桃花林，夹岸数百步，中无杂树，芳草鲜美，落英缤纷。渔人甚异之。复前行，欲穷其林。',
      '林尽水源，便得一山，山有小口，仿佛若有光。便舍船，从口入。初极狭，才通人。复行数十步，豁然开朗。土地平旷，屋舍俨然，有良田、美池、桑竹之属。阡陌交通，鸡犬相闻。其中往来种作，男女衣着，悉如外人。黄发垂髫，并怡然自乐。',
      '见渔人，乃大惊，问所从来。具答之。便要还家，设酒杀鸡作食。村中闻有此人，咸来问讯。自云先世避秦时乱，率妻子邑人来此绝境，不复出焉，遂与外人间隔。问今是何世，乃不知有汉，无论魏晋。此人一一为具言所闻，皆叹惋。余人各复延至其家，皆出酒食。停数日，辞去。此中人语云：“不足为外人道也。”',
      '既出，得其船，便扶向路，处处志之。及郡下，诣太守，说如此。太守即遣人随其往，寻向所志，遂迷，不复得路。',
      '南阳刘子骥，高尚士也，闻之，欣然规往。未果，寻病终。后遂无问津者。',
    ].join('\n') },
    { title: '第二篇 陋室铭', text: [
      '山不在高，有仙则名。水不在深，有龙则灵。斯是陋室，惟吾德馨。苔痕上阶绿，草色入帘青。谈笑有鸿儒，往来无白丁。可以调素琴，阅金经。无丝竹之乱耳，无案牍之劳形。南阳诸葛庐，西蜀子云亭。孔子云：何陋之有？',
    ].join('\n') },
    { title: '第三篇 爱莲说', text: [
      '水陆草木之花，可爱者甚蕃。晋陶渊明独爱菊。自李唐来，世人甚爱牡丹。予独爱莲之出淤泥而不染，濯清涟而不妖，中通外直，不蔓不枝，香远益清，亭亭净植，可远观而不可亵玩焉。',
      '予谓菊，花之隐逸者也；牡丹，花之富贵者也；莲，花之君子者也。噫！菊之爱，陶后鲜有闻。莲之爱，同予者何人？牡丹之爱，宜乎众矣。',
    ].join('\n') },
    { title: '第四篇 小石潭记', text: [
      '从小丘西行百二十步，隔篁竹，闻水声，如鸣珮环，心乐之。伐竹取道，下见小潭，水尤清冽。全石以为底，近岸，卷石底以出，为坻，为屿，为嵁，为岩。青树翠蔓，蒙络摇缀，参差披拂。',
      '潭中鱼可百许头，皆若空游无所依，日光下澈，影布石上。佁然不动，俶尔远逝，往来翕忽，似与游者相乐。',
      '潭西南而望，斗折蛇行，明灭可见。其岸势犬牙差互，不可知其源。',
      '坐潭上，四面竹树环合，寂寥无人，凄神寒骨，悄怆幽邃。以其境过清，不可久居，乃记之而去。',
      '同游者：吴武陵，龚古，余弟宗玄。隶而从者，崔氏二小生，曰恕己，曰奉壹。',
    ].join('\n') },
    { title: '第五篇 记承天寺夜游', text: [
      '元丰六年十月十二日夜，解衣欲睡，月色入户，欣然起行。念无与为乐者，遂至承天寺寻张怀民。怀民亦未寝，相与步于中庭。庭下如积水空明，水中藻、荇交横，盖竹柏影也。何夜无月？何处无竹柏？但少闲人如吾两人者耳。',
    ].join('\n') },
  ],
};
/* 拼成导入用的纯文本：章标题 + 正文，章与章之间空一行，由 BF.smart.chapters 分章。 */
BF.library.sampleText = function () {
  return BF.library.SAMPLE_BOOK.chapters.map(function (c) { return c.title + '\n' + c.text; }).join('\n\n');
};
/* 导入示例书（幂等）：已导入过就直接打开，不再弹重复确认。
   opts.open=false 只入架不开书（截图/批量场景用），opts.notify=false 静默。 */
BF.library.importSample = async function (opts) {
  opts = opts || {};
  const K = BF.store.K;
  const SB = BF.library.SAMPLE_BOOK;
  const meta = BF.store.lsGetArray(K.BOOKS_META, []) || [];
  const exist = meta.find(function (b) { return b && b.sample === 1; });
  if (exist) {
    if (opts.open !== false) { try { await BF.app.openBook(exist.id); } catch (e) { BF.err.report('sample.open', e); } }
    if (opts.notify !== false) BF.noti.info('示例书已在书架：《' + (exist.title || SB.title) + '》');
    return { status: 'exists', book: exist };
  }
  let r;
  try {
    const file = new File([BF.library.sampleText()], SB.title + '.txt', { type: 'text/plain' });
    r = await BF.library.importFile(file, { dupPolicy: 'import' });
  } catch (e) { BF.err.report('sample.import', e); BF.noti.error('示例书导入失败：' + ((e && e.message) || e)); return { status: 'error' }; }
  if (!r || r.status !== 'ok' || !r.book) {
    if (!r || !r.status) BF.noti.error('示例书导入失败');
    return r || { status: 'error' };
  }
  const id = r.book.id;
  try {
    await BF.store.mutate(K.BOOKS_META, function (arr) {
      const b = (arr || []).find(function (x) { return x && x.id === id; });
      if (!b) return false;
      b.title = SB.title;
      b.author = SB.author;
      b.sample = 1;
      return arr;
    });
  } catch (e) { BF.err.report('sample.meta', e); }
  BF.library._refreshShelves(true, 'render.afterSample');
  if (opts.open !== false) {
    try { await BF.app.openBook(id); } catch (e2) { BF.err.report('sample.open', e2); }
  }
  if (opts.notify !== false) BF.noti.success('已加入示例书《' + SB.title + '》：' + SB.chapters.length + ' 篇');
  return { status: 'ok', book: r.book };
};

BF.shareCard = {
  MAX_CHARS: 200,
  PAPER: '#f8f2e8',
  INK: '#24211c',
  SEAL: '#b23a2e',
  SERIF: '"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC","SimSun",serif',
  SANS: '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif',
  /* 三种版式：竖版 3:4（小红书）、方版 1:1（朋友圈）、横版 16:9（公众号/PPT）。 */
  FORMATS: {
    portrait: { key: 'portrait', label: '竖版 3:4', W: 1080, H: 1440, border: 40, pad: 96, brandY: 92, brandFont: 26, dateY: 94, dateFont: 24, qMarkSize: 190, qMarkX: -22, qMarkY: 352, qTop: 392, qH: 628, qMax: 200, baseFont: 58, minFont: 34, lineMul: 1.72, attrY: 1064, attrFont: 34, metaY: 1116, metaFont: 25, noteY: 1172, noteFont: 27, noteLines: 2, sealSize: 104, sealY: 1092, footLineY: 1310, footY: 1330, footFont: 24, repoFont: 20, repoY: 1334, qrSize: 96 },
    square: { key: 'square', label: '方版 1:1', W: 1080, H: 1080, border: 32, pad: 84, brandY: 68, brandFont: 24, dateY: 70, dateFont: 22, qMarkSize: 150, qMarkX: -18, qMarkY: 290, qTop: 322, qH: 420, qMax: 150, baseFont: 50, minFont: 30, lineMul: 1.68, attrY: 790, attrFont: 30, metaY: 836, metaFont: 23, noteY: 886, noteFont: 25, noteLines: 2, sealSize: 88, sealY: 812, footLineY: 998, footY: 1014, footFont: 22, repoFont: 18, repoY: 1018, qrSize: 60 },
    wide: { key: 'wide', label: '横版 16:9', W: 1200, H: 675, border: 26, pad: 72, brandY: 54, brandFont: 22, dateY: 56, dateFont: 20, qMarkSize: 120, qMarkX: -14, qMarkY: 196, qTop: 196, qH: 290, qMax: 200, baseFont: 42, minFont: 26, lineMul: 1.68, attrY: 508, attrFont: 28, metaY: 544, metaFont: 21, noteY: 582, noteFont: 23, noteLines: 1, sealSize: 84, sealY: 508, footLineY: 602, footY: 614, footFont: 20, repoFont: 17, repoY: 616, qrSize: 54 },
  },
  W: 1080,
  H: 1440,
  /* 成图页脚二维码：指向在线版落地页，扫码即开北风；纯本地 Canvas 绘制，不联网。 */
  LANDING: 'https://jugu513.github.io/beifeng-reader/',
  drawQR: function (g, x, y, size, url) {
    try {
      if (!BF.qr || !BF.qr.toCanvas) return false;
      g.drawImage(BF.qr.toCanvas(url || BF.shareCard.LANDING, 2), x, y, size, size);
      return true;
    } catch (e) { return false; }
  },
  lastTruncated: false,
  _cur: null,
  normalize: function (s) {
    return String(s == null ? '' : s).replace(/\r/g, '').split('\n')
      .map(function (l) { return l.replace(/[ \t\u00a0]+/g, ' ').trim(); })
      .filter(function (l) { return l.length > 0; })
      .join('\n');
  },
  clip: function (s, n) {
    const t = String(s == null ? '' : s).trim();
    return t.length > n ? t.slice(0, n - 1) + '…' : t;
  },
  /* 折行 + 避头尾：句读、闭括号不落行首；开括号、引号不孤悬行尾。 */
  wrap: function (text, maxChars) {
    const SC = BF.shareCard;
    const NO_HEAD = '，。、；：？！》」』】）…—,.!?;:)]}';
    const NO_TAIL = '「『【（《([{';
    const lines = [];
    SC.normalize(text).split('\n').forEach(function (para) {
      let cur = '';
      for (let i = 0; i < para.length; i++) {
        const ch = para.charAt(i);
        if (cur.length >= maxChars) {
          if (NO_HEAD.indexOf(ch) >= 0) { cur += ch; lines.push(cur); cur = ''; continue; }
          let carry = '';
          while (cur.length > 1 && NO_TAIL.indexOf(cur.charAt(cur.length - 1)) >= 0) {
            carry = cur.charAt(cur.length - 1) + carry;
            cur = cur.slice(0, -1);
          }
          lines.push(cur);
          cur = carry + ch;
        } else {
          cur += ch;
        }
      }
      if (cur) lines.push(cur);
    });
    return lines;
  },
  /* 纸张颗粒：固定种子，保证同一句话每次生成的卡片完全一致（不抖）。 */
  seedNoise: function (g, W, H) {
    let s = 20261224;
    for (let i = 0; i < 900; i++) {
      s = (s * 1103515245 + 12345) % 2147483648;
      const x = s % W;
      s = (s * 1103515245 + 12345) % 2147483648;
      const y = s % H;
      g.fillStyle = (i % 3 === 0) ? 'rgba(178,58,46,0.035)' : 'rgba(36,33,28,0.035)';
      g.fillRect(x, y, 1.5, 1.5);
    }
  },
  /* 朱砂印章「北风读书」：右列自上而下「北风」，左列「读书」，白文方印。 */
  drawSeal: function (g, x, y, size) {
    const SC = BF.shareCard;
    g.save();
    g.fillStyle = SC.SEAL;
    g.fillRect(x, y, size, size);
    g.strokeStyle = 'rgba(255,255,255,0.82)';
    g.lineWidth = Math.max(2, size * 0.03);
    g.strokeRect(x + size * 0.08, y + size * 0.08, size - size * 0.16, size - size * 0.16);
    g.fillStyle = '#fff';
    g.font = '700 ' + Math.round(size * 0.34) + 'px ' + SC.SERIF;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const pts = [[0.69, 0.32, '北'], [0.69, 0.69, '风'], [0.31, 0.32, '读'], [0.31, 0.69, '书']];
    pts.forEach(function (p) { g.fillText(p[2], x + size * p[0], y + size * p[1]); });
    g.restore();
  },
  render: function (o) {
    o = o || {};
    const SC = BF.shareCard;
    const F = SC.FORMATS[o.format] || SC.FORMATS.portrait;
    const W = F.W, H = F.H, pad = F.pad;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    if (!g) throw new Error('浏览器不支持 Canvas 2D');
    g.fillStyle = SC.PAPER;
    g.fillRect(0, 0, W, H);
    SC.seedNoise(g, W, H);
    g.strokeStyle = 'rgba(178,58,46,0.26)';
    g.lineWidth = 2;
    g.strokeRect(F.border, F.border, W - F.border * 2, H - F.border * 2);

    /* 顶栏：品牌与日期 */
    g.textBaseline = 'top';
    g.textAlign = 'left';
    g.fillStyle = SC.SEAL;
    g.font = '600 ' + F.brandFont + 'px ' + SC.SANS;
    g.fillText('北 风 · 读 书 卡 片', pad, F.brandY);
    const d = new Date(o.date || Date.now());
    const ds = d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
    g.fillStyle = 'rgba(36,33,28,0.52)';
    g.font = '400 ' + F.dateFont + 'px ' + SC.SANS;
    g.textAlign = 'right';
    g.fillText(ds, W - pad, F.dateY);

    /* 起首引号 */
    g.fillStyle = 'rgba(178,58,46,0.16)';
    g.font = '700 ' + F.qMarkSize + 'px ' + SC.SERIF;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillText('“', pad + F.qMarkX, F.qMarkY);
    g.textBaseline = 'top';

    /* 正文：字号随版面与篇幅自适应；超过上限或仍放不下就截断并明示 */
    let raw = SC.normalize(o.quote || '');
    SC.lastTruncated = false;
    if (raw.length > F.qMax) { raw = raw.slice(0, F.qMax).replace(/[，。、；：\s]+$/, '') + '……'; SC.lastTruncated = true; }
    const maxW = W - pad * 2;
    let lines = [], fs = F.baseFont, lineH = Math.round(fs * F.lineMul), perLine = 15;
    for (; fs >= F.minFont; fs -= 2) {
      perLine = Math.max(8, Math.floor(maxW / fs));
      lines = SC.wrap(raw, perLine);
      lineH = Math.round(fs * F.lineMul);
      if (lines.length * lineH <= F.qH) break;
    }
    if (lines.length * lineH > F.qH) {
      const keep = Math.max(1, Math.floor(F.qH / lineH));
      lines = lines.slice(0, keep);
      lines[keep - 1] = SC.clip(lines[keep - 1], Math.max(4, perLine - 2)) + '……';
      SC.lastTruncated = true;
    }
    g.fillStyle = SC.INK;
    g.font = '400 ' + fs + 'px ' + SC.SERIF;
    let y = F.qTop;
    lines.forEach(function (l) { g.fillText(l, pad, y); y += lineH; });

    /* 出处与印章留出右侧空间，长书名自动截断而不是压到印章上 */
    const rightAvail = W - pad * 2 - F.sealSize - 36;
    const titleMax = Math.max(6, Math.floor(rightAvail / F.attrFont) - 6);
    const bt = SC.clip(o.bookTitle || '未命名', titleMax);
    const author = SC.clip(o.author || '', Math.max(6, Math.floor(rightAvail / F.metaFont) - 14));
    const chap = SC.clip(o.chapterTitle || '', Math.max(8, Math.floor(rightAvail / F.metaFont) - (author ? author.length + 3 : 2)));
    g.fillStyle = 'rgba(36,33,28,0.86)';
    g.font = '500 ' + F.attrFont + 'px ' + SC.SERIF;
    g.fillText('摘自《' + bt + '》', pad, F.attrY);
    const meta = [author, chap].filter(Boolean).join(' · ');
    if (meta) {
      g.fillStyle = 'rgba(36,33,28,0.54)';
      g.font = '400 ' + F.metaFont + 'px ' + SC.SANS;
      g.fillText(SC.clip(meta, Math.max(10, Math.floor(rightAvail / F.metaFont) - 1)), pad, F.metaY);
    }

    /* 批注（有则带上，按版式限制行数，不压印章） */
    const note = SC.normalize(o.note || '');
    if (note) {
      const per = Math.max(10, Math.floor(rightAvail / F.noteFont));
      const nl = SC.wrap(note, per);
      const shown = nl.slice(0, F.noteLines);
      if (nl.length > F.noteLines) shown[F.noteLines - 1] = SC.clip(shown[F.noteLines - 1], Math.max(4, per - 2)) + '……';
      g.fillStyle = 'rgba(178,58,46,0.78)';
      g.font = '400 ' + F.noteFont + 'px ' + SC.SANS;
      let ny = F.noteY;
      shown.forEach(function (l, i) { g.fillText((i === 0 ? '批注：' : '　　　') + l, pad, ny); ny += Math.round(F.noteFont * 1.45); });
    }

    SC.drawSeal(g, W - pad - F.sealSize, F.sealY, F.sealSize);

    /* 页脚：品牌 + 仓库地址（分享出去自带出处） */
    g.strokeStyle = 'rgba(36,33,28,0.16)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(pad, F.footLineY);
    g.lineTo(W - pad, F.footLineY);
    g.stroke();
    g.fillStyle = 'rgba(36,33,28,0.56)';
    g.font = '400 ' + F.footFont + 'px ' + SC.SANS;
    g.fillText('北风', pad, F.footY);
    const qrSize = F.qrSize || 72;
    const qrX = W - pad - qrSize;
    SC.drawQR(g, qrX, F.footLineY + 10, qrSize, SC.LANDING);
    g.fillStyle = 'rgba(36,33,28,0.42)';
    g.font = '400 ' + F.repoFont + 'px ' + SC.SANS;
    g.textAlign = 'right';
    g.fillText('jugu513/beifeng-reader', qrX - 16, F.repoY);
    g.textAlign = 'left';
    return cv;
  },
  toBlob: function (canvas) {
    return new Promise(function (resolve, reject) {
      try {
        canvas.toBlob(function (b) { if (b) resolve(b); else reject(new Error('画布导出为空')); }, 'image/png');
      } catch (e) { reject(e); }
    });
  },
  /* 预览面板：选版式、临时加批注、保存 PNG / 复制图片。纯本地 Canvas，不联网。 */
  _buildPanel: function () {
    const SC = BF.shareCard;
    const pid = 'share-card-panel';
    if (document.getElementById(pid)) return;
    BF._panel(pid, '读书卡片', { cls: 'dlg-shell', cssText: '--dlg-w:min(600px,94vw)', bodyId: 'sc-body', bodyCss: 'padding:12px 14px 14px;overflow-y:auto;min-height:0' });
    const body = document.getElementById('sc-body');
    if (!body) return;
    body.innerHTML =
      '<div class="sc-prev">' +
        '<img id="sc-img" alt="卡片预览" class="sc-prev__img">' +
      '</div>' +
      '<div id="sc-fmts" class="sc-row">' +
        Object.keys(SC.FORMATS).map(function (k) { return '<button type="button" class="btn btn-xs" data-sc-fmt="' + k + '">' + SC.FORMATS[k].label + '</button>'; }).join('') +
      '</div>' +
      '<input id="sc-note" type="text" maxlength="80" placeholder="加一句批注（可选，留空不带）" class="sc-note-inp">' +
      '<div class="sc-hint">竖版 3:4 / 方版 1:1 / 横版 16:9，图片在本机生成。</div>' +
      '<div class="sc-row sc-row--end">' +
        '<button type="button" class="btn btn-sm" data-sc-copy>复制图片</button>' +
        '<button type="button" class="btn btn-sm primary" data-sc-save>保存 PNG</button>' +
      '</div>';
    body.querySelectorAll('[data-sc-fmt]').forEach(function (btn) {
      btn.onclick = function () { if (!SC._cur) return; SC._cur.format = btn.getAttribute('data-sc-fmt'); SC._paint(); };
    });
    const noteEl = body.querySelector('#sc-note');
    let _tm = null;
    if (noteEl) {
      noteEl.oninput = function () {
        clearTimeout(_tm);
        _tm = setTimeout(function () { if (SC._cur) { SC._cur.note = noteEl.value; SC._paint(); } }, 180);
      };
    }
    const saveBtn = body.querySelector('[data-sc-save]');
    if (saveBtn) saveBtn.onclick = function () { SC.saveCurrent(); };
    const copyBtn = body.querySelector('[data-sc-copy]');
    if (copyBtn) copyBtn.onclick = function () { SC.copyCurrent(); };
  },
  _paint: function () {
    const SC = BF.shareCard, c = SC._cur;
    const body = document.getElementById('sc-body');
    if (!c || !body) return;
    const img = body.querySelector('#sc-img');
    const noteEl = body.querySelector('#sc-note');
    if (noteEl && document.activeElement !== noteEl) noteEl.value = c.note || '';
    body.querySelectorAll('[data-sc-fmt]').forEach(function (b) { b.classList.toggle('primary', b.getAttribute('data-sc-fmt') === c.format); });
    try {
      c.canvas = SC.render({ quote: c.quote, bookTitle: c.bookTitle, author: c.author, chapterTitle: c.chapterTitle, note: c.note, format: c.format });
      c.blob = null;
      if (img) img.src = c.canvas.toDataURL('image/png');
    } catch (e) { BF.err.report('shareCard.paint', e); BF.noti.error('卡片预览失败：' + ((e && e.message) || '')); }
  },
  _blobOf: async function () {
    const SC = BF.shareCard, c = SC._cur;
    if (!c || !c.canvas) throw new Error('没有可用的卡片');
    if (!c.blob) c.blob = await SC.toBlob(c.canvas);
    return c.blob;
  },
  open: function (o) {
    o = o || {};
    const SC = BF.shareCard;
    SC._cur = {
      quote: String(o.quote || ''), bookTitle: o.bookTitle || '', author: o.author || '', chapterTitle: o.chapterTitle || '',
      note: String(o.note || ''), format: (o.format && SC.FORMATS[o.format]) ? o.format : 'portrait', bookId: o.bookId || '', hlId: o.hlId || '',
    };
    SC._buildPanel();
    SC._paint();
    try { BF.sheet.open('share-card-panel'); } catch (e) { BF.err.report('shareCard.open', e); }
    return true;
  },
  saveCurrent: async function () {
    const SC = BF.shareCard, c = SC._cur;
    if (!c || !c.canvas) { BF.noti.warn('卡片还没生成'); return false; }
    try {
      const blob = await SC._blobOf();
      const safe = BF.sanitizeFilename ? BF.sanitizeFilename(c.bookTitle || '北风') : (c.bookTitle || '北风');
      const ok = await BF.download(safe + '_卡片.png', blob);
      if (ok) BF.noti.success('已保存读书卡片' + (SC.lastTruncated ? '（选文较长，已截取前 ' + ((SC.FORMATS[c.format] || SC.FORMATS.portrait).qMax) + ' 字）' : ''));
      return !!ok;
    } catch (e) { BF.err.report('shareCard.export', e); BF.noti.error('卡片保存失败：' + ((e && e.message) || '未知错误')); return false; }
  },
  copyCurrent: async function () {
    const SC = BF.shareCard, c = SC._cur;
    if (!c || !c.canvas) { BF.noti.warn('卡片还没生成'); return false; }
    try {
      if (!navigator.clipboard || !navigator.clipboard.write || typeof window.ClipboardItem === 'undefined') {
        BF.noti.warn('当前浏览器不支持复制图片，可用「保存 PNG」');
        return false;
      }
      const blob = await SC._blobOf();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      BF.noti.success('卡片已复制到剪贴板');
      return true;
    } catch (e) { BF.err.report('shareCard.copy', e); BF.noti.warn('复制失败，可用「保存 PNG」'); return false; }
  },
  /* 从划线/批注条目直接出卡片（带该条的批注）。 */
  fromHighlight: async function (hlId) {
    try {
      const hs = BF.store.lsGetArray(BF.store.K.HIGHLIGHTS, []) || [];
      const h = hs.find(function (x) { return x && x.id === hlId; });
      if (!h) { BF.noti.warn('划线不存在'); return false; }
      const bid = h.bookId || BF.appState.currentBookId;
      const books = BF.store.lsGetArray(BF.store.K.BOOKS_META, []) || [];
      const b = books.find(function (x) { return x && x.id === bid; }) || {};
      const titles = (await BF.library.getChapterTitles(bid)) || [];
      const ch = (typeof h.chapterIdx === 'number' && titles[h.chapterIdx]) ? titles[h.chapterIdx] : (typeof h.chapterIdx === 'number' ? '第' + (h.chapterIdx + 1) + '章' : '');
      return BF.shareCard.open({ quote: h.text || '', bookTitle: b.title || '', author: b.author || '', chapterTitle: ch, note: h.note || '', bookId: bid, hlId: hlId });
    } catch (e) { BF.err.report('shareCard.fromHighlight', e); BF.noti.error('生成卡片失败'); return false; }
  },
};

/* 选中文字 → 本书/本篇/批注 → 打开卡片预览（选版式、可加批注、保存/复制）。
   空选区明确提示。真正落盘在 BF.shareCard.saveCurrent，走 BF.download。 */
BF.reader.shareSelCard = async function () {
  const t = (BF.reader.__lastSelText || '').trim() || (((window.getSelection && window.getSelection()) || {}).toString() || '').trim();
  if (!t) { BF.noti.warn('先选中正文文字'); BF.reader.hideSel(); return false; }
  const st = (BF.reader && BF.reader.state) || {};
  const book = st.book || {};
  let note = '';
  try {
    const bid = BF.appState.currentBookId;
    const hs = BF.store.lsGetArray(BF.store.K.HIGHLIGHTS, []) || [];
    const hit = hs.find(function (x) { return x && x.bookId === bid && String(x.text || '').trim() === t; });
    if (hit && hit.note) note = String(hit.note).trim();
  } catch (e) { BF.err.report('shareCard.note', e); }
  try {
    BF.shareCard.open({ quote: t, bookTitle: book.title || '', author: book.author || '', chapterTitle: st.title || '', note: note, bookId: BF.appState.currentBookId });
    BF.reader.hideSel();
    return true;
  } catch (e2) { BF.err.report('shareCard.open', e2); BF.noti.error('卡片生成失败：' + ((e2 && e2.message) || '未知错误')); return false; }
};

/* 阅读报告长图（年度 / 本月）：数据全部来自本机日账与标注表，不联网。
   入口：足迹页「生成阅读报告」按钮 / 命令 stats.report；面板可切换年度与本月、
   保存 PNG 或复制图片。排版与读书卡片同一套纸色、朱砂印章与字体。 */
BF.shareReport = {
  W: 1080,
  H: 1920,
  lastData: null,
  _cur: null,
  _defaultPeriod: function () { return 'year'; },
  _fmtDur: function (min) {
    min = Math.max(0, Math.round(min || 0));
    if (min < 60) return { main: String(min), unit: '分钟' };
    const h = Math.floor(min / 60), r = min % 60;
    return { main: r ? (h + ' 时 ' + r) : String(h), unit: r ? '分' : '小时' };
  },
  collect: function (period) {
    period = (period === 'month') ? 'month' : 'year';
    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth();
    const K = BF.store.K;
    const daily = BF.store.lsGet(K.DAILY, {}) || {};
    const minOf = function (sec) { return Math.round((Number(sec) || 0) / 60); };
    const startMs = period === 'month' ? new Date(y, m, 1).getTime() : new Date(y, 0, 1).getTime();
    const endMs = Date.now() + 1;
    let sec = 0, activeDays = 0;
    Object.keys(daily).forEach(function (k) {
      const t = new Date(k + 'T00:00:00').getTime();
      if (!isFinite(t) || t < startMs || t >= endMs) return;
      const v = Number(daily[k]) || 0;
      sec += v;
      if (v > 0) activeDays++;
    });
    let bars = [];
    if (period === 'year') {
      const arr = new Array(12).fill(0);
      Object.keys(daily).forEach(function (k) {
        const p = String(k).split('-').map(Number);
        if (p[0] === y && p[1] >= 1 && p[1] <= 12) arr[p[1] - 1] += Number(daily[k]) || 0;
      });
      bars = arr.map(function (v, i) { return { label: (i + 1) + '月', min: minOf(v) }; });
    } else {
      const dim = new Date(y, m + 1, 0).getDate();
      const arr = new Array(dim).fill(0);
      Object.keys(daily).forEach(function (k) {
        const p = String(k).split('-').map(Number);
        if (p[0] === y && p[1] === m + 1 && p[2] >= 1 && p[2] <= dim) arr[p[2] - 1] += Number(daily[k]) || 0;
      });
      bars = arr.map(function (v, i) { return { label: String(i + 1), min: minOf(v) }; });
    }
    const books = BF.store.lsGetArray(K.BOOKS_META, []) || [];
    const bmap = {};
    books.forEach(function (b) { if (b && b.id) bmap[b.id] = b; });
    const top = ((BF.stats && BF.stats.bookList) ? BF.stats.bookList() : []).slice(0, 5).map(function (x) {
      const b = bmap[x.id];
      return { title: b ? b.title : '已删除的书', min: minOf(x.sec) };
    }).filter(function (x) { return x.min > 0; }).slice(0, 3);
    const inRange = function (ts) { return typeof ts === 'number' && ts >= startMs && ts < endMs; };
    const hlsAll = BF.store.lsGetArray(K.HIGHLIGHTS, []) || [];
    const notesAll = BF.store.lsGetArray(K.NOTES, []) || [];
    const hls = hlsAll.filter(function (h) { return h && inRange(h.created || h.createdAt); });
    const notes = notesAll.filter(function (h) { return h && inRange(h.created || h.createdAt); });
    const srcH = (hls.length ? hls : hlsAll).slice().sort(function (a, b) { return ((b.created || b.createdAt || 0) - (a.created || a.createdAt || 0)); })[0];
    let quote = null;
    if (srcH && srcH.text) {
      const b = bmap[srcH.bookId] || {};
      quote = { text: String(srcH.text).slice(0, 140), book: b.title || '' };
    }
    const si = (BF.stats && BF.stats.streakInfo) ? BF.stats.streakInfo() : { current: 0, best: 0 };
    return {
      period: period, label: period === 'month' ? (y + ' 年 ' + (m + 1) + ' 月') : (y + ' 年度'),
      rangeText: period === 'month' ? (y + '.' + String(m + 1).padStart(2, '0') + '.01 起') : (y + '.01.01 起'),
      sec: sec, minutes: minOf(sec), activeDays: activeDays, streak: si.current || 0, best: si.best || 0,
      totalLabel: (BF.stats && BF.stats.totalLabel) ? BF.stats.totalLabel() : '',
      hls: hls.length, notes: notes.length, top: top, bars: bars, quote: quote,
      bookCount: books.length, generatedAt: Date.now(),
    };
  },
  /* 书架书单：把书架前 12 本按「在读 → 最近阅读 → 最近导入」排成可晒的清单长图。 */
  collectBookList: function () {
    const books = BF.store.lsGetArray(BF.store.K.BOOKS_META, []) || [];
    const stateOf = function (b) {
      const tc = b.totalChapters || 0;
      const cc = typeof b.currentChapter === 'number' ? b.currentChapter : 0;
      const pct = tc > 0 ? Math.min(100, Math.round(cc / tc * 100)) : 0;
      if (b.wish) return { text: '想读', pct: 0, rank: 0 };
      if (pct >= 100) return { text: '已读完', pct: 100, rank: 3 };
      if (cc > 0 || pct > 0) return { text: '在读 ' + pct + '%', pct: pct, rank: 2 };
      return { text: '未开始', pct: 0, rank: 1 };
    };
    const rows = books.filter(function (b) { return b && b.title; }).map(function (b) {
      const st = stateOf(b);
      return { title: b.title, author: b.author || '', state: st.text, rank: st.rank, lastRead: b.lastRead || 0, importedAt: b.importedAt || 0 };
    }).sort(function (a, b) {
      if (b.rank !== a.rank) return b.rank - a.rank;
      if (b.lastRead !== a.lastRead) return b.lastRead - a.lastRead;
      return b.importedAt - a.importedAt;
    }).slice(0, 12);
    return {
      period: 'list', label: '我的书架', subtitle: '共 ' + books.length + ' 册' + (books.length > rows.length ? ' · 展示前 ' + rows.length + ' 本' : ''),
      books: rows, generatedAt: Date.now(),
    };
  },
  renderBookList: function (data) {
    const SC = BF.shareCard, SR = BF.shareReport;
    const W = SR.W, pad = 84;
    const rows = data.books || [];
    const H = Math.max(1200, 470 + rows.length * 92 + 190);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    if (!g) throw new Error('浏览器不支持 Canvas 2D');
    g.fillStyle = SC.PAPER;
    g.fillRect(0, 0, W, H);
    SC.seedNoise(g, W, H);
    g.strokeStyle = 'rgba(178,58,46,0.26)';
    g.lineWidth = 2;
    g.strokeRect(36, 36, W - 72, H - 72);
    g.textBaseline = 'top';
    g.textAlign = 'left';
    g.fillStyle = SC.SEAL;
    g.font = '600 26px ' + SC.SANS;
    g.fillText('北 风 · 书 架 书 单', pad, 84);
    g.fillStyle = SC.INK;
    g.font = '700 66px ' + SC.SERIF;
    g.fillText(data.label, pad, 132);
    g.fillStyle = 'rgba(36,33,28,0.54)';
    g.font = '400 24px ' + SC.SANS;
    g.fillText(data.subtitle, pad, 222);
    g.strokeStyle = 'rgba(36,33,28,0.12)';
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(pad, 274); g.lineTo(W - pad, 274); g.stroke();
    let y = 304;
    if (!rows.length) {
      g.fillStyle = 'rgba(36,33,28,0.42)';
      g.font = '400 28px ' + SC.SANS;
      g.fillText('书架还空着。导入一本书，或先读示例书。', pad, y + 20);
    } else {
      rows.forEach(function (b, i) {
        g.fillStyle = 'rgba(178,58,46,0.78)';
        g.font = '600 26px ' + SC.SANS;
        g.fillText(String(i + 1).padStart(2, '0'), pad, y + 8);
        g.fillStyle = SC.INK;
        g.font = '500 32px ' + SC.SERIF;
        g.fillText(SC.clip(b.title, 19), pad + 58, y + 2);
        const meta = [b.author, b.state].filter(Boolean).join(' · ');
        g.fillStyle = 'rgba(36,33,28,0.52)';
        g.font = '400 22px ' + SC.SANS;
        g.fillText(SC.clip(meta, 30), pad + 58, y + 44);
        if (i < rows.length - 1) {
          g.strokeStyle = 'rgba(36,33,28,0.08)';
          g.lineWidth = 1;
          g.beginPath(); g.moveTo(pad + 58, y + 82); g.lineTo(W - pad, y + 82); g.stroke();
        }
        y += 92;
      });
    }
    const footY = H - 130;
    g.fillStyle = 'rgba(36,33,28,0.56)';
    g.font = '400 22px ' + SC.SANS;
    g.fillText('北风', pad, footY);
    const qrSize = 84, qrX = W - pad - qrSize;
    SC.drawQR(g, qrX, footY - 36, qrSize, SC.LANDING);
    g.fillStyle = 'rgba(36,33,28,0.42)';
    g.font = '400 18px ' + SC.SANS;
    g.textAlign = 'right';
    g.fillText('jugu513/beifeng-reader', qrX - 16, footY + 4);
    g.textAlign = 'left';
    SC.drawSeal(g, qrX - 104, footY - 110, 88);
    return cv;
  },
  _rr: function (g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  },
  _cell: function (g, SC, x, y, w, h, label, value, unit, sub) {
    g.fillStyle = 'rgba(36,33,28,0.04)';
    BF.shareReport._rr(g, x, y, w, h, 18);
    g.fill();
    g.strokeStyle = 'rgba(36,33,28,0.10)';
    g.lineWidth = 1.5;
    BF.shareReport._rr(g, x, y, w, h, 18);
    g.stroke();
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillStyle = 'rgba(36,33,28,0.56)';
    g.font = '500 24px ' + SC.SANS;
    g.fillText(label, x + 26, y + 22);
    g.fillStyle = SC.INK;
    const vStr = String(value);
    const vFont = vStr.length > 8 ? 40 : (vStr.length > 5 ? 48 : 62);
    g.font = '700 ' + vFont + 'px ' + SC.SERIF;
    g.fillText(vStr, x + 26, y + 62);
    if (unit) {
      const tw = g.measureText(vStr).width;
      g.fillStyle = 'rgba(36,33,28,0.58)';
      g.font = '400 24px ' + SC.SANS;
      g.fillText(unit, x + 26 + tw + 8, y + 62 + vFont - 28);
    }
    if (sub) {
      g.fillStyle = 'rgba(36,33,28,0.50)';
      g.font = '400 20px ' + SC.SANS;
      g.fillText(BF.shareCard.clip(sub, 22), x + 26, y + h - 38);
    }
  },
  render: function (data) {
    const SC = BF.shareCard, SR = BF.shareReport;
    const W = SR.W, pad = 84;
    const wish = (data && typeof data.wish === 'string') ? data.wish.trim().slice(0, 120) : '';
    const wishH = wish ? 240 : 0;
    const H = SR.H + wishH;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    if (!g) throw new Error('浏览器不支持 Canvas 2D');
    g.fillStyle = SC.PAPER;
    g.fillRect(0, 0, W, H);
    SC.seedNoise(g, W, H);
    g.strokeStyle = 'rgba(178,58,46,0.26)';
    g.lineWidth = 2;
    g.strokeRect(36, 36, W - 72, H - 72);

    /* 页头 */
    g.textBaseline = 'top';
    g.textAlign = 'left';
    g.fillStyle = SC.SEAL;
    g.font = '600 26px ' + SC.SANS;
    g.fillText('北 风 · 阅 读 报 告', pad, 84);
    g.fillStyle = SC.INK;
    g.font = '700 66px ' + SC.SERIF;
    g.fillText(data.label, pad, 132);
    g.fillStyle = 'rgba(36,33,28,0.54)';
    g.font = '400 24px ' + SC.SANS;
    g.fillText(data.rangeText + ' · 本期阅读 ' + data.activeDays + ' 天 · 共 ' + data.bookCount + ' 册藏书', pad, 222);

    /* 四格总览 */
    const cw = (W - pad * 2 - 22) / 2, ch = 176;
    const dur = SR._fmtDur(data.minutes);
    SR._cell(g, SC, pad, 292, cw, ch, '本期阅读时长', dur.main, dur.unit, data.minutes ? '合计约 ' + data.minutes + ' 分钟' : '本期还没有阅读记录');
    SR._cell(g, SC, pad + cw + 22, 292, cw, ch, '阅读天数', data.activeDays, '天', '当前连续 ' + data.streak + ' 天 · 最长 ' + data.best + ' 天');
    SR._cell(g, SC, pad, 292 + ch + 22, cw, ch, '划线 / 便签', data.hls + data.notes, '条', '划线 ' + data.hls + ' · 便签 ' + data.notes);
    SR._cell(g, SC, pad + cw + 22, 292 + ch + 22, cw, ch, '累计阅读', data.totalLabel || '—', '', '来自本机全部日账');

    /* 月度/日度柱图 */
    g.fillStyle = 'rgba(36,33,28,0.56)';
    g.font = '500 24px ' + SC.SANS;
    g.fillText(data.period === 'month' ? '每 日 阅 读 · 分钟' : '每 月 阅 读 · 分钟', pad, 692);
    const chartX = pad, chartY = 742, chartW = W - pad * 2, chartH = 360;
    const bars = data.bars || [];
    const maxMin = Math.max(1, Math.max.apply(null, bars.map(function (b) { return b.min || 0; })));
    const n = bars.length || 1;
    const gap = n > 20 ? 4 : 10;
    const bw = Math.max(3, Math.min(56, (chartW - gap * (n - 1)) / n));
    const totalBarsW = bw * n + gap * (n - 1);
    const bx0 = chartX + (chartW - totalBarsW) / 2;
    g.strokeStyle = 'rgba(36,33,28,0.12)';
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(pad, chartY + chartH); g.lineTo(W - pad, chartY + chartH); g.stroke();
    if (!bars.some(function (b) { return b.min > 0; })) {
      g.fillStyle = 'rgba(36,33,28,0.42)';
      g.font = '400 26px ' + SC.SANS;
      g.textAlign = 'center';
      g.fillText('这一期还没有阅读记录', W / 2, chartY + chartH / 2 - 14);
      g.textAlign = 'left';
    } else {
      bars.forEach(function (b, i) {
        const v = Math.max(0, b.min || 0);
        const h = v > 0 ? Math.max(6, Math.round(v / maxMin * (chartH - 10))) : 2;
        const x = bx0 + i * (bw + gap);
        g.fillStyle = i === bars.length - 1 && data.period === 'month' ? SC.SEAL : 'rgba(178,58,46,0.72)';
        SR._rr(g, x, chartY + chartH - h, bw, h, Math.min(6, bw / 2));
        g.fill();
        const showLabel = data.period === 'year' ? true : (i === 0 || (i + 1) % 5 === 0 || i === bars.length - 1);
        if (showLabel) {
          g.fillStyle = 'rgba(36,33,28,0.46)';
          g.font = '400 18px ' + SC.SANS;
          g.textAlign = 'center';
          g.fillText(b.label, x + bw / 2, chartY + chartH + 12);
        }
      });
      g.textAlign = 'right';
      g.fillStyle = 'rgba(36,33,28,0.42)';
      g.font = '400 18px ' + SC.SANS;
      g.fillText('单段最高 ' + maxMin + ' 分钟', W - pad, chartY - 4);
      g.textAlign = 'left';
    }

    /* 常读的书 Top3 */
    let ty = 1218;
    g.fillStyle = 'rgba(36,33,28,0.56)';
    g.font = '500 24px ' + SC.SANS;
    g.fillText('最 常 读 的 书', pad, ty - 42);
    const top = data.top || [];
    if (!top.length) {
      g.fillStyle = 'rgba(36,33,28,0.42)';
      g.font = '400 26px ' + SC.SANS;
      g.fillText('还没有按书统计的阅读时长', pad, ty + 8);
    } else {
      const topMax = top[0].min || 1;
      top.forEach(function (b, i) {
        g.fillStyle = 'rgba(178,58,46,0.78)';
        g.font = '600 26px ' + SC.SANS;
        g.fillText(String(i + 1).padStart(2, '0'), pad, ty + 8);
        g.fillStyle = SC.INK;
        g.font = '500 30px ' + SC.SERIF;
        g.fillText(BF.shareCard.clip(b.title, 18), pad + 58, ty + 4);
        g.fillStyle = 'rgba(36,33,28,0.56)';
        g.font = '400 22px ' + SC.SANS;
        g.textAlign = 'right';
        g.fillText(b.min + ' 分钟', W - pad, ty + 10);
        g.textAlign = 'left';
        g.fillStyle = 'rgba(36,33,28,0.08)';
        SR._rr(g, pad + 58, ty + 50, W - pad * 2 - 58, 8, 4);
        g.fill();
        g.fillStyle = 'rgba(178,58,46,0.62)';
        SR._rr(g, pad + 58, ty + 50, Math.max(12, (W - pad * 2 - 58) * b.min / topMax), 8, 4);
        g.fill();
        ty += 82;
      });
    }

    /* 本期金句 */
    const qy = 1560;
    g.fillStyle = SC.SEAL;
    g.font = '600 22px ' + SC.SANS;
    g.fillText('本 期 摘 录', pad, qy);
    g.fillStyle = 'rgba(36,33,28,0.12)';
    g.fillRect(pad, qy + 38, W - pad * 2, 1.5);
    if (data.quote && data.quote.text) {
      const lines = SC.wrap(data.quote.text, 22).slice(0, 3);
      g.fillStyle = SC.INK;
      g.font = '400 34px ' + SC.SERIF;
      let qy2 = qy + 62;
      lines.forEach(function (l) { g.fillText(l, pad, qy2); qy2 += 56; });
      g.fillStyle = 'rgba(36,33,28,0.54)';
      g.font = '400 23px ' + SC.SANS;
      g.fillText('摘自《' + BF.shareCard.clip(data.quote.book || '未命名', 18) + '》', pad, Math.min(qy2 + 6, 1790));
    } else {
      g.fillStyle = 'rgba(36,33,28,0.42)';
      g.font = '400 28px ' + SC.SANS;
      g.fillText('还没有划线摘录。在正文里选中句子并划线，报告中会显示。', pad, qy + 70);
    }
    SC.drawSeal(g, W - pad - 88, 1600, 88);

    /* 页脚（无寄语时坐标与旧版逐像素一致） */
    g.strokeStyle = 'rgba(36,33,28,0.16)';
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(pad, 1822); g.lineTo(W - pad, 1822); g.stroke();
    g.fillStyle = 'rgba(36,33,28,0.56)';
    g.font = '400 22px ' + SC.SANS;
    g.fillText('北风', pad, 1842);
    const qrSize = 80, qrX = W - pad - qrSize;
    SC.drawQR(g, qrX, 1828, qrSize, SC.LANDING);
    g.fillStyle = 'rgba(36,33,28,0.42)';
    g.font = '400 18px ' + SC.SANS;
    g.textAlign = 'right';
    g.fillText('jugu513/beifeng-reader', qrX - 16, 1846);
    g.textAlign = 'left';

    /* 可选寄语（用户点按钮才生成；只依据本机统计数字，绘于页脚下方） */
    if (wish) {
      const wy = 1872;
      g.fillStyle = SC.SEAL;
      g.font = '600 22px ' + SC.SANS;
      g.fillText((data.period === 'month' ? '本 月 寄 语' : '年 度 寄 语') + ' · 取自本机阅读数据', pad, wy);
      g.fillStyle = 'rgba(36,33,28,0.12)';
      g.fillRect(pad, wy + 38, W - pad * 2, 1.5);
      const wlines = SC.wrap(wish, 30);
      const shown = wlines.slice(0, 3);
      if (wlines.length > 3) shown[2] = shown[2].slice(0, 29) + '…';
      g.fillStyle = SC.INK;
      g.font = '400 30px ' + SC.SERIF;
      let wy2 = wy + 62;
      shown.forEach(function (l) { g.fillText(l, pad, wy2); wy2 += 48; });
    }
    return cv;
  },
  _panel: function () {
    const SR = BF.shareReport;
    const pid = 'share-report-panel';
    if (document.getElementById(pid)) return;
    BF._panel(pid, '阅读报告', { cls: 'dlg-shell', cssText: '--dlg-w:min(600px,94vw)', bodyId: 'sr-body', bodyCss: 'padding:12px 14px 14px;overflow-y:auto;min-height:0' });
    const body = document.getElementById('sr-body');
    if (!body) return;
    body.innerHTML =
      '<div class="sc-prev sc-prev--plain">' +
        '<img id="sr-img" alt="阅读报告预览" class="sc-prev__img sc-prev__img--tall">' +
      '</div>' +
      '<div class="sc-row">' +
        '<button type="button" class="btn btn-xs" data-sr-period="year">年度报告</button>' +
        '<button type="button" class="btn btn-xs" data-sr-period="month">本月报告</button>' +
        '<button type="button" class="btn btn-xs" data-sr-kind="booklist">书架书单</button>' +
      '</div>' +
      '<div class="sc-hint">数据来自本机阅读记录与标注。</div>' +
      '<div class="sc-row">' +
        '<button type="button" class="btn btn-xs" data-sr-wish>生成 AI 寄语</button>' +
        '<button type="button" class="btn btn-xs sc-wish-clear" data-sr-wish-clear hidden>去掉寄语</button>' +
      '</div>' +
      '<div class="sc-hint">寄语只发送阅读时长、阅读天数、连读、划线与藏书数这些统计数字，不含书名、正文与摘录。</div>' +
      '<div class="sc-row sc-row--end">' +
        '<button type="button" class="btn btn-sm" data-sr-copy>复制图片</button>' +
        '<button type="button" class="btn btn-sm primary" data-sr-save>保存 PNG</button>' +
      '</div>';
    body.querySelectorAll('[data-sr-period]').forEach(function (btn) {
      btn.onclick = function () { if (!SR._cur) return; SR._cur.kind = 'report'; SR._cur.period = btn.getAttribute('data-sr-period'); SR._paint(); };
    });
    const bl = body.querySelector('[data-sr-kind="booklist"]');
    if (bl) bl.onclick = function () { if (!SR._cur) return; SR._cur.kind = 'booklist'; SR._paint(); };
    const sv = body.querySelector('[data-sr-save]');
    if (sv) sv.onclick = function () { SR.saveCurrent(); };
    const cp = body.querySelector('[data-sr-copy]');
    if (cp) cp.onclick = function () { SR.copyCurrent(); };
    const bw = body.querySelector('[data-sr-wish]');
    if (bw) bw.onclick = function () { SR.aiWish(); };
    const bc = body.querySelector('[data-sr-wish-clear]');
    if (bc) bc.onclick = function () { SR.clearWish(); };
  },
  _paint: function () {
    const SR = BF.shareReport;
    const c = SR._cur;
    const body = document.getElementById('sr-body');
    if (!c || !body) return;
    try {
      if (c.kind === 'booklist') {
        c.data = SR.collectBookList();
        SR.lastData = c.data;
        c.canvas = SR.renderBookList(c.data);
      } else {
        c.data = SR.collect(c.period);
        if (c.wish) c.data.wish = c.wish;
        SR.lastData = c.data;
        c.canvas = SR.render(c.data);
      }
      c.blob = null;
      const img = body.querySelector('#sr-img');
      if (img) img.src = c.canvas.toDataURL('image/png');
      body.querySelectorAll('[data-sr-period]').forEach(function (b) { b.classList.toggle('primary', c.kind !== 'booklist' && b.getAttribute('data-sr-period') === c.period); });
      const bl = body.querySelector('[data-sr-kind="booklist"]');
      if (bl) bl.classList.toggle('primary', c.kind === 'booklist');
      const wl = body.querySelector('[data-sr-wish-clear]');
      if (wl) wl.hidden = !(c.kind !== 'booklist' && c.wish);
    } catch (e) { BF.err.report('shareReport.paint', e); BF.noti.error('阅读报告生成失败：' + ((e && e.message) || '')); }
  },
  /* 可选的 AI 年度寄语：用户主动点击才发请求；只送统计数字，不含书名/正文/摘录。
     内置免费模型开箱即用；无网络、无同源代理或 AI 停用时如实降级，报告照常可用。 */
  aiWish: async function () {
    const SR = BF.shareReport, c = SR._cur;
    if (!c || c.kind === 'booklist') { BF.noti.warn('请先切到年度报告或本月报告'); return false; }
    const body = document.getElementById('sr-body');
    const btn = body && body.querySelector('[data-sr-wish]');
    if (btn) { btn.disabled = true; btn.textContent = '生成中…'; }
    try {
      const d = SR.collect(c.period);
      /* 白名单：只把纯统计数字交给模型，绝不携带书名、正文、划线摘录。 */
      const stat = {
        label: d.label, minutes: d.minutes, activeDays: d.activeDays,
        streak: d.streak, best: d.best, hls: d.hls, notes: d.notes, bookCount: d.bookCount,
      };
      const msgs = [
        { role: 'system', content: '你是中文阅读助手，为读者的年度/月度阅读报告写一句温和克制的寄语。只依据给定的统计数字，不要编造书名、情节或具体事件，不要罗列数字，不要使用markdown或引号，50 到 80 字，结尾自然。' },
        { role: 'user', content: JSON.stringify(stat) },
      ];
      const out = await BF.ai.gateway.call(msgs, { stream: false, timeout: 60000 });
      const text = Array.from(String((out && out.content) || '').replace(/\s+/g, ' ').replace(/^["'「『]|["'」』]$/g, '').trim()).slice(0, 120).join('');
      if (!text) throw new Error('模型没有返回寄语');
      c.wish = text;
      SR._paint();
      BF.noti.success('已生成 AI 寄语');
      return true;
    } catch (e) {
      BF.err.report('shareReport.aiWish', e);
      BF.noti.warn('AI 寄语暂不可用（需联网或本机转发器）；报告照常使用：' + ((e && e.message) || '未知错误'));
      return false;
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '生成 AI 寄语'; }
      const bc = body && body.querySelector('[data-sr-wish-clear]');
      if (bc) bc.hidden = !(c && c.wish && c.kind !== 'booklist');
    }
  },
  clearWish: function () {
    const SR = BF.shareReport, c = SR._cur;
    if (!c) return;
    c.wish = null;
    SR._paint();
  },
  _blobOf: async function () {
    const SR = BF.shareReport, c = SR._cur;
    if (!c || !c.canvas) throw new Error('没有可用的阅读报告');
    if (!c.blob) c.blob = await BF.shareCard.toBlob(c.canvas);
    return c.blob;
  },
  open: function (period, kind) {
    const SR = BF.shareReport;
    SR._cur = { kind: kind === 'booklist' ? 'booklist' : 'report', period: period === 'month' ? 'month' : 'year', canvas: null, blob: null, data: null };
    SR._panel();
    SR._paint();
    try { BF.sheet.open('share-report-panel'); } catch (e) { BF.err.report('shareReport.open', e); }
    return true;
  },
  openBookList: function () { return BF.shareReport.open('year', 'booklist'); },
  saveCurrent: async function () {
    const SR = BF.shareReport, c = SR._cur;
    if (!c || !c.canvas || !c.data) { BF.noti.warn('报告还没生成'); return false; }
    try {
      const blob = await SR._blobOf();
      const suffix = c.kind === 'booklist' ? '_书单' : '_阅读报告';
      const name = (BF.sanitizeFilename ? BF.sanitizeFilename(c.data.label + suffix) : (c.data.label + suffix)) + '.png';
      const ok = await BF.download(name, blob);
      if (ok) BF.noti.success('已保存 ' + c.data.label + (c.kind === 'booklist' ? ' 书单' : ' 阅读报告'));
      return !!ok;
    } catch (e) { BF.err.report('shareReport.save', e); BF.noti.error('保存阅读报告失败：' + ((e && e.message) || '未知错误')); return false; }
  },
  copyCurrent: async function () {
    const SR = BF.shareReport, c = SR._cur;
    if (!c || !c.canvas) { BF.noti.warn('报告还没生成'); return false; }
    try {
      if (!navigator.clipboard || !navigator.clipboard.write || typeof window.ClipboardItem === 'undefined') {
        BF.noti.warn('当前浏览器不支持复制图片，可用「保存 PNG」');
        return false;
      }
      const blob = await SR._blobOf();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      BF.noti.success('阅读报告已复制到剪贴板');
      return true;
    } catch (e) { BF.err.report('shareReport.copy', e); BF.noti.warn('复制失败，可用「保存 PNG」'); return false; }
  },
};

/* 配方库：把「提示词预设 + 阅读偏好」做成可套用 / 可导出 / 可导入的配方。
   配方文件是单个 JSON（format=beifeng-recipe），不联网；只认白名单内的设置键，
   不覆盖密钥、AI 端点、备份路径这些敏感或环境相关项。 */
BF.recipes = {
  FORMAT: 'beifeng-recipe',
  V: 1,
  SETTING_KEYS: ['appearance', 'accent', 'skinStyle', 'uiStyle', 'fontSize', 'lineHeight', 'wordSpacing', 'paraSpacing', 'readerMargin', 'noIndent', 'justify', 'warmth', 'measureMax', 'textAlign', 'readerMode', 'simpleMode', 'focusMode', 'chapterEndContinue'],
  BUILTIN: [
    {
      id: 'note-coach', name: '读书笔记教练', desc: '问书先给依据，章节与全书总结落到要点与原句。',
      prompts: {
        askBook: '只依据《{{book}}》中已读到的内容回答。先给一句结论，再列 2–3 条依据（每条标注【第X章】并引原文短句）；最后列 1 个可继续追问的问题。没读到的部分直接说明，不推测。',
        summaryChapter: '把《{{book}}》第{{chapter}}章整理成{{level}}字以内的笔记：①本章要点（1 句）②关键细节或伏笔（2–3 条）③值得记下的原句（1 句，原样摘录）④待查问题（1 条）。纯文本，不用表格。',
        summaryBook: '把《{{book}}》整理成{{level}}字以内的提纲：主线、主题、3 个关键细节、值得商榷的一点、同类书 1 本。',
      },
      settings: { textAlign: '', lineHeight: 1.95, paraSpacing: 1.2 },
    },
    {
      id: 'classic', name: '文言逐句精读', desc: '古文与经典：先译后解，再给字词与出处。',
      prompts: {
        explain: '把这段文言拆成三层（300 字内）：①逐句白话翻译 ②重点实词/虚词/句式各 1–2 个 ③写作背景或言外之意。原文：\n\n{{content}}',
        askBook: '针对《{{book}}》回答：先给白话译文，再解释关键字词与句式，最后说明这一处在全篇中的作用；引用原文标【第X章】。不确定的字词直说不确定。',
        quiz: '根据《{{book}}》这段文言出 5 道题，输出 JSON 数组 [{"q":"题目","opts":["A. …","B. …","C. …","D. …"],"ans":"A","why":"解析"}]，覆盖字词、翻译、理解三层：\n\n{{content}}',
      },
      settings: { fontSize: 19, lineHeight: 2.05, paraSpacing: 1.3, readerMargin: 'wide', noIndent: false },
    },
    {
      id: 'exam', name: '备考划重点', desc: '考试与教材：章节压成考点，问书按「结论 → 依据 → 易错点」，小测按题型出题。',
      prompts: {
        summaryChapter: '把《{{book}}》第{{chapter}}章压缩成{{level}}字以内的考点清单：①必背定义/结论 ②常考要点 3–5 条 ③易错点 1–2 条 ④出一道自测题（不给答案）。纯文本，条目清晰。',
        askBook: '针对《{{book}}》回答，按「结论 → 依据 → 易错点」三段，尽量短；涉及考点标【第X章】。没读到的章节不猜。',
        quiz: '根据《{{book}}》以下内容出 5 道题，输出 JSON 数组 [{"q":"题目","opts":["A. …","B. …","C. …","D. …"],"ans":"A","why":"解析"}]，至少 1 道易错题，解析写清楚错因：\n\n{{content}}',
      },
      settings: { fontSize: 17, lineHeight: 1.85, paraSpacing: 0.95, textAlign: 'left' },
    },
  ],
  _promptDiff: function (prompts, defaults) {
    const out = {};
    Object.keys(prompts || {}).forEach(function (k) {
      if (prompts[k] && prompts[k] !== defaults[k]) out[k] = prompts[k];
    });
    return out;
  },
  _settingsSnapshot: function () {
    const SR = BF.recipes, out = {};
    SR.SETTING_KEYS.forEach(function (k) {
      try { out[k] = BF.settings.get(k); } catch (e) { if (typeof BF !== 'undefined' && BF.log) BF.log.warn('配方读取设置失败：' + k); }
    });
    return out;
  },
  current: function () {
    const prompts = BF.ai ? BF.ai.prompts : {};
    const defaults = BF.ai ? BF.ai._promptDefaults : {};
    return {
      format: BF.recipes.FORMAT, v: BF.recipes.V, name: '我的阅读配方', desc: '来自本机的提示词与阅读偏好',
      createdAt: Date.now(), prompts: BF.recipes._promptDiff(prompts, defaults), settings: BF.recipes._settingsSnapshot(),
    };
  },
  apply: function (recipe, opts) {
    opts = opts || {};
    const SR = BF.recipes;
    if (!recipe || typeof recipe !== 'object') throw new Error('配方内容为空');
    let nPrompt = 0, nSet = 0;
    const prompts = recipe.prompts || {};
    if (BF.ai && BF.ai.setPrompt) {
      Object.keys(prompts).forEach(function (k) {
        if (!(k in BF.ai._promptDefaults)) return;
        if (typeof prompts[k] !== 'string') return;
        BF.ai.setPrompt(k, prompts[k]);
        nPrompt++;
      });
    }
    const patch = {};
    Object.keys(recipe.settings || {}).forEach(function (k) {
      if (SR.SETTING_KEYS.indexOf(k) < 0) return;
      const v = recipe.settings[k];
      if (v === undefined || v === null) return;
      patch[k] = v;
      nSet++;
    });
    if (nSet && BF.settings && BF.settings.patch) BF.settings.patch(patch);
    if (!opts.silent) {
      BF.noti.success('已套用配方' + (recipe.name ? '「' + recipe.name + '」' : '') + '：提示词 ' + nPrompt + ' 项 · 阅读偏好 ' + nSet + ' 项');
    }
    return { prompts: nPrompt, settings: nSet };
  },
  exportCurrent: async function () {
    try {
      const data = BF.recipes.current();
      const name = (BF.sanitizeFilename ? BF.sanitizeFilename(data.name) : data.name) + '.bfrecipe.json';
      const ok = await BF.download(name, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }));
      if (ok) BF.noti.success('已导出配方：' + (Object.keys(data.prompts).length + Object.keys(data.settings).length) + ' 项');
      return !!ok;
    } catch (e) { BF.err.report('recipes.export', e); BF.noti.error('导出配方失败'); return false; }
  },
  importText: function (text) {
    try {
      const data = JSON.parse(String(text || ''));
      if (!data || data.format !== BF.recipes.FORMAT) { BF.noti.warn('这不是北风配方文件（format 应为 ' + BF.recipes.FORMAT + '）'); return false; }
      const r = BF.recipes.apply(data);
      if (BF.recipes._panelRefresh) BF.recipes._panelRefresh();
      return r;
    } catch (e) { BF.err.report('recipes.import', e); BF.noti.error('导入配方失败：' + ((e && e.message) || '文件不是有效 JSON')); return false; }
  },
  importUI: function () {
    try {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.json,.bfrecipe,application/json';
      inp.style.display = 'none';
      inp.onchange = function () {
        const f = inp.files && inp.files[0];
        if (!f) { inp.remove(); return; }
        const fr = new FileReader();
        fr.onload = function () { BF.recipes.importText(fr.result); inp.remove(); };
        fr.onerror = function () { BF.noti.error('读取配方文件失败'); inp.remove(); };
        fr.readAsText(f);
      };
      document.body.appendChild(inp);
      inp.click();
    } catch (e) { BF.err.report('recipes.importUI', e); BF.noti.error('无法打开文件选择'); }
  },
  _cardHTML: function (r, i) {
    const esc = BF.dom.esc;
    const pn = Object.keys(r.prompts || {}).length, sn = Object.keys(r.settings || {}).length;
    return '<div class="rc-card">' +
      '<div class="rc-card__head">' +
        '<b class="rc-card__name">' + esc(r.name || ('配方 ' + (i + 1))) + '</b>' +
        '<span class="rc-card__meta">提示词 ' + pn + ' · 偏好 ' + sn + '</span></div>' +
      '<div class="rc-card__desc">' + esc(r.desc || '') + '</div>' +
      '<div class="rc-card__foot"><button type="button" class="btn btn-sm primary" data-recipe-apply="' + i + '">套用</button></div>' +
    '</div>';
  },
  open: function () {
    const SR = BF.recipes;
    const pid = 'recipes-panel';
    if (!document.getElementById(pid)) {
      BF._panel(pid, '配方库', { cls: 'dlg-shell', cssText: '--dlg-w:min(620px,95vw);--dlg-maxh:88vh;--dlg-of:auto', bodyId: 'recipes-body', bodyCss: 'padding:12px 14px 16px;overflow-y:auto;min-height:0' });
    }
    const refresh = function () {
      const body = document.getElementById('recipes-body');
      if (!body) return;
      const cur = SR.current();
      const customN = Object.keys(cur.prompts).length;
      body.innerHTML =
        '<div class="rc-intro">配方包含提示词预设与阅读偏好（字号、行距、外观等）。套用不会改密钥、AI 端点与备份路径；当前自定义提示词 ' + customN + ' 项。</div>' +
        '<div class="rc-list">' + SR.BUILTIN.map(SR._cardHTML).join('') + '</div>' +
        '<div class="rc-actions">' +
          '<button type="button" class="btn btn-sm" data-recipe-export>导出我的配方</button>' +
          '<button type="button" class="btn btn-sm" data-recipe-import>导入配方文件</button>' +
        '</div>' +
        '<div class="sc-hint">导出格式 .bfrecipe.json；导入只接受白名单内的阅读偏好键。</div>';
      body.querySelectorAll('[data-recipe-apply]').forEach(function (btn) {
        btn.onclick = function () {
          const i = parseInt(btn.getAttribute('data-recipe-apply'), 10);
          const r = SR.BUILTIN[i];
          if (!r) return;
          try { SR.apply(r); refresh(); } catch (e) { BF.err.report('recipes.apply', e); BF.noti.error('套用配方失败'); }
        };
      });
      const ex = body.querySelector('[data-recipe-export]'); if (ex) ex.onclick = function () { SR.exportCurrent(); };
      const im = body.querySelector('[data-recipe-import]'); if (im) im.onclick = function () { SR.importUI(); };
    };
    SR._panelRefresh = refresh;
    refresh();
    try { BF.sheet.open('recipes-panel'); } catch (e) { BF.err.report('recipes.open', e); }
    return true;
  },
};

/* 剪藏书签：复制一段 javascript: 书签，点它把当前网页以 ?clip=<URL> 交给本页，
   启动后自动走既有 BF.library.importURL（编码/乱码/超时/分章同一条通道）。
   只允许 http(s)；file:// 没有可交给对方的地址，明确提示从在线版或启动器复制。 */
BF.library.copyBookmarklet = async function () {
  try {
    if (!/^https?:$/.test(location.protocol)) {
      BF.noti.warn('剪藏书签只能在在线版或启动器页面复制（file:// 没有可接收的地址）');
      return false;
    }
    const base = location.href.split('#')[0].split('?')[0];
    const code = "javascript:(function(){window.open('" + base.replace(/'/g, "\\'") + "?clip='+encodeURIComponent(location.href),'bfclip')})()";
    const r = await BF.copyText(code);
    if (r && r.ok) BF.noti.success('剪藏书签已复制：新建书签，把这段粘到「网址」栏');
    else BF.noti.warn('复制失败，可手动复制：' + code);
    return !!(r && r.ok);
  } catch (e) { BF.err.report('bookmarklet', e); BF.noti.error('生成剪藏书签失败'); return false; }
};
/* ?clip=<url> 或 Android 分享菜单（/share-target?url=&text=）启动自举：
   等应用 load 完再调 importURL，处理完把参数从地址栏抹掉。 */
(function () {
  try {
    if (!/^https?:$/.test(location.protocol)) return;
    const sp = new URLSearchParams(location.search || '');
    let clip = sp.get('clip') || '';
    const isShare = /\/share-target\/?$/.test(location.pathname || '');
    if (!clip && isShare) {
      const su = sp.get('url') || '';
      const st = sp.get('text') || '';
      const m = st.match(/https?:\/\/[^\s]+/);
      clip = /^https?:\/\//.test(su) ? su : (m ? m[0] : '');
    }
    if (!clip) return;
    const cleanPath = isShare ? location.pathname.replace(/\/share-target\/?$/, '/') : location.pathname;
    try { history.replaceState(null, '', cleanPath + location.hash); } catch (e) { if (typeof BF !== 'undefined' && BF.log) BF.log.warn('clip 地址栏清理失败'); }
    const run = function () {
      let n = 0;
      (function wait() {
        n++;
        if (!(window.BF && BF.library && BF.library.importURL && BF.app && BF.app.openImport)) {
          if (n < 240) setTimeout(wait, 100);
          return;
        }
        Promise.resolve(BF.library.importURL(clip)).catch(function (e) { BF.err.report('clip.boot', e); });
      })();
    };
    if (document.readyState === 'complete') setTimeout(run, 400);
    else window.addEventListener('load', function () { setTimeout(run, 400); });
  } catch (e) { if (typeof BF !== 'undefined' && BF.log) BF.log.warn('clip 启动自举失败：' + ((e && e.message) || e)); }
})();

/* Cloudflare Worker 版 AI 转发器模板（不联网、不自动部署，导出 .js 由用户自己贴到
   Cloudflare 控制台并部署到自己的账号）。协议与既有本机转发器一致：POST ?to=<目标>，
   只转发白名单内的 https AI 服务商；可填 TOKEN，转发地址写成 ?token=xxx。 */
BF.ai.WORKER_TEMPLATE = `/* 北风 AI 转发器 · Cloudflare Worker 版
   部署：Cloudflare Dashboard → Workers & Pages → 新建 Worker → 粘贴本文件 → 部署。
   用法：把 Worker 地址（如 https://beifeng-ai.你的子域.workers.dev）填到
   北风「设置 → AI 服务 → 本机转发地址」，并打开「允许非本机 https 转发」。
   安全：仅转发白名单内的 https AI 服务商；如需限制他人使用，把 TOKEN 改成
   一串随机字符，并把转发地址写成 https://xxx.workers.dev/?token=那串字符。
   注意：密钥与正文会经过你自己的 Worker，不再受本机回环保护。 */
const ALLOW = [
  'https://spark-api-open.xf-yun.com',
  'https://api.deepseek.com',
  'https://dashscope.aliyuncs.com',
  'https://api.moonshot.cn',
  'https://openrouter.ai',
  'https://open.bigmodel.cn',
  'https://ark.cn-beijing.volces.com',
  'https://api.tokenriver.cn',
  'https://note3-prev-api.askdiandian.com',
  'https://api.siliconflow.cn',
];
const TOKEN = '';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, api-key, x-api-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'Retry-After',
};
export default {
  async fetch(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: CORS });
    const u = new URL(req.url);
    if (TOKEN && u.searchParams.get('token') !== TOKEN) return new Response('Forbidden', { status: 403, headers: CORS });
    let t;
    try { t = new URL(u.searchParams.get('to') || ''); } catch (e) { return new Response('Bad target', { status: 400, headers: CORS }); }
    if (t.protocol !== 'https:' || !ALLOW.includes(t.origin)) return new Response('Target not allowed', { status: 403, headers: CORS });
    const h = new Headers();
    for (const [k, v] of req.headers) {
      if (/^(authorization|api-key|content-type|x-api-key)$/i.test(k)) h.set(k, v);
    }
    let r;
    try { r = await fetch(t.toString(), { method: 'POST', headers: h, body: await req.arrayBuffer() }); }
    catch (e) { return new Response('Upstream error: ' + ((e && e.message) || e), { status: 502, headers: CORS }); }
    const out = new Headers(r.headers);
    for (const [k, v] of Object.entries(CORS)) out.set(k, v);
    return new Response(r.body, { status: r.status, headers: out });
  },
};
`;
BF.ai.exportWorker = async function () {
  try {
    const ok = await BF.download('beifeng-worker.js', new Blob([BF.ai.WORKER_TEMPLATE], { type: 'text/javascript;charset=utf-8' }));
    if (ok) BF.noti.success('已导出 Cloudflare Worker 模板：在 Cloudflare 控制台部署后，把地址填回「本机转发地址」并允许非本机 https 转发');
    return !!ok;
  } catch (e) { BF.err.report('ai.exportWorker', e); BF.noti.error('导出 Worker 模板失败'); return false; }
};

/* PWA：运行时生成同源 manifest（不额外落文件，保持单文件交付）；
   只在 http(s) 下注入，file:// 不装。start_url / scope 按当前地址推导，
   Pages 子路径与本地服务都指向本页。 */
(function () {
  try {
    if (!/^https?:$/.test(location.protocol)) return;
    const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect x='4' y='4' width='56' height='56' rx='13' fill='%23b23a2e'/%3E%3Cpath d='M16 25h20c5 0 8-2.5 8-6s-3-6-7-6' fill='none' stroke='%23fff' stroke-width='4.5' stroke-linecap='round'/%3E%3Cpath d='M16 33h27c5 0 8 2.5 8 6.5s-3 6.5-7 6.5' fill='none' stroke='%23fff' stroke-width='4.5' stroke-linecap='round'/%3E%3Cpath d='M16 41h14' fill='none' stroke='%23fff' stroke-width='4.5' stroke-linecap='round' opacity='.7'/%3E%3C/svg%3E";
    const base = location.href.split('#')[0].split('?')[0];
    const scope = base.replace(/[^/]*$/, '');
    const mf = {
      name: '北风 · 离线阅读器',
      short_name: '北风',
      description: '离线优先的长文与小说阅读器',
      lang: 'zh-CN',
      start_url: base,
      scope: scope,
      display: 'standalone',
      background_color: '#f8f2e8',
      theme_color: '#b23a2e',
      icons: [{ src: icon, sizes: 'any', type: 'image/svg+xml', purpose: 'any' }, { src: 'data:image/png;base64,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', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: 'data:image/png;base64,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', sizes: '512x512', type: 'image/png', purpose: 'any' }],
      /* Android 分享菜单「分享到北风」：GET 跳到 ./share-target?url=…&text=…，
         由 sw.js 接住并回退到应用页，应用启动自举读取 URL 后导入。 */
      /* manifest 是 blob: 地址，相对 action 无法解析成合法 URL，必须写绝对地址 */
      share_target: { action: new URL('share-target', base).href, method: 'GET', enctype: 'application/x-www-form-urlencoded', params: { title: 'title', text: 'text', url: 'url' } },
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(mf)], { type: 'application/manifest+json' }));
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = url;
    document.head.appendChild(link);
    /* 仅在线版/本地 http 注册；启动器静态服务不提供 sw.js 时静默失败，不影响阅读。 */
    if (navigator.serviceWorker && navigator.serviceWorker.register) {
      navigator.serviceWorker.register('./sw.js').catch(function (e) {
        if (typeof BF !== 'undefined' && BF.log) BF.log.warn('Service Worker 未启用（不影响阅读）：' + ((e && e.message) || e));
      });
    }
  } catch (e) { BF.err && BF.err.report && BF.err.report('pwa.manifest', e); }
})();

/* ================= L23b. 轻读包（双击即读的单文件书本） =================
   导出：把当前程序页面（在线版 / 启动器 http 服务）抓回原样 HTML，内嵌
   一本书的正文 + 划线 + 便签 + 阅读进度；对方双击该 HTML 即用同一套北风打开，
   自动导入并合并批注 —— 不需要对方装有北风，也不需要联网。
   只从 http(s) 抓自身页面；file:// 下 fetch 不到自己，明确提示改用启动器/在线版。
   导入复用 __putChapters / _commitBookToShelf 既有入库通道，不另开写口；
   同一本书（id 相同）不重复建书，只按 id 合并新增的划线/便签。 */

BF.library.exportLightPack = async function (bookId, opts) {
  opts = opts || {};
  try {
    if (!/^https?:$/.test(location.protocol)) {
      BF.noti.warn('当前为 file:// 打开，无法抓取页面；请在在线版或启动器中生成轻读包');
      return false;
    }
    const books = BF.store.lsGetArray(BF.store.K.BOOKS_META, []) || [];
    const b = books.find(function (x) { return x && x.id === bookId; });
    if (!b) { BF.noti.warn('书籍不存在'); return false; }
    if (b.img) { BF.noti.warn('图片书暂不支持生成轻读包'); return false; }
    const titles = (await BF.library.getChapterTitles(bookId)) || [];
    const chapters = [];
    for (let i = 0; i < (b.totalChapters || 0); i++) {
      const r = await BF.library.readChapter(b, i);
      if (!r || !r.ok) { BF.noti.error('第 ' + (i + 1) + ' 章正文读不到，已中止生成轻读包'); return false; }
      chapters.push({ title: titles[i] || ('第' + BF.library.chapNo(i, b) + '章'), content: r.text || '' });
    }
    if (!chapters.length) { BF.noti.warn('这本书没有可打包的正文'); return false; }
    const hls = (BF.store.lsGetArray(BF.store.K.HIGHLIGHTS, []) || []).filter(function (x) { return x && x.bookId === bookId; });
    const notes = (BF.store.lsGetArray(BF.store.K.NOTES, []) || []).filter(function (x) { return x && x.bookId === bookId; });
    const rs = BF.store.lsGet(BF.store.K.READING_STATE, {}) || {};
    const st = rs[bookId] || {};
    const pack = {
      format: 'beifeng-lightpack', v: 1, createdAt: Date.now(),
      book: {
        id: b.id, title: b.title || '未命名', author: b.author || '', enc: b.enc || '', size: b.size || 0,
        progressChapter: (typeof st.currentChapter === 'number') ? st.currentChapter : (b.currentChapter || 0),
      },
      chapters: chapters,
      highlights: hls,
      notes: notes,
    };
    let html = null;
    try {
      const resp = await fetch(location.href.split('#')[0], { cache: 'no-store' });
      if (resp && resp.ok) html = await resp.text();
    } catch (e) { BF.err.report('lightpack.fetchSelf', e); }
    if (!html || html.indexOf('BF.library') < 0 || html.lastIndexOf('</body>') < 0) {
      BF.noti.error('读取当前程序页面失败，无法生成轻读包');
      return false;
    }
    const json = JSON.stringify(pack).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
    const safeTitle = BF.dom.esc(pack.book.title);
    /* 自举脚本：隐藏空书架引导与吐司，等 BF 就绪后调 importLightPack，无论成败都撤掉遮罩。
       超时兜底 24s（大书解压入库可能较慢）；不写死任何业务逻辑，只调公开入口。 */
    const boot = '<script id="bf-pack" type="application/json">' + json + '<\/script>\n' +
      '<script>(function(){var d=document.documentElement;d.classList.add("bf-pack-boot");var s=document.createElement("style");s.textContent=".bf-pack-boot #onboard,.bf-pack-boot .bf-noti-list{display:none!important}";document.head.appendChild(s);var n=0;function done(){d.classList.remove("bf-pack-boot");}function go(){n++;if(!(window.BF&&BF.library&&BF.library.importLightPack&&BF.app&&BF.app.openBook)){if(n<240)setTimeout(go,100);else done();return;}var el=document.getElementById("bf-pack");var data;try{data=JSON.parse(el.textContent);}catch(e){done();return;}el.remove();Promise.resolve(BF.library.importLightPack(data,{fromPack:true})).then(done,function(){done();});}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go();})();<\/script>\n';
    html = html.replace(/<title>[\s\S]*?<\/title>/i, function () { return '<title>' + safeTitle + ' · 北风轻读包</title>'; });
    const bi = html.lastIndexOf('</body>');
    html = html.slice(0, bi) + boot + html.slice(bi);
    /* 扫码传书只要 HTML 本体，不落盘；暂存给 openTransfer 交给本机服务起临时局域网页。 */
    if (opts.skipDownload) {
      BF.library._lastPack = { html: html, name: b.title || '北风', chapters: chapters.length, hls: hls.length };
      return true;
    }
    const ok = await BF.download((b.title || '北风') + '_轻读包.html', new Blob([html], { type: 'text/html;charset=utf-8' }));
    if (ok) {
      const mb = Math.round(html.length / 1048576 * 10) / 10;
      BF.noti.success('已保存轻读包《' + b.title + '》：' + chapters.length + ' 章 + ' + hls.length + ' 条批注（约 ' + mb + ' MB）');
    }
    return !!ok;
  } catch (e) { BF.err.report('exportLightPack', e); BF.noti.error('生成轻读包失败：' + ((e && e.message) || '未知错误')); return false; }
};

BF.library.importLightPack = async function (pack, opts) {
  opts = opts || {};
  try {
    if (!pack || pack.format !== 'beifeng-lightpack' || !pack.book || !Array.isArray(pack.chapters) || !pack.chapters.length) {
      throw new Error('轻读包格式不正确或已损坏');
    }
    const K = BF.store.K;
    const meta = BF.store.lsGetArray(K.BOOKS_META, []) || [];
    const wantId = String(pack.book.id || '');
    let book = wantId ? meta.find(function (x) { return x && x.id === wantId; }) : null;
    const existed = !!book;
    if (!book) {
      const id = wantId || BF.library.newBookId();
      const chapters = pack.chapters.map(function (c, i) {
        return { title: String((c && c.title) || ('第' + (i + 1) + '章')), content: String((c && c.content) != null ? c.content : '') };
      });
      book = BF.library._newBookRecord({ id: id, title: String(pack.book.title || '未命名'), size: Number(pack.book.size) || 0, chapters: chapters, enc: pack.book.enc || '', src: 'lightpack' });
      if (pack.book.author) book.author = String(pack.book.author);
      const pc = pack.book.progressChapter;
      if (typeof pc === 'number' && pc >= 0 && pc < chapters.length) book.currentChapter = pc;
      const failed = (await BF.library._writeChapterBody(book, chapters)).failed;
      if (failed) {
        await BF.library._purgeChapterRecords(id, book.totalChapters, 'lightpack.bodyfail');
        throw new Error('正文写入失败（存储不可用或空间不足）');
      }
      await BF.library._commitBookToShelf(book);
    }
    const id = book.id;
    let addedHl = 0, addedNote = 0;
    const mergeList = async function (key, list) {
      const src = Array.isArray(list) ? list : [];
      if (!src.length) return 0;
      const have = new Set(((BF.store.lsGetArray(key, []) || []).map(function (x) { return x && x.id; })));
      const add = src.filter(function (x) { return x && x.id && !have.has(x.id); }).map(function (x) { return Object.assign({}, x, { bookId: id }); });
      if (!add.length) return 0;
      const ok = await BF.store.mutate(key, function (arr) {
        arr = arr || [];
        const h = new Set(arr.map(function (x) { return x && x.id; }));
        add.forEach(function (x) { if (!h.has(x.id)) { arr.push(x); h.add(x.id); } });
        return arr;
      });
      return ok === false ? -1 : add.length;
    };
    const rh = await mergeList(K.HIGHLIGHTS, pack.highlights);
    const rn = await mergeList(K.NOTES, pack.notes);
    if (rh < 0 || rn < 0) BF.noti.warn('部分批注写入失败，正文已导入');
    else { addedHl = rh; addedNote = rn; }
    BF.library._refreshShelves(true, 'render.afterLightPack');
    if (opts.open !== false) {
      try { await BF.app.openBook(id); } catch (e2) { BF.err.report('lightpack.open', e2); }
    }
    if (opts.fromPack) {
      BF.noti.success('已导入轻读包《' + (book.title || '') + '》' + (existed ? '（已存在，合并 ' + (addedHl + addedNote) + ' 条批注）' : '：' + (book.totalChapters || 0) + ' 章' + (addedHl + addedNote ? '，批注 ' + (addedHl + addedNote) + ' 条' : '')));
    } else {
      BF.noti.success('已导入轻读包《' + (book.title || '') + '》' + (existed ? '（已存在，合并批注）' : '：' + (book.totalChapters || 0) + ' 章') + (addedHl + addedNote ? '，批注 ' + (addedHl + addedNote) + ' 条' : ''));
    }
    return { status: existed ? 'merged' : 'ok', book: book, addedHl: addedHl, addedNote: addedNote };
  } catch (e) {
    BF.err.report('importLightPack', e);
    BF.noti.error('轻读包导入失败：' + ((e && e.message) || '未知错误'));
    return null;
  }
};

/* 扫码传书：把轻读包 HTML 交给本机服务的 /api/ctl/transfer（临时只读局域网页），
   拿到 http://<局域网IP>:<临时端口>/t/<随机token> 后画二维码；手机同 Wi-Fi 扫码即读，
   连书带批注一起过去。仅本地服务模式可用（BF.ctl.available()），在线版明确提示改用轻读包。 */
BF.library.openTransfer = async function (bookId) {
  try {
    if (!BF.ctl || !BF.ctl.available || !BF.ctl.available() || !BF.ctl.transfer) {
      BF.noti.warn('扫码传书需通过本地服务（启动北风）打开；在线版可用「生成轻读包」分享');
      return false;
    }
    const ok = await BF.library.exportLightPack(bookId, { skipDownload: true });
    const pk = BF.library._lastPack;
    if (!ok || !pk) return false;
    const r = await BF.ctl.transfer({ name: pk.name, kind: 'html', content: pk.html });
    if (!r || !r.ok) {
      BF.noti.error('发起传书失败：' + ((r && r.error) || '未知错误') + (/PowerShell/.test(String(r && r.error)) ? '' : '（当前引擎需为 Node 或 Python）'));
      return false;
    }
    BF.library._transferCur = { url: r.url, name: pk.name, chapters: pk.chapters, hls: pk.hls, expires: r.expires || 900, lan: r.lan !== false };
    BF.library._renderTransferPanel(true);
    return true;
  } catch (e) { BF.err.report('openTransfer', e); BF.noti.error('发起传书失败：' + ((e && e.message) || '')); return false; }
};
BF.library._renderTransferPanel = function (open) {
  const pid = 'transfer-panel';
  if (!document.getElementById(pid)) {
    BF._panel(pid, '扫码传书 / 传笔记', { cls: 'dlg-shell', cssText: '--dlg-w:min(440px,94vw)', bodyId: 'transfer-body', bodyCss: 'padding:14px 16px 16px;overflow-y:auto;min-height:0' });
  }
  const body = document.getElementById('transfer-body');
  if (!body) return;
  const c = BF.library._transferCur || {};
  const qr = (BF.qr && c.url) ? BF.qr.toDataURL(c.url, 6) : '';
  const esc = BF.dom.esc;
  body.innerHTML =
    '<div class="xfer-wrap">' +
      (qr ? '<img src="' + qr + '" alt="扫码传书二维码" class="xfer-qr">' : '<div class="xfer-err">生成二维码失败</div>') +
    '</div>' +
    '<div class="xfer-name">《' + esc(c.name || '') + '》 · ' + (c.chapters || 0) + ' 章' + (c.hls ? ' + ' + c.hls + ' 条批注' : '') + '</div>' +
    '<div class="xfer-desc">手机与电脑连接同一 Wi‑Fi，扫码打开。手机浏览器会加载这本书及批注；链接 ' + Math.round((c.expires || 900) / 60) + ' 分钟内有效，仅本机临时服务可见。</div>' +
    '<div class="xfer-row"><input id="transfer-url" type="text" readonly value="' + BF.dom.escAttr(c.url || '') + '" class="xfer-url"><button type="button" class="btn btn-sm primary" data-copy-transfer-url>复制链接</button></div>' +
    (c.lan === false ? '<div class="xfer-warn">未检测到局域网 IP，手机可能无法打开；确认电脑已连 Wi‑Fi 或有线网络。</div>' : '') +
    '<div class="xfer-hint">手机打不开时，检查 Windows 防火墙是否拦截 Node / Python 的局域网入站；也可改用「生成轻读包」。</div>';
  const cp = body.querySelector('[data-copy-transfer-url]');
  if (cp) cp.onclick = async function () {
    try { const r = await BF.copyText(c.url || ''); if (r && r.ok) BF.noti.success('链接已复制'); } catch (e) { BF.err.report('transfer.copy', e); }
  };
  if (open) { try { BF.sheet.open(pid); } catch (e) { BF.err.report('transfer.open', e); } }
};

/* 二维码：内嵌 qrcode-generator 2.0.4（MIT，Kazuhiko Arase）精简构建，纯本地生成，
   供「扫码传书」画二维码用；不联网、不请求任何二维码服务。 */
(function () {
var __qrgen=(()=>{var or=(L,T)=>()=>{try{return T||L((T={exports:{}}).exports,T),T.exports}catch(N){throw T=0,N}};var vr=or((W,V)=>{var $=(function(){var L=function(x,w){var g=236,l=17,n=x,s=N[w],t=null,r=0,h=null,i=[],v={},_=function(a,f){r=n*4+17,t=(function(e){for(var u=new Array(e),o=0;o<e;o+=1){u[o]=new Array(e);for(var d=0;d<e;d+=1)u[o][d]=null}return u})(r),B(0,0),B(r-7,0),B(0,r-7),E(),C(),m(a,f),n>=7&&O(a),h==null&&(h=ir(n,s,i)),U(h,f)},B=function(a,f){for(var e=-1;e<=7;e+=1)if(!(a+e<=-1||r<=a+e))for(var u=-1;u<=7;u+=1)f+u<=-1||r<=f+u||(0<=e&&e<=6&&(u==0||u==6)||0<=u&&u<=6&&(e==0||e==6)||2<=e&&e<=4&&2<=u&&u<=4?t[a+e][f+u]=!0:t[a+e][f+u]=!1)},y=function(){for(var a=0,f=0,e=0;e<8;e+=1){_(!0,e);var u=P.getLostPoint(v);(e==0||a>u)&&(a=u,f=e)}return f},C=function(){for(var a=8;a<r-8;a+=1)t[a][6]==null&&(t[a][6]=a%2==0);for(var f=8;f<r-8;f+=1)t[6][f]==null&&(t[6][f]=f%2==0)},E=function(){for(var a=P.getPatternPosition(n),f=0;f<a.length;f+=1)for(var e=0;e<a.length;e+=1){var u=a[f],o=a[e];if(t[u][o]==null)for(var d=-2;d<=2;d+=1)for(var c=-2;c<=2;c+=1)d==-2||d==2||c==-2||c==2||d==0&&c==0?t[u+d][o+c]=!0:t[u+d][o+c]=!1}},O=function(a){for(var f=P.getBCHTypeNumber(n),e=0;e<18;e+=1){var u=!a&&(f>>e&1)==1;t[Math.floor(e/3)][e%3+r-8-3]=u}for(var e=0;e<18;e+=1){var u=!a&&(f>>e&1)==1;t[e%3+r-8-3][Math.floor(e/3)]=u}},m=function(a,f){for(var e=s<<3|f,u=P.getBCHTypeInfo(e),o=0;o<15;o+=1){var d=!a&&(u>>o&1)==1;o<6?t[o][8]=d:o<8?t[o+1][8]=d:t[r-15+o][8]=d}for(var o=0;o<15;o+=1){var d=!a&&(u>>o&1)==1;o<8?t[8][r-o-1]=d:o<9?t[8][15-o-1+1]=d:t[8][15-o-1]=d}t[r-8][8]=!a},U=function(a,f){for(var e=-1,u=r-1,o=7,d=0,c=P.getMaskFunction(f),p=r-1;p>0;p-=2)for(p==6&&(p-=1);;){for(var b=0;b<2;b+=1)if(t[u][p-b]==null){var D=!1;d<a.length&&(D=(a[d]>>>o&1)==1);var A=c(u,p-b);A&&(D=!D),t[u][p-b]=D,o-=1,o==-1&&(d+=1,o=7)}if(u+=e,u<0||r<=u){u-=e,e=-e;break}}},H=function(a,f){for(var e=0,u=0,o=0,d=new Array(f.length),c=new Array(f.length),p=0;p<f.length;p+=1){var b=f[p].dataCount,D=f[p].totalCount-b;u=Math.max(u,b),o=Math.max(o,D),d[p]=new Array(b);for(var A=0;A<d[p].length;A+=1)d[p][A]=255&a.getBuffer()[A+e];e+=b;var R=P.getErrorCorrectPolynomial(D),I=K(d[p],R.getLength()-1),S=I.mod(R);c[p]=new Array(R.getLength()-1);for(var A=0;A<c[p].length;A+=1){var X=A+S.getLength()-c[p].length;c[p][A]=X>=0?S.getAt(X):0}}for(var Z=0,A=0;A<f.length;A+=1)Z+=f[A].totalCount;for(var J=new Array(Z),Q=0,A=0;A<u;A+=1)for(var p=0;p<f.length;p+=1)A<d[p].length&&(J[Q]=d[p][A],Q+=1);for(var A=0;A<o;A+=1)for(var p=0;p<f.length;p+=1)A<c[p].length&&(J[Q]=c[p][A],Q+=1);return J},ir=function(a,f,e){for(var u=Y.getRSBlocks(a,f),o=G(),d=0;d<e.length;d+=1){var c=e[d];o.put(c.getMode(),4),o.put(c.getLength(),P.getLengthInBits(c.getMode(),a)),c.write(o)}for(var p=0,d=0;d<u.length;d+=1)p+=u[d].dataCount;if(o.getLengthInBits()>p*8)throw"code length overflow. ("+o.getLengthInBits()+">"+p*8+")";for(o.getLengthInBits()+4<=p*8&&o.put(0,4);o.getLengthInBits()%8!=0;)o.putBit(!1);for(;!(o.getLengthInBits()>=p*8||(o.put(g,8),o.getLengthInBits()>=p*8));)o.put(l,8);return H(o,u)};v.addData=function(a,f){f=f||"Byte";var e=null;switch(f){case"Numeric":e=q(a);break;case"Alphanumeric":e=z(a);break;case"Byte":e=rr(a);break;case"Kanji":e=tr(a);break;default:throw"mode:"+f}i.push(e),h=null},v.isDark=function(a,f){if(a<0||r<=a||f<0||r<=f)throw a+","+f;return t[a][f]},v.getModuleCount=function(){return r},v.make=function(){if(n<1){for(var a=1;a<40;a++){for(var f=Y.getRSBlocks(a,s),e=G(),u=0;u<i.length;u++){var o=i[u];e.put(o.getMode(),4),e.put(o.getLength(),P.getLengthInBits(o.getMode(),a)),o.write(e)}for(var d=0,u=0;u<f.length;u++)d+=f[u].dataCount;if(e.getLengthInBits()<=d*8)break}n=a}_(!1,y())},v.createTableTag=function(a,f){a=a||2,f=typeof f>"u"?a*4:f;var e="";e+='<table style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: "+f+"px;",e+='">',e+="<tbody>";for(var u=0;u<v.getModuleCount();u+=1){e+="<tr>";for(var o=0;o<v.getModuleCount();o+=1)e+='<td style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: 0px;",e+=" width: "+a+"px;",e+=" height: "+a+"px;",e+=" background-color: ",e+=v.isDark(u,o)?"#000000":"#ffffff",e+=";",e+='"/>';e+="</tr>"}return e+="</tbody>",e+="</table>",e},v.createSvgTag=function(a,f,e,u){var o={};typeof arguments[0]=="object"&&(o=arguments[0],a=o.cellSize,f=o.margin,e=o.alt,u=o.title),a=a||2,f=typeof f>"u"?a*4:f,e=typeof e=="string"?{text:e}:e||{},e.text=e.text||null,e.id=e.text?e.id||"qrcode-description":null,u=typeof u=="string"?{text:u}:u||{},u.text=u.text||null,u.id=u.text?u.id||"qrcode-title":null;var d=v.getModuleCount()*a+f*2,c,p,b,D,A="",R;for(R="l"+a+",0 0,"+a+" -"+a+",0 0,-"+a+"z ",A+='<svg version="1.1" xmlns="http://www.w3.org/2000/svg"',A+=o.scalable?"":' width="'+d+'px" height="'+d+'px"',A+=' viewBox="0 0 '+d+" "+d+'" ',A+=' preserveAspectRatio="xMinYMin meet"',A+=u.text||e.text?' role="img" aria-labelledby="'+F([u.id,e.id].join(" ").trim())+'"':"",A+=">",A+=u.text?'<title id="'+F(u.id)+'">'+F(u.text)+"</title>":"",A+=e.text?'<description id="'+F(e.id)+'">'+F(e.text)+"</description>":"",A+='<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>',A+='<path d="',b=0;b<v.getModuleCount();b+=1)for(D=b*a+f,c=0;c<v.getModuleCount();c+=1)v.isDark(b,c)&&(p=c*a+f,A+="M"+p+","+D+R);return A+='" stroke="transparent" fill="black"/>',A+="</svg>",A},v.createDataURL=function(a,f){a=a||2,f=typeof f>"u"?a*4:f;var e=v.getModuleCount()*a+f*2,u=f,o=e-f;return fr(e,e,function(d,c){if(u<=d&&d<o&&u<=c&&c<o){var p=Math.floor((d-u)/a),b=Math.floor((c-u)/a);return v.isDark(b,p)?0:1}else return 1})},v.createImgTag=function(a,f,e){a=a||2,f=typeof f>"u"?a*4:f;var u=v.getModuleCount()*a+f*2,o="";return o+="<img",o+=' src="',o+=v.createDataURL(a,f),o+='"',o+=' width="',o+=u,o+='"',o+=' height="',o+=u,o+='"',e&&(o+=' alt="',o+=F(e),o+='"'),o+="/>",o};var F=function(a){for(var f="",e=0;e<a.length;e+=1){var u=a.charAt(e);switch(u){case"<":f+="&lt;";break;case">":f+="&gt;";break;case"&":f+="&amp;";break;case'"':f+="&quot;";break;default:f+=u;break}}return f},ur=function(a){var f=1;a=typeof a>"u"?f*2:a;var e=v.getModuleCount()*f+a*2,u=a,o=e-a,d,c,p,b,D,A={"\u2588\u2588":"\u2588","\u2588 ":"\u2580"," \u2588":"\u2584","  ":" "},R={"\u2588\u2588":"\u2580","\u2588 ":"\u2580"," \u2588":" ","  ":" "},I="";for(d=0;d<e;d+=2){for(p=Math.floor((d-u)/f),b=Math.floor((d+1-u)/f),c=0;c<e;c+=1)D="\u2588",u<=c&&c<o&&u<=d&&d<o&&v.isDark(p,Math.floor((c-u)/f))&&(D=" "),u<=c&&c<o&&u<=d+1&&d+1<o&&v.isDark(b,Math.floor((c-u)/f))?D+=" ":D+="\u2588",I+=a<1&&d+1>=o?R[D]:A[D];I+=`
`}return e%2&&a>0?I.substring(0,I.length-e-1)+Array(e+1).join("\u2580"):I.substring(0,I.length-1)};return v.createASCII=function(a,f){if(a=a||1,a<2)return ur(f);a-=1,f=typeof f>"u"?a*2:f;var e=v.getModuleCount()*a+f*2,u=f,o=e-f,d,c,p,b,D=Array(a+1).join("\u2588\u2588"),A=Array(a+1).join("  "),R="",I="";for(d=0;d<e;d+=1){for(p=Math.floor((d-u)/a),I="",c=0;c<e;c+=1)b=1,u<=c&&c<o&&u<=d&&d<o&&v.isDark(p,Math.floor((c-u)/a))&&(b=0),I+=b?D:A;for(p=0;p<a;p+=1)R+=I+`
`}return R.substring(0,R.length-1)},v.renderTo2dContext=function(a,f){f=f||2;for(var e=v.getModuleCount(),u=0;u<e;u++)for(var o=0;o<e;o++)a.fillStyle=v.isDark(u,o)?"black":"white",a.fillRect(o*f,u*f,f,f)},v};L.stringToBytesFuncs={default:function(x){for(var w=[],g=0;g<x.length;g+=1){var l=x.charCodeAt(g);w.push(l&255)}return w}},L.stringToBytes=L.stringToBytesFuncs.default,L.createStringToBytes=function(x,w){var g=(function(){for(var n=nr(x),s=function(){var C=n.read();if(C==-1)throw"eof";return C},t=0,r={};;){var h=n.read();if(h==-1)break;var i=s(),v=s(),_=s(),B=String.fromCharCode(h<<8|i),y=v<<8|_;r[B]=y,t+=1}if(t!=w)throw t+" != "+w;return r})(),l=63;return function(n){for(var s=[],t=0;t<n.length;t+=1){var r=n.charCodeAt(t);if(r<128)s.push(r);else{var h=g[n.charAt(t)];typeof h=="number"?(h&255)==h?s.push(h):(s.push(h>>>8),s.push(h&255)):s.push(l)}}return s}};var T={MODE_NUMBER:1,MODE_ALPHA_NUM:2,MODE_8BIT_BYTE:4,MODE_KANJI:8},N={L:1,M:0,Q:3,H:2},k={PATTERN000:0,PATTERN001:1,PATTERN010:2,PATTERN011:3,PATTERN100:4,PATTERN101:5,PATTERN110:6,PATTERN111:7},P=(function(){var x=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],w=1335,g=7973,l=21522,n={},s=function(t){for(var r=0;t!=0;)r+=1,t>>>=1;return r};return n.getBCHTypeInfo=function(t){for(var r=t<<10;s(r)-s(w)>=0;)r^=w<<s(r)-s(w);return(t<<10|r)^l},n.getBCHTypeNumber=function(t){for(var r=t<<12;s(r)-s(g)>=0;)r^=g<<s(r)-s(g);return t<<12|r},n.getPatternPosition=function(t){return x[t-1]},n.getMaskFunction=function(t){switch(t){case k.PATTERN000:return function(r,h){return(r+h)%2==0};case k.PATTERN001:return function(r,h){return r%2==0};case k.PATTERN010:return function(r,h){return h%3==0};case k.PATTERN011:return function(r,h){return(r+h)%3==0};case k.PATTERN100:return function(r,h){return(Math.floor(r/2)+Math.floor(h/3))%2==0};case k.PATTERN101:return function(r,h){return r*h%2+r*h%3==0};case k.PATTERN110:return function(r,h){return(r*h%2+r*h%3)%2==0};case k.PATTERN111:return function(r,h){return(r*h%3+(r+h)%2)%2==0};default:throw"bad maskPattern:"+t}},n.getErrorCorrectPolynomial=function(t){for(var r=K([1],0),h=0;h<t;h+=1)r=r.multiply(K([1,M.gexp(h)],0));return r},n.getLengthInBits=function(t,r){if(1<=r&&r<10)switch(t){case T.MODE_NUMBER:return 10;case T.MODE_ALPHA_NUM:return 9;case T.MODE_8BIT_BYTE:return 8;case T.MODE_KANJI:return 8;default:throw"mode:"+t}else if(r<27)switch(t){case T.MODE_NUMBER:return 12;case T.MODE_ALPHA_NUM:return 11;case T.MODE_8BIT_BYTE:return 16;case T.MODE_KANJI:return 10;default:throw"mode:"+t}else if(r<41)switch(t){case T.MODE_NUMBER:return 14;case T.MODE_ALPHA_NUM:return 13;case T.MODE_8BIT_BYTE:return 16;case T.MODE_KANJI:return 12;default:throw"mode:"+t}else throw"type:"+r},n.getLostPoint=function(t){for(var r=t.getModuleCount(),h=0,i=0;i<r;i+=1)for(var v=0;v<r;v+=1){for(var _=0,B=t.isDark(i,v),y=-1;y<=1;y+=1)if(!(i+y<0||r<=i+y))for(var C=-1;C<=1;C+=1)v+C<0||r<=v+C||y==0&&C==0||B==t.isDark(i+y,v+C)&&(_+=1);_>5&&(h+=3+_-5)}for(var i=0;i<r-1;i+=1)for(var v=0;v<r-1;v+=1){var E=0;t.isDark(i,v)&&(E+=1),t.isDark(i+1,v)&&(E+=1),t.isDark(i,v+1)&&(E+=1),t.isDark(i+1,v+1)&&(E+=1),(E==0||E==4)&&(h+=3)}for(var i=0;i<r;i+=1)for(var v=0;v<r-6;v+=1)t.isDark(i,v)&&!t.isDark(i,v+1)&&t.isDark(i,v+2)&&t.isDark(i,v+3)&&t.isDark(i,v+4)&&!t.isDark(i,v+5)&&t.isDark(i,v+6)&&(h+=40);for(var v=0;v<r;v+=1)for(var i=0;i<r-6;i+=1)t.isDark(i,v)&&!t.isDark(i+1,v)&&t.isDark(i+2,v)&&t.isDark(i+3,v)&&t.isDark(i+4,v)&&!t.isDark(i+5,v)&&t.isDark(i+6,v)&&(h+=40);for(var O=0,v=0;v<r;v+=1)for(var i=0;i<r;i+=1)t.isDark(i,v)&&(O+=1);var m=Math.abs(100*O/r/r-50)/5;return h+=m*10,h},n})(),M=(function(){for(var x=new Array(256),w=new Array(256),g=0;g<8;g+=1)x[g]=1<<g;for(var g=8;g<256;g+=1)x[g]=x[g-4]^x[g-5]^x[g-6]^x[g-8];for(var g=0;g<255;g+=1)w[x[g]]=g;var l={};return l.glog=function(n){if(n<1)throw"glog("+n+")";return w[n]},l.gexp=function(n){for(;n<0;)n+=255;for(;n>=256;)n-=255;return x[n]},l})();function K(x,w){if(typeof x.length>"u")throw x.length+"/"+w;var g=(function(){for(var n=0;n<x.length&&x[n]==0;)n+=1;for(var s=new Array(x.length-n+w),t=0;t<x.length-n;t+=1)s[t]=x[t+n];return s})(),l={};return l.getAt=function(n){return g[n]},l.getLength=function(){return g.length},l.multiply=function(n){for(var s=new Array(l.getLength()+n.getLength()-1),t=0;t<l.getLength();t+=1)for(var r=0;r<n.getLength();r+=1)s[t+r]^=M.gexp(M.glog(l.getAt(t))+M.glog(n.getAt(r)));return K(s,0)},l.mod=function(n){if(l.getLength()-n.getLength()<0)return l;for(var s=M.glog(l.getAt(0))-M.glog(n.getAt(0)),t=new Array(l.getLength()),r=0;r<l.getLength();r+=1)t[r]=l.getAt(r);for(var r=0;r<n.getLength();r+=1)t[r]^=M.gexp(M.glog(n.getAt(r))+s);return K(t,0).mod(n)},l}var Y=(function(){var x=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],w=function(n,s){var t={};return t.totalCount=n,t.dataCount=s,t},g={},l=function(n,s){switch(s){case N.L:return x[(n-1)*4+0];case N.M:return x[(n-1)*4+1];case N.Q:return x[(n-1)*4+2];case N.H:return x[(n-1)*4+3];default:return}};return g.getRSBlocks=function(n,s){var t=l(n,s);if(typeof t>"u")throw"bad rs block @ typeNumber:"+n+"/errorCorrectionLevel:"+s;for(var r=t.length/3,h=[],i=0;i<r;i+=1)for(var v=t[i*3+0],_=t[i*3+1],B=t[i*3+2],y=0;y<v;y+=1)h.push(w(_,B));return h},g})(),G=function(){var x=[],w=0,g={};return g.getBuffer=function(){return x},g.getAt=function(l){var n=Math.floor(l/8);return(x[n]>>>7-l%8&1)==1},g.put=function(l,n){for(var s=0;s<n;s+=1)g.putBit((l>>>n-s-1&1)==1)},g.getLengthInBits=function(){return w},g.putBit=function(l){var n=Math.floor(w/8);x.length<=n&&x.push(0),l&&(x[n]|=128>>>w%8),w+=1},g},q=function(x){var w=T.MODE_NUMBER,g=x,l={};l.getMode=function(){return w},l.getLength=function(t){return g.length},l.write=function(t){for(var r=g,h=0;h+2<r.length;)t.put(n(r.substring(h,h+3)),10),h+=3;h<r.length&&(r.length-h==1?t.put(n(r.substring(h,h+1)),4):r.length-h==2&&t.put(n(r.substring(h,h+2)),7))};var n=function(t){for(var r=0,h=0;h<t.length;h+=1)r=r*10+s(t.charAt(h));return r},s=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-48;throw"illegal char :"+t};return l},z=function(x){var w=T.MODE_ALPHA_NUM,g=x,l={};l.getMode=function(){return w},l.getLength=function(s){return g.length},l.write=function(s){for(var t=g,r=0;r+1<t.length;)s.put(n(t.charAt(r))*45+n(t.charAt(r+1)),11),r+=2;r<t.length&&s.put(n(t.charAt(r)),6)};var n=function(s){if("0"<=s&&s<="9")return s.charCodeAt(0)-48;if("A"<=s&&s<="Z")return s.charCodeAt(0)-65+10;switch(s){case" ":return 36;case"$":return 37;case"%":return 38;case"*":return 39;case"+":return 40;case"-":return 41;case".":return 42;case"/":return 43;case":":return 44;default:throw"illegal char :"+s}};return l},rr=function(x){var w=T.MODE_8BIT_BYTE,g=x,l=L.stringToBytes(x),n={};return n.getMode=function(){return w},n.getLength=function(s){return l.length},n.write=function(s){for(var t=0;t<l.length;t+=1)s.put(l[t],8)},n},tr=function(x){var w=T.MODE_KANJI,g=x,l=L.stringToBytesFuncs.SJIS;if(!l)throw"sjis not supported.";(function(t,r){var h=l(t);if(h.length!=2||(h[0]<<8|h[1])!=r)throw"sjis not supported."})("\u53CB",38726);var n=l(x),s={};return s.getMode=function(){return w},s.getLength=function(t){return~~(n.length/2)},s.write=function(t){for(var r=n,h=0;h+1<r.length;){var i=(255&r[h])<<8|255&r[h+1];if(33088<=i&&i<=40956)i-=33088;else if(57408<=i&&i<=60351)i-=49472;else throw"illegal char at "+(h+1)+"/"+i;i=(i>>>8&255)*192+(i&255),t.put(i,13),h+=2}if(h<r.length)throw"illegal char at "+(h+1)},s},j=function(){var x=[],w={};return w.writeByte=function(g){x.push(g&255)},w.writeShort=function(g){w.writeByte(g),w.writeByte(g>>>8)},w.writeBytes=function(g,l,n){l=l||0,n=n||g.length;for(var s=0;s<n;s+=1)w.writeByte(g[s+l])},w.writeString=function(g){for(var l=0;l<g.length;l+=1)w.writeByte(g.charCodeAt(l))},w.toByteArray=function(){return x},w.toString=function(){var g="";g+="[";for(var l=0;l<x.length;l+=1)l>0&&(g+=","),g+=x[l];return g+="]",g},w},er=function(){var x=0,w=0,g=0,l="",n={},s=function(r){l+=String.fromCharCode(t(r&63))},t=function(r){if(!(r<0)){if(r<26)return 65+r;if(r<52)return 97+(r-26);if(r<62)return 48+(r-52);if(r==62)return 43;if(r==63)return 47}throw"n:"+r};return n.writeByte=function(r){for(x=x<<8|r&255,w+=8,g+=1;w>=6;)s(x>>>w-6),w-=6},n.flush=function(){if(w>0&&(s(x<<6-w),x=0,w=0),g%3!=0)for(var r=3-g%3,h=0;h<r;h+=1)l+="="},n.toString=function(){return l},n},nr=function(x){var w=x,g=0,l=0,n=0,s={};s.read=function(){for(;n<8;){if(g>=w.length){if(n==0)return-1;throw"unexpected end of file./"+n}var r=w.charAt(g);if(g+=1,r=="=")return n=0,-1;if(r.match(/^\s$/))continue;l=l<<6|t(r.charCodeAt(0)),n+=6}var h=l>>>n-8&255;return n-=8,h};var t=function(r){if(65<=r&&r<=90)return r-65;if(97<=r&&r<=122)return r-97+26;if(48<=r&&r<=57)return r-48+52;if(r==43)return 62;if(r==47)return 63;throw"c:"+r};return s},ar=function(x,w){var g=x,l=w,n=new Array(x*w),s={};s.setPixel=function(i,v,_){n[v*g+i]=_},s.write=function(i){i.writeString("GIF87a"),i.writeShort(g),i.writeShort(l),i.writeByte(128),i.writeByte(0),i.writeByte(0),i.writeByte(0),i.writeByte(0),i.writeByte(0),i.writeByte(255),i.writeByte(255),i.writeByte(255),i.writeString(","),i.writeShort(0),i.writeShort(0),i.writeShort(g),i.writeShort(l),i.writeByte(0);var v=2,_=r(v);i.writeByte(v);for(var B=0;_.length-B>255;)i.writeByte(255),i.writeBytes(_,B,255),B+=255;i.writeByte(_.length-B),i.writeBytes(_,B,_.length-B),i.writeByte(0),i.writeString(";")};var t=function(i){var v=i,_=0,B=0,y={};return y.write=function(C,E){if(C>>>E)throw"length over";for(;_+E>=8;)v.writeByte(255&(C<<_|B)),E-=8-_,C>>>=8-_,B=0,_=0;B=C<<_|B,_=_+E},y.flush=function(){_>0&&v.writeByte(B)},y},r=function(i){for(var v=1<<i,_=(1<<i)+1,B=i+1,y=h(),C=0;C<v;C+=1)y.add(String.fromCharCode(C));y.add(String.fromCharCode(v)),y.add(String.fromCharCode(_));var E=j(),O=t(E);O.write(v,B);var m=0,U=String.fromCharCode(n[m]);for(m+=1;m<n.length;){var H=String.fromCharCode(n[m]);m+=1,y.contains(U+H)?U=U+H:(O.write(y.indexOf(U),B),y.size()<4095&&(y.size()==1<<B&&(B+=1),y.add(U+H)),U=H)}return O.write(y.indexOf(U),B),O.write(_,B),O.flush(),E.toByteArray()},h=function(){var i={},v=0,_={};return _.add=function(B){if(_.contains(B))throw"dup key:"+B;i[B]=v,v+=1},_.size=function(){return v},_.indexOf=function(B){return i[B]},_.contains=function(B){return typeof i[B]<"u"},_};return s},fr=function(x,w,g){for(var l=ar(x,w),n=0;n<w;n+=1)for(var s=0;s<x;s+=1)l.setPixel(s,n,g(s,n));var t=j();l.write(t);for(var r=er(),h=t.toByteArray(),i=0;i<h.length;i+=1)r.writeByte(h[i]);return r.flush(),"data:image/gif;base64,"+r};return L})();(function(){$.stringToBytesFuncs["UTF-8"]=function(L){function T(N){for(var k=[],P=0;P<N.length;P++){var M=N.charCodeAt(P);M<128?k.push(M):M<2048?k.push(192|M>>6,128|M&63):M<55296||M>=57344?k.push(224|M>>12,128|M>>6&63,128|M&63):(P++,M=65536+((M&1023)<<10|N.charCodeAt(P)&1023),k.push(240|M>>18,128|M>>12&63,128|M>>6&63,128|M&63))}return k}return T(L)}})();(function(L){typeof define=="function"&&define.amd?define([],L):typeof W=="object"&&(V.exports=L())})(function(){return $})});return vr();})();
BF.qr = {
  toCanvas: function (text, cell) {
    cell = cell || 6;
    const q = __qrgen(0, 'M');
    q.addData(String(text || ''));
    q.make();
    const n = q.getModuleCount(), m = 4, size = (n + m * 2) * cell;
    const cv = document.createElement('canvas');
    cv.width = size; cv.height = size;
    const g = cv.getContext('2d');
    if (!g) throw new Error('浏览器不支持 Canvas 2D');
    g.fillStyle = '#f8f2e8'; g.fillRect(0, 0, size, size);
    g.fillStyle = '#24211c';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + m) * cell, (r + m) * cell, cell, cell);
    return cv;
  },
  toDataURL: function (text, cell) {
    try { return BF.qr.toCanvas(text, cell).toDataURL('image/png'); } catch (e) { return ''; }
  },
};
})();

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

/* ── 搬家向导（换机迁移）──
   不新开存储写口：导出仍走 BF.bk.exportFull，恢复仍走 BF.bk._apply（与「导入备份」同一条
   通道，保留校验和/形状/回滚/渲染）。向导只把「旧机导出 → 新机预览 → 确认覆盖」收成一条
   看得见后果的路径，并如实说明目录直拷、加密备份与无云同步的边界。 */
BF.migrate = (function () {
  const PID = 'migrate-panel';
  let pending = null;   /* 已解析但未确认的搬家包，预览阶段绝不落盘 */
  const esc = function (s) { return BF.dom.esc ? BF.dom.esc(s) : String(s == null ? '' : s); };
  function _count(obj, key) {
    const v = obj && obj[key];
    if (Array.isArray(v)) return v.length;
    if (v && typeof v === 'object') return Object.keys(v).length;
    return 0;
  }
  function _curStats() {
    const K = BF.store.K;
    let books = 0, hls = 0, notes = 0;
    try { books = (BF.store.lsGetArray(K.BOOKS_META, []) || []).length; } catch (e) { BF.err.report('migrate.curBooks', e); }
    try { hls = (BF.store.lsGetArray(K.HIGHLIGHTS, []) || []).length; } catch (e) { BF.err.report('migrate.curHls', e); }
    try { notes = (BF.store.lsGetArray(K.NOTES, []) || []).length; } catch (e) { BF.err.report('migrate.curNotes', e); }
    return { books: books, hls: hls, notes: notes };
  }
  function _diskLine() {
    try {
      const st = BF.disk && BF.disk.status && BF.disk.status();
      if (st && st.mode === 'dir' && st.dataDir) return '数据目录：' + st.dataDir + '（绿色版可直接把整个 data/ 目录拷到新版同位置）。';
    } catch (e) { BF.err.report('migrate.diskLine', e); }
    return '当前数据存在浏览器里；换机用下面的搬家包，或用启动器打开启用目录镜像。';
  }
  function _summary(bk) {
    const K = BF.store.K, d = bk && bk.data;
    const st = (d && d[K.SETTINGS]) || {};
    const priv = (BF.bk && BF.bk.PRIV_KEYS) || [];
    let hasSecrets = false;
    try { hasSecrets = priv.some(function (k) { return st[k] != null && st[k] !== ''; }); } catch (e) { BF.err.report('migrate.secrets', e); }
    return {
      books: _count(d, K.BOOKS_META), hls: _count(d, K.HIGHLIGHTS), notes: _count(d, K.NOTES),
      at: bk.at ? new Date(bk.at).toLocaleString('zh-CN') : '时间未知',
      sha: bk.sha256 ? String(bk.sha256).slice(0, 8) : (bk.checksum ? String(bk.checksum).slice(0, 8) : '无'),
      hasSecrets: hasSecrets
    };
  }
  function _previewHTML(s, cur) {
    if (s.blocked) return '<span class="mig-warn">' + esc(s.blocked) + '</span>';
    return '搬家包：<b>' + s.books + ' 本</b> · 划线 ' + s.hls + ' 条 · 便签 ' + s.notes + ' 条 · 导出于 ' + esc(s.at) +
      ' · 校验码 ' + esc(s.sha) + ' · ' + (s.hasSecrets ? '含密钥' : '不含密钥') + '。<br/>' +
      '<span class="mig-warn">恢复将覆盖本机当前数据（' + cur.books + ' 本 · 划线 ' + cur.hls + ' 条 · 便签 ' + cur.notes + ' 条），失败时回滚。</span>';
  }
  function _paint() {
    const body = document.getElementById('mig-body');
    if (!body) return;
    const cur = _curStats(), p = pending && pending.raw;
    body.innerHTML =
      '<div class="mig-step">第一步 · 在旧设备上导出</div>' +
      '<div class="mig-note">当前书架 ' + cur.books + ' 本 · 划线 ' + cur.hls + ' 条 · 便签 ' + cur.notes + ' 条。' + esc(_diskLine()) + '</div>' +
      '<div class="sc-row">' +
        '<button type="button" class="btn btn-sm primary" data-mig-export="1">导出搬家包（含密钥）</button>' +
        '<button type="button" class="btn btn-sm" data-mig-export="0">导出搬家包（不含密钥）</button>' +
      '</div>' +
      '<div class="sc-hint">搬家包是 JSON 文件，含章节正文、划线、便签、进度与设置。含密钥的在新机可直接接着用，文件别外传；不含密钥的到新机后重填。</div>' +
      '<div class="mig-step">第二步 · 在新设备上恢复</div>' +
      '<div class="sc-row">' +
        '<button type="button" class="btn btn-sm" data-mig-pick>选择搬家包…</button>' +
        '<input type="file" id="mig-file" accept=".json,application/json" hidden aria-label="选择搬家包文件" />' +
      '</div>' +
      '<div id="mig-preview" class="mig-preview">' + (pending ? _previewHTML(pending.info, cur) : '') + '</div>' +
      '<div class="sc-row sc-row--end">' +
        '<button type="button" class="btn btn-sm" data-mig-cancel>取消</button>' +
        '<button type="button" class="btn btn-sm primary" data-mig-apply' + (p ? '' : ' disabled') + '>确认恢复（覆盖当前数据）</button>' +
      '</div>';
    body.querySelectorAll('[data-mig-export]').forEach(function (btn) {
      btn.onclick = async function () { await BF.bk.exportFull(null, btn.getAttribute('data-mig-export') === '1', '搬家'); };
    });
    const file = body.querySelector('#mig-file');
    body.querySelector('[data-mig-pick]').onclick = function () { if (file) file.click(); };
    if (file) file.onchange = function () {
      const f = file.files && file.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = function () {
        let raw;
        try { raw = JSON.parse(rd.result); }
        catch (e) { pending = { raw: null, info: { blocked: '这不是可解析的 JSON，未做任何改动。' } }; _paint(); return; }
        if (raw && raw.encrypted === true) {
          pending = { raw: null, info: { blocked: '这是加密备份。到「设置 → 数据 → 导入备份」输入口令恢复。' } };
          _paint(); return;
        }
        if (!raw || !raw.data || typeof raw.data !== 'object' || Array.isArray(raw.data)) {
          pending = { raw: null, info: { blocked: '文件不是北风搬家包（缺少 data 段），未做任何改动。' } };
          _paint(); return;
        }
        pending = { raw: raw, info: _summary(raw) };
        _paint();
      };
      rd.onerror = function () { pending = { raw: null, info: { blocked: '文件读取失败，未做任何改动。' } }; _paint(); };
      rd.readAsText(f);
    };
    const apply = body.querySelector('[data-mig-apply]');
    if (apply) apply.onclick = function () {
      if (!pending || !pending.raw) return;
      const info = pending.info;
      BF.ask.confirm({
        title: '搬家恢复',
        body: '将用搬家包（' + info.books + ' 本书 · 校验码 ' + info.sha + '）覆盖本机当前数据。',
        confirmText: '覆盖并恢复', danger: 2, op: 'bk.migrate'
      }).then(async function (ok) {
        if (!ok) return;
        await BF.act.run('搬家恢复', async function () {
          const r = await BF.bk._apply(pending.raw);
          if (r !== false) {
            BF.noti.success('搬家完成：已恢复 ' + info.books + ' 本书、' + info.hls + ' 条划线、' + info.notes + ' 条便签');
            pending = null;
            try { BF.sheet.close(PID); } catch (e) { BF.err.report('migrate.close', e); }
          } else BF.noti.error('搬家恢复未通过校验，当前数据已回滚');
        }, { once: true });
      });
    };
    body.querySelector('[data-mig-cancel]').onclick = function () { pending = null; try { BF.sheet.close(PID); } catch (e) { BF.err.report('migrate.cancel', e); } };
  }
  function open() {
    pending = null;
    if (!document.getElementById(PID)) {
      BF._panel(PID, '搬家向导', { cls: 'dlg-shell', cssText: '--dlg-w:min(600px,94vw)', bodyId: 'mig-body', bodyCss: 'padding:12px 14px 16px;overflow-y:auto;min-height:0' });
    }
    _paint();
    try { BF.sheet.open(PID); } catch (e) { BF.err.report('migrate.open', e); }
  }
  return { open: open, _summary: _summary, _curStats: _curStats };
})();
