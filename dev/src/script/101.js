/* ================= T12. 设置联动 ================= */
BF.tts.setRate = function (v) {
  /* 语速收敛到 0.5–3x（第26轮）：parseFloat(v)||1 会把 0/负数吞成 1，
     但 10x 会原样写进去导致失真、0.1x 听不清。借鉴 lue 的 1–3x 合理区间，
     下限放宽到 0.5 照顾慢听。非法值（NaN）回退 1x。 */
  const RATE_MIN = 0.5, RATE_MAX = 3;
  const raw = parseFloat(v);
  const num = Math.min(RATE_MAX, Math.max(RATE_MIN, Number.isFinite(raw) ? raw : 1));
  /* 语速按书：朗读条/快捷档改的是「当前这本书」。有书就写随书覆盖，
     设置页下拉（data-set-select）仍写全局 ttsRate 作为新书基准——两条路互不覆盖。
     没有当前书（如首页试听）时退回写全局，保证改动不丢。 */
  /* 旧值必须在写入前读（第26轮）：effectiveRate/prefs 读的都是刚写进去的新值，
     写到后面再比对会恒等、缓存永远不清。 */
  let oldRate = null;
  try { oldRate = (BF.tts.effectiveRate ? BF.tts.effectiveRate() : BF.settings.num('ttsRate', 1)); } catch (e) {}
  const bid = BF.appState && BF.appState.currentBookId;
  if (bid && BF.prefs && BF.prefs.set) {
    try { BF.prefs.set(bid, 'ttsRate', num); } catch (e) { BF.err.report('tts.setRate.prefs', e); }
  } else {
    BF.settings.set('ttsRate', num);
  }
  const el = document.getElementById('tts-speed');
  if (el) el.textContent = num + 'x';
  /* 语速快捷档（轮9）：按钮/下拉/读数三处同源——点快捷按钮后下拉也跟着变，
     否则「按钮设了 1.5、下拉还显示 1.0」两张皮。 */
  const sel = document.getElementById('tts-rate');
  if (sel && sel.value !== String(num)) {
    const has = Array.prototype.some.call(sel.options, function (o) { return o.value === String(num); });
    if (has) sel.value = String(num);
    try { BF.app.sel && BF.app.sel.sync && BF.app.sel.sync(sel); } catch (e) {}
  }
  /* 改语速清会话内预取缓存（第26轮）：edge 把语速烧进 SSML，预取缓存却按句号
     idx 存 blob（096.js）——不清的话改速后播到预取过的句子仍是旧速，新速要等
     LRU 淘汰才生效，看起来像"调了没用"。仅在语速真变化时清，避免点同一档打断播放。 */
  try { if (oldRate !== null && num !== oldRate && BF.tts._pfClear) BF.tts._pfClear(); } catch (e) {}
  const _c = BF.tts.cap(BF.tts.state.engine);
  if (BF.tts.state.playing && _c && _c.native) {
    /* 语速对浏览器代管播放的档是 utterance 上的参数：不重说这一句就听着没变。
       联网档的语速烧在下一次合成请求里，当前句不动，所以这里不管它。 */
    _c.stopNative();
    if (BF.tts.state.segs) _c.playNative(BF.tts.state.segs, BF.tts.state.pos);
  }
};
BF.tts.cycleTimer = function () {
  /* 步进统一走 BF.CONFIG.TTS_SLEEP_STEPS，且必须写进 settings.ttsSleepMin——
     只写 BF.tts.state.timer 时，朗读启动读的是 settings，两套状态不联通，
     点顶栏「关→15分」对睡眠定时就毫无作用。
     定时器本身复用 start() 的 _sleepT 一条通道：原来这里另起一个 interval，
     既和 start 已排的 _sleepT 重复计时（先到的那个提前停，另一个到点再弹一次
     「已停止」），又会在用户手动停止后继续跑到期限，凭空弹一条停止提示。
     这里只重排，不新造第二套计时。 */
  const opts = BF.CONFIG.TTS_SLEEP_STEPS;
  const isChapter = BF.settings.get('ttsSleepMode') === 'chapter';
  /* 循环游标：分钟档按 ttsSleepMin 步进；'chapter' 档单独占位。
     点「读完本章」后下一次回到「关」。 */
  const cur = isChapter ? 'chapter' : BF.settings.num('ttsSleepMin', 0);
  const i = opts.indexOf(cur);
  const next = opts[(i < 0 ? 0 : i + 1) % opts.length];
  const chapterMode = next === 'chapter';
  const minutes = chapterMode ? 0 : Number(next) || 0;
  BF.settings.set('ttsSleepMode', chapterMode ? 'chapter' : 'minutes');
  BF.settings.set('ttsSleepMin', minutes);
  BF.tts.state.timer = minutes;
  const el = document.getElementById('tts-timer');
  if (el) {
    el.textContent = chapterMode ? '读完本章' : (minutes ? minutes + '分' : '关');
    el.classList.toggle('off', !minutes && !chapterMode);
  }
  BF.tts._clearSleep();
  /* 只有纯分钟档排倒计时；'chapter' 档由章末 segEnd 处理（见 098.js），这里不排定时器，
     否则读完本章前倒计时先到把朗读停了，与档位语义矛盾。 */
  if (minutes > 0 && !chapterMode && BF.tts.state.playing) {
    BF.tts._sleepT = BF.timers.timeout(function () { BF.noti.info('睡眠定时已到，停止朗读'); BF.tts.stop(); }, minutes * 60000);
  }
};
BF.tts.tryVoice = function () {
  /* 设置面板「试听」按当前音色试一句。联网档与 BF.tts.preview 是同一条路径
     （合成一句 → 解码 → 出声 → 把结果落探针态），原来这里按引擎名抄了三遍，
     每遍各写一次探针与文案：再加一档引擎要改两处，且这两处会先漂移再报错。 */
  const eng = BF.tts.pickEngine();
  const cap = BF.tts.cap(eng);
  if (cap && cap.native) {
    BF.tts.offline.tryVoice();
    BF.tts.stab.noteProbe(eng, 'ok');
    return;
  }
  BF.tts.preview();
};

