/* ================= T3. MiMo 引擎 ================= */
BF.tts.mimo = (function () {
  const BASE = 'https://api.xiaomimimo.com/v1/chat/completions';
  const MODEL = 'mimo-v2.5-tts';
  /* 音色表：id 必须逐字等于服务端真实 ID，否则 audio.voice 一传就 400。
     取自服务端 400 报错原文「Available voices:
     [mimo_default, 冰糖, 茉莉, 苏打, 白桦, Mia, Chloe, Milo, Dean]」（2026-10-11 核实）。
     mimo_default 保留英文（服务端确实这么叫）；其余为中文/英文原样。
     旧的 8 个拼音 ID（bingtang/moli/qingchen/…）服务端一个都不认，已整表作废：
     用户 2026-10-11 决定「只留对得上的」，故此处不留占位、不做兼容映射。 */
  const VOICES = [
    { id: 'mimo_default', display: '默认' },
    { id: '冰糖', display: '冰糖（女声·甜）' },
    { id: '茉莉', display: '茉莉（女声·清亮）' },
    { id: '苏打', display: '苏打（男声·活泼）' },
    { id: '白桦', display: '白桦（男声·沉稳）' },
    { id: 'Mia', display: 'Mia（女声·海外）' },
    { id: 'Chloe', display: 'Chloe（女声·海外）' },
    { id: 'Milo', display: 'Milo（男声·海外）' },
    { id: 'Dean', display: 'Dean（男声·海外）' },
  ];
  const VOICE_IDS = VOICES.map(function (v) { return v.id; });
  /* 服务端唯一已知音色集合：voiceId() 读到的值若不在此表内（含旧拼音 ID 与
     用户手改过的历史值），一律回落 mimo_default，避免必然触发的 400。 */
  function sanitizeVoice(v) {
    const s = String(v == null ? '' : v).trim();
    return VOICE_IDS.indexOf(s) >= 0 ? s : 'mimo_default';
  }
  function key() { return BF.settings.get('mimoApiKey') || ''; }
  function enabled() {
    /* 在线引擎需联网，离线时不可用（走离线/无朗读降级） */
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return !!key();
  }
  function voiceId() { return sanitizeVoice(BF.settings.get('ttsMimoVoice')); }
  function format() { return BF.settings.get('ttsMimoFormat') === 'mp3' ? 'mp3' : 'wav'; }
  /* 待朗读文本上限（字符）。服务端并无 500 字硬限制（504 字能正常合成 188.8s 音频），
     上限是为成本与超时设的：单次成本随字数陡增（500 字约 1,650–2,276 tokens，短句 124–150），
     超时预算也按字数分级；超长文本分句后再送。 */
  const TEXT_CAP = 500;
  /* 超时按字数分级：8 字≈2s，504 字合成远超 30s（返回 188.8s 音频），
     固定 30s 时，长文本必然超时。下限 30s 保证短句路径不变；每字 900ms，1500 字封顶。 */
  const TMO_BASE_MS = 30000, TMO_PER_CHAR_MS = 900, TMO_MAX_MS = 1500000;
  function timeoutMs(text) {
    const n = String(text == null ? '' : text).length;
    return Math.min(TMO_MAX_MS, TMO_BASE_MS + n * TMO_PER_CHAR_MS);
  }
  /* MIME 按实际返回的容器头嗅探，不信任请求参数：服务端在参数层级不匹配时
     会返回与请求不同的容器（照 fmt 贴 audio/mpeg 却拿到 WAV 字节，
     只能靠魔数解码）。RIFF→wav，ID3/MP3 帧同步字→mpeg，
     其余按 fmt 兜底。 */
  function sniffMime(bytes, fmt) {
    const fallback = fmt === 'mp3' ? 'audio/mpeg' : 'audio/wav';
    if (!bytes || bytes.length < 3) return fallback;
    if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return 'audio/wav';   /* RIFF */
    if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return 'audio/mpeg';                        /* ID3 */
    if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return 'audio/mpeg';                                   /* MP3 帧同步字 */
    if (bytes.length >= 12 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'audio/wav';  /* ...WAVE 标记 */
    return fallback;
  }
  async function synthesize(text, voice, fmt) {
    const k = key();
    if (!k) throw BF.tts.stab.mkErr('B', '未配置 MiMo 密钥（设置→语音填写）');
    const _raw = String(text == null ? '' : text);
    const spoken = _raw.slice(0, TEXT_CAP);
    /* 超长句静默切尾会少念一截：至少留一条日志，与单击朗读的「只读前 500 字」口径一致 */
    if (_raw.length > TEXT_CAP) BF.log && BF.log.warn('MiMo 单句超长：已截到 ' + TEXT_CAP + ' 字（原 ' + _raw.length + ' 字）');
    const v = sanitizeVoice(voice || voiceId());
    const f = (fmt || format()) === 'mp3' ? 'mp3' : 'wav';
    const ctrl = new AbortController();
    const tmo = timeoutMs(spoken);
    const timer = BF.timers.timeout(function () { ctrl.abort(); }, tmo);
    try {
      let res;
      try {
        res = await fetch(BASE, {
          method: 'POST',
          headers: { 'api-key': k, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: MODEL,
            /* 文本必须放在 assistant 角色里。
               user=文本 / assistant='' 虽满足「有 assistant 角色」但角色放反——
               服务端据此不朗读，一直返回 0.8–0.96s 固定占位音频
               （24 字文本仅 8 completion_tokens）。
               同一句 24 字：user=文本/assistant='' → 0.96s、8 tokens；
               user=''/assistant=文本 → 4.96s、33 tokens。assistant 角色不可省，
               故 user 保留为一句朗读指令。 */
            messages: [
              { role: 'user', content: '请朗读以下内容' },
              { role: 'assistant', content: spoken },
            ],
            /* voice / format 必须放进 audio 对象。顶层 voice 与
               response_format 被服务端完全忽略——顶层 voice='nonexistent_voice_xyz'
               仍 200 返回（连校验都没有），audio.voice 传错才 400 并附可用音色列表。 */
            audio: { voice: v, format: f },
          }),
          signal: ctrl.signal,
        });
      } catch (netErr) {
        /* 网络层：离线判 A（T4 不进 online），其余瞬时抖动判 D（T1 退避重试） */
        const why = (netErr && netErr.name === 'AbortError')
          ? 'MiMo 请求超时（' + Math.round(tmo / 1000) + 's）'
          : 'MiMo 网络错误：' + ((netErr && netErr.message) || 'fetch failed');
        throw BF.tts.stab.mkErr(BF.tts.stab.offlineNow() ? 'A' : 'D', why);
      }
      if (!res.ok) {
        /* err.raw 白名单：只存状态码与 retry-after，不存请求头（api-key 头在上方） */
        const st = res.status;
        const ra = res.headers && res.headers.get ? res.headers.get('Retry-After') : null;
        if (st === 401 || st === 403) throw BF.tts.stab.mkErr('B', 'MiMo HTTP ' + st + '（凭据无效或过期）', { status: st });
        if (st === 429 || st >= 500) throw BF.tts.stab.mkErr('E', 'MiMo HTTP ' + st + '（限流或服务繁忙）', { status: st, retryAfter: ra });
        throw BF.tts.stab.mkErr('C', 'MiMo HTTP ' + st + '（协议或请求变更）', { status: st });
      }
      const j = await res.json();
      const b64 = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.audio && j.choices[0].message.audio.data;
      if (!b64) throw BF.tts.stab.mkErr('C', 'MiMo 响应无音频（协议变更）');
      const bytes = atob(b64);
      const arr = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
      return new Blob([arr], { type: sniffMime(arr, f) });
    } finally {
      timer();
    }
  }
  return { VOICES, key, enabled, voiceId, format, synthesize, sanitizeVoice, sniffMime, timeoutMs };
})();


/* ================= T3b. 谷歌翻译免费朗读引擎（google 档） =================
   端点 translate.google.com/translate_tts（client=tw-ob，翻译页在用的公开朗读口），
   无需密钥。浏览器直连会被 CORS 拦，故优先走 BF.net.viaProxy（本机回环转发）；
   没有转发地址时降级直连——成不成由浏览器 CORS 决定，如实记在 reason 里。
   与 Edge/MiMo 同级，进 CAPS 表与 LADDER 阶梯：auto 档下 Edge 不可用、
   MiMo 没配密钥时，这一档给 Chrome 用户一条免费在线朗读的路。
   注意：这是非官方公开接口，谷歌随时可能改协议或限流；失败按 A–G 归一，
   不把它当稳定承诺。音色由服务端按 tl 决定，不提供音色选择。 */
BF.tts.google = (function () {
  function cfg(k, d) {
    const c = BF.CONFIG && BF.CONFIG.GOOGLE_TTS;
    const v = c && c[k];
    return v == null ? d : v;
  }
  function base() { return cfg('base', 'https://translate.google.com/translate_tts'); }
  function lang() { return cfg('lang', 'zh-CN'); }
  function client() { return cfg('client', 'tw-ob'); }
  function maxChars() { return cfg('maxChars', 180); }

  function canUse() {
    if (BF.settings.get('ttsGoogleOn') === false) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return true;
  }
  /* URL 构造：文本用 encodeURIComponent，参数顺序稳定（测试锚点） */
  function buildUrl(text) {
    return base() + '?ie=UTF-8&q=' + encodeURIComponent(String(text == null ? '' : text)) +
      '&tl=' + encodeURIComponent(lang()) + '&client=' + encodeURIComponent(client());
  }
  /* 走代理：没有 BF.net 或没有转发地址就直连（降级） */
  function viaProxy(url) {
    try {
      if (BF.net && typeof BF.net.viaProxy === 'function') return BF.net.viaProxy(url);
    } catch (e) {}
    return url;
  }
  /* 文本切片：谷歌该接口单次上限约 200 字符，保守取 180。
     优先在标点处断（不切碎词），超长无标点段才硬切。返回数组，空输入给一个空串。 */
  function chunkText(text) {
    const s = String(text == null ? '' : text);
    if (!s) return [''];
    const cap = maxChars();
    if (s.length <= cap) return [s];
    const out = [];
    let rest = s;
    const puncts = '，。！？；,.;!?\n';
    while (rest.length > cap) {
      let cut = -1;
      for (let i = cap; i >= Math.floor(cap * 0.6); i--) {
        if (puncts.indexOf(rest.charAt(i)) >= 0) { cut = i + 1; break; }
      }
      if (cut < 0) cut = cap;
      out.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    if (rest.length) out.push(rest);
    return out;
  }
  /* MIME 靠魔数嗅探，不信任响应头 */
  function sniffMime(bytes) {
    if (!bytes || bytes.length < 4) return 'audio/mpeg';
    if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return 'audio/mpeg';   /* ID3 */
    if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return 'audio/mpeg';                 /* MP3 帧 */
    if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return 'audio/wav';  /* RIFF */
    return 'audio/mpeg';
  }
  /* 合成单段：fetch 拿字节 → Blob。错误归一 A–G：
     离线网络错 A；瞬时网络错 D；429/5xx → E（限流/繁忙，可退避）；其余 4xx → C（协议变更）。 */
  async function synthOne(piece) {
    const url = viaProxy(buildUrl(piece));
    let res;
    try {
      res = await fetch(url, { method: 'GET' });
    } catch (e) {
      const off = !!(BF.tts.stab && BF.tts.stab.offlineNow && BF.tts.stab.offlineNow());
      const mk = BF.tts.stab && BF.tts.stab.mkErr ? BF.tts.stab.mkErr : (c, r) => ({ code: c, reason: r });
      throw mk(off ? 'A' : 'D', '谷歌翻译朗读网络错误：' + ((e && e.message) || 'fetch failed'));
    }
    if (!res.ok) {
      const mk = BF.tts.stab && BF.tts.stab.mkErr ? BF.tts.stab.mkErr : (c, r) => ({ code: c, reason: r });
      const st = res.status;
      if (st === 429 || st >= 500) {
        const ra = res.headers && res.headers.get ? res.headers.get('Retry-After') : null;
        throw mk('E', '谷歌翻译朗读 HTTP ' + st + '（限流或服务繁忙）', { status: st, retryAfter: ra });
      }
      throw mk('C', '谷歌翻译朗读 HTTP ' + st + '（公开接口可能已变更，非官方服务不保证稳定）', { status: st });
    }
    let buf;
    try { buf = await res.arrayBuffer(); }
    catch (e) {
      const mk = BF.tts.stab && BF.tts.stab.mkErr ? BF.tts.stab.mkErr : (c, r) => ({ code: c, reason: r });
      throw mk('D', '谷歌翻译朗读读取音频失败：' + ((e && e.message) || 'read failed'));
    }
    const bytes = new Uint8Array(buf);
    if (!bytes.length) {
      const mk = BF.tts.stab && BF.tts.stab.mkErr ? BF.tts.stab.mkErr : (c, r) => ({ code: c, reason: r });
      throw mk('C', '谷歌翻译朗读返回空音频（接口可能已变更）');
    }
    return new Blob([bytes], { type: sniffMime(bytes) });
  }
  /* synthesize(text)：切片逐段合成。若一段成功一段失败，抛错按现有失败处理回落；
     多段Blob由播放层逐句消费（段与分句基本一一对应，这里只兜超长单句）。 */
  async function synthesize(text) {
    const pieces = chunkText(text);
    // 单段最常见，保持与 Edge/MiMo 同形（返回单个 Blob）
    if (pieces.length === 1) return synthOne(pieces[0]);
    // 多段：合成后拼字节（MPEG/WAV 直接拼接播放器可连续解码），返回单个 Blob
    const blobs = [];
    for (const p of pieces) blobs.push(await synthOne(p));
    const parts = [];
    let type = 'audio/mpeg';
    for (const b of blobs) {
      if (b && b.parts && b.parts.length) parts.push(b.parts[0]);
      if (b && b.type) type = b.type;
    }
    return new Blob(parts, { type: type });
  }
  return { canUse, buildUrl, viaProxy, chunkText, sniffMime, synthesize, synthOne, base, lang, client, maxChars };
})();
