/* ================= 压缩（标记 Latin-1 串直存；异步 API） =================
 * 新数据（V4 起格式 2）：「标记字符 + Latin-1 二进制串」——去掉 base64 的 33% 膨胀
 *   与 gzip 的 18 字节头尾（含 mtime），IDB 值里每字符恰存 1 字节（字符全 ≤0xFF，
 *   引擎按单字节串落盘），同效果磁盘占用直降约 25%~33%：
 *   '\u0001' + 原始 UTF-8 字节（短章明文）；'\u0002' + deflate-raw 压缩字节（长章）。
 *   deflate-raw 与 gzip 压缩率完全相同，仅少 10 字节头 + 8 字节尾，且无时间戳——
 *   同一正文两次写入字节一致（快照校验和更稳）。
 * 短章：正文 ≤PLAIN_MAX_BYTES（200 UTF-8 字节）直存明文——gzip 有固定头，
 *   且每章一次 CompressionStream/Response/Blob 管道，短章压缩既慢又常比明文更大
 *   （万章书实测：10000 章压缩累计 22s，明文仅 0.3s）。
 * 兼容读路 decompressSafe 四格式全认：标记 1/2（新）、'gz1:'（worker/旧长章）、
 *   无前缀纯 base64（旧短章）。全字符串形态——快照/备份 JSON、OPFS 分批文件
 *   序列化路径零改动、完全向后兼容。
 * 环境：无 CompressionStream 时自动降级为标记 1 明文（仍比旧 base64 省 25%，正确性优先） */
BF.lz = (function () {
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const TAG_PLAIN = '\u0001';   /* 标记 1：后随 Latin-1 串 = 原始 UTF-8 字节 */
  const TAG_RAW = '\u0002';     /* 标记 2：后随 Latin-1 串 = deflate-raw 压缩字节 */
  function b64encBytes(bytes) {
    let o = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const b1 = bytes[i];
      const b2 = i + 1 < bytes.length ? bytes[i + 1] : NaN;
      const b3 = i + 2 < bytes.length ? bytes[i + 2] : NaN;
      const e1 = b1 >> 2;
      const e2 = ((b1 & 3) << 4) | (isNaN(b2) ? 0 : b2 >> 4);
      const e3 = isNaN(b2) ? 64 : ((b2 & 15) << 2) | (isNaN(b3) ? 0 : b3 >> 6);
      const e4 = isNaN(b3) ? 64 : b3 & 63;
      o += B64.charAt(e1) + B64.charAt(e2) + (e3 === 64 ? '=' : B64.charAt(e3)) + (e4 === 64 ? '=' : B64.charAt(e4));
    }
    return o;
  }
  function b64dec(input) {
    const clean = String(input).replace(/=+$/, '');
    const bytes = [];
    let i = 0;
    while (i < clean.length) {
      const c1 = clean.charAt(i++);
      const c2 = clean.charAt(i++);
      const c3 = clean.charAt(i++);
      const c4 = clean.charAt(i++);
      /* 注意：charAt 越界返回 ''，B64.indexOf('') === 0 会把 e3/e4 误判为 0 导致多算字节 */
      const e1 = c1 !== '' ? B64.indexOf(c1) : -1;
      const e2 = c2 !== '' ? B64.indexOf(c2) : -1;
      const e3 = c3 !== '' ? B64.indexOf(c3) : -1;
      const e4 = c4 !== '' ? B64.indexOf(c4) : -1;
      if (e1 === -1 || e2 === -1) break;
      bytes.push((e1 << 2) | (e2 >> 4));
      if (e3 !== -1) bytes.push(((e2 & 15) << 4) | (e3 >> 2));
      if (e4 !== -1) bytes.push(((e3 & 3) << 6) | e4);
    }
    try {
      return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
    } catch (e) { return ''; }
  }
  /* Latin-1 串 ↔ 字节：每字符 0~255 与字节一一对应（IDB/OPFS/LS 值里 1 字符 = 1 字节） */
  function bytesToLatin1(bytes) {
    let out = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) out += String.fromCharCode.apply(null, bytes.subarray ? bytes.subarray(i, i + CH) : bytes.slice(i, i + CH));
    return out;
  }
  function latin1ToBytes(s) {
    const n = s.length;
    const bytes = new Uint8Array(n);
    for (let i = 0; i < n; i++) bytes[i] = s.charCodeAt(i) & 255;
    return bytes;
  }
  function bytesToB64(bytes) {
    let bin = '';
    const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray ? bytes.subarray(i, i + CH) : bytes.slice(i, i + CH));
    return btoa(bin);
  }
  const WORKER_THRESHOLD = BF.CONFIG.WORKER_TEXT_THRESHOLD; /* >128KB 文本的压缩/解压移入 Worker 线程池，避免主线程卡顿 */
  const PLAIN_MAX_BYTES = BF.CONFIG.PLAIN_MAX_BYTES || 200; /* 短章明文直存阈值 */
  let _utf8 = null;
  let _deflateRaw = null; /* null=未探测，true/false=是否支持 deflate-raw（Chrome 103+；Node 21.2+） */
  function rawSupported() {
    if (_deflateRaw == null) {
      try { new CompressionStream('deflate-raw'); _deflateRaw = true; }
      catch (e) { _deflateRaw = false; }
    }
    return _deflateRaw;
  }
  function utf8Bytes(text) { if (!_utf8) _utf8 = new TextEncoder(); return _utf8.encode(text); }
  async function compress(input) {
    if (input == null) return '';
    const text = String(input);
    if (text === '') return '';
    /* 短章快速路：正文 ≤200 UTF-8 字节直接标记 1 明文（原始字节直存，无 base64 膨胀），
       跳过 gzip 流创建。decompressSafe 按标记 1 读回，零调用方改动。 */
    if (text.length <= PLAIN_MAX_BYTES) {
      const bytes = utf8Bytes(text);
      if (bytes.length <= PLAIN_MAX_BYTES) return TAG_PLAIN + bytesToLatin1(bytes);
    }
    /* 大文本优先走 Worker（后台线程 gzip，'gz1:' 格式），失败静默回退主线程 deflate-raw */
    if (text.length > WORKER_THRESHOLD && typeof Worker !== 'undefined' && BF.workerPool && BF.workerPool.available()) {
      try { return await BF.workerPool.compressAsync(text); } catch (e) { BF.err.report('lz.compress.worker', e); }
    }
    if (typeof CompressionStream === 'function' && rawSupported()) {
      try {
        const cs = new CompressionStream('deflate-raw');
        const blob = await new Response(new Blob([text]).stream().pipeThrough(cs)).blob();
        const buf = new Uint8Array(await blob.arrayBuffer());
        /* deflate-raw：压缩率与 gzip 相同，无 18 字节头尾、无时间戳——同正文字节稳定 */
        return TAG_RAW + bytesToLatin1(buf);
      } catch (e) { /* deflate-raw 通路异常时退回 gzip 管道，再失败退明文 */
        BF.err.report('lz.compress.raw', e); }
    }
    if (typeof CompressionStream === 'function') {
      try {
        const cs = new CompressionStream('gzip');
        const blob = await new Response(new Blob([text]).stream().pipeThrough(cs)).blob();
        const buf = new Uint8Array(await blob.arrayBuffer());
        return 'gz1:' + bytesToB64(buf);
      } catch (e) { /* 压缩通路不可用就退回标记 1 明文：能存下，但体积涨数倍。
           这是容量事件（配额、读写耗时都会跟着变），必须出声，不能让用户以为还在压缩存。 */
        BF.log && BF.log.warn('codec.gzip 压缩不可用，本章已按明文直存（体积会明显增大）：' + (e && e.message)); }
    }
    /* 没有 CompressionStream（老浏览器 / file:// 下的部分环境）= 整本书以明文直存，
       体积约为压缩后的 3–4 倍，配额与读写耗时一起跟着变。这是容量事件：说一次，不逐章重复说。
       （仍比旧 base64 省约 25%——Latin-1 串 1 字符 = 1 字节。） */
    if (!compress._plainNoticed && text.length > 102400) {
      compress._plainNoticed = true;
      BF.log && BF.log.warn('此浏览器无 CompressionStream，正文按明文直存（体积约为压缩后的 3–4 倍）');
      try { BF.noti.info('这个浏览器不支持正文压缩，书库会多占约三四倍空间；换较新的浏览器能省下来'); } catch (e) { BF.err.report('lz.plainNotice', e); }
    }
    return TAG_PLAIN + bytesToLatin1(new TextEncoder().encode(text));
  }
  /* decompressSafe：把「解压炸了」和「这章本来就是空的」分成两件事。
     旧 decompress 失败折成空串，调用方无从分辨——重分章拿这个空串当正文，
     就把整本书重写成「少了那几章」，而界面只看章数，看不出少了字。
     decompress 保留旧签名（失败仍给空串），不动其他调用方；
     要把正文装配成整本书的地方（重分章 / AI 分章 / 清洗文本）必须走 safe 版并在失败时中止。
     四格式：标记 1（明文）/ 标记 2（deflate-raw）/ 'gz1:'（gzip）/ 无前缀 base64（旧短章）。 */
  async function decompressSafe(input) {
    if (input == null) return { ok: true, text: '' };
    const s = String(input);
    if (!s) return { ok: true, text: '' };
    const c0 = s.charCodeAt(0);
    if (c0 === 1) {
      /* 标记 1：Latin-1 串直读原始 UTF-8 字节 */
      try { return { ok: true, text: new TextDecoder('utf-8').decode(latin1ToBytes(s.slice(1))) }; }
      catch (e) { BF.err.report('lz.decompress.tag1', e); return { ok: false, text: '', error: (e && e.message) || String(e) }; }
    }
    if (c0 === 2) {
      /* 标记 2：deflate-raw 解压 */
      if (typeof DecompressionStream !== 'function') { BF.err.report('lz.decompress.tag2', new Error('无 DecompressionStream')); return { ok: false, text: '', error: '无 DecompressionStream' }; }
      try {
        const ds = new DecompressionStream('deflate-raw');
        const blob = await new Response(new Blob([latin1ToBytes(s.slice(1))]).stream().pipeThrough(ds)).blob();
        return { ok: true, text: await blob.text() };
      } catch (e) { BF.err.report('lz.decompress.tag2', e); return { ok: false, text: '', error: (e && e.message) || String(e) }; }
    }
    if (s.startsWith('gz1:')) {
      /* 大压缩包优先走 Worker 解压，失败回退主线程（回退后仍失败才算 ok:false） */
      if (s.length > WORKER_THRESHOLD && typeof Worker !== 'undefined' && BF.workerPool && BF.workerPool.available()) {
        try { return { ok: true, text: await BF.workerPool.decompressAsync(s) }; } catch (e) { BF.err.report('lz.decompress.worker', e); }
      }
      try {
        const bin = atob(s.slice(4));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const ds = new DecompressionStream('gzip');
        const blob = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).blob();
        return { ok: true, text: await blob.text() };
      } catch (e) { BF.err.report('lz.decompress', e); return { ok: false, text: '', error: (e && e.message) || String(e) }; }
    }
    try { return { ok: true, text: b64dec(s) }; }
    catch (e2) { BF.err.report('lz.decompress.b64', e2); return { ok: false, text: '', error: (e2 && e2.message) || String(e2) }; }
  }
  async function decompress(input) { return (await decompressSafe(input)).text; }
  return { compress, decompress, decompressSafe, bytesToLatin1, latin1ToBytes };
})();
