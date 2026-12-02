/* ================= L3. 文件名清洗 ================= */
/* 放行扩展名的唯一真相源：cleanName / 选择器 accept / 拖放过滤 / URL 导入
   都从这一份派生，避免「解析器认 .mkd 但书名带着 .mkd」「拖放放行 .doc 但只有 .docx 能解」这类
   清单分家。注意：旧版二进制 .doc（Word 97-2003）不在表内——它解不开，放行只会读成乱码，
   由 importFile 单独给「另存为 .docx」的友好提示。 */
BF.library.BOOK_EXTS = ['txt', 'text', 'json', 'epub', 'pdf', 'mobi', 'azw', 'azw3', 'docx',
  'html', 'htm', 'xhtml', 'fb2', 'md', 'markdown', 'mdown', 'mkd', 'mkdn', 'cbz', 'rtf'];
BF.library.BOOK_EXT_RE = new RegExp('\\.(?:' + BF.library.BOOK_EXTS.join('|') + ')$', 'i');
/* 给用户看的格式提示也从真相源派生，避免加了 RTF/mkd 却漏改界面文案——
   「导入书籍」卡说不支持 RTF，但文件其实能导，这种落差最伤信任。 */
BF.library.FORMAT_HINT = 'TXT/EPUB/PDF/MOBI/DOCX/ODT/HTML/FB2/MD/CBZ/RTF';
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

