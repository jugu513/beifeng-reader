/* 谷歌翻译免费朗读引擎（google 档）先红后绿测试。
   覆盖：URL 构造 / 走代理 / 文本切片 / MIME 嗅探 / 错误归一 / canUse 门槛。
   纯逻辑，不触网——用 fetch 桩喂响应。 */
/* 母本路径从 patch.mjs 的 PKG 派生，不写死版本串（C 组判定）。
   regress-gate 以 cwd=dev/ 运行本文件，故相对路径基准是 dev/ 目录。
   2026-12-15 副本层收敛后母本唯一（原先默认指向 work/ 副本，该目录已移除）。 */
import vm from 'node:vm';
import { PKG } from '../patch.mjs';
import fs from 'node:fs';
const src = fs.readFileSync(process.argv[2] || (PKG + '.txt'), 'utf8');
let pass = 0, fail = 0;
const ck = (n, c) => { if (c) pass++; else { fail++; console.log('FAIL ' + n); } };

/* 抽取 BF.tts.google = (function () { ... })(); 块 */
const a = src.indexOf('BF.tts.google = (function ()');
const b = src.indexOf('\n})();', a);
if (a < 0 || b < 0) { console.log('FAIL 未找到 BF.tts.google 块'); process.exit(1); }
const code = src.slice(a, b + 6);

function boot(opts) {
  opts = opts || {};
  const settings = Object.assign({
    ttsGoogleOn: true, aiProxyBase: 'http://127.0.0.1:8765', aiTransport: 'auto',
  }, opts.settings || {});
  const fetchLog = [];
  const stubFetch = opts.fetch || (async (url, init) => {
    fetchLog.push({ url, init });
    return { ok: true, status: 200, headers: { get: () => 'audio/mpeg' }, arrayBuffer: async () => mp3Bytes() };
  });
  const BF = {
    CONFIG: { GOOGLE_TTS: { base: 'https://translate.google.com/translate_tts', lang: 'zh-CN', client: 'tw-ob', maxChars: 180 } },
    settings: { get: (k) => settings[k] },
    net: {
      viaProxy: (u) => settings.aiProxyBase ? settings.aiProxyBase + '/?to=' + encodeURIComponent(u) : u,
    },
    timers: { timeout: (fn) => (() => {}) },
    log: { warn() {}, info() {} },
    tts: {
      stab: {
        offlineNow: () => !!opts.offline,
        mkErr: (code, reason, raw) => ({ code, reason, raw }),
      },
    },
  };
  const sb = Object.assign({ BF, fetch: stubFetch, console, JSON, Math, Object, Array, String, Number, RegExp, Date, encodeURIComponent, decodeURIComponent, atob, Uint8Array, Blob: class { constructor(parts, o) { this.parts = parts; this.type = o && o.type; } }, Promise, URL, navigator: { onLine: opts.onLine !== false, userAgent: opts.ua || 'Mozilla/5.0 Chrome/120' } }, { BF });
  vm.createContext(sb);
  vm.runInContext(code, sb);
  return { sb, BF, fetchLog };
}
function mp3Bytes() {
  const u = new Uint8Array(16); u[0] = 0x49; u[1] = 0x44; u[2] = 0x33; for (let i = 3; i < 16; i++) u[i] = i; return u.buffer;
}
function wavBytes() {
  const u = new Uint8Array(16); u[0] = 0x52; u[1] = 0x49; u[2] = 0x46; u[3] = 0x46; u[8] = 0x57; u[9] = 0x45; u[10] = 0x42; u[11] = 0x50; return u.buffer;
}

(async () => {
  const { sb, fetchLog } = boot();
  const g = sb.BF.tts.google;

  /* ① URL 构造：带 ie/q/tl/client，文本被 encodeURIComponent */
  const url = g.buildUrl('你好世界');
  ck('URL 含 translate_tts 端点', /translate\.google\.com\/translate_tts/.test(url));
  ck('URL 含 tl=zh-CN', /tl=zh-CN/.test(url));
  ck('URL 含 client=tw-ob', /client=tw-ob/.test(url));
  ck('URL 文本被编码', /q=%E4%BD%A0%E5%A5%BD%E4%B8%96%E7%95%8C/.test(url));

  /* ② 走代理：viaProxy 把目标 URL 转成本机转发 */
  const via = g.viaProxy(url);
  ck('代理 URL 带 /?to=', /\/\?to=/.test(via));
  ck('代理内嵌原目标被编码', /translate\.google\.com/.test(decodeURIComponent(via)));

  /* ③ 文本切片：超长文本按上限切成多段，短文本一段 */
  const short = g.chunkText('短句');
  ck('短文本不切片', short.length === 1 && short[0] === '短句');
  const long = g.chunkText('字'.repeat(500));
  ck('长文本切片', long.length > 1);
  ck('每片不超上限', long.every((s) => s.length <= 180));
  ck('切片后内容不丢', long.join('').length === 500);

  /* ④ MIME 嗅探：不信任 Content-Type，靠魔数 */
  const mp3b = new Uint8Array(mp3Bytes());
  const wavb = new Uint8Array(wavBytes());
  ck('ID3 头嗅探为 mp3', g.sniffMime(mp3b) === 'audio/mpeg');
  ck('RIFF/WAVE 嗅探为 wav', g.sniffMime(wavb) === 'audio/wav');
  ck('空字节兜底 mp3', g.sniffMime(new Uint8Array(0)) === 'audio/mpeg');

  /* ⑤ synthesize 成功：走代理、返回 Blob */
  const blob = await g.synthesize('你好');
  ck('synthesize 返回 Blob', blob && blob.type === 'audio/mpeg');
  ck('synthesize 走了代理', fetchLog.length >= 1 && /\/\?to=/.test(fetchLog[fetchLog.length - 1].url));

  /* ⑥ 错误分类：429/5xx → E，4xx → C，网络错误 → D/A */
  const e429 = await boot({ fetch: async () => ({ ok: false, status: 429, headers: { get: () => '2' } }) }).sb.BF.tts.google.synthesize('x').catch((e) => e);
  ck('429 归 E 类', e429.code === 'E');
  const e403 = await boot({ fetch: async () => ({ ok: false, status: 403, headers: { get: () => null } }) }).sb.BF.tts.google.synthesize('x').catch((e) => e);
  ck('403 归 C 类', e403.code === 'C');
  const eNet = await boot({ fetch: async () => { throw new Error('fetch failed'); } }).sb.BF.tts.google.synthesize('x').catch((e) => e);
  ck('网络错误归 D 类', eNet.code === 'D');
  const eOff = await boot({ offline: true, fetch: async () => { throw new Error('offline'); } }).sb.BF.tts.google.synthesize('x').catch((e) => e);
  ck('离线网络错误归 A 类', eOff.code === 'A');

  /* ⑦ canUse 门槛：开关关 / 离线 → false */
  ck('开关开+在线 → true', g.canUse() === true);
  ck('开关关 → false', boot({ settings: { ttsGoogleOn: false } }).sb.BF.tts.google.canUse() === false);
  ck('离线 → false', boot({ onLine: false }).sb.BF.tts.google.canUse() === false);

  /* ⑧ 无代理时直连（降级可用，靠浏览器 CORS 决定成败） */
  const noProxy = boot({ settings: { aiProxyBase: '' } });
  ck('无代理 URL 为直连', !/\/\?to=/.test(noProxy.sb.BF.tts.google.viaProxy('https://x/y')));

  console.log(`=== 谷歌翻译 TTS 引擎: ${pass} pass / ${fail} fail ===`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('DIAG 未捕获:', (e && e.reason) || (e && e.message) || e); process.exit(2); });
