/* ================= ZIP 打包器 =================
   pack 全 store；packAsync 文本走 deflate-raw，已压缩格式与 mimetype 仍 store。 */
BF.zip = (function () {
  const CRC_T = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function _dos(now) {
    return {
      time: ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF,
      date: (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF,
    };
  }
  /* 已压缩格式一律 store */
  const STORE_EXT = /\.(?:png|jpe?g|gif|webp|avif|bmp|ico|zip|7z|rar|gz|bz2|xz|mp3|m4a|mp4|ogg|opus|wav|woff2?|ttf|otf|eot|pdf|epub|mobi|azw3|cbz|cbr|djvu|exe|dll|so|dylib)$/i;
  function _isText(name, data) {
    if (name === 'mimetype' || STORE_EXT.test(name)) return false;
    if (data.length < 256) return false;
    /* 含 NUL 或控制字节视为二进制 */
    const n = Math.min(data.length, 512);
    let ctrl = 0;
    for (let i = 0; i < n; i++) {
      const c = data[i];
      if (c === 0) return false;
      if (c < 9 || (c > 13 && c < 32)) ctrl++;
    }
    return ctrl * 20 < n;
  }
  async function _deflate(data) {
    if (typeof CompressionStream !== 'function') return null;
    try {
      const ds = new CompressionStream('deflate-raw');
      const stream = new Blob([data]).stream().pipeThrough(ds);
      const out = new Uint8Array(await new Response(stream).arrayBuffer());
      return out.length < data.length ? out : null;
    } catch (e) { return null; }
  }
  function _build(files, entries) {
    const enc = new TextEncoder();
    const now = new Date();
    const d = _dos(now);
    const body = [], central = [];
    let offset = 0;
    files.forEach(function (f, ix) {
      const nameBytes = enc.encode(f.name);
      const e = entries[ix];
      const data = e.data, method = e.method, csize = e.csize;
      const crc = crc32(data);
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, method, true);
      lv.setUint16(10, d.time, true); lv.setUint16(12, d.date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, csize, true); lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true); lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);
      body.push(lh, e.raw);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true); cv.setUint16(10, method, true);
      cv.setUint16(12, d.time, true); cv.setUint16(14, d.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, csize, true); cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true); cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true); cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      central.push(ch);
      offset += lh.length + e.raw.length;
    });
    const centralSize = central.reduce(function (n, c) { return n + c.length; }, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
    return new Blob(body.concat(central, [eocd]), { type: 'application/zip' });
  }
  /** files: [{ name: string, data: Uint8Array }] → Blob（同步全 store） */
  function pack(files) {
    return _build(files, files.map(function (f) {
      const data = f.data instanceof Uint8Array ? f.data : new Uint8Array(0);
      return { data: data, raw: data, method: 0, csize: data.length };
    }));
  }
  /** 异步：文本 deflate-raw，已压缩格式与短文件 store；失败退回 store */
  async function packAsync(files) {
    const entries = [];
    for (const f of files) {
      const data = f.data instanceof Uint8Array ? f.data : new Uint8Array(0);
      let raw = data, method = 0;
      if (_isText(f.name, data)) {
        const z = await _deflate(data);
        if (z) { raw = z; method = 8; }
      }
      entries.push({ data: data, raw: raw, method: method, csize: raw.length });
    }
    return _build(files, entries);
  }
  function save(blob, filename) {
    return BF.download(filename, blob);
  }
  return { crc32, pack, packAsync, save };
})();

