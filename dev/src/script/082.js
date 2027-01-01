/* ================= R14. 阅读统计埋点 ================= */
BF.stats = (function () {
  let _pending = 0, _lastFlush = Date.now(), _lastTs = Date.now();
  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  async function _flush() {
    /* 先快照再清零，随后用 mutate 串行落盘。
       mutate 回调在 prev.then 内异步执行——若把 _pending 直接读进回调，
       会读到回调外已清零的 0，这批时长静默丢失且零报错。
       故必须先把 _pending 快照到局部量 _p，回调内只用 _p 与提前算好的日键 k。
       mutate 失败（返回 false）或抛错时把 _p 回补进 _pending，保证统计不丢。 */
    if (_pending > 0) {
      const _p = _pending;
      _pending = 0;
      const k = todayKey();
      try {
        const _ok = await BF.store.mutate(BF.store.K.DAILY, function (s) {
          s = s || {};
          s[k] = (s[k] || 0) + _p;
          return s;
        });
        if (_ok === false) {
          _pending += _p;
          try { BF.err.report('stats._flush', new Error('DAILY 写入失败，已回补 ' + _p + 's')); } catch (e) {}
        }
      } catch (e) {
        _pending += _p;
        try { BF.err.report('stats._flush', e); } catch (e2) {}
      }
    }
    _lastFlush = Date.now();
  }
  function add(sec) {
    _pending += sec;
    /* 落盘阈值取 60s：采样周期 30s，阈值 300s 时读不满 5 分钟就离开，
       pending 会随标签关闭全部丢失（读完整本书 DAILY 仍为空）。60s 兼顾落盘频次与丢失窗口。 */
    if (Date.now() - _lastFlush >= 60000) _flush();
    /* 目标达成提醒：必须在埋点里调 BF.goal.check——统计面板默认关闭，别处不触发时提醒永远不出现 */
    try { BF.goal && BF.goal.check(); } catch (e) {}
  }
  function pending() { return Math.round(_pending / 60); }
  /* 卸载同步兜底专用：取出未落盘的**秒**数并同步清零（pending() 返回分钟，两者单位不同勿混用）。
     必须是「取出并清零」而非纯读取 —— 纯读取时外部写完 _pending 仍是原值，
     下次 _flush() 会把同一批时长再写一次（双写）。清零与 _flush 里的
     `const _p = _pending; _pending = 0;` 同样发生在同步段（await 之前），
     故二者不会同时拿到同一批秒数。 */
  function takePendingSec() { const _p = _pending; _pending = 0; return _p; }
  /* 记录定时器句柄，重复 install 时先摘旧的（reader.core 重装会翻倍计时） */
  let _readerTimer = null;
  function startReaderTimer() {
    stopReaderTimer();
    _lastTs = Date.now();
    _readerTimer = BF.timers.interval(function () {
      const now = Date.now();
      if (!BF.appState.currentBookId || BF.appState.currentPage !== 'reader' || document.hidden) {
        /* 离开阅读页或切到后台：结算已累计的时长并重置基线，否则这段既不计入、
           也不会在下个周期被排除（基线不重置会把后台时长算进下一次采样）。 */
        _flush();
        _lastTs = now;
        return;
      }
      const delta = Math.floor((now - _lastTs) / 1000);
      _lastTs = now;
      /* 全局累计 + 按书累计（书级阅读时长）：只记全局就统计不出单本书读了多久 */
      if (delta > 0) { add(delta); if (BF.appState.currentBookId) addBook(BF.appState.currentBookId, delta); }
    }, 30000);
    /* 采样周期 30s、落盘阈值 60s：阈值取 300s 时，读不满 5 分钟就离开，内存里的 pending 会随标签关闭丢弃，
       表现为「读完一整本书，DAILY 仍是空、首页永远 0 分钟今天」。
       60s 阈值把最坏丢失窗口从 5 分钟缩到 1 分钟。 */
    return _readerTimer;
  }
  function stopReaderTimer() {
    if (!_readerTimer) return;
    /* BF.timers.interval 返回的是取消函数（无 .cancel 方法） */
    try { if (typeof _readerTimer === 'function') _readerTimer(); } catch (e) {}
    _readerTimer = null;
  }
  function addBook(bookId, sec) {
    if (!bookId) return;
    /* 走 mutate 串行写，与 add/_flush 同一写队列，避免与其它路径的
       读→改→写互相覆盖。回调内不读任何外部可变状态：bookId、sec 为入参（不变），
       m 由 mutate 传入的最新值提供，故无需 await（fire-and-forget，与
       toggleStar/togglePin/renameBook 同一写法）。 */
    BF.store.mutate(BF.store.K.BOOK_TIME, function (m) {
      m = m || {};
      m[bookId] = (m[bookId] || 0) + sec;
      return m;
    });
  }
  function bookMin(bookId) {
    const m = BF.store.lsGet(BF.store.K.BOOK_TIME, {});
    return Math.round((m[bookId] || 0) / 60);
  }
  function bookList() {
    const m = BF.store.lsGet(BF.store.K.BOOK_TIME, {});
    return Object.keys(m).map(function (id) { return { id: id, sec: m[id] }; })
      .sort(function (a, b) { return b.sec - a.sec; });
  }
  function today() {
    const s = BF.store.lsGet(BF.store.K.DAILY, {});
    return Math.round((s[todayKey()] || 0) / 60);
  }
  function total() {
    const s = BF.store.lsGet(BF.store.K.DAILY, {});
    return Math.round(Object.values(s).reduce((a, b) => a + (Number(b) || 0), 0) / 3600);
  }
  function totalMinutes() {
    const s = BF.store.lsGet(BF.store.K.DAILY, {});
    return Math.round(Object.values(s).reduce((a, b) => a + (Number(b) || 0), 0) / 60);
  }
  /* 累计时长的唯一展示串（B4）：不足 1 小时按分钟报 —— 旧口径 total() 四舍五入成小时，
     读过 40 分钟会显示「累计 0 小时」。我的页 / 统计卡片 / AI 工具 getStats 全部走这里。 */
  function totalLabel() {
    const m = totalMinutes();
    if (m < 60) return m + ' 分钟';
    const h = Math.floor(m / 60), r = m % 60;
    return r ? h + ' 小时 ' + r + ' 分钟' : h + ' 小时';
  }
  /* 「今日已读 X 分钟」的唯一实现：界面上所有该数字必须走这一个函数。
     today() 只读已落盘日账，落盘窗口里的当前阅读段不进它——统计面板用 today()、
     目标环自拼 today()+pending(+专注)，同一块屏就会出现两个打架的「今天」。
     展示值 = 落盘 + 未落盘；专注是否并入是**目标设置**的选择（goalIncludeFocus），
     不混进通用展示。 */
  function todayDisplay() { return today() + pending(); }
  /* 今日专注分钟，读 focus_daily（秒）。 */
  function focusToday() {
    try {
      const fd = BF.store.lsGet(BF.store.K.FOCUS_DAILY, {}) || {};
      return Math.round((fd[todayKey()] || 0) / 60);
    } catch (e) { return 0; }
  }
  /* 今日时长：阅读（落盘 + 未落盘）+ 可选专注。各展示处共用。 */
  function todayInclFocus() {
    return todayDisplay() + ((BF.settings && BF.settings.get('goalIncludeFocus')) ? focusToday() : 0);
  }
  /* 连续打卡：从今天（或昨天，若今天尚未阅读）往前数连续有阅读记录的天数 */
  function streak() {
    const s = BF.store.lsGet(BF.store.K.DAILY, {});
    let n = 0;
    const d = new Date();
    /* 今天是否已读要算上未落盘的 pending：落盘窗口是 5 分钟，当天刚读 1 分钟时
       DAILY 里还没有今天，原逻辑直接跳到昨天 → 同屏「今日 1 分钟 / 连续 0 天」矛盾。
       历史天仍只读已落盘日账（pending 只属于今天）。 */
    const _todayHas = (s[todayKey(d)] > 0) || pending() > 0;
    if (!_todayHas) d.setDate(d.getDate() - 1);
    while (s[todayKey(d)] > 0) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  /* 最佳连续天数（第21轮）：当前连续 streak() 一断签就归零，
     用户看不到历史最好成绩。这里扫全部日账算最长连续段。
     自包含实现（只吃 map + 今日未落盘秒数，内部不读外部可变状态），
     便于测试逐字节抽出做对拍。日期转「天序号」用 Date.UTC 避免本地时区
     与夏令时误差；相邻判定是差值恰为 1，跨月/跨年天然正确。 */
  function bestStreak(map, todaySec) {
    map = map || {};
    const has = function (k) { return (Number(map[k]) || 0) > 0; };
    const keys = Object.keys(map).filter(has);
    /* 今日未落盘的时长也算一个阅读日（与 streak() 同口径）；
       日账里已有今天则不重复加。 */
    const tk = todayKey();
    if ((Number(todaySec) || 0) > 0 && keys.indexOf(tk) < 0) keys.push(tk);
    if (!keys.length) return 0;
    const days = keys.map(function (k) {
      const p = String(k).split('-');
      if (p.length !== 3) return NaN;
      const t = Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
      return Number.isFinite(t) ? t / 86400000 : NaN;
    }).filter(function (n) { return Number.isFinite(n); }).sort(function (a, b) { return a - b; });
    if (!days.length) return 0;
    let best = 1, cur = 1;
    for (let i = 1; i < days.length; i++) {
      /* 同一天只会出现一次（对象键），差值 0 不会发生；>1 是断签重计。 */
      cur = (days[i] - days[i - 1] === 1) ? cur + 1 : 1;
      if (cur > best) best = cur;
    }
    return best;
  }
  /* 界面唯一取数口：当前 + 最佳一次给全，避免各界面各调一次、
     或只显示当前不显示最佳。今日 pending 两处共用同一份。 */
  function streakInfo() {
    const s = BF.store.lsGet(BF.store.K.DAILY, {});
    const p = _pending;
    return { current: streak(), best: bestStreak(s, p), hasToday: (s[todayKey()] > 0) || p > 0 };
  }
  /* 「最近 N 天窗」的唯一实现：统计与专注两块共用这一份，
     各自手抄 `Object.keys(map).filter(k => Date.now() - new Date(k + 'T00:00:00').getTime() < N*86400000)`
     必然漂移（时区成分必须带 T00:00:00，否则 'YYYY-MM-DD' 被当 UTC 午夜、
     东八区差 8 小时，窗口边界会多算/少算一天）。 */
  function windowSum(map, days) {
    const now = Date.now();
    return Object.keys(map || {}).reduce(function (a, k) {
      const t = new Date(k + 'T00:00:00').getTime();
      if (!Number.isFinite(t)) return a;
      return now - t < days * 86400000 ? a + (Number(map[k]) || 0) : a;
    }, 0);
  }
  /* 周/月汇总（轮12）：按自然周（周一为首日）/自然月聚合日账秒数。
     与 windowSum（滚动 N 天）不同——「本周/本月」是日历口径，用户看统计时
     默认按自然周期理解，滚动 7 天会把上周三到本周二算一起，与日历周对不上。
     mode ∈ 'week' | 'month'；返回 { sec, days, activeDays }。 */
  function periodSum(map, mode, base) {
    map = map || {};
    const d = base ? new Date(base) : new Date();
    d.setHours(0, 0, 0, 0);
    let start;
    if (mode === 'month') {
      start = new Date(d.getFullYear(), d.getMonth(), 1);
    } else {
      /* 周一为首日：getDay() 0=周日 → 6；其余 1..6 → 0..5 */
      const back = (d.getDay() + 6) % 7;
      start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - back);
    }
    let sec = 0, days = 0, activeDays = 0;
    for (let cur = new Date(start); cur <= d; cur.setDate(cur.getDate() + 1)) {
      days++;
      const v = Number(map[todayKey(cur)]) || 0;
      sec += v;
      if (v > 0) activeDays++;
    }
    return { sec: sec, days: days, activeDays: activeDays };
  }
  return { todayKey, add, addBook, startReaderTimer, stopReaderTimer, _flush, today, todayDisplay, focusToday, todayInclFocus, total, totalMinutes, totalLabel, pending, takePendingSec, streak, bestStreak, streakInfo, bookMin, bookList, windowSum, periodSum };
})();

