/* ===== 搜索的共用骨架（书内 searchAll 与跨书 searchAcrossBooks 同一份实现） =====
   以前两条路各写一遍「批次并发取正文 → 合并串交 Worker → 坐标还原 → 剥分隔符 → 让出主线程」，
   于是每一处修正都要记得改两次（分隔符泄漏那轮就是两处各改一次，跨书侧还长期漏剥）。
   合理的差异全部走参数（每章命中上限、上下文窗口、进度文案、中止与满量判据），
   算法本身只留这一份。放在 BF.library 是因为 reader 依赖 library，反过来会倒置分层。 */

/* 单本书的章批次并发骨架：一批 BATCH 章一起取正文，批间让出主线程。
   aborted() 为真即中止并返回 'aborted'；full() 为真表示命中已够，返回 'full'。
   onBatch(idxs, texts, doneCount) 可为 async。守卫与 reject 语义留在调用方。
   交给 onBatch 的 texts 已归一到「段落空间」：与 BF.reader.state.paras 同一次派生
   （剔空行 + 去重复标题行）再并回串。章原文里的偏移含空行与标题行，跳转吃的却是
   段落空间偏移（Σ(段长+1)），两个空间相差一个标题行的长度，命中会整条链路偏移一段。 */
BF.library.eachChapterBatch = async function (b, total, BATCH, onBatch, aborted, full) {
  for (let i = 0; i < total; i += BATCH) {
    if (aborted()) return 'aborted';
    const idxs = [];
    for (let k = i; k < Math.min(total, i + BATCH); k++) idxs.push(k);
    const raw = await Promise.all(idxs.map(function (n) { return BF.library.getChapterText(b, n); }));
    if (aborted()) return 'aborted';
    const texts = raw.map(function (t, k) {
      return BF.reader.toParas(t, BF.reader.chapterTitle(b, idxs[k])).join('\n');
    });
    await onBatch(idxs, texts, Math.min(total, i + BATCH));
    if (full()) return 'full';
    await new Promise(function (r) { setTimeout(r, 0); });
  }
  return 'done';
};
/* 一批章节正文交给 Worker：返回 [{idx, ctx, pos}]。
   合并串布局 = 段0 + 8 字节分隔符 + 段1 + …；base 只累加段内容长度，分隔符不计入任何段，
   落在分隔符区间的坐标（边界命中）丢弃，避免章节串台；ctx 落盘/展示前剥掉 @@CH@@。 */
BF.library.searchBatchInWorker = async function (idxs, texts, q) {
  const chunk = [];
  texts.forEach(function (t, k) { if (t) chunk.push({ idx: idxs[k], text: t }); });
  if (!chunk.length) return [];
  const hits = await BF.workerPool.searchAsync(chunk.map(function (c) { return c.text; }).join('\n@@CH@@\n'), q);
  if (!hits || !hits.length) return [];
  const parts = BF.cfi.buildMergedParts(chunk, 8);
  const out = [];
  for (const h of hits) {
    const rc = BF.cfi.restoreMergedCoord(h.pos, parts);
    if (rc) out.push({ idx: rc.idx, ctx: BF.dom.cleanSearchCtx(h.ctx), pos: rc.off });
  }
  return out;
};
/* 主线程逐章 indexOf 兜底：窗口与每章上限是参数（书内 −20/+30，跨书 −18/+26，都是每章 20 条）。 */
/* 搜索大小写/全半角归一。_foldSearch 只做 1:1 折叠（全角 Latin→半角、A-Z→a-z），
   不改变字符串长度，故 indexOf 命中下标可直接用于原串切片，无需长度回映射。 */
BF.library._foldSearch = function (s) {
  if (!s) return '';
  /* 先扫一遍有没有可折叠字符：既没大写字母、又没全角 ASCII/全角空格的文本（中文正文的绝大多数）
     折叠后与原串逐字相同，直接返回原串，省掉整串逐字符重建。
     不用 toLowerCase 代替：它在个别码位（如 U+0130）会变长，破坏下面这条 1:1 映射。 */
  if (!/[A-Z＀-｟　]/.test(s)) return s;
  let r = '';
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xFF01 && c <= 0xFF5E) c -= 0xFEE0;        // 全角 ASCII 变体 → 半角
    else if (c === 0x3000) c = 0x20;                    // 全角空格 → 半角空格
    if (c >= 65 && c <= 90) c += 32;                    // A-Z → a-z
    r += String.fromCharCode(c);
  }
  return r;
};
/* 搜索结果相关性打分（越大越相关）——只用于展示排序，不改动命中坐标/高亮。
   依据两条可解释的信号：① 关键词在上下文片段里出现得越多越相关（词频）；
   ② 首次出现越靠前越可能是主题句。全半角/大小写折叠后计数，与 _foldSearch 一致。
   命中 0 次返回 0（正常不会出现，兜底）。 */
BF.library.searchScore = function (ctx, q) {
  const c = BF.library._foldSearch(String(ctx == null ? '' : ctx));
  const k = BF.library._foldSearch(String(q == null ? '' : q));
  if (!c || !k) return 0;
  let count = 0, from = 0, first = -1, at;
  while ((at = c.indexOf(k, from)) >= 0) {
    if (first < 0) first = at;
    count++;
    from = at + k.length;
    if (count > 50) break;          /* 超长片段封顶，避免病态输入拖慢排序 */
  }
  if (!count) return 0;
  /* 词频为主；首次位置越靠前加分（前 12 字内 +3），片段越短密度越高略加。 */
  const posBonus = first >= 0 && first <= 12 ? 3 : (first <= 32 ? 1 : 0);
  const density = Math.min(3, Math.floor(count / Math.max(1, c.length / 40)));
  return count * 2 + posBonus + density;
};
BF.library.scanBatchOnMain = function (idxs, texts, q, capPerChapter, before, after) {
  const hits = [];
  const qn = BF.library._foldSearch(q);
  if (!qn) return hits;
  for (let k = 0; k < texts.length; k++) {
    const t = texts[k];
    /* 缺章的空值防护：undefined 参与 indexOf 会抛，抛在 forEach 的 async 里冒泡出来，
       搜索就永远停在「搜索中…」——没有哪条 catch 会替你收尾。 */
    if (!t) continue;
    const tn = BF.library._foldSearch(t);
    let pos = 0, count = 0;
    while ((pos = tn.indexOf(qn, pos)) !== -1 && count < capPerChapter) {
      const start = Math.max(0, pos - before);
      /* pos 来自归一化串；_foldSearch 是 1:1 映射，下标与原串一致，可直接切原串 t */
      hits.push({ idx: idxs[k], ctx: (start > 0 ? '…' : '') + t.slice(start, pos + q.length + after) + '…', pos: pos });
      pos += qn.length; count++;
    }
  }
  return hits;
};
/* 跨书搜索世代号（防重，见 searchAcrossBooks） */
BF.library._acrossSeq = 0;
BF.library.openAcrossSearch = function () {
  let el = document.getElementById('bf-across-search');
  let hostHist = null;   /* 历史 chips 渲染函数，供 sheet.open 的 render 回调复用 */
  if (!el) {
    /* 骨架统一由 BF._panel 工厂生成（customHTML
       形态——搜索框与结果区在主体内）；close 按钮
       带 data-panel-close 走文档级委托。 */
    BF._panel('bf-across-search', '跨书搜索', {
      cls: 'dlg-shell', cssText: '--dlg-w:min(720px,94vw)',   /* 跨书搜索：比默认宽 40px */
      html: '<header class="pk-panel__head"><span class="pk-panel__title">跨书搜索</span>' +
        '<div class="pk-panel__actions"><button class="pk-panel__close" data-across-close data-panel-close aria-label="关闭">' + (BF.dom.ICON_CLOSE || '×') + '</button></div></header>' +
        '<div class="pk-panel__body" style="display:flex;flex-direction:column;gap:8px;min-height:0">' +
        '<div id="across-hist" class="across-hist"></div>' +
        '<div style="display:flex;gap:6px"><input class="input u-grow" id="across-q" placeholder="在所有书籍正文中搜索..." /><button class="btn btn-sm" data-across-go>搜索</button></div>' +
        '<div id="across-results" style="font-size:var(--fs-xs);color:var(--text-weak);padding:4px 0;overflow-y:auto;flex:1;min-height:0" tabindex="0"></div></div>',
    });
    el = document.getElementById('bf-across-search');
    el.querySelector('[data-across-go]').addEventListener('click', function () { doAcross(); });
    const qi = el.querySelector('#across-q');
    qi.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doAcross(); } });
    /* 跨书搜索历史（轮6）：与书内搜索共用 SEARCH_HIST 键，成功发起即写入（最多10条），
       面板顶部渲染 chips，点一下填入并直接搜——重复搜同一个词是跨书检索的高频动作。 */
    const renderHist = function () {
      const host = document.getElementById('across-hist');
      if (!host) return;
      const hist = BF.store.lsGetArray(BF.store.K.SEARCH_HIST, []) || [];
      host.innerHTML = hist.length
        ? '<span class="across-hist__label">最近搜索：</span>' + hist.slice(0, 8).map(function (h) {
            return '<button type="button" class="across-hist__chip" data-across-hist="' + BF.dom.escAttr(h) + '">' + BF.dom.esc(h) + '</button>';
          }).join('')
        : '';
    };
    hostHist = renderHist;
    hostHist();
    el.addEventListener('click', function (e) {
      const chip = e.target && e.target.closest ? e.target.closest('[data-across-hist]') : null;
      if (!chip) return;
      qi.value = chip.getAttribute('data-across-hist');
      doAcross();
    });
    function doAcross() {
      const q = (qi.value || '').trim();
      if (!q) { BF.noti.warn('请输入搜索词'); return; }
      try {
        const hk = BF.store.K.SEARCH_HIST;
        const hh = BF.store.lsGet(hk, []) || [];
        const hi = hh.indexOf(q);
        if (hi >= 0) hh.splice(hi, 1);
        hh.unshift(q);
        if (hh.length > 10) hh.pop();
        BF.store.lsSet(hk, hh);
        renderHist();
      } catch (e) { BF.err.report('across.historyWrite', e); }
      BF.library.searchAcrossBooks(q).then(function (res) { renderAcross(res, q); });
    }
  }
  BF.sheet.open('bf-across-search', { render: function () {
    const qi = document.getElementById('across-q');
    if (qi) { qi.focus(); qi.select(); }
    if (hostHist) hostHist();
  } });
};
BF.library.searchAcrossBooks = async function (q) {
  /* 跨书搜索防重（世代号，与书内 searchAll 的 _gen 同款）。
     连续触发多次搜索时，旧搜索在批间检查被取代即中止返回，避免并发任务堆积。 */
  const mySeq = ++BF.library._acrossSeq;
  const books = BF.store.lsGetArray(BF.store.K.BOOKS_META, []) || [];
  const out = [];   /* { bookId, title, idx, ctx, pos } */
  const box = document.getElementById('across-results');
  const BATCH = 4;   /* 书级并发：每批 4 本 */
  const capPerBook = 30;   /* 每本书命中上限，防止单本刷屏 */
  /* 跨书搜索挂进 BF.jobs —— 长任务顶栏可见（BF.tasks），可取消（若各书循环有空档）。 */
  let jobId = 0;
  try {
    if (BF.jobs && BF.jobs.begin) jobId = BF.jobs.begin('跨书搜索「' + String(q).slice(0, 20) + '」', { kind: 'io', detail: '准备…' });
  } catch (e) {}
  let scanned = 0;
  const totalBooks = books.length;
  try {
  for (let i = 0; i < books.length; i += BATCH) {
    if (mySeq !== BF.library._acrossSeq) { out.length = 0; return out; }   /* 被新搜索取代：中止 */
    const chunk = books.slice(i, i + BATCH);
    const results = await Promise.all(chunk.map(function (b) {
      if (!b) return { b: b, hits: [] };
      /* 复用 reader 的 searchAll？它绑定当前打开的书。这里独立实现：
         单本书内部复用 Worker searchAsync（与书内 searchAll 同款「章合并串检索 + 坐标还原」），
         大书（>80 章）检索不占主线程；Worker 不可用/失败自动回退主线程 indexOf。 */
      return (async function () {
        const hits = [];
        const total = b.totalChapters || 0;
        const useW = total > 80 && BF.workerPool && BF.workerPool.available() && typeof BF.workerPool.searchAsync === 'function';
        let _workerOk = false;
        if (useW) {
          /* Worker 路径：批次骨架与坐标还原一律复用「书内搜索」那一份（见 BF.library.eachChapterBatch /
             searchBatchInWorker）。若在这里另写一遍 for + Promise.all + buildMergedParts，
             两份就会各自演化——@@CH@@ 标记只在一处被剥掉，跨书结果里就会带出脏标记。 */
          const CH_BATCH = 6;
          try {
            await BF.library.eachChapterBatch(b, total, CH_BATCH, async function (idxs, texts) {
              const hs = await BF.library.searchBatchInWorker(idxs, texts, q);
              for (let n = 0; n < hs.length && hits.length < capPerBook; n++) hits.push(hs[n]);
            }, function () { return mySeq !== BF.library._acrossSeq; }, function () { return hits.length >= capPerBook; });
            _workerOk = true;
          } catch (e) {
            BF.err.report('across.worker', e);
            hits.length = 0;   /* 回退主线程：清空 Worker 半成品 */
          }
          if (hits.length) return { b: b, hits: hits };
          /* Worker 正常扫完、确实无命中：直接返回空。只有 Worker 抛错才落到主线程——
             跨书搜索多半是无命中，无脑重扫等于常态翻倍。 */
          if (_workerOk) return { b: b, hits: [] };
        }
        /* 主线程兜底：批次骨架与逐章扫描也走同一份（上下文窗口仍是跨书的 −18/+26）。
           按批走而不是逐章串行 await：千章级的书会被拖成分钟级，而且一批之间不让出主线程。 */
        await BF.library.eachChapterBatch(b, total, 6, async function (idxs, texts) {
          const hs = BF.library.scanBatchOnMain(idxs, texts, q, 20, 18, 26);
          for (let n = 0; n < hs.length && hits.length < capPerBook; n++) hits.push(hs[n]);
        }, function () { return mySeq !== BF.library._acrossSeq; }, function () { return hits.length >= capPerBook; });
        return { b: b, hits: hits };
      })();
    }));
    /* 批内 await 完成后必须再次检查世代号——首批期间新搜索可能已发起，
       批前检查拦不住（发起时序在批内），批后检查确保旧搜索不把半截结果混入。 */
    if (mySeq !== BF.library._acrossSeq) { out.length = 0; return out; }
    results.forEach(function (r) {
      if (r && r.hits && r.hits.length) {
        r.hits.forEach(function (h) {
          out.push({ bookId: r.b.id, title: r.b.title, idx: h.idx, ctx: h.ctx, pos: h.pos });
        });
      }
    });
    scanned = Math.min(totalBooks, i + BATCH);
    if (box) box.textContent = '搜索中…（已扫 ' + scanned + '/' + totalBooks + ' 本）';
    /* 进度挂 BF.jobs（BF.tasks 面板可见「跨书搜索」实时进度） */
    try { if (jobId && BF.jobs.setDetail) BF.jobs.setDetail(jobId, '已扫 ' + scanned + '/' + totalBooks + ' 本'); } catch (e) {}
    await new Promise(function (r2) { setTimeout(r2, 0); });
  }
  } finally {
    try { if (jobId && BF.jobs.end) BF.jobs.end(jobId); } catch (e) {}
  }
  /* 渲染层要按同一上限判别「该本是否被封顶」——挂在数组上随结果传过去，
     避免在 renderAcross 里再硬编码一个 30（两处各写一个数就是下次不一致的种子）。 */
  out.capPerBook = capPerBook;
  return out;
};
function renderAcross(res, q) {
  const box = document.getElementById('across-results');
  if (!box) return;
  /* D5 三态组件：空结果走统一组件。
     行为测试以 stub 环境单独 eval 本函数
     （global.BF 只注入 dom），BF.ui 未注入
     时回落内联 HTML —— 生产环境 BF.ui 在
     浮层栈之后定义（先于任何调用点执行），
     恒可用。 */
  if (!res.length) {
    box.innerHTML = (BF.ui && typeof BF.ui.blank === 'function')
      ? BF.ui.blank({ icon: BF.dom.ic('find'), msg: '未找到「' + BF.dom.esc(q) + '」', hint: '换个更短或更常见的词；确认没有错别字；纯标点/单字往往搜不到有意义的结果' })
      : '<div style="padding:10px;color:var(--text-weak)">未找到「' + BF.dom.esc(q) + '」：换个更短的词试试</div>';
    return;
  }
  /* 按书分组 */
  const groups = {};
  const _cap = (res && res.capPerBook) || 30;   /* 与 searchAcrossBooks 的 capPerBook 同源 */
  let _anyTrunc = false;
  res.forEach(function (r) {
    (groups[r.bookId] = groups[r.bookId] || { title: r.title, hits: [] }).hits.push(r);
  });
  /* 章号标签统一走 chapNo（B2 口径）：跨书结果里原先是 idx+1，遇到卷首扉页/书籍信息章的书写错一章 */
  const _metaById = {};
  try { (BF.store.lsGetArray(BF.store.K.BOOKS_META, []) || []).forEach(function (b) { if (b && b.id) _metaById[b.id] = b; }); } catch (e) {}
  const _chapLabel = function (bid, idx) { return '第' + BF.library.chapNo(idx, _metaById[bid] || null) + '章'; };
  let html = '';
  Object.keys(groups).forEach(function (bid) {
    const g = groups[bid];
    const _trunc = g.hits.length >= _cap;
    if (_trunc) _anyTrunc = true;
    html += '<div style="margin:6px 0 4px"><b class="u-accent-ink" >《' + BF.dom.esc(g.title) + '》</b> <span class="u-meta-11" >' + g.hits.length + ' 处' + (_trunc ? '（单本上限 ' + _cap + '，可能更多）' : '') + '</span></div>';
    /* 相关性优先：最贴合的命中进前 15，避免「最相关那条排在 200 条之外」。
       稳定排序：同分时按章节序号，用户仍能按顺序读。
       分数先算一次随命中带上（Schwartzian transform），避免在比较器里对同一条
       反复打分——O(n log n) 次降为 O(n) 次，命中多时省掉大量重复计数。 */
    const _ranked = g.hits.map(function (h, i) {
      return { h: h, i: i, s: BF.library.searchScore(h.ctx, q) };
    }).sort(function (a, b) {
      const d = b.s - a.s;
      return d !== 0 ? d : (a.h.idx - b.h.idx || a.i - b.i);
    });
    html += _ranked.slice(0, 15).map(function (e) {
      const h = e.h;
      /* 最佳匹配徽标（轮6）：每组相关性最高的一条标出来，长结果里一眼看到最贴合的。
         同分时已按章序排，最佳即第一条且分数>0（分数 0 说明仅按章序排，不标）。 */
      const best = (e === _ranked[0] && e.s > 0) ? '<span class="across-best">最佳</span>' : '';
      return '<div class="drawer-item across-hit" data-across-goto="' + BF.dom.escAttr(h.bookId) + '" data-across-ch="' + h.idx + '"' + (typeof h.pos === 'number' ? ' data-across-pos="' + h.pos + '"' : '') + ' data-across-q="' + BF.dom.escAttr(q) + '">' +
        '<b class="u-weak" >' + _chapLabel(bid, h.idx) + '</b> ' + best + BF.reader.searchExcerpt(h.ctx, q) + '</div>';
    }).join('');
    /* 原来「其余 N 处略」把第 16–30 条永久藏掉：跨书每本最多取 30 条，
       却只渲染前 15，书内搜索却能看全，同一个词两处结果数不一致。
       改用原生 <details> 折叠：默认仍收起不刷屏，想看的人点开即可，
       条目复用同一份 data-across-goto 委托（在 details 内照常可点），零 JS 状态。 */
    if (g.hits.length > 15) {
      const rest = _ranked.slice(15).map(function (e) {
        const h = e.h;
        return '<div class="drawer-item across-hit" data-across-goto="' + BF.dom.escAttr(h.bookId) + '" data-across-ch="' + h.idx + '"' + (typeof h.pos === 'number' ? ' data-across-pos="' + h.pos + '"' : '') + ' data-across-q="' + BF.dom.escAttr(q) + '">' +
          '<b class="u-weak" >' + _chapLabel(bid, h.idx) + '</b> ' + BF.reader.searchExcerpt(h.ctx, q) + '</div>';
      }).join('');
      html += '<details class="bf-fold across-more"><summary>… 其余 ' + (g.hits.length - 15) + ' 处（点击展开）</summary>' + rest + '</details>';
    }
  });
  box.innerHTML = '<div style="font-size:var(--fs-2xs);color:var(--text-weak);margin-bottom:4px">' + (_anyTrunc ? ('已显示 ' + res.length + ' 处命中（部分书达单本上限 ' + _cap + '，可能更多）') : ('共 ' + res.length + ' 处命中')) + '（' + Object.keys(groups).length + ' 本书）</div>' + html;
  /* 结果键盘导航（轮6）：↑↓ 在可见命中间移动游标、Enter 打开，先看结果再点鼠标不是必需。
     绑定只挂一次（box 常驻，innerHTML 反复覆盖不影响 listener），用标志守卫。 */
  if (!box.__navBound) {
    box.__navBound = true;
    box.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
      const items = Array.prototype.filter.call(box.querySelectorAll('.across-hit'), function (x) { return !x.hidden; });
      if (!items.length) return;
      let cur = items.indexOf(box.querySelector('.across-cursor'));
      if (e.key === 'Enter') {
        if (cur >= 0) { e.preventDefault(); items[cur].click(); }
        return;
      }
      e.preventDefault();
      if (cur >= 0) items[cur].classList.remove('across-cursor');
      cur = e.key === 'ArrowDown' ? Math.min(items.length - 1, cur + 1) : Math.max(0, cur < 0 ? 0 : cur - 1);
      items[cur].classList.add('across-cursor');
      items[cur].scrollIntoView({ block: 'nearest' });
    });
  }
}

