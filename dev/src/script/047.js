/* ================= L4. 导入主流程 ================= */
/* 导入格式推导（轮11）：从文件名给历史/统计一句可读格式名。
   准确分流在 BF.fmt.sniff（读字节），这里只做「台账展示」的粗分类——
   历史里写 EPUB 但实则错扩展名的文件，导入时会被 sniff 真实识别并报错，
   台账只是回溯入口，不承担判定职责。 */
BF.library.fmtOfName = function (name) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  const map = { txt: 'TXT', text: 'TXT', md: 'Markdown', markdown: 'Markdown', mdown: 'Markdown', mkd: 'Markdown', mkdn: 'Markdown',
    html: 'HTML', htm: 'HTML', xhtml: 'HTML', rtf: 'RTF', epub: 'EPUB', pdf: 'PDF', mobi: 'MOBI', azw: 'MOBI', azw3: 'MOBI', pdb: 'PDB', prc: 'PDB',
    docx: 'DOCX', odt: 'ODT', fb2: 'FB2', cbz: 'CBZ' };
  return map[ext] || (ext ? ext.toUpperCase() : 'TXT');
};
/* 一键重试（轮11）：记住上一次「可原样重跑」的导入动作。
   File 对象只在内存里可复用（刷新即失效），所以这是**本次会话内**的重试——
   三通道（文件/剪贴板/URL）各自把可重跑的动作登记到这里，失败回执的统一出口
   只调 retryLast，不再各自写「重新选择文件 / 重新粘贴」。取出即清空，防重复点。 */
BF.library._lastRetry = null;
BF.library.retryLast = function () {
  const r = BF.library._lastRetry;
  if (!r || typeof r.run !== 'function') { BF.noti.warn('没有可重试的导入，请重新选择'); return; }
  BF.library._lastRetry = null;
  try { r.run(); } catch (e) { BF.err.report('import.retry', e); }
};
BF.library.__importing = false;
/* 并发导入忙态（V4-B4）：唯一写入口。除了防止 importFiles 重入，还要让用户看见「正在导入」——
   旧行为只弹一条瞬时 toast，导入入口（FAB / 空态按钮 / 加书卡）仍是可点的常态，
   连点两下第二次被静默丢弃且第二次选的 picker 还会真的弹出来。
   现在：body.bf-importing + 所有 [data-trigger-import] 打 aria-disabled/is-busy（CSS 置灰 + 进度光标），
   点击命中忙态在入口处拦下并说明，不再弹文件选择器。 */
BF.library._setImporting = function (on) {
  on = !!on;
  BF.library.__importing = on;
  try {
    if (document.body) document.body.classList.toggle('bf-importing', on);
    const els = document.querySelectorAll('[data-trigger-import]');
    for (let i = 0; i < els.length; i++) {
      if (on) { els[i].setAttribute('aria-disabled', 'true'); els[i].classList.add('is-busy'); }
      else { els[i].removeAttribute('aria-disabled'); els[i].classList.remove('is-busy'); }
    }
  } catch (e) { BF.err && BF.err.report && BF.err.report('import.busyUI', e); }
};
/* 导入取消：导入全程一个
   AbortController——面板按钮 / ESC / 任务
   中心三路都经 cancelImport 中止。 */
BF.library._importCtrl = null;
BF.library.cancelImport = function () {
  const ctrl = BF.library._importCtrl;
  if (ctrl && !ctrl.signal.aborted) { try { ctrl.abort(); } catch (e) {} return true; }
  return false;
};
BF.library.handleFiles = function (e) {
  const files = [...(e.target.files || [])];
  if (files.length) BF.library.importFiles(files);
  e.target.value = '';
};
/* FSA 原生文件选择器：支持时优先用 showOpenFilePicker（原生对话框、可多选、路径不外露），
   不支持（如 file:// 本地直接打开、旧浏览器）或调用异常时降级为隐藏 <input type=file>，保证永远能导入 */
BF.library.pickAndImport = async function () {
  const fallback = function () { const fi = document.getElementById('file-input'); if (fi) fi.click(); };
  if (typeof window.showOpenFilePicker === 'function') {
    let handles;
    try {
      handles = await window.showOpenFilePicker({
        multiple: true,
        types: [{ description: '文本 / 书籍', accept: {
          'text/plain': ['.txt', '.text', '.md', '.markdown', '.mdown', '.mkd', '.mkdn', '.rtf'],
          'application/json': ['.json'],
          'application/epub+zip': ['.epub'],
          'application/pdf': ['.pdf'],
          'application/x-mobipocket-ebook': ['.mobi', '.azw', '.azw3'],
          'application/x-palm-database': ['.pdb', '.prc'],
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
          'text/html': ['.html', '.htm', '.xhtml'],
          'application/xml': ['.fb2'],
          'application/x-cbz': ['.cbz'],
        } }],
      });
    } catch (e) {
      if (e && e.name === 'AbortError') return;   /* 用户取消，静默 */
      BF.err.report('fsa.pick', e);
      fallback();   /* 原生调用异常（非取消）回退传统 input，保证可导入 */
      return;
    }
    /* 取文件与导入都要放在选择器的 try 之外：importFile 会主动抛
       （乱码被拦 / 空间不足），落进上面那个 catch 就会再弹一次选择框。
       getFile 失败（文件被移动/权限收回）过去是 catch(e){} 静默吞掉——
       选 2 本只导入 1 本却毫无提示，用户以为都成功了。现在计数并出声。 */
    const files = [];
    let dropped = 0;
    for (const h of handles) {
      try { files.push(await h.getFile()); }
      catch (e) { dropped++; BF.err.report('fsa.getFile', e); }
    }
    if (!files.length) {
      if (dropped) BF.noti.warn('选中的 ' + dropped + ' 个文件都读取失败（可能被移动或失去权限），没有可导入的文件');
      return;
    }
    if (dropped) BF.noti.warn('有 ' + dropped + ' 个文件读取失败（可能被移动或失去权限），已跳过');
    /* 单本与批量统一走 importFiles：它已建 #import-bg 进度层（importFile 内部
       的 setImport 打点原本因缺进度层而无处显示，100MB 大本导入全程「点了没反应」），
       且重名确认前移到进度层之前、单本成功用同样的「《X》导入完成」话术、
       失败有对症建议与「重新选择文件」入口。原来这里的单本分支是重复实现，
       既无进度层、失败提示也更弱；合并后两条通道不再各自演化。 */
    try { await BF.library.importFiles(files); }
    catch (e) { BF.err.report('import.batch', e); BF.noti.error('导入中断：' + ((e && e.message) || e)); }
    return;
  }
  fallback();
};
BF.library.importFiles = async function (files, batchOpts) {
  if (BF.library.__importing) { BF.noti.warn('导入进行中，请稍候'); return; }
  BF.library._setImporting(true);
  /* 一次拖十个文件里若有重名，逐本弹「仍要导入 / 取消」会把整批挂住
     （10 本同名 90 秒仍未结束，且 Promise 永挂）。
     多文件时改成：整批默认跳过重复，一次决定；
     回执给「把这 N 本也导入」的出口，选了就以新书身份再跑一遍这一批。
     单文件导入不动：那本来就该逐本确认，用户也在场。 */
  let _policy = (batchOpts && batchOpts.dupPolicy) ? batchOpts.dupPolicy : ((files && files.length > 1) ? 'skip' : null);
  const dupFiles = [];
  let skipped = 0;   /* 在源头就被拒的文件（空正文 / 超过大小上限）：逐本已出声，末尾只汇总一次 */
  let _firstBook = null;  /* 记录第一本成功导入的书，便于单本时汇总出「《X》导入完成 · N 章 · x 万字」 */
  /* 导入取消：全程一个
     AbortController 贯穿导入链（解码 / 分章 /
     入库）。ESC 与面板「取消导入」按钮都经
     cancelImport 中止；循环与各阶段边界检查
     signal.aborted，命中即停并清理中间态。 */
  const ctrl = new AbortController();
  BF.library._importCtrl = ctrl;
  /* H1 · 批量 TXT 包：单文件 .zip、中央目录里是 .txt/.md（EPUB/DOCX/CBZ 的 zip 里没有 .txt，不会误伤）
     → 拆成同批文件继续走同一条管线。此前这种 zip 走不到任何解析器：实测 2 个 txt 的 batch.zip
     导入后书数不变、无提示、importFiles 返回 undefined（静默丢包）。 */
  if (files && files.length === 1 && /\.zip$/i.test(String(files[0].name || '')) && !/\.fb2\.zip$/i.test(String(files[0].name || ''))) {
    try {
      const _zbuf = new Uint8Array(await files[0].arrayBuffer());
      const _zmap = await BF.epub._unzip(_zbuf);
      const _znames = Object.keys(_zmap).filter(function (n) {
        return /\.(txt|text|md|markdown)$/i.test(n) && !/(^|\/)(__MACOSX|\._)/.test(n);
      }).sort();
      if (_znames.length) {
        files = _znames.map(function (n) { return new File([_zmap[n]], String(n).split('/').pop(), { type: 'text/plain' }); });
        _policy = 'skip';
        BF.noti.info('压缩包内有 ' + files.length + ' 个文本文件，按批量导入处理');
      }
    } catch (eZip) { BF.err.report('import.zip', eZip); BF.noti.warn('压缩包解不开，跳过'); }
  }
  /* T1：单文件重名确认前移到 openImport 之前——否则 #import-bg 进度层会把 #modal-bg 确认框压在下面，
     且确认 Promise 不接中止信号、取消后卡在 await。这里先确认，确认后再以 dupPolicy:'import' 进 importFile，
     取消则直接返回、不建进度层（复原 __importing / _importCtrl，不挂 _esc 监听）。 */
  const _single = (files && files.length === 1) ? files[0] : null;
  if (_single && !_policy) {
    const _nm = BF.library.cleanName(String(_single.name || ''));
    const _dup = BF.library.isDuplicate(_nm, _single.size);
    if (_dup) {
      const _goOn = await BF.library._askDup(_nm, _dup);
      if (!_goOn) { BF.noti.info('已取消导入《' + _nm + '》'); BF.library._setImporting(false); BF.library._importCtrl = null; return; }
      _policy = (_goOn === 'merge') ? 'merge' : 'import';
    }
  }
  let ok = 0, fail = 0, dup = 0; const fails = [];
  /* 轮11：按格式的成功台账 + 失败 File 缓存（一键重试）+ 历史记录。
     failedFiles 只放真正抛异常/解析失败的：dup 有专门的重导入出口、空正文/超上限重试也无用。 */
  const okFmt = {};            /* 格式 → 成功本数，汇总里给一句分布 */
  const failedFiles = [];      /* 可原样重跑的 File 对象（仅本次会话有效） */
  const _t0 = Date.now();      /* 整批起始，单本耗时用「上一本结束到这本结束」近似 */
  /* ESC 取消：模态框打开时 Esc 归
     它（重复书确认等），不抢作导入取消 */
  const _esc = function (e) {
    if (e.key !== 'Escape') return;
    /* 输入豁免：焦点在输入控件里时 Esc 归控件本身
       （清空搜索框 / 文本域确认等），不抢作导入取消——否则用户在
       导入挂着时顺手清个搜索框，整批导入就被取消了。 */
    const _t = e.target;
    if (_t && (_t.tagName === 'INPUT' || _t.tagName === 'TEXTAREA' || _t.tagName === 'SELECT' || _t.isContentEditable)) return;
    /* 有更高的层压着就让位 —— 判据是「栈顶是不是我」，不是「点名别人的 class」。
       点名法每加一个浮层都要记得回来补一行，缺一处就是「导入挂着时按 Esc，
       上面那层没关、整批导入先被取消」。 */
    if (BF.sheet.stackTop() !== 'import-bg') return;
    e.preventDefault();
    BF.library.cancelImport();
  };
  document.addEventListener('keydown', _esc);
  BF.app.openImport(ctrl);
  try {
    for (let i = 0; i < files.length; i++) {
      if (ctrl.signal.aborted) break;
      const f = files[i];
      const _fName = String(f.name || '');
      const _fFmt = BF.library.fmtOfName(_fName);
      const _fT0 = Date.now();
      const _hist = function (status, chapters, err) {
        BF.library.importHistAdd({ name: _fName, size: f.size, fmt: _fFmt, status: status,
          chapters: chapters || 0, ms: Date.now() - _fT0, err: err || '' });
      };
      BF.app.setImport(Math.round((i / files.length) * 100), '导入 ' + f.name + '...');
      try {
        const res = await BF.library.importFile(f, { signal: ctrl.signal, dupPolicy: _policy });
        if (res && res.status === 'dup') { dup++; dupFiles.push(f); _hist('dup'); }
        else if (res && res.status === 'ok') {
          ok++; if (!_firstBook && res.book) _firstBook = res.book;
          okFmt[_fFmt] = (okFmt[_fFmt] || 0) + 1;
          _hist('ok', res.book && res.book.totalChapters);
        }
        /* aborted：importFile 内部已回滚中间态，跳出循环——不入历史（用户主动取消不算一次导入结果） */
        else if (res && res.status === 'aborted') break;
        else {
          skipped++;   /* 空正文 / 超上限 / 解析失败：importFile 已逐本说明原因 */
          _hist('skipped', 0, (res && res.reason) || (res && res.hint) || '');
        }
      } catch (err) {
        fail++; fails.push(f.name);
        failedFiles.push(f);   /* 缓存原 File，供失败回执「重试」原样重跑 */
        /* 记下失败原因，汇总时给对症建议，而不是一律「另存 UTF-8」——
           加密 EPUB / 损坏文件 / 不支持的格式各有各的出口，一刀切会误导。 */
        const _msg = (err && err.message) || String(err || '');
        if (!fails._why) fails._why = _msg;
        _hist('failed', 0, _msg);
        BF.err.report('importFile:' + f.name, err);
      }
    }
  } finally {
    document.removeEventListener('keydown', _esc);
    BF.library._importCtrl = null;
    BF.app.closeImport();
    BF.library._setImporting(false);
    BF.library._refreshShelves();
    if (ctrl.signal.aborted) {
      BF.noti.info('已取消导入' + (ok ? '：成功 ' + ok + ' 本' : '') + (fail ? '，失败 ' + fail + ' 本' : ''));
    } else if (ok || dup || skipped) {
      /* 一条汇总说完全部去向：成功 / 重复 / 源头拒收 / 失败。
         逐本已经出声过「没有可读正文」，末尾再补一句「没有可导入的文件」就是自相矛盾。 */
      const parts = [];
      if (ok || dup) parts.push('成功 ' + ok + ' 本');
      if (dup) parts.push('重复跳过 ' + dup + ' 本');
      if (skipped) parts.push('跳过 ' + skipped + ' 个（没有可读正文或超过大小上限）');
      if (fail) parts.push('失败 ' + fail + ' 本');
      /* 按格式分类统计（轮11）：多本成功时附一句分布，让用户一眼看到「这批改了哪些格式」 */
      const _fmtParts = Object.keys(okFmt).map(function (k) { return k + ' ' + okFmt[k]; });
      if (_fmtParts.length > 1) parts.push('格式 ' + _fmtParts.join(' / '));
      /* 耗时 + 大批量提示（第28轮）：_t0 早就在记却没用，多本导入完用户不知道等了多久；
         书多了首次入库会慢（Koodo 用户实测），>50 本时给一句"分批更稳"，无阻断。
         单本走下面的专用话术，不在这里加耗时避免刷屏。 */
      const _total = ok + dup + skipped + fail;
      if (_total > 1) {
        const _sec = Math.max(1, Math.round((Date.now() - _t0) / 1000));
        parts.push('用时 ' + (_sec >= 60 ? Math.floor(_sec / 60) + ' 分 ' + (_sec % 60) + ' 秒' : _sec + ' 秒'));
        if (_total > 50) parts.push('一次导入较多，下次分几批更稳');
      }
      /* 多本只出这一条汇总；单本（恰好 1 本成功）用与单本入口一致的话术
         「《X》导入完成 · N 章 · x 万字」并带「立即阅读」 */
      let _txt, _act;
      if (ok === 1 && _firstBook) {
        const _b = _firstBook, _wc = _b.wordCount || 0;
        _txt = '《' + _b.title + '》导入完成 · ' + (_b.totalChapters || 0) + ' 章 · ' + (_wc >= 10000 ? (Math.round(_wc / 1000) / 10) + ' 万字' : _wc + ' 字');
        _act = (BF.next && BF.next.afterImport) ? BF.next.afterImport(_b.id) : undefined;
      } else {
        _txt = (ok || dup) ? '导入完成：' + parts.join('，') : '没有文件导入成功' + (parts.length ? '：' + parts.join('，') : '');
        /* 两个出口：重复书「也导入」与失败「重试」，能同时给就都给（主 action + next）。 */
        if (dupFiles.length) {
          _act = { action: { label: '把这 ' + dupFiles.length + ' 本也导入', run: function () { BF.library.importFiles(dupFiles, { dupPolicy: 'import' }); } } };
        }
        if (failedFiles.length && BF.feedback) {
          BF.library._lastRetry = { run: function () { BF.library.importFiles(failedFiles, { dupPolicy: 'import' }); } };
          _act = _act || {};
          _act.next = { label: '重试失败的 ' + failedFiles.length + ' 本', run: function () { BF.library.retryLast(); } };
        }
      }
      (ok || dup ? BF.noti.success : BF.noti.info).call(BF.noti, _txt, _act);
    }
    else if (fail) {
      /* 对症建议：按第一条失败原因挑出口；认不出的给通用说法，不再一律甩锅编码。 */
      const _why = String(fails._why || '');
      let _tip = '可换一个文件重试，或检查文件是否完整';
      if (/drm|加密|授权|encryption/i.test(_why)) _tip = '这像是受版权保护的文件，北风不支持打开加密电子书';
      else if (/zip|epub|docx|损坏|无效|corrupt/i.test(_why)) _tip = '文件可能已损坏或扩展名不对，确认后重试';
      else if (/编码|乱码|utf|decode|解码/i.test(_why)) _tip = '编码无法判定时，用记事本另存为 UTF-8 后重试';
      else if (/大小|上限|too large|MB/i.test(_why)) _tip = '文件超过大小上限，可拆分后再导入';
      const _im = '导入失败：' + fails.slice(0, 3).join('、') + (fails.length > 3 ? ' 等' : '') + '。' + _tip;
      if (failedFiles.length) {
        /* 缓存的 File 可原样重跑（无需用户再选一次）；同时保留「重新选择」作为兜底出口。 */
        BF.library._lastRetry = { run: function () { BF.library.importFiles(failedFiles, { dupPolicy: 'import' }); } };
      }
      if (BF.feedback) {
        const _next = failedFiles.length
          ? { label: '重试失败的 ' + failedFiles.length + ' 本', run: function () { BF.library.retryLast(); } }
          : { label: '重新选择文件', run: function () { BF.library.pickAndImport(); } };
        BF.feedback.error(_im, { next: _next });
      } else if (BF.noti) { const _nfA = BF.noti.error || BF.noti.warn; if (_nfA) _nfA.call(BF.noti, _im); }
    }
    else BF.noti.info('没有可导入的文件');
  }
};
/* 书 id 的唯一生成入口。导入 / 剪贴板 / 在线 / 工坊 / 补 id 五条路径原来各写一遍
   「Date.now() + 随机段」：同一毫秒批量建书时随机段只有 4 位，撞车并非不可能，
   而两本书共用一个 id 会让正文与标注互相覆盖。这里在随机段外再叠一个自增尾。 */
BF.library._bookIdSeq = 0;
BF.library.newBookId = function () {
  BF.library._bookIdSeq = (BF.library._bookIdSeq + 1) % 1296;
  return 'book_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + BF.library._bookIdSeq.toString(36);
};
BF.library.FILE_IMPORT_MAX_BYTES = 64 * 1024 * 1024;   /* 二进制容器（PDF/EPUB/MOBI/DOCX/CBZ）上限：它们在主线程解析，过大确实会卡 UI；在线导入另有 URL_IMPORT_MAX_BYTES（32MB）*/
/* 纯文本类（TXT/MD/HTML）上限：最重的分章走 Worker（BF.smart.chapters >512KB），
   解码只整本一次，128MB 文本约占 256MB 内存，可控。任务书 P1 要求 ≥50MB TXT
   不冻结 UI，64MB 一刀切会直接拒收，故按格式分级放宽。拒绝仍如实提示，不静默。 */
BF.library.TEXT_IMPORT_MAX_BYTES = 128 * 1024 * 1024;
BF.library.importSizeLimit = function (name) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  return (['txt', 'text', 'md', 'markdown', 'mdown', 'mkd', 'mkdn', 'html', 'htm', 'xhtml', 'rtf'].indexOf(ext) >= 0)
    ? BF.library.TEXT_IMPORT_MAX_BYTES : BF.library.FILE_IMPORT_MAX_BYTES;
};
/* T1：单文件重名确认共用入口。抽出避免 importFiles 前移确认与 importFile 内确认两份文案。
   确认框在 #modal-bg 里，必须在 openImport 之前调用，否则会被 #import-bg 进度层压住。 */
BF.library._askDup = function (name, dupBook) {
  return new Promise(function (res) {
    BF.modal.custom('已存在同名书籍',
      '<div style="line-height:1.9;font-size:var(--fs-sm);color:var(--text-dim)">' +
      '书架已有《' + BF.dom.esc(name) + '》<br/>' +
      '导入时间：' + BF.dom.esc(dupBook.importedAt ? new Date(dupBook.importedAt).toLocaleString('zh-CN') : '未知时间') + ' · 章节数：' + (dupBook.totalChapters || 0) + '<br/><br/>' +
      '若这是同一本书的另一格式，可「作为另一格式并入」，书架只留一张卡，格式之间可切换；修订版 / 精校版选「仍要导入」单列一本。</div>' +
      '<div class="u-row-end-8">' +
      '<button class="btn btn-sm" data-dup-cancel>取消</button>' +
      '<button class="btn btn-sm" data-dup-merge>作为另一格式并入</button>' +
      '<button class="btn btn-sm primary" data-dup-import>仍要导入</button></div>',
      function (box, dismiss) {
        const done = function (v) { dismiss(); res(v); };
        box.querySelector('[data-dup-cancel]').onclick = function () { done(false); };
        box.querySelector('[data-dup-merge]').onclick = function () { done('merge'); };
        box.querySelector('[data-dup-import]').onclick = function () { done('import'); };
      });
  });
};
/* 同书多格式：主书挂 variants，从属书记 mergedInto（书架隐藏，正文与章节照常保留）。
   质量分 EPUB 100 / MOBI 90 / TXT 80 / PDF 70，高者默认；不写 variants 的老书按单格式处理。 */
BF.library.FORMAT_QUALITY = { epub: 100, mobi: 90, azw3: 90, txt: 80, pdf: 70, docx: 75, html: 72, fb2: 78, md: 76 };
BF.library.formatOf = function (b) {
  const s = String((b && (b.sourceFormat || b.format || b.filename)) || '');
  const m = s.match(/\.([a-z0-9]+)$/i);
  return (m ? m[1].toLowerCase() : String((b && b.category) || 'txt').toLowerCase());
};
/* 删除书时维护 variants：主书被删则提升第一个从属书，从属书被删则从主书 variants 摘除。 */
BF.library.detachVariants = function (arr, ids) {
  let a = (arr || []).filter(function (x) { return x && typeof x === 'object' && x.id; });
  const gone = new Set((ids || []).map(String));
  for (const id of gone) {
    const main = a.find(function (x) { return String(x.id) === id; });
    if (!main || !Array.isArray(main.variants)) continue;
    const next = main.variants.map(function (v) {
      return (v && String(v.bookId) !== id) ? a.find(function (x) { return String(x.id) === String(v.bookId); }) : null;
    }).find(Boolean);
    if (!next) continue;
    delete next.mergedInto;
    next.variants = main.variants.filter(function (v) { return v && String(v.bookId) !== id; });
    a.forEach(function (x) { if (x.mergedInto && String(x.mergedInto) === id) x.mergedInto = next.id; });
  }
  a = a.filter(function (x) { return !gone.has(String(x.id)); });
  a.forEach(function (x) {
    if (Array.isArray(x.variants)) x.variants = x.variants.filter(function (v) { return v && !gone.has(String(v.bookId)); });
    if (x.mergedInto && !a.some(function (y) { return String(y.id) === String(x.mergedInto); })) delete x.mergedInto;
  });
  return a;
};
BF.library.attachVariant = function (main, sub, fmt) {
  if (!main || !sub || main.id === sub.id) return Promise.resolve(false);
  const f0 = BF.library.formatOf(main), f1 = String(fmt || 'txt').toLowerCase();
  const q = BF.library.FORMAT_QUALITY[f1] || 60;
  return BF.store.mutate(BF.store.K.BOOKS_META, function (arr) {
    const a = arr || [];
    const m = a.find(function (x) { return x && x.id === main.id; });
    const s = a.find(function (x) { return x && x.id === sub.id; });
    if (!m || !s) return false;
    const v = Array.isArray(m.variants) ? m.variants.slice()
      : [{ format: f0, size: m.size || 0, quality: BF.library.FORMAT_QUALITY[f0] || 60, bookId: m.id }];
    if (!v.some(function (x) { return x && x.bookId === sub.id; })) {
      v.push({ format: f1, size: sub.size || 0, quality: q, bookId: sub.id });
    }
    m.variants = v;
    s.mergedInto = main.id;
    return a;
  });
};
BF.library.importFile = async function (file, opts) {
  /* 导入取消：各阶段边界检查
     中止信号，命中即停止并返回 aborted——
     正文已入库时逐条回滚（见下方入库后
     检查点），不留孤儿中间态。单本导入
     （pickAndImport 单选）不传 signal，
     此时无取消入口，走完整流程。 */
  opts = opts || {};
  const signal = opts.signal || null;
  const _aborted = function () { return !!(signal && signal.aborted); };
  const rawName = String(file.name || '');
  const name = BF.library.cleanName(rawName);
  /* 旧版二进制 .doc（Word 97-2003，OLE 复合文档）解不开——若放它走纯文本路，
     会得到一本满屏乱码的书，用户还以为程序坏了。明确拒绝并给出可执行出口。
     注意只拦裸 .doc，不误伤 .docx（后者是 zip，走 BF.docx 解析）。 */
  if (/\.doc$/i.test(rawName) && !/\.docx$/i.test(rawName)) {
    BF.noti.warn('《' + name + '》是旧版 Word .doc 格式，暂不支持；请用 Word 另存为 .docx 或 .txt 后再导入');
    return { status: 'unsupported', reason: 'legacy-doc' };
  }
  /* 体积上限：解码要整本进内存，分章与压缩还要再翻几倍，
     不设上限的表现是「点了没反应」，而不是「这个文件太大」。 */
  const _sizeCap = BF.library.importSizeLimit(rawName);
  if (file && file.size > _sizeCap) {
    BF.noti.warn('《' + name + '》约 ' + Math.round(file.size / 1048576) + 'MB，超过 ' +
      Math.round(_sizeCap / 1048576) + 'MB 上限，已跳过（可先拆成几本再导入）');
    return { status: 'tooBig' };
  }
  /* 去重检测（提前到解码前，避免重复解码/分章浪费资源）。
     命中时询问「仍要导入 / 取消」，不得静默跳过：
     修订版/精校版同书名但内容不同（≤5% 体积差）会落进重复窗口，
     静默丢弃让用户以为导进来了其实没有。
     选「仍要导入」则生成一本新书（不覆盖旧书）。 */
  const dupBook = BF.library.isDuplicate(name, file.size);
  /* 批量导入时策略由 importFiles 给定：'skip' 直接算重复跳过，
     'import' 直接以新书身份继续 —— 两种都不弹窗，回执统一说，不静默吞。
     没有策略的就是单文件导入：仍逐本确认，修订版/精校版该由人当场决定。 */
  if (dupBook && opts.dupPolicy === 'skip') return { status: 'dup' };
  if (dupBook && !opts.dupPolicy) {
    /* T1：单文件重名确认共用 _askDup（文案只在 _askDup 一处维护）。
       importFiles 已对单文件场景在 openImport 之前确认过；这里覆盖直接调用 importFile 的情况。 */
    const _goOn = await BF.library._askDup(name, dupBook);
    if (!_goOn) { BF.noti.info('已取消导入《' + name + '》'); return { status: 'dup' }; }
    if (_goOn === 'merge') opts.dupPolicy = 'merge';
  }
  /* 重复书确认后检查中止 */
  if (_aborted()) return { status: 'aborted' };
  /* 读文件缓冲：arrayBuffer() 偶发失败（磁盘抖动/文件句柄瞬时不可用）重试一次，
     仍失败才让导入流程接管——读不到文件与「文件是空的」是两回事，不许混报。 */
  let buf = null;
  try {
    buf = new Uint8Array(await file.arrayBuffer());
  } catch (eAB) {
    BF.err.report('import.arrayBuffer', eAB);
    await new Promise(function (r) { setTimeout(r, 500); });
    buf = new Uint8Array(await file.arrayBuffer());
  }
  /* 读缓冲后检查中止（尚未解码，无状态需清理） */
  if (_aborted()) return { status: 'aborted' };

  /* 二进制格式分流（L16–L21）：容器不进「文本解码」那一步——那是给纯文本定的；
     但抽出来的纯文本一律过乱码判据（扫描件/坏编码抽出来的是乱码，别静默入库）。
     分流、标签、解析、分章四件事都收在 BF.fmt 里，与在线通道同一张表。
     解析失败如实报错，不产出半成品书。 */
  let chapters = null;
  let enc = '';
  /* H1 元数据：容器格式自带书名/作者（EPUB 的 dc:title / dc:creator 等），解析层已经抽出来了，
     但此前只用了文件名当书名、作者永远为空——「导入时自动识别书名/作者」形同虚设。
     规则：容器元数据优先、文件名兜底；清洗控制字符并按编辑弹窗同一上限截断（书名 120 / 作者 80）。 */
  let _metaTitle = '';
  let _metaAuthor = '';
  const _metaClean = function (x, max) {
    return String(x == null ? '' : x).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  };
  const _binFmt = BF.fmt.sniff(buf, rawName);
  if (_binFmt) {
    const _label = BF.fmt.label(_binFmt);
    if (BF.app && BF.app.setImport) BF.app.setImport(8, '解析 ' + _label + '《' + name + '》…');
    try {
      const parsed = await BF.fmt.parse(_binFmt, buf);
      try {
        _metaTitle = _metaClean(parsed && parsed.title, 120);
        _metaAuthor = _metaClean(parsed && (parsed.creator || parsed.author), 80);
      } catch (eMeta) { BF.err.report('import.meta', eMeta); }
      if (BF.app && BF.app.setImport) BF.app.setImport(24, '分章《' + name + '》…');
      chapters = await BF.fmt.chapterize(_binFmt, parsed, '文件');
    } catch (eBin) {
      BF.err.report('import.' + _binFmt, eBin);
      /* 错扩展名贴心提示：按扩展名选了容器格式（EPUB/DOCX/...）解析失败，
         但内容其实是能读的纯文本（TXT 改错了名）——如实告诉用户出口，
         而不是甩一句「不是有效的 zip」。判据保守：必须解码后无乱码才行，
         真损坏的容器解出来是乱码，不会误报成「改名即可」。 */
      let _tip = '';
      try {
        if (/^(epub|docx|mobi|pdf|cbz|fb2)$/.test(_binFmt) && buf && buf.length > 20) {
          const _d = BF.library.decodeBuffer(buf, 'auto');
          const _txt = _d && _d.text;
          if (_txt && _txt.trim().length > 20 && !BF.library.garbleCheck(_txt, '文件').blocked) {
            _tip = '；这看起来是纯文本，改名为 .txt 后可正常导入';
          }
        }
      } catch (_) { /* 探测失败就保持原提示，不添乱 */ }
      BF.noti.warn('《' + name + '》' + _label + ' 解析失败：' + ((eBin && eBin.message) || eBin) + _tip);
      return { status: 'parseFail', hint: _tip ? 'rename-txt' : '' };
    }
    enc = 'utf-8';
    if (BF.app && BF.app.setImport) BF.app.setImport(35, '分章完成 · ' + chapters.length + ' 章');
  } else {
    if (BF.app && BF.app.setImport) BF.app.setImport(2, '解码《' + name + '》…');
    const histEnc = BF.library.encHistGet(rawName);
    const dec = BF.library.decodeBuffer(buf, histEnc === 'auto' ? (BF.settings.get('encoding') || 'auto') : histEnc);
    const text = dec.text;
    enc = dec.enc;
    /* 空文件 / 纯空白文件不入库：
       空 buffer 落到「解码失败」会误导：文件没坏，是空的；
       纯空白则照常入库成"空书"，打开显示「本章内容读取失败」——
       把「书本来就是空的」报成数据事故。两种都在源头拒绝、如实说原因。 */
    if (!text || !text.trim()) {
      BF.noti.warn('《' + name + '》没有可读正文（空文件或纯空白），已跳过');
      return { status: 'empty' };
    }
    /* ③ 乱码 / 二进制判定：判据与 URL 通道共用 BF.library.garbleCheck（阈值、ESC 放宽、
       是否拦下都由那一处定，见设置→解析）。不拦下时也要提示，别静默出一本乱码书。 */
    const _g = BF.library.garbleCheck(text, '文件');
    if (_g.blocked) throw new Error(_g.report);
    if (_g.suspect) BF.library.garbleNotice(_g.report);
    else if (dec.confident === false) BF.library.lowConfNotice(name, enc, dec);
    /* 只记有把握的那次：把猜出来的编码写进历史，下次导入会把它当「首选」推到最前，
       一次误判就此固化成永久误判。 */
    if (dec.confident !== false) BF.library.encHistSet(rawName, enc);
    if (BF.app && BF.app.setImport) BF.app.setImport(12, 'AI 分章《' + name + '》…');
    if (BF.app && BF.app.setImport) BF.app.setImport(15, '分章中…');

    /* 分章统一走 BF.smart.chapters（大文件自动切 Worker 线程池），只有这一个入口 */
    chapters = await BF.smart.chapters(text);
  }
  /* 分章仅在内存、尚未持久化——
     取消即停，无中间态需清理 */
  if (_aborted()) return { status: 'aborted' };
  if (BF.app && BF.app.setImport) BF.app.setImport(40, '写入正文 ' + (chapters ? chapters.length : 0) + ' 章…');

  const id = BF.library.newBookId();
  /* 书名伪章剔除：smart 分章把首行书名识别为第 0 章「正文」
     内容时，若首章为「正文」且首行≈文件名则剔除该行，避免书架出现内容=书名的伪章。
     文件名≠书内首行书名很常见（英文文件名 + 中文书名），只按文件名匹配会失效：
     第 0 章残留 4 字书名，打开书默认看到「正文/书名/本章完」像空书。
     启发式：首章「正文」内容极短（≤20 字）且不含句子标点，且与第 1 章标题不同
     → 判为书名伪章剔除。 */
  try {
    if (chapters[0] && chapters[0].title === '正文') {
      const _nameCmp = String(name || '').trim();
      const _lines = String(chapters[0].content || '').split(/\r?\n/);
      const _first = (_lines[0] || '').trim();
      const _norm = function (x) { return String(x).replace(/[（(].*?[)）]/g, '').trim(); };
      const _matchName = _first && (_first === _nameCmp || _nameCmp.indexOf(_first) >= 0 || _first.indexOf(_nameCmp) >= 0 || _norm(_nameCmp) === _norm(_first));
      /* 启发式：无标点短文本（书名/题记类），且不与第一章标题重复 */
      const _whole = String(chapters[0].content || '').trim();
      const _noPunct = !/[。！？，,.;;:：!?]/.test(_whole);
      const _short = _whole.length <= 20;
      const _ch1 = chapters[1] ? String(chapters[1].title || '').trim() : '';
      const _diffFromCh1 = _ch1 && _norm(_first) !== _norm(_ch1) && _whole.indexOf(_ch1) === -1;
      if (_matchName || (_noPunct && _short && _diffFromCh1)) {
        chapters[0].content = _lines.slice(1).join('\n');
        if (!String(chapters[0].content || '').trim() && chapters.length > 1) chapters.shift();
      }
    }
  } catch (e) { BF.err.report('import.pseudo', e); }
  const book = BF.library._newBookRecord({ id: id, title: _metaTitle || name, size: file.size, chapters: chapters, enc: enc, src: 'file' });
  if (_metaAuthor) book.author = _metaAuthor;
  /* 图片书（CBZ）：正文槽留空，图片存在章节记录的 img 字段里。
     书级 img 是读取侧的开关——getChapterText 短路成空串，搜索 / 朗读 /
     AI 摘要 / 导出这些只认文本的通路自动跳过；阅读器改走 getChapterImage 取图。 */
  if (chapters.some(function (c) { return c && c.img; })) book.img = 1;
  /* 正文入库前取消——尚未持久化
     任何状态，直接停止 */
  if (_aborted()) return { status: 'aborted' };
    const _bodyFailed = (await BF.library._writeChapterBody(book, chapters, {
      onProgress: function (doneN, totalN) {
        if (BF.app && BF.app.setImport) BF.app.setImport(40 + Math.round(60 * doneN / (totalN || 1)), '写入正文 ' + doneN + '/' + (totalN || 1) + ' 章…');
      },
    })).failed;
    if (!_bodyFailed && BF.app && BF.app.setImport) BF.app.setImport(100, '入库完成 · 写书架…');
  /* 正文入库后、meta 提交前取消——
     回滚已入库章节（IDB 逐条删除；LS
     兜底路径同步清 chap_ 键），与下方
     meta 写失败回滚同范式，避免孤儿
     章节残留。 */
  if (_aborted()) {
    await BF.library._purgeChapterRecords(id, book.totalChapters, 'import.cancel.rollback', { ls: !!book._lsFallback });
    return { status: 'aborted' };
  }
  if (_bodyFailed) {
    /* 正文一条都没落进去 ⇒ 不上架。先把可能写进去的半截章节回滚干净
       （IDB 与 LS 兜底两条路径都清），再明说哪一本失败、为什么。 */
    await BF.library._purgeChapterRecords(id, book.totalChapters, 'import.bodyfail');
    BF.library._bodyFailNotice(name);
    return { status: 'failed', name: name, error: '正文写入失败，本书未加入书架' };
  }
  /* books 声明必须与 importClipboard/importURL 通道对齐：
     漏掉 `const books = ...` 时 books.push(book) 直接 ReferenceError
     → 文件/拖拽导入 100% 崩溃。
     写走 mutate 串行通道，回调内只 push 入参 book、不读回调外状态；
     mutate 返回 false = 写入失败，由 _commitBookToShelf 统一做三层回滚并抛出。 */
  await BF.library._commitBookToShelf(book);
  /* 单本入口也必须重绘书架：没有这一步，原生文件选择器
     pickAndImport 单选 / DSL 工具 importFile 导入后
     「导入成功」书架却无书。此处重绘幂等；
     批量入口的 finally 保留汇总提示不重复。 */
  BF.library._refreshShelves(true, 'render.afterImport');
  /* 导入 AI 增强：开启且有 key 时，异步生成摘要/标签写回 meta（不阻塞导入完成） */
  /* 导入后 AI 增强：静默判定（不给提示）。此处是导入完成后的后台增强，
   不是用户主动点的功能——为一个可选增强弹一次「需要密钥」是纯噪音。
   真正让用户知道的是 AI 中心里的密钥状态行，不是这里。 */
  if (BF.settings.get('aiImportEnhance') && BF.ai.requireKey('导入增强', { silent: true })) {
    Promise.resolve().then(function () {
      BF.smart.importEnrich(id).then(function (ok) {
        if (ok) { BF.library._refreshShelves(true, 'render.afterEnrich'); }
      }).catch(function (e) { BF.err.report('import.enrich', e); });
    });
  }
  /* 作为另一格式并入：正文照常入库，chapter 与标注仍按各自 bookId 独立；
     只在 books_meta 上建立 variants / mergedInto 关联，书架只出一张卡。 */
  if (dupBook && opts.dupPolicy === 'merge') {
    const ext = String(rawName).split('.').pop().toLowerCase();
    try { await BF.library.attachVariant(dupBook, book, ext); } catch (e) { BF.err.report('import.attachVariant', e); }
  }
  return { status: 'ok', book: book };
};
/* 导入历史面板（轮11）：最近 30 次导入的回溯台账。
   只展示「发生过什么」——书名 / 格式 / 结果 / 耗时 / 失败原因；不是重导入队列
   （File 对象无法序列化，刷新即失效，真要重试走失败回执的一次性重试或重新选文件）。
   状态筛选挂 BF.library._histFilter（面板重建不丢）；「打开」按书名找仍在书架的书；
   「清空」走 BF.act.run 登记撤销，与全站删除语义一致。 */
BF.library.openImportHist = function () {
  const _P = BF._panel('bf-import-hist', '导入历史', { bodyId: 'bf-import-hist-body' });
  if (!_P || !_P.body) return;
  const body = _P.body;
  let _f = BF.library._histFilter || 'all';
  const _STATUS = { ok: '成功', dup: '重复', skipped: '跳过', failed: '失败' };
  function render() {
    const hist = BF.library.importHistAll();
    const kinds = [['all', '全部'], ['ok', '成功'], ['dup', '重复'], ['skipped', '跳过'], ['failed', '失败']];
    const chips = '<div class="marks-bar">' + kinds.map(function (k) {
      return '<button class="marks-filter' + (_f === k[0] ? ' on' : '') + '" data-ih-filter="' + k[0] + '">' + k[1] + '</button>';
    }).join('') + '</div>';
    const shown = _f === 'all' ? hist : hist.filter(function (x) { return x && x.status === _f; });
    const books = BF.store.lsGetMemo(BF.store.K.BOOKS_META, []) || [];
    const findBook = function (nm) { return books.find(function (b) { return b && b.title === nm; }); };
    const rows = shown.map(function (x, i) {
      const bk = x.status === 'ok' ? findBook(x.name) : null;
      const ms = x.ms >= 1000 ? (Math.round(x.ms / 100) / 10) + 's' : (x.ms || 0) + 'ms';
      const when = x.at ? new Date(x.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      const openBtn = bk ? '<button class="btn btn-xs" data-ih-open="' + BF.dom.escAttr(bk.id) + '">打开</button>' : '';
      const statCls = 'ih-stat ih-' + (x.status || 'ok');
      return '<div class="ih-row">' +
        '<span class="ih-fmt">' + BF.dom.esc(x.fmt || '—') + '</span>' +
        '<span class="ih-name" title="' + BF.dom.escAttr(x.name) + '">' + BF.dom.esc(x.name) + '</span>' +
        '<span class="' + statCls + '">' + (_STATUS[x.status] || x.status || '—') + '</span>' +
        '<span class="ih-meta">' + (x.chapters ? x.chapters + '章 · ' : '') + ms + (when ? ' · ' + when : '') + '</span>' +
        (x.err ? '<span class="ih-err">' + BF.dom.esc(x.err) + '</span>' : '') +
        openBtn + '</div>';
    }).join('');
    body.innerHTML = '<div class="ih-head">' +
      '<span class="ih-count">共 ' + hist.length + ' 条</span>' +
      '<button class="btn btn-xs" data-ih-clear' + (hist.length ? '' : ' disabled') + '>清空历史</button></div>' +
      chips + (shown.length ? '<div class="ih-list">' + rows + '</div>'
        : BF.ui.blank({ compact: true, msg: hist.length ? '该状态下没有记录' : '还没有导入记录', hint: hist.length ? '' : '导入一本书后，结果会列在这里' }));
    body.querySelectorAll('[data-ih-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const k = btn.getAttribute('data-ih-filter');
        BF.library._histFilter = (k === 'all' || k === BF.library._histFilter) ? 'all' : k;
        _f = BF.library._histFilter;
        render();
      });
    });
    body.querySelectorAll('[data-ih-open]').forEach(function (btn) {
      btn.addEventListener('click', function () { BF.sheet.close('bf-import-hist'); BF.app.openBook(btn.getAttribute('data-ih-open')); });
    });
    const clearBtn = body.querySelector('[data-ih-clear]');
    if (clearBtn) clearBtn.addEventListener('click', function () {
      const snap = BF.library.importHistAll();
      BF.act.run('清空导入历史', function () { BF.library.importHistClear(); render(); }, {
        undo: function () { BF.store.lsSet(BF.store.K.IMPORT_HIST, snap); render(); },
      });
    });
  }
  render();
  BF.sheet.open('bf-import-hist', { render: render });
};

