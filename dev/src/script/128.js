/* ================= 通知中心 ================= */
BF.notiCenter = (function () {
  /* 分级筛选：连发 6 条同文案 → 5 张卡 + 5 条历史，无合并无去重；
     更关键的是 error 与「已保存」混在一个池子里 —— 用户分不清哪三条是写盘失败。
     未读用「上次看过」时刻算，不替用户判定已读；标已读是一个显式动作。 */
  const FILTERS = [
    { id: 'all', label: '全部' },
    { id: 'unread', label: '未读' },
    { id: 'warn', label: '提醒' },
    { id: 'err', label: '故障' },
  ];
  let _filter = 'all';
  let _wired = false;
  /* 时间显示：今天/昨天只给时刻、更早给月日，与笔记聚合页（028.js fmtDate）同口径。
     原来每条通知都印完整「2026/12/6 15:30:22」，同一天的十条通知里日期重复九遍，
     信息密度反而下降——通知中心要的是"什么时候发生的"，不是完整时间戳。 */
  const fmtWhen = function (ts) {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return '今天 ' + d.toTimeString().slice(0, 5);
    const y = new Date(now.getTime() - 86400000);
    if (d.toDateString() === y.toDateString()) return '昨天 ' + d.toTimeString().slice(0, 5);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.toTimeString().slice(0, 5);
  };
  const match = function (h, id, seen) {
    if (id === 'unread') return (h.t || 0) > seen;
    if (id === 'warn') return h.type === 'warn';
    if (id === 'err') return h.type === 'err';
    return true;
  };
  function render() {
    const hist = BF.noti.history();
    const body = document.getElementById('noti-center-body');
    if (!body) return;
    if (!_wired) {
      _wired = true;
      /* 一处委托，不给每颗 chip 挂监听；面板重建后 body 是同一个容器，不会叠加 */
      body.addEventListener('click', function (ev) {
        const chip = ev.target.closest ? ev.target.closest('[data-nc-filter]') : null;
        if (chip) { _filter = chip.getAttribute('data-nc-filter'); render(); return; }
        const seen = ev.target.closest ? ev.target.closest('[data-nc-seen]') : null;
        if (seen) { BF.noti.markSeen(); render(); }
      });
    }
    const seenAt = Number(BF.settings.get('notiSeenAt')) || 0;
    const unread = hist.filter(function (h) { return match(h, 'unread', seenAt); }).length;
    /* 空态走统一三态组件（.rd-blank 模式），样式与语义统一。 */
    if (!hist.length) { body.innerHTML = BF.ui.blank({ icon: BF.dom.ic('noti'), msg: '暂无通知' }); return; }
    const chips = '<div class="nc-filters" role="group" aria-label="通知分级筛选">' + FILTERS.map(function (f) {
      const n = hist.filter(function (h) { return match(h, f.id, seenAt); }).length;
      return '<button type="button" class="nc-chip" data-nc-filter="' + f.id + '"' +
        (_filter === f.id ? ' aria-current="true"' : '') + '>' + f.label + '（' + n + '）</button>';
    }).join('') + '</div>';
    const act = unread > 0 ? '<div class="nc-actions"><button type="button" class="btn btn-xs" data-nc-seen>标为已读</button></div>' : '';
    const _shown = hist.filter(function (h) { return match(h, _filter, seenAt); });
    const list = _shown.slice(0, 50).map(function (h) {
      return '<div class="nc-item"><div class="nc-item__msg">' +
        ((h.t || 0) > seenAt ? '<i class="nc-unread" aria-label="未读"></i>' : '') +
        '<span class="nc-dot" data-level="' + BF.dom.escAttr(h.type || 'info') + '">●</span>' +
        '<span>' + BF.dom.esc(h.message) + '</span></div>' +
        '<div class="nc-item__t">' + fmtWhen(h.t) + '</div></div>';
    }).join('');
    /* 历史上限 100、这里只列前 50：原来后 50 条静默不可见，与统计面板
       「其余 N 处略」的截断口径不一致。如实说明还有多少条未列出。 */
    const _more = _shown.length > 50
      ? '<div class="nc-item nc-more">另有 ' + (_shown.length - 50) + ' 条未列出（通知中心最多保留 ' + (BF.CONFIG && BF.CONFIG.NOTI_HIST_MAX || 100) + ' 条）</div>'
      : '';
    body.innerHTML = chips + act + (list || '<div class="nc-item">这一档里还没有通知</div>') + _more;
  }
  /* 独立面板壳：通知中心从工作台摘出后自带外壳，内容仍由 render() 填。
     清空按钮走 131.js 已有的 [data-noti-clear] 文档级委托，此处不重复绑定。 */
  const PANEL_ID = 'bf-noti-panel';
  function shell() {
    if (document.getElementById(PANEL_ID)) return;
    BF._panel(PANEL_ID, '通知中心', {
      cls: 'dlg-shell', cssText: '--dlg-w:min(680px,94vw);--dlg-maxh:80vh',
      label: '通知中心', bodyId: 'noti-body',
      actionsHTML: '<button class="btn btn-xs" data-noti-clear>清空</button>',
    });
  }
  function renderPanel() {
    const host = document.getElementById('noti-body');
    if (!host) return;
    host.innerHTML = '<div id="noti-center-body"></div>';
    render();
  }
  function open() {
    shell();
    BF.sheet.open(PANEL_ID, { render: renderPanel });
  }
  function toggle() {
    if (BF.sheet.closable(PANEL_ID)) { BF.sheet.close(PANEL_ID); return false; }
    open(); return true;
  }
  return { render: render, open: open, toggle: toggle };
})();

/* ============================================================
   北风 · workspace 域（二）：DSL 终端 / 工具面板 UI / 命令注册
   ============================================================ */

