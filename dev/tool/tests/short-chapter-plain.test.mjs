/* V4 压缩存储回归：新格式「标记 Latin-1 串」（\u0001 明文 / \u0002 deflate-raw），
   去掉 base64 膨胀与 gzip 头尾。从母本抽取 BF.lz 真跑 compress→decompressSafe 往返
   （短章/长章/边界/中文/特殊字符），并核对四格式兼容读路（gz1 / 无前缀 base64 旧数据）、
   JSON 序列化往返（快照/OPFS 分批路径）、body 压缩接线。真机对比见 PERF-BASELINE.md。 */
import vm from 'node:vm';
import { read } from '../patch.mjs';

const SRC = read();
const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => {
  if (cond) { t.pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { t.fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

ok('002：PLAIN_MAX_BYTES 阈值可配（200）', /PLAIN_MAX_BYTES:\s*200\b/.test(SRC));
ok('050：短章快速路存在且先于 deflate-raw 管道', (() => {
  const a = SRC.indexOf('BF.lz = (function');
  const b = SRC.indexOf('if (text.length <= PLAIN_MAX_BYTES)', a);
  const f = SRC.indexOf('async function compress', a);
  const c = SRC.indexOf("new CompressionStream('deflate-raw')", f);
  return a >= 0 && b > a && c > b;
})());
ok('050：明文直存用标记 Latin-1 串（1 字符 = 1 字节，无 base64 膨胀）',
  /TAG_PLAIN \+ bytesToLatin1\(bytes\)/.test(SRC) || /return TAG_PLAIN \+ bytesToLatin1\(bytes\);/.test(SRC));
ok('050：长章走 deflate-raw（无 gzip 18 字节头尾、无时间戳）',
  /new CompressionStream\('deflate-raw'\)/.test(SRC) && /TAG_RAW \+ bytesToLatin1\(buf\)/.test(SRC));
ok('050：读路四格式兼容（标记 1 / 标记 2 / gz1: / 无前缀 base64 旧数据）',
  /c0 === 1/.test(SRC) && /c0 === 2/.test(SRC) && /s\.startsWith\('gz1:'\)/.test(SRC) && /b64dec\(s\)/.test(SRC));
ok('013：saveBody 落库前压缩、loadBody 出口统一解压（旧明文正文原样返回）',
  /const payload = await _bodyEncode\(text\);/.test(SRC) && /_bodyDecode\(r\)/.test(SRC) && /return v; \/\* 旧明文正文 \*\//.test(SRC));

/* 抽取 BF.lz IIFE 到沙箱真跑；提供配置与最小依赖桩（无 Worker，走主线程 deflate-raw/解压） */
const a = SRC.indexOf('BF.lz = (function');
const b = SRC.indexOf('/* ====', a + 10);
const block = SRC.slice(a, b > a ? b : a + 9000);
const sandbox = {
  BF: {
    CONFIG: { WORKER_TEXT_THRESHOLD: 128 * 1024, PLAIN_MAX_BYTES: 200 },
    log: { warn() {} },
    err: { report() {} },
    noti: { info() {} },
  },
  console, TextEncoder, TextDecoder, CompressionStream, DecompressionStream,
  Response, Blob, btoa, atob, String, Math, Object, Promise, Uint8Array,
};
vm.createContext(sandbox);
vm.runInContext(block, sandbox, { filename: 'lz' });
const lz = sandbox.BF.lz;

function fmtOf(c) {
  if (c === '') return 'empty';
  const c0 = c.charCodeAt(0);
  return c0 === 1 ? 'tag1' : c0 === 2 ? 'tag2' : c.startsWith('gz1:') ? 'gz1' : 'b64';
}

const cases = [
  ['空串', '', 'empty'],
  ['3 字中文', '短中文', 'tag1'],
  ['短章标题句', '第1章 起风了，窗外下着细雨。', 'tag1'],
  ['边界 198 UTF8 字节（66 汉字）', '汉'.repeat(66), 'tag1'],
  ['边界 201 UTF8 字节（67 汉字）', '汉'.repeat(67), 'tag2'],
  ['600 字节中文', '汉'.repeat(200), 'tag2'],
  ['250 ASCII', 'A'.repeat(250), 'tag2'],
  ['特殊字符与换行', '正文\n第二段\t制表符 & <tag> "引号"', 'tag1'],
  ['长章 12000 字节', '长章'.repeat(2000), 'tag2'],
  ['表情混合（非 BMP 字符跨 Latin-1 串无损）', '表情😀📖🔥混合文本', 'tag1'],
];
for (const [name, text, wantFmt] of cases) {
  let fmt = '?', okRt = false;
  try {
    const c = await lz.compress(text);
    fmt = fmtOf(c);
    const d = await lz.decompressSafe(c);
    okRt = d.ok && d.text === text;
  } catch (e) { okRt = false; }
  ok('往返 ' + name + '（' + fmt + '）', okRt && fmt === wantFmt, '期望 ' + wantFmt);
}

/* 旧格式兼容：旧长章 gz1:（gzip）与旧短章无前缀 base64 都必须还能读出 */
let gzLegacy = '';
try {
  const cs = new CompressionStream('gzip');
  const blob = await new Response(new Blob(['旧格式长章正文'.repeat(40)]).stream().pipeThrough(cs)).blob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  gzLegacy = 'gz1:' + btoa(bin);
} catch (e) { gzLegacy = ''; }
if (gzLegacy) {
  const d = await lz.decompressSafe(gzLegacy);
  ok('旧格式 gz1:（gzip）仍可读出', d.ok && d.text === '旧格式长章正文'.repeat(40), fmtOf(gzLegacy));
}
let b64Legacy = '';
try {
  const bytes = new TextEncoder().encode('旧格式短章正文');
  let o = '';
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i], b2 = i + 1 < bytes.length ? bytes[i + 1] : NaN, b3 = i + 2 < bytes.length ? bytes[i + 2] : NaN;
    const e1 = b1 >> 2, e2 = ((b1 & 3) << 4) | (isNaN(b2) ? 0 : b2 >> 4);
    const e3 = isNaN(b2) ? 64 : ((b2 & 15) << 2) | (isNaN(b3) ? 0 : b3 >> 6), e4 = isNaN(b3) ? 64 : b3 & 63;
    o += B64.charAt(e1) + B64.charAt(e2) + (e3 === 64 ? '=' : B64.charAt(e3)) + (e4 === 64 ? '=' : B64.charAt(e4));
  }
  b64Legacy = o;
} catch (e) { b64Legacy = ''; }
if (b64Legacy) {
  const d = await lz.decompressSafe(b64Legacy);
  ok('旧格式无前缀 base64（旧短章）仍可读出', d.ok && d.text === '旧格式短章正文', fmtOf(b64Legacy));
}

/* Latin-1 串 ↔ 字节：0~255 全字节值无损往返 */
{
  const all = new Uint8Array(256);
  for (let i = 0; i < 256; i++) all[i] = i;
  const s = lz.bytesToLatin1(all);
  const back = lz.latin1ToBytes(s);
  let same = s.length === 256;
  for (let i = 0; i < 256 && same; i++) same = back[i] === i;
  ok('Latin-1 串 0~255 全字节值无损往返', same);
}
/* JSON 序列化往返：快照/备份/OPFS 分批路径的字符串形态零改动 */
{
  const text = 'JSON 路径往返：正文 \u0001\u0002 不受标记字符影响'.repeat(30);
  const c = await lz.compress(text);
  const rt = JSON.parse(JSON.stringify({ content: c })).content;
  const d = await lz.decompressSafe(rt);
  ok('JSON.stringify→parse 往返后仍可解出（快照/OPFS 路径兼容）', d.ok && d.text === text, fmtOf(c));
}

console.log('压缩存储（标记 Latin-1 串）：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
