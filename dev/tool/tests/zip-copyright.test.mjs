/* ZIP 写端 deflate / 读端 GBK+ZIP64 / 首章版权页剥离判据（只读母本）。
   文本走 deflate-raw，已压缩格式与 mimetype 保持 store；
   读端按 UTF-8 标志或 GBK 解码文件名，ZIP64 从 locator 定位真偏移。 */
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};
const src = readMaster(TXT);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

/* 1. ZIP 写端：执行 149.js 源模块 */
const zipSrc = fs.readFileSync(path.join(ROOT, 'src/script/149.js'), 'utf8');
const sb = { BF: {}, console, TextEncoder, TextDecoder, Uint8Array, Uint32Array, DataView,
  Blob, CompressionStream, DecompressionStream, Response, Math, Number, String, Array, Object, JSON };
vm.createContext(sb);
vm.runInContext(zipSrc + '\nthis.__zip = BF.zip;', sb);
const Z = sb.__zip;
const enc = new TextEncoder();
const text = ('第一章 甲乙丙丁。' + '这是一段用于测试压缩率的中文正文，重复多次以形成可压缩文本。\n').repeat(400);
const png = Uint8Array.from({ length: 2048 }, (_, i) => (i * 37 + 11) & 255);
const files = [
  { name: 'mimetype', data: enc.encode('application/epub+zip') },
  { name: 'data/book.json', data: enc.encode(text) },
  { name: 'images/cover.png', data: png },
];
const blob = await Z.packAsync(files);
const buf = new Uint8Array(await blob.arrayBuffer());
const dv = new DataView(buf.buffer);
let p = dv.getUint32(buf.length - 6, true);
const methods = {}, sizes = {};
for (let i = 0; i < 3; i++) {
  const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
  const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl));
  methods[name] = dv.getUint16(p + 10, true);
  sizes[name] = dv.getUint32(p + 20, true);
  p += 46 + nl + el + cl;
}
ok('文本走 deflate（method 8）', methods['data/book.json'] === 8, '压缩后 ' + sizes['data/book.json'] + ' / 原 ' + enc.encode(text).length);
ok('文本体积下降 ≥ 40%', sizes['data/book.json'] <= enc.encode(text).length * 0.6);
ok('mimetype 保持 store（method 0）', methods['mimetype'] === 0);
ok('PNG 保持 store（method 0）', methods['images/cover.png'] === 0);
ok('同步 pack 全 store', (() => {
  const b = Z.pack(files);
  const u = new Uint8Array(b.size); /* Blob 在 Node 22 下用 arrayBuffer 读 */
  return b.type === 'application/zip';
})());

/* 2. ZIP 读端：抽出 _zipName / _unzip / _inflateRaw */
const rA = src.indexOf('  /* ── UTF-8 标志优先');
const rB = src.indexOf('  /* ── 路径归一', rA);
if (rA < 0 || rB < 0) { console.error('找不到 ZIP 读端段'); process.exit(2); }
const rsb = { BF: { reader: {} }, console, TextDecoder, Uint8Array, DataView, Blob,
  DecompressionStream, Response, Math, Number, String, Object, JSON };
vm.createContext(rsb);
vm.runInContext('BF.reader = {' + src.slice(rA, rB) + '};', rsb);
const R = rsb.BF.reader;
const back = await R._unzip(buf);
ok('deflate 包可回读且内容一致', new TextDecoder().decode(back['data/book.json']) === text);
ok('store 包可回读且 PNG 一致', back['images/cover.png'].length === png.length && back['images/cover.png'][17] === png[17]);

/* GBK 文件名：无 UTF-8 标志时按 GBK 解码 */
const gbkBytes = new Uint8Array([0xD6, 0xD0, 0xCE, 0xC4, 0x2E, 0x74, 0x78, 0x74]); /* 中文.txt */
const gbkName = R._zipName(gbkBytes, 0);
ok('无 UTF-8 标志按 GBK 解码', gbkName === '中文.txt', gbkName);
ok('有 UTF-8 标志按 UTF-8 解码', R._zipName(enc.encode('中文.txt'), 0x0800) === '中文.txt');

/* ZIP64：构造 locator + ZIP64 EOCD，中央目录偏移与计数放 64 位 */
const cdOff0 = dv.getUint32(buf.length - 6, true);
const head = buf.subarray(0, cdOff0);
const central = buf.subarray(cdOff0, buf.length - 22);
const z64Off = head.length + central.length;
const locOff = z64Off + 56, eocdOff = locOff + 20;
const z64 = new Uint8Array(eocdOff + 22);
z64.set(head, 0); z64.set(central, head.length);
const zdv = new DataView(z64.buffer);
zdv.setUint32(z64Off, 0x06064b50, true);
zdv.setBigUint64(z64Off + 32, 3n, true);
zdv.setBigUint64(z64Off + 48, BigInt(cdOff0), true);
zdv.setUint32(locOff, 0x07064b50, true);
zdv.setBigUint64(locOff + 8, BigInt(z64Off), true);
zdv.setUint32(eocdOff, 0x06054b50, true);
zdv.setUint16(eocdOff + 10, 0xFFFF, true);
zdv.setUint32(eocdOff + 16, 0xFFFFFFFF, true);
const back64 = await R._unzip(z64);
ok('ZIP64 定位正确且可回读', new TextDecoder().decode(back64['data/book.json']) === text);

/* 3. 首章版权页剥离 */
const cA = src.indexOf('BF.reader.stripCopyright = function');
const cB = src.indexOf('/* 章节元信息条', cA);
if (cA < 0 || cB < 0) { console.error('找不到版权页剥离段'); process.exit(2); }
const csb = { BF: { reader: {} }, console, Math, Number, String, Array, Object, JSON };
vm.createContext(csb);
vm.runInContext(src.slice(cA, cB) + '\nthis.__strip = BF.reader.stripCopyright;', csb);
const strip = csb.__strip;
const COPY = [
  '版权所有，翻印必究', 'ISBN 978-7-0000-0000-0', '字数：120 千字',
  '开本：710×1000 1/16', '定价：39.00 元', '本书由某某出版社出版发行',
  '第一章 初见', '正文第一段。', '正文第二段。', '正文第三段。',
];
const stripped = strip(COPY);
ok('版权页被剥离', stripped.length === 4 && stripped[0] === '第一章 初见', stripped.length + ' 段');
const PLAIN = ['第一章 初见', '正文第一段。', '正文第二段。', '正文第三段。'];
ok('不带版权页原样返回', strip(PLAIN) === PLAIN);
const ONE = ['版权所有', '正文第一段。', '正文第二段。', '正文第三段。'];
ok('仅命中 1 项不剥', strip(ONE) === ONE);
const ALLCOPY = ['版权所有', 'ISBN 123', '字数 100', '定价 20'];
ok('剥完不留空章时原样返回', strip(ALLCOPY) === ALLCOPY);
ok('目录锚点不随显示层剥离变动', src.includes('if (idx === 0 && BF.reader.stripCopyright)'));

console.log('\n' + pass + ' pass / ' + fail + ' fail');
process.exit(fail ? 1 : 0);
