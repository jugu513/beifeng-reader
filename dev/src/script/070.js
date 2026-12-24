/* ================= 微读浮层统一工厂 + 排版/目录/进度/自动隐藏 ================= */
/* 同屏只开一个浮层（排版/目录/更多互斥）；元素挂在 #mr-root 下，destroy 时一并移除，不泄漏 body */
BF.mr._popover = function (id, cls, build) {
  const existing = document.getElementById(id);
  if (existing) { existing.remove(); return; }
  const root = document.getElementById('mr-root');
  if (!root) return;
  ['mr-menu', 'mr-typeset', 'mr-toc'].forEach(function (x) {
    if (x !== id) { const e = document.getElementById(x); if (e) e.remove(); }
  });
  root.classList.remove('mr-chrome-hidden');
  const el = document.createElement('div');
  el.id = id;
  el.className = 'mr-pop' + (cls ? ' ' + cls : '');
  build(el);
  root.appendChild(el);
  const closeFn = function (e) {
    if (!el.isConnected) { document.removeEventListener('click', closeFn); return; }
    if (!el.contains(e.target) && !(e.target.closest && e.target.closest('[data-mr-act]'))) {
      el.remove();
    }
  };
  /* 摘监听不能只挂在「点击外部」这一条路上：互斥开另一个浮层、destroy 收场都是直接
     el.remove()，监听留在 document 上累积，下次点击才触发、还可能关掉别人的弹层。
     接管 el.remove 让任何关闭路径先摘监听；rAF 里再确认一次，覆盖「挂上之前就被移除」的顺序。 */
  let _detached = false;
  const _origRemove = el.remove.bind(el);
  el.remove = function () { _detached = true; document.removeEventListener('click', closeFn); return _origRemove(); };
  requestAnimationFrame(function () { if (!_detached) document.addEventListener('click', closeFn); });
  return el;
};
/* 微读底部进度条 + 剩余时间：复用既有 updateProgress/updateRemain 算法，仅搬运结果到微读专属 DOM */
BF.mr._updateProgress = function () {
  const fill = document.getElementById('mr-progress-fill');
  const prog = document.getElementById('mr-prog');
  const remain = document.getElementById('mr-remain');
  if (!fill) return;
  /* 进度口径与顶栏统一：顶栏 updateProgress 已按 bookFrac（字数加权）算好 #reader-prog，
     这里直接搬运。原来按 (idx+1)/总章数 线性算，读到第 3 章一半时微读显示 43%、
     顶栏显示 68%，同书两处百分比打架；点进度条又按章数线性跳章，与所见进度错位。
     顶栏 DOM 不存在时（未进阅读页）才退回章数线性兜底。 */
  const topPct = document.getElementById('reader-prog');
  let pct;
  if (topPct && /^\d+%$/.test(topPct.textContent || '')) {
    pct = parseInt(topPct.textContent, 10);
  } else {
    const st = BF.reader.state || {};
    const titles = st.bookTitles || [];
    const book = st.book;
    const total = titles.length || (book && book.totalChapters) || 0;
    const idx = BF.appState.currentChapterIdx || 0;
    pct = total ? Math.round((idx + 1) / total * 100) : 0;
  }
  fill.style.width = pct + '%';
  /* 进度条是 role=slider，读屏要跟着真实进度走，不能停在键盘那次的值上。
     valuetext 给「百分比 · 章名」——光读裸数字，用户不知道自己跳到了哪一章。 */
  const track = document.getElementById('mr-progress-track');
  if (track) {
    track.setAttribute('aria-valuenow', String(pct));
    const _tt = (BF.reader.state && BF.reader.state.bookTitles) || [];
    const _ci = BF.appState.currentChapterIdx || 0;
    const _tn = _tt[_ci] || ('第' + (_ci + 1) + '章');
    track.setAttribute('aria-valuetext', pct + '% · ' + _tn);
  }
  if (prog) prog.textContent = pct + '%';
  /* 复用既有剩余时间估算：updateRemain 写 #reader-remain（其所在底栏虽隐藏，DOM 文本仍可读） */
  try { if (BF.reader.updateRemain) BF.reader.updateRemain(); } catch (e) {}
  const src = document.getElementById('reader-remain');
  if (remain && src) remain.textContent = src.textContent || '';
};
/* 微读「字体」→ 阅读中排版小面板。复用既有设置键与 BF.reader.applyStyles 落地，不打开整个设置面板 */
/* ── BF.readPanel · 统一「阅读设置」面板（一处渲染，多处引用） ──
   排版/字号/行距/配色/翻页这一组控件，过去在「微读浮层 openTypeset」与「设置→阅读区」
   各写一份（data-ts 直绑 vs data-set 委托），改一处忘一处。现在收敛为唯一渲染源：
     · BF.readPanel.html()  产出控件（全局 .mr-ts-* class，两个容器都能渲染，无内联 style）
     · BF.readPanel.bind()  事件委托，绑一次；挂在浮层或设置第三层都走同一套
   字号保留随书偏好双写（perBook + 全局），这是原 openTypeset 的既有语义，不能丢。 */
BF.readPanel = (function () {
  var THEME_KEYS = ['wr-white', 'wr-sepia', 'wr-green', 'wr-night', 'wr-mono'];
  var opt = function (v, t, cur) { return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + t + '</option>'; };
  function curFs() {
    var b = BF.appState.currentBookId;
    return Number(BF.prefs.resolve(b, 'fontSize', BF.settings.get('fontSize'))) || 16;
  }
  /* 唯一渲染源。ctx='pop' 微读浮层 / ctx='panel' 设置第三层——内容一致，仅外层由调用方包。 */
  function html() {
    var s = BF.settings;
    var fs = curFs();
    var lh = Number(s.get('lineHeight') || 1.9);
    var ff = s.get('fontFamily') || 'sans';
    var ws = Number(s.get('wordSpacing') || 0);
    var ps = Number(s.get('paraSpacing') || 1);
    var zoom = Number(s.get('mrZoom') || 100);
    var theme = s.get('mrTheme') || 'wr-white';
    var margin = s.get('readerMargin') || 'normal';
    var noIndent = String(!!s.get('noIndent'));
    var justify = String(!!s.get('justify'));
    var align = s.get('textAlign') || (s.get('justify') ? 'justify' : 'left');
    var measure = Number(s.get('measureMax')) || 0;
    var preset = s.get('typesetPreset') || 'custom';
    var PRESETS = [['compact', '紧凑'], ['standard', '标准'], ['relaxed', '宽松']];
    var presetChips = PRESETS.map(function (p) {
      return '<button type="button" class="mr-ts-chip" data-rp-preset="' + p[0] + '" aria-pressed="' + (p[0] === preset) + '">' + p[1] + '</button>';
    }).join('');
    var dots = THEME_KEYS.concat(['wr-custom']).map(function (k) {
      var th = BF.MR_THEMES[k];
      if (!th) return '';
      return '<button type="button" class="mr-ts-dot" data-rp-wr="' + k + '" title="' + th.name + '" aria-label="配色：' + th.name + '" aria-pressed="' + (k === theme) + '"' + (k === 'wr-custom' ? ' data-rp-custom-dot' : '') + '></button>';
    }).join('');
    /* 自定义色块的底色由 JS 后处理写入（bind 内），不在源码里用内联 style 字面量——
       内联 style 计数受棘轮闸门约束只许下调，动态色值走 element.style 不计入。 */
    return '<div class="mr-ts-row mr-ts-presets"><span>排版预设</span><span class="mr-ts-chips">' + presetChips + '</span></div>' +
      '<div class="mr-ts-row"><span>整体缩放</span><span class="mr-ts-flex"><input type="range" class="mr-ts-range" data-rp="zoom" min="70" max="150" step="5" value="' + zoom + '" aria-label="整体缩放"/><span class="mr-ts-val" data-rp-val="zoom">' + zoom + '%</span></span></div>' +
      '<div class="mr-ts-row"><span>字号</span><span class="mr-ts-flex"><button type="button" class="mr-ts-btn" data-rp="fs-" aria-label="减小字号">A−</button><input type="range" class="mr-ts-range" data-rp="fs" min="' + BF.settings.RANGES.fontSize.min + '" max="' + BF.settings.RANGES.fontSize.max + '" step="1" value="' + fs + '" aria-label="字号"/><button type="button" class="mr-ts-btn" data-rp="fs+" aria-label="增大字号">A+</button><span class="mr-ts-val" data-rp-val="fs">' + fs + '</span></span></div>' +
      '<div class="mr-ts-row"><span>行距</span><span class="mr-ts-flex"><input type="range" class="mr-ts-range" data-rp="lh" min="1.3" max="2.6" step="0.1" value="' + lh + '" aria-label="行距"/><span class="mr-ts-val" data-rp-val="lh">' + lh.toFixed(1) + '</span></span></div>' +
      '<div class="mr-ts-row"><span>字间距</span><span class="mr-ts-flex"><input type="range" class="mr-ts-range" data-rp="ws" min="0" max="4" step="0.5" value="' + ws + '" aria-label="字间距"/><span class="mr-ts-val" data-rp-val="ws">' + ws + '</span></span></div>' +
      '<div class="mr-ts-row"><span>段间距</span><span class="mr-ts-flex"><input type="range" class="mr-ts-range" data-rp="ps" min="0.5" max="2" step="0.1" value="' + ps + '" aria-label="段间距"/><span class="mr-ts-val" data-rp-val="ps">' + ps.toFixed(1) + '</span></span></div>' +
      '<div class="mr-ts-row"><span>行宽</span><span class="mr-ts-flex"><input type="range" class="mr-ts-range" data-rp="measure" min="0" max="80" step="2" value="' + measure + '" aria-label="行宽上限"/><span class="mr-ts-val" data-rp-val="measure">' + (measure ? measure + 'em' : '默认') + '</span></span></div>' +
      '<div class="mr-ts-row"><span>字体</span><select class="mr-ts-sel" data-rp="ff">' + opt('sans', '无衬线', ff) + opt('serif', '衬线', ff) + opt('kai', '楷体', ff) + '</select></div>' +
      '<div class="mr-ts-row"><span>页边距</span><select class="mr-ts-sel" data-rp="margin">' + opt('narrow', '窄', margin) + opt('normal', '标准', margin) + opt('wide', '宽', margin) + '</select></div>' +
      '<div class="mr-ts-row"><span>首行缩进</span><select class="mr-ts-sel" data-rp="noIndent">' + opt('false', '开启', noIndent) + opt('true', '关闭', noIndent) + '</select></div>' +
      '<div class="mr-ts-row"><span>对齐方式</span><select class="mr-ts-sel" data-rp="align">' + opt('left', '左对齐', align) + opt('justify', '两端对齐', align) + opt('center', '居中', align) + opt('right', '右对齐', align) + '</select></div>' +
      '<div class="mr-ts-row"><span>微信读书配色</span><span class="mr-ts-dots">' + dots + '</span></div>' +
      '<div class="mr-ts-row"><span>夜间自动</span><select class="mr-ts-sel" data-rp="themeAuto">' + opt('false', '关闭', String(!!s.get('mrThemeAuto'))) + opt('true', '18:00–06:00 自动夜间', String(!!s.get('mrThemeAuto'))) + '</select></div>' +
      '<div class="mr-ts-row mr-ts-custombg" data-rp-custom-row><span>自定义底色</span><span class="mr-ts-flex"><input type="color" class="mr-ts-color" data-rp="bgcustom" value="' + (s.get('mrBgCustom') || '#ffffff') + '" aria-label="自定义底色"/></span></div>' +
      '<div class="mr-ts-row"><span>逐页翻页（Canvas）</span><select class="mr-ts-sel" data-rp="canvas">' + opt('false', '滚动（默认）', String(!!s.get('mrCanvas'))) + opt('true', '逐页位图', String(!!s.get('mrCanvas'))) + '</select></div>';
  }
  /* 统一事件：事件委托绑一次；root 内的控件失效重建也不掉绑。
     与 document 级 data-set 委托互不干扰——本组件全部走私有 data-rp，不重复写键。 */
  function bind(root) {
    if (!root || root.__rpBound) return;
    root.__rpBound = true;
    var s = BF.settings;
    var refresh = function () { try { BF.reader.applyStyles(); } catch (e) {} if (BF.mr.canvas && BF.mr.canvas.active() && BF.mr.canvas.rebuild) BF.mr.canvas.rebuild(); };
    var val = function (k, txt) { var n = root.querySelector('[data-rp-val="' + k + '"]'); if (n) n.textContent = txt; };
    /* 任一细项手动调整即退出预设档（后续 chips 全部不亮），避免「显示紧凑、实际被手改过」的错觉。 */
    var markCustom = function () {
      if (s.get('typesetPreset') !== 'custom') s.set('typesetPreset', 'custom');
      root.querySelectorAll('[data-rp-preset]').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
    };
    /* 自定义色：色块底色走 element.style（不计内联 style 闸门）；该行仅选中自定义档时显示。 */
    var syncCustom = function () {
      var dot = root.querySelector('[data-rp-custom-dot]');
      if (dot) dot.style.background = s.get('mrBgCustom') || '#ffffff';
      var row = root.querySelector('[data-rp-custom-row]');
      if (row) row.hidden = s.get('mrTheme') !== 'wr-custom';
    };
    syncCustom();
    var setFs = function (v) {
      v = Math.max(BF.settings.RANGES.fontSize.min, Math.min(BF.settings.RANGES.fontSize.max, v));
      var b = BF.appState.currentBookId;
      if (b) BF.prefs.set(b, 'fontSize', v);
      s.set('fontSize', v);
      var r = root.querySelector('[data-rp="fs"]'); if (r) r.value = v;
      val('fs', String(v));
      refresh();
    };
    root.addEventListener('click', function (e) {
      var t = e.target;
      var fsBtn = t.closest && t.closest('[data-rp="fs-"],[data-rp="fs+"]');
      if (fsBtn) { var r = root.querySelector('[data-rp="fs"]'); setFs((Number(r && r.value) || 16) + (fsBtn.getAttribute('data-rp') === 'fs+' ? 1 : -1)); return; }
      var pre = t.closest && t.closest('[data-rp-preset]');
      if (pre) {
        /* 三档预设：一次写多键，字号仍按随书偏好语义双写（复用 setFs）。
           参照 re-ink/KOReader 的一键排版档：用户不用逐条拖 6 个滑块。 */
        var which = pre.getAttribute('data-rp-preset');
        var P = {
          compact:  { fs: 15, lh: 1.55, ps: 0.75, ws: 0, margin: 'narrow', noIndent: true },
          standard: { fs: 17, lh: 1.9,  ps: 1,    ws: 0, margin: 'normal', noIndent: false },
          relaxed:  { fs: 19, lh: 2.3,  ps: 1.5,  ws: 0.5, margin: 'wide', noIndent: false }
        }[which];
        if (P) {
          s.set('typesetPreset', which);
          s.set('lineHeight', P.lh); s.set('paraSpacing', P.ps);
          s.set('wordSpacing', P.ws); s.set('readerMargin', P.margin); s.set('noIndent', P.noIndent);
          setFs(P.fs);
          /* 把新值回填到各控件显示（html 是静态生成的，预设改了值需就地刷新） */
          var setRange = function (k, v) { var n = root.querySelector('[data-rp="' + k + '"]'); if (n) n.value = v; };
          setRange('lh', P.lh); val('lh', P.lh.toFixed(1));
          setRange('ps', P.ps); val('ps', P.ps.toFixed(1));
          setRange('ws', P.ws); val('ws', String(P.ws));
          var ms = root.querySelector('[data-rp="margin"]'); if (ms) ms.value = P.margin;
          var ni = root.querySelector('[data-rp="noIndent"]'); if (ni) ni.value = String(P.noIndent);
          root.querySelectorAll('[data-rp-preset]').forEach(function (x) { x.setAttribute('aria-pressed', x === pre ? 'true' : 'false'); });
          refresh();
        }
        return;
      }
      var wr = t.closest && t.closest('[data-rp-wr]');
      if (wr) {
        s.set('mrTheme', wr.getAttribute('data-rp-wr'));
        refresh();
        root.querySelectorAll('[data-rp-wr]').forEach(function (x) { x.setAttribute('aria-pressed', x === wr ? 'true' : 'false'); });
        syncCustom();
      }
    });
    root.addEventListener('input', function (e) {
      var t = e.target, k = t.getAttribute && t.getAttribute('data-rp');
      if (k === 'zoom') { var v = Number(t.value); s.set('mrZoom', v); val('zoom', v + '%'); refresh(); }
      else if (k === 'fs') { markCustom(); setFs(Number(t.value)); }
      else if (k === 'lh') { var v2 = Number(t.value); markCustom(); s.set('lineHeight', v2); val('lh', v2.toFixed(1)); refresh(); }
      else if (k === 'ws') { var v3 = Number(t.value); markCustom(); s.set('wordSpacing', v3); val('ws', String(v3)); refresh(); }
      else if (k === 'ps') { var v4 = Number(t.value); markCustom(); s.set('paraSpacing', v4); val('ps', v4.toFixed(1)); refresh(); }
      else if (k === 'measure') { var v5 = Number(t.value); s.set('measureMax', v5); val('measure', v5 ? v5 + 'em' : '默认'); refresh(); }
    });
    root.addEventListener('change', function (e) {
      var t = e.target, k = t.getAttribute && t.getAttribute('data-rp');
      if (k === 'ff') { s.set('fontFamily', t.value); refresh(); }
      else if (k === 'margin') { markCustom(); s.set('readerMargin', t.value); refresh(); }
      else if (k === 'noIndent') { markCustom(); s.set('noIndent', t.value === 'true'); refresh(); }
      else if (k === 'align') { s.set('textAlign', t.value); refresh(); }
      else if (k === 'justify') { s.set('justify', t.value === 'true'); refresh(); }
      else if (k === 'themeAuto') { s.set('mrThemeAuto', t.value === 'true'); refresh(); }
      else if (k === 'bgcustom') { s.set('mrBgCustom', t.value); syncCustom(); refresh(); }
      else if (k === 'canvas') { var on = t.value === 'true'; s.set('mrCanvas', on); if (BF.mr.canvas && BF.mr.canvas.setOn) BF.mr.canvas.setOn(on); }
    });
  }
  /* 把一组控件挂到任意容器：先渲染再绑。浮层与设置第三层都走这一个入口。 */
  function mount(root) { if (!root) return; root.innerHTML = html(); bind(root); }
  return { html: html, bind: bind, mount: mount, THEME_KEYS: THEME_KEYS };
})();

BF.mr.openTypeset = function () {
  BF.mr._popover('mr-typeset', 'mr-typeset', function (el) { BF.readPanel.mount(el); });
};
/* 微读「目录」→ 轻量章节浮层（当前章高亮、点击即跳），不复用 640px 六页签大抽屉 */
BF.mr.tocPanel = function () {
  BF.mr._popover('mr-toc', 'mr-toc', function (el) {
    const titles = (BF.reader.state && BF.reader.state.bookTitles) || [];
    const total = titles.length;
    const cur = BF.appState.currentChapterIdx || 0;
    const head = document.createElement('div');
    head.className = 'mr-toc__head';
    head.textContent = total ? ('共 ' + total + ' 章 · 当前第 ' + (cur + 1) + ' 章') : '目录加载中…';
    el.appendChild(head);
    if (total) {
      /* 搜索 + 回当前章（轮4）：千章书线性列表用过滤框按章名筛；「回到当前章」一键跳回。
         过滤只操作 DOM 显隐，不重建列表——千章书每敲一个字重建上千节点会卡。 */
      const tools = document.createElement('div');
      tools.className = 'mr-toc__tools';
      const search = document.createElement('input');
      search.type = 'search';
      search.className = 'mr-toc__search';
      search.placeholder = '筛选章名…';
      search.setAttribute('aria-label', '筛选章节');
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'mr-toc__back';
      back.textContent = '回到当前章';
      back.setAttribute('aria-label', '回到当前章');
      tools.appendChild(search); tools.appendChild(back);
      el.appendChild(tools);
      const list = document.createElement('div');
      list.className = 'mr-toc__list';
      titles.forEach(function (t, i) {
        const it = document.createElement('div');
        it.className = 'mr-toc__item';
        it.setAttribute('data-idx', String(i));
        it.setAttribute('data-title', String(t || ('第 ' + (i + 1) + ' 章')).toLowerCase());
        if (i === cur) it.setAttribute('aria-current', 'true');
        it.textContent = t || ('第 ' + (i + 1) + ' 章');
        list.appendChild(it);
      });
      el.appendChild(list);
      search.addEventListener('input', function () {
        const q = (search.value || '').trim().toLowerCase();
        list.querySelectorAll('.mr-toc__item').forEach(function (it) {
          it.hidden = !!q && String(it.getAttribute('data-title') || '').indexOf(q) < 0;
        });
      });
      el.onclick = function (ev) {
        if (ev.target && ev.target.closest && ev.target.closest('.mr-toc__back')) {
          BF.reader.gotoChapter(cur); el.remove(); return;
        }
        const it = ev.target && ev.target.closest ? ev.target.closest('.mr-toc__item') : null;
        if (!it) return;
        BF.reader.gotoChapter(Number(it.getAttribute('data-idx')) || 0);
        el.remove();
      };
    } else {
      setTimeout(function () {
        const p = document.getElementById('mr-toc');
        if (p && (BF.reader.state.bookTitles || []).length) { p.remove(); BF.mr.tocPanel(); }
      }, 300);
    }
  });
};
/* 专注模式（轮4）：显式沉浸——隐藏顶栏/侧栏/进度条，只留正文与一个极简退出条。
   与 ttsHideOnStop 的滚动自动隐藏正交：focus 是持续态、不随上滚恢复；
   退出走点正文或 Esc（见 _bindScroll 的 click 与 171.js）。 */
BF.mr.setFocus = function (on) {
  on = !!on;
  BF.settings.set('focusMode', on);
  const root = document.getElementById('mr-root');
  if (root) root.classList.toggle('mr-focus', on);
  try { BF.noti.info(on ? '专注模式（点正文或按 Esc 退出）' : '已退出专注模式'); } catch (e) {}
};
/* 微读态阅读中自动隐藏顶条与右图标栏。下滚收起、上滚/点正文恢复；同时刷新进度条 */
BF.mr._bindScroll = function () {
  if (BF.mr._scrollBound) return;
  const wrap = document.getElementById('reader-wrap');
  if (!wrap) return;
  BF.mr._scrollBound = true;
  BF.mr._ac = new AbortController();
  let lastTop = wrap.scrollTop || 0;
  let raf = false;
  const tick = function () {
    const top = wrap.scrollTop || 0;
    const root = document.getElementById('mr-root');
    if (root) {
      /* 专注模式优先：持续隐藏 chrome，且不让滚动逻辑把它恢复（两条策略互斥，focus 胜出）。 */
      if (root.classList.contains('mr-focus')) { /* 保持隐藏，不做后续判定 */ }
      /* 微读顶条自动隐藏与 TTS「停止时隐藏朗读条」统一为同一开关 ttsHideOnStop。
         关掉则始终显示 chrome，不再随滚动收起（两条策略并一条，避免互相打架）。 */
      else if (!BF.settings.get('chromeAutoHide')) root.classList.remove('mr-chrome-hidden');   /* 拆分后独立开关（原 ttsHideOnStop 一开关两用） */
      else if (root.querySelector('.mr-pop')) root.classList.remove('mr-chrome-hidden');
      else if (top - lastTop > 6 && top > 90) root.classList.add('mr-chrome-hidden');
      else if (top - lastTop < -6) root.classList.remove('mr-chrome-hidden');
    }
    lastTop = top;
    BF.mr._updateProgress();
  };
  const onScroll = function () {
    /* rAF 合并 + 后台标签页兜底：rAF 被节流时 100ms 内仍触发一次 tick */
    BF.timers.rafFallthru(function () { return raf; }, function (v) { raf = v; }, tick);
  };
  wrap.addEventListener('scroll', onScroll, { passive: true, signal: BF.mr._ac.signal });
  const main = document.getElementById('reader-main');
  if (main) {
    main.addEventListener('click', function () {
      const root = document.getElementById('mr-root');
      if (!root) return;
      const sel = (window.getSelection && window.getSelection()) || '';
      if (sel && sel.toString && sel.toString().length) return;
      /* 专注模式下点正文先退出专注（不顺便恢复 chrome——下一次滚动会按常规策略处理）。 */
      if (root.classList.contains('mr-focus')) { BF.mr.setFocus(false); return; }
      root.classList.remove('mr-chrome-hidden');
    }, { passive: true, signal: BF.mr._ac.signal });
  }
};
/* N9 修复：enh.v4 install 在模块 enable 时会重跑，无守卫则每次把「已被包装的」函数
   捕获为新 _orig 再包一层，反复 enable/disable 会无限嵌套（栈溢出风险）。加幂等守卫，只包一次。 */
if (!BF.reader.__v4Wrapped) {
BF.reader.__v4Wrapped = true;
/* 切换微读时自动挂载/销毁 */
const _origToggleMicroread = BF.reader.toggleMicroread;
BF.reader.toggleMicroread = function () {
  const page = document.getElementById('page-reader');
  if (!page) return;
  const was = page.classList.contains('microread');
  _origToggleMicroread.call(this);
  const now = page.classList.contains('microread');
  if (now && !was) {
    requestAnimationFrame(function () {
      BF.mr.mount();
    });
  } else if (!now && was) {
    BF.mr.destroy();
  }
};
/* 进阅读器时按设置恢复微读 */
const _origOpenBook = BF.reader.openBook;
BF.reader.openBook = function (id) {
  const ret = _origOpenBook.apply(this, arguments);
  if (BF.settings.get('microread')) {
    const rp = document.getElementById('page-reader');
    if (rp && !rp.classList.contains('microread')) {
      rp.classList.add('microread');
      requestAnimationFrame(function () {
        BF.mr.mount();
      });
    }
  }
  /* 分页模式单击翻页：每次开书/切章确保事件绑定 */
  if (BF.reader._bindPageClick) BF.reader._bindPageClick();
  return ret;
};
}
BF.reader.gotoChapter = async function (idx, opts) {
  const b = BF.reader.state.book;
  if (!b) return;
  /* 只挡 <0 / >=total 时，NaN、null、'abc' 都能穿过比较直接写进状态：
     currentChapterIdx 变成 NaN 后取章节文本拿到 undefined，界面停在旧章却不报错。
     入口是数据（备份跳转、搜索命中、AI 定位），先归一成整数再判边界。 */
  const _i = Math.floor(Number(idx));
  if (!Number.isFinite(_i) || _i < 0 || _i >= (b.totalChapters || 0)) return;
  idx = _i;
  /* 切章即收起选区工具条并清备份：否则上一章划选的浮层会跨章残留、遮挡新章正文，
     快捷键划线还会把旧章的 text/loc 写进新章（选区状态跨章泄漏）。 */
  try { BF.reader.hideSel && BF.reader.hideSel(); BF.reader.clearSelState && BF.reader.clearSelState(); } catch (e) {}
  /* 非自动续播的切章（目录 / 搜索 / AI 定位 / 进度条）作废在途令牌：
     用户已经改主意换章了，等待中的那次自动起播不该再念起来。 */
  if (BF.tts && BF.tts.state && !(opts && opts.autoNext)) BF.tts.state._autoTok = null;
  /* C31 修复：TTS 暂停中切章给提示。朗读被暂停（非播放态）时切章，
     用户容易以为朗读会跟着新章走，实际是静默停在旧章位置。 */
  try {
    if (BF.tts && BF.tts.state && !BF.tts.state.playing && (BF.tts.state.timer || BF.tts.state._autoNextT)) {
      BF.noti.info('TTS 已暂停，切章后如需继续朗读请重新开始');
    }
    /* 并发修复：朗读播放中（playing=true）切章 → 朗读内容与屏幕脱节，
       先停掉朗读再切，避免旧章语音继续读、新章画面已换。 */
    if (BF.tts && BF.tts.state && BF.tts.state.playing && BF.tts.stop) {
      BF.tts.stop({ autoNext: !!(opts && opts.autoNext) });
    }
  } catch (e) {}
  BF.appState.currentChapterIdx = idx;
  /* 切章必须回到本章第 1 页：分页模式页码若不重置，切章后会沿用上一章停着的页码 */
  BF.reader.state.pkPageIdx = 0;
  /* 选区备份状态必须在切章边界清空：否则下一章的划线/书签/生词会写进上一章的文本与段索引 */
  BF.reader.clearSelState();
  const wrap = document.getElementById('reader-wrap');
  if (wrap) wrap.scrollTop = 0;
  await BF.reader.loadChapter();
  /* 章内定位（轮5）：opts.frac 由进度条按字数反查得到，滚动到本章对应比例处。
     用 rAF 等正文布局完成再算 scrollHeight（loadChapter 后图片/分节可能还在布局）。 */
  const _frac = opts && typeof opts.frac === 'number' ? Math.min(1, Math.max(0, opts.frac)) : null;
  if (_frac != null && wrap) {
    /* 分页态：把 frac 落成页码。原先只写 scrollTop，而分页容器不滚动（max=0），
       拖进度条选到章中 60% 仍然停在章首第 1 页 —— 拖动反馈与落点两张皮。 */
    if (BF.reader.pageModeActive && BF.reader.pageModeActive()) {
      const _pgs = BF.reader.state.pkPages || [];
      if (_pgs.length > 1) {
        BF.reader.state.pkPageIdx = Math.min(_pgs.length - 1, Math.round(_frac * (_pgs.length - 1)));
        try { BF.reader.renderPage(); } catch (e) { BF.err.report('goto.pageFrac', e); }
      }
    }
    requestAnimationFrame(function () {
      const max = Math.max(0, wrap.scrollHeight - wrap.clientHeight);
      wrap.scrollTop = max * _frac;
      /* 落盘挪到定位之后、并带 force：原先在 rAF 前就 saveProgress，章内分数记的是
         「回到章首」那一刻的 0；定位完成后的滚动又被稳定判据当作首次观察跳过，
         用户随手离开再回来，位置就从拖到的 60% 回跳到章首。定位已确定，直接强制落盘。 */
      try { BF.reader.saveProgress(true); } catch (e) { BF.err.report('goto.saveProgress', e); }
    });
  } else {
    BF.reader.saveProgress();
  }
  /* 章内查找框开着时切章：旧命中表的段索引指向上一章，按 ↓ 会跳错位置。
     切章后按新章段重扫（invalidate 内部判断框是否开着，关着则空操作）。 */
  try { if (BF.findInPage && BF.findInPage.invalidate) BF.findInPage.invalidate(); } catch (e) {}
  if (BF.nav && BF.nav.record) BF.nav.record();
};
