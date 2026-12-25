/* ================= 阅读器遥控器（快捷设置面板） =================
   一个只在阅读器里能召唤的浮层，充当阅读设置的「快捷方式」。
   它掌管「阅读排版 + 朗读」的常用项，全部复用现有同一套绑定：
     · 排版：BF.readPanel.mount() —— 私有 data-rp，写 settings（含随书偏好双写），
       与「设置 → 阅读设置面板」是同一组件、同一份数据；
     · 朗读：data-set-num="ttsRate" 走 141.js 全局委托写 settings；
       data-tts 按钮走 172.js 委托调 BF.tts。
   所以「改遥控器 = 改设置面板对应项」，同源双向，不是新机制、不跨设备。
   入口：阅读器「更多」菜单的「快捷设置（遥控器）」一项；非阅读器不出现。 */
BF.readRemote = (function () {
  const ID = 'bf-read-remote';
  let _closeFn = null;

  function _inReader() {
    try { return BF.appState && BF.appState.currentPage === 'reader'; } catch (e) { return false; }
  }

  function close() {
    const el = document.getElementById(ID);
    if (el && el.remove) el.remove();
    if (_closeFn) { document.removeEventListener('click', _closeFn); _closeFn = null; }
  }

  function open() {
    /* 只有阅读器能召唤：保险丝，防止从别的入口误触。 */
    if (!_inReader()) { try { BF.noti && BF.noti.warn('先进入阅读页，再打开快捷设置'); } catch (e) {} return; }
    const existing = document.getElementById(ID);
    if (existing) { close(); return; }

    const el = document.createElement('div');
    el.id = ID;
    el.className = 'bf-remote';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '阅读快捷设置');

    /* 头部：标题 + 关闭 */
    const head = document.createElement('div');
    head.className = 'bf-remote__head';
    head.innerHTML = '<span class="bf-remote__title">快捷设置</span>' +
      '<button type="button" class="btn btn-xs" data-remote-close aria-label="关闭">✕</button>';
    el.appendChild(head);

    /* 排版区：复用统一阅读设置面板组件（同源，含随书偏好双写）。 */
    const tp = document.createElement('div');
    tp.className = 'bf-remote__sec';
    const tpH = document.createElement('div');
    tpH.className = 'bf-remote__label';
    tpH.textContent = '排版 · 字号 · 配色';
    tp.appendChild(tpH);
    const tpBody = document.createElement('div');
    tp.appendChild(tpBody);
    el.appendChild(tp);
    try { BF.readPanel.mount(tpBody); } catch (e) {}

    /* 朗读区：语速滑块 + 播放/停止，走全局委托，与设置面板同源。 */
    const sp = document.createElement('div');
    sp.className = 'bf-remote__sec';
    const rate = Number(BF.settings.get('ttsRate') || 1).toFixed(1);
    sp.innerHTML = '<div class="bf-remote__label">朗读</div>' +
      '<div class="mr-ts-row"><span>语速</span><span class="mr-ts-flex">' +
      '<input type="range" class="mr-ts-range" data-set-num="ttsRate" min="0.5" max="3" step="0.1" value="' + rate + '" aria-label="朗读语速"/>' +
      '<span class="mr-ts-val" data-remote-rate-val>' + rate + 'x</span></span></div>' +
      '<div class="bf-remote__acts">' +
      '<button type="button" class="btn btn-xs" data-tts="play">播放/暂停</button>' +
      '<button type="button" class="btn btn-xs" data-tts="stop">停止</button>' +
      '<button type="button" class="btn btn-xs" data-tts="nextChapter">下一章</button>' +
      '</div>';
    el.appendChild(sp);

    /* 脚注：指向完整设置 */
    const foot = document.createElement('div');
    foot.className = 'bf-remote__foot';
    foot.innerHTML = '这里是设置的快捷入口，改了会同步到「设置」。完整选项在设置面板里。';
    el.appendChild(foot);

    document.body.appendChild(el);

    /* 内部交互：关闭按钮 + 语速读数就地同步（写值走 141.js 全局委托，这里只刷显示） */
    el.addEventListener('input', function (e) {
      if (e.target && e.target.getAttribute && e.target.getAttribute('data-set-num') === 'ttsRate') {
        const out = el.querySelector('[data-remote-rate-val]');
        if (out) out.textContent = Number(e.target.value).toFixed(1) + 'x';
      }
    });
    el.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-remote-close]')) { close(); }
    });

    /* 点击外部关闭（rAF 后挂，避免本次点击立即关掉） */
    _closeFn = function (e) {
      if (el.isConnected && !el.contains(e.target) && !(e.target.closest && e.target.closest('[data-remote-open]'))) close();
    };
    requestAnimationFrame(function () {
      if (!el.isConnected) return;
      document.removeEventListener('click', _closeFn);
      document.addEventListener('click', _closeFn);
    });
  }

  function toggle() {
    if (document.getElementById(ID)) close(); else open();
  }

  /* 全局委托：任何 data-remote-open 的按钮都能召唤（阅读器菜单项等）。 */
  document.addEventListener('click', function (e) {
    const t = e.target && e.target.closest && e.target.closest('[data-remote-open]');
    if (t) { e.preventDefault(); toggle(); }
  });

  return { open: open, close: close, toggle: toggle };
})();
