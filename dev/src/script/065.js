/* ================= R4. 排版应用 ================= */
/* 微读命名空间在此首次落地：本段下方即写入 BF.mr._fgForBg/_autoTheme，
   而 BF.mr 主体初始化历史上放在更靠后的段落。脚本按序同步执行时，若等到
   那一段才建对象，本段赋值会抛 TypeError 并中断其后所有模块（如 findInPage、
   noti）。故在此幂等初始化，后段的 BF.mr = BF.mr || {} 保持不变，不会覆盖。 */
BF.mr = BF.mr || {};
/* 微信读书 WR 配色表（微读专属）：bg=阅读区底色 / fg=正文色 / ink=标题色。
   只在微读态由 applyStyles 消费，不进全站主题体系，避免与刚砍定的主题档重叠。 */
BF.MR_THEMES = {
  'wr-white': { bg: '#ffffff', fg: '#262626', ink: '#1a1a1a', name: '暖白' },
  'wr-sepia': { bg: '#f7f1e3', fg: '#3a3022', ink: '#2a2016', name: '羊皮纸' },
  'wr-green': { bg: '#e8f1e6', fg: '#22362a', ink: '#16271d', name: '护眼绿' },
  'wr-night': { bg: '#232323', fg: '#d4d4d6', ink: '#f0f0f2', name: '夜间' },
  'wr-mono':  { bg: '#f5f5f5', fg: '#1a1a1a', ink: '#000000', name: '黑白' },
  'wr-custom':{ bg: '#ffffff', fg: '#262626', ink: '#1a1a1a', name: '自定义' }
};
/* 自定义底色的前景对比：按 W3C 相对亮度阈值选深/浅字，保证任意底色都读得清（WCAG 1.4.3）。
   不做平滑插值——正文只要黑/白两档可预期，避免中间灰让长文阅读疲劳。 */
BF.mr._fgForBg = function (hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return { fg: '#262626', ink: '#1a1a1a' };
  const n = parseInt(m[1], 16);
  const lin = function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.179 ? { fg: '#262626', ink: '#141414' } : { fg: '#e8e8e8', ink: '#ffffff' };
};
/* WR 时段自动：18:00–06:00 自动用夜间底色。只在 mrThemeAuto 开、且用户当前在亮/夜两档时生效，
   不覆盖用户手选的羊皮纸/护眼绿/黑白等偏好色（那些是刻意选的，不能被时钟改掉）。 */
BF.mr._autoTheme = function (cur) {
  if (!BF.settings.get('mrThemeAuto')) return cur;
  if (cur !== 'wr-white' && cur !== 'wr-night') return cur;
  const h = new Date().getHours();
  return (h >= 18 || h < 6) ? 'wr-night' : 'wr-white';
};
BF.reader.applyStyles = function () {
  const e = document.getElementById('reader-main');
  if (!e) return;
  const s = BF.settings;
  /* 阶段4：字号随书（perBook 覆盖优先，无覆盖回退全局） */
  const fs = Number(BF.prefs.resolve(BF.appState.currentBookId, 'fontSize', s.get('fontSize'))) || 16;
  const lh = BF.settings.num('lineHeight', 1.9);
  const ws = BF.settings.num('wordSpacing', 0);
  const ps = BF.settings.num('paraSpacing', 1);
  e.style.fontSize = fs + 'px';
  e.style.lineHeight = lh;
  e.style.letterSpacing = ws + 'px';
  /* 段落样式走 CSS 变量（.reader-main p 规则消费）：大章节排版切换不再逐段内联设置。
     变量挂在 #reader-main 而不是 html：这两个是阅读器专属排版令牌，
     落在全局根上会在切回书架后继续残留，与「令牌只住自己的作用域」冲突。 */
  e.style.setProperty('--rd-pmb', ps + 'em');
  e.style.setProperty('--rd-indent', s.get('noIndent') ? '0' : '2em');
  /* 舒适行宽：0 时不写变量（CSS 默认 min(40em,760px)），非 0 写用户值。
     变量挂在 #reader-main，微读 hover 也继承；只影响正文宽度，不动页边距/字号。 */
  const mm = Number(s.get('measureMax')) || 0;
  if (mm > 0) e.style.setProperty('--rd-measure', mm + 'em');
  else e.style.removeProperty('--rd-measure');
  /* 对齐四选：新键 textAlign 优先，空值回退旧 justify 布尔（老存档无新键时行为不变）。 */
  const ta = s.get('textAlign') || (s.get('justify') ? 'justify' : '');
  e.style.textAlign = ta;
  e.style.fontFamily = s.get('fontFamily') === 'serif' ? 'var(--serif)' : s.get('fontFamily') === 'kai' ? 'var(--kai)' : 'var(--sans)';
  const w = document.getElementById('reader-wrap');
  if (w) w.style.padding = '0 ' + ({ narrow: '12px', normal: '24px', wide: '44px' }[s.get('readerMargin')] || '24px');
  const b = Number(s.get('brightness')) || 100;
  if (w) w.style.filter = b !== 100 ? 'brightness(' + (b / 100) + ')' : '';
  /* 暖光与滤镜分层：filter 控制背景纯色，warmth 用 backgroundImage 叠加，互不覆盖（修复色温与滤镜互相覆盖） */
  if (w) {
    w.style.background = '';
    w.style.backgroundImage = '';
    const filter = s.get('readerFilter') || 'none';
    if (filter === 'sepia') w.style.background = '#f4ecd8';
    else if (filter === 'night') w.style.background = '#0a0a0c';
    else if (filter === 'paper') w.style.background = '#f7f5f1';
    else if (filter === 'clean-white') w.style.background = '#ffffff';
    else if (filter === 'clean-black') w.style.background = '#121212';
    const warmth = s.get('warmth') || 'off';
    if (warmth !== 'off') {
      const ti = warmth === 'dusk' ? 'rgba(255,176,90,0.10)' : warmth === 'warm' ? 'rgba(255,190,110,0.08)' : 'rgba(255,220,150,0.06)';
      w.style.backgroundImage = 'linear-gradient(' + ti + ',' + ti + ')';
    }
  }
  /* 底色档写进 data-rf，正文配色由 CSS 按档跟上（见「底色档各自配一套正文色」） */
  const _pg = document.getElementById('page-reader');
  if (_pg) {
    /* 微读专属增强：WR 配色 + 整体缩放，仅微读态消费，不改经典模式一行。 */
    if (_pg.classList.contains('microread')) {
      const themeKey = BF.mr._autoTheme(s.get('mrTheme') || 'wr-white');
      const th = BF.MR_THEMES[themeKey] || BF.MR_THEMES['wr-white'];
      let bg = th.bg, fg = th.fg, ink = th.ink;
      if (themeKey === 'wr-custom') {
        bg = s.get('mrBgCustom') || '#ffffff';
        const c = BF.mr._fgForBg(bg); fg = c.fg; ink = c.ink;
      }
      _pg.dataset.rf = 'none';           /* 绕开经典底色档的 p 配色，让正文继承 WR 前景色 */
      if (w) { w.style.background = bg; w.style.backgroundImage = ''; }
      e.style.color = fg;
      e.style.setProperty('--mr-ink', ink);
      e.style.setProperty('--mr-zoom', String((Number(s.get('mrZoom')) || 100) / 100));
    } else {
      _pg.dataset.rf = (s.get('readerFilter') || 'none');
      e.style.color = '';
      e.style.removeProperty('--mr-zoom');
      e.style.removeProperty('--mr-ink');
    }
  }
};

