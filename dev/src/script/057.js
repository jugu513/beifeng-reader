/* ================= L10. 剪贴板导入 ================= */
BF.library.importClipboard = async function () {
  const _t0 = Date.now();
  try {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      BF.noti.warn('当前环境不支持剪贴板读取');
      return;
    }
    const text = await navigator.clipboard.readText();
    if (!text || !text.trim()) { BF.noti.warn('剪贴板为空'); return; }
    if (text.length < 100) { BF.noti.warn('剪贴板内容过短，可能不是书籍'); return; }
    /* 以正文首行作书名（更易辨认），重复粘贴同一内容时首行相同 → 可去重 */
    const name = (text.split('\n').find(function (l) { return l.trim(); }) || '').trim().slice(0, 40)
      || ('剪贴板_' + new Date().toLocaleDateString('zh-CN').replace(/\//g, '') + '_' + Math.floor(Math.random() * 1000));
    /* 判重在分章之前：书名与体积此刻都已可用，重复粘贴不该白跑一遍最贵的分章。
       legacyChars：升级前剪贴板书 size 存的是字符数，用字符数再比一次才能认出旧书。 */
    const _bytes = BF.util.byteLen(text);
    if (BF.library.isDuplicate(name, _bytes, { legacyChars: text.length })) {
      BF.noti.warn('已存在《' + name + '》，跳过重复导入');
      return;
    }
    const chapters = BF.library.splitChapters(text);
    const id = BF.library.newBookId();
    const book = BF.library._newBookRecord({ id: id, title: name, size: _bytes, chapters: chapters, enc: '', src: 'clipboard' });
    const _bodyFailed = (await BF.library._writeChapterBody(book, chapters)).failed;
    if (_bodyFailed) {
      await BF.library._purgeChapterRecords(id, book.totalChapters, 'import.bodyfail');
      BF.library._bodyFailNotice(name);
      return;
    }
    /* 写库走 mutate 串行通道。回调内只 push 入参 book。 */
    await BF.library._commitBookToShelf(book);
    BF.library._refreshShelves();
    BF.library.importHistAdd({ name: name, size: _bytes, fmt: '剪贴板', status: 'ok', chapters: chapters.length, ms: Date.now() - (_t0 || Date.now()) });
    BF.noti.success('剪贴板导入成功：' + chapters.length + ' 章',
      (BF.next && BF.next.afterImport) ? BF.next.afterImport(book.id) : undefined);
  } catch (e) {
    BF.err.report('importClipboard', e);
    /* 如实报原因：空间不足被改写成「剪贴板中需是纯文本」，会让人去改剪贴板而真因是存储 */
    var _cm = (e && e.message) ? ('剪贴板导入失败：' + e.message) : '剪贴板导入失败：剪贴板中需是纯文本';
    BF.library.importHistAdd({ name: '（剪贴板）', fmt: '剪贴板', status: 'failed', err: (e && e.message) || _cm });
    BF.library._lastRetry = { run: function () { BF.library.importClipboard(); } };
    if (BF.feedback) BF.feedback.error(_cm, { next: { label: '重试', run: function () { BF.library.retryLast(); } } }); else if (BF.noti) { var _nfE = BF.noti.error || BF.noti.warn; if (_nfE) _nfE.call(BF.noti, _cm); }
  }
};

