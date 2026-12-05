/* ================= L3. 文件名清洗 ================= */
/* 放行扩展名的唯一真相源：cleanName / 选择器 accept / 拖放过滤 / URL 导入
   都从这一份派生，避免「解析器认 .mkd 但书名带着 .mkd」「拖放放行 .doc 但只有 .docx 能解」这类
   清单分家。注意：旧版二进制 .doc（Word 97-2003）不在表内——它解不开，放行只会读成乱码，
   由 importFile 单独给「另存为 .docx」的友好提示。 */
/* 真相源必须覆盖所有能解析的格式。之前漏了 odt / pdb / prc——后果有两处真伤：
   ① cleanName 由 BOOK_EXT_RE 派生，漏掉就不剥后缀，《我的书.odt》进书架带着扩展名；
   ② 拖放/URL 过滤也用这条正则，漏掉的扩展名拖进来被静默过滤，用户以为程序不认 ODT。
   这三种格式 BF.fmt.order 都认、模板 accept 也有，唯独这里分家，补齐对齐。 */
BF.library.BOOK_EXTS = ['txt', 'text', 'json', 'epub', 'pdf', 'mobi', 'azw', 'azw3', 'docx', 'odt',
  'html', 'htm', 'xhtml', 'fb2', 'md', 'markdown', 'mdown', 'mkd', 'mkdn', 'cbz', 'rtf', 'pdb', 'prc'];
/* FB2 常被打包成 .fb2.zip 分发（解析器 BF.fb2 早认这个复合后缀），
   但单靠 BOOK_EXTS 的结尾锚点放不进 .zip ⇒ 拖放/选择器把能读的书拒之门外。
   这里显式加一条复合后缀，放在备选最前避免被 fb2 抢先匹配后再回溯。
   注意只放行 fb2.zip，普通 .zip 仍不放行——那些是容器，不是书。 */
BF.library.BOOK_EXT_RE = new RegExp('\\.(?:fb2\\.zip|' + BF.library.BOOK_EXTS.join('|') + ')$', 'i');
/* 给用户看的格式提示：按"用户认得的家族名"归并，别把 md/mdown/mkd 三个别名
   都列出来占地方，也别漏掉能导的格式——Kindle 的 AZW/AZW3、Palm 的 PDB/PRC
   明明在放行清单里，界面不说，用户拖进去虽能成功，却以为"这软件不支持"。
   完整扩展名放行清单以 BOOK_EXTS 为准；这里只做友好的家族名归并。
   每项都取自 BOOK_EXTS 里真实存在的格式，避免文案与能力分家。 */
BF.library.FORMAT_HINT = (function () {
  const families = [
    ['TXT', ['txt', 'text']], ['EPUB', ['epub']], ['PDF', ['pdf']],
    ['MOBI/AZW3', ['mobi', 'azw', 'azw3']], ['DOCX', ['docx']], ['ODT', ['odt']],
    ['HTML', ['html', 'htm', 'xhtml']], ['FB2', ['fb2']],
    ['MD', ['md', 'markdown', 'mdown', 'mkd', 'mkdn']], ['CBZ', ['cbz']],
    ['RTF', ['rtf']], ['PDB/PRC', ['pdb', 'prc']],
  ];
  const exts = Object.create(null);
  BF.library.BOOK_EXTS.forEach(function (e) { exts[e] = 1; });
  return families.filter(function (f) {
    return f[1].some(function (e) { return exts[e]; });   /* 只显示真能导的家族 */
  }).map(function (f) { return f[0]; }).join('/');
})();
BF.library.cleanName = function (rawName) {
  /* 与放行清单对齐：能导入的扩展名，书名就不该把它带进书架 */
  const name = String(rawName).replace(BF.library.BOOK_EXT_RE, '').trim() || '未命名书籍';
  return name.replace(/(?:[（(【\[][^）)】\]]*(?:[卷册部集篇回]|上|中|下|全|完结)[）)】\]][\s_\-]*(?:第[一二三四五六七八九十百千\d]+[卷册部集篇回]|第一[一二三四五六七八九十百千]?[卷册部集篇回])$)/, '') || name;
};

/* 去重检测：书名相同且体积相近（≤5% 偏差）即视为同一本书 */
BF.library.isDuplicate = function (name, size, opt) {
  const books = BF.store.lsGetArray(BF.store.K.BOOKS_META, []);
  /* opt.src 限定来源通道。文件名同名 + 体积近似就判重，
     会导致「同一本书」从剪贴板与 URL 两条通道互相顶掉。
     opt.legacyChars：旧版剪贴板书体积存的是字符数，按字符数再比一次。 */
  const _sizes = [];
  if (size != null) _sizes.push(size);
  if (opt && typeof opt.legacyChars === 'number') _sizes.push(opt.legacyChars);
  /* 容差只与 size 有关，与书无关：预先算好 [size, tol] 对，
     避免每本书 × 每个 size 都重复算一次 Math.max(sz*0.05,1)。输出语义完全等价。 */
  const _pairs = _sizes.map(function (sz) { return [sz, Math.max(sz * 0.05, 1)]; });
  return books.find(function (b) {
    if (opt && opt.src && String(b.src || '') !== opt.src) return false;
    if (!b || b.title !== name) return false;
    if (!_pairs.length) return true;
    const bs = b.size || 0;
    for (let i = 0; i < _pairs.length; i++) {
      if (Math.abs(bs - _pairs[i][0]) < _pairs[i][1]) return true;
    }
    return false;
  });
};

