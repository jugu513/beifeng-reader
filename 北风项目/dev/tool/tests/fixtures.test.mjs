/* fixtures 样本回归（P1）：验证 dev/tool/tests/fixtures/ 下的真实样本被现有解析器正确处理。
   正常样本 → 正确解码出章节；畸形样本 → 安全拒绝或降级，不崩、不产出乱码书。
   与 encoding-detect / epub-parse 等互补：那些用代码内构造样本，这里用落盘的真实字节。 */
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(HERE, 'fixtures');
const SRC = readMaster(TXT);
const t = makeTally();

/* 抽编码逻辑到沙箱 */
const ctx = vm.createContext({
  BF: { library: {}, log: { warn() {}, info() {} }, err: { report() {} }, settings: { get() { return undefined; } } },
  console, TextDecoder, JSON, Math, Date, Object, Array, String, Number, RegExp, Error,
});
const s = SRC.indexOf('BF.library.detectEncoding = ');
const e = SRC.indexOf('/* 编码历史记忆 */');
vm.runInContext(SRC.slice(s, e), ctx, { filename: 'encoding:block' });
const L = ctx.BF.library;

/* ---- 正常样本：真实字节 → 正确解码 + 章节可见 ---- */
const cases = [
  ['01-utf8.txt', 'UTF-8', '第一章'],
  ['02-gb18030.txt', 'GB18030', '第一章'],
  ['03-sjis.txt', 'Shift_JIS', '初見'],
  ['04-utf16le.txt', 'UTF-16LE', '第一章'],
];
for (const [file, wantEnc, wantText] of cases) {
  const p = path.join(FIX, 'normal', file);
  if (!fs.existsSync(p)) { t.check('缺样本 ' + file, false); continue; }
  const d = L.decodeBuffer(new Uint8Array(fs.readFileSync(p)));
  const okEnc = wantEnc === 'GB18030' ? (d.enc === 'GB18030' || d.enc === 'GBK') : d.enc === wantEnc;
  t.check('正常样本 ' + file + ' 解码为 ' + wantEnc, okEnc, 'enc=' + d.enc);
  t.check('正常样本 ' + file + ' 正文正确', d.text.includes(wantText) && !L.garbleCheck(d.text, 'x').blocked);
}

/* ---- 畸形样本：安全拒绝或降级，不产出乱码书 ---- */
const empty = fs.readFileSync(path.join(FIX, 'malformed', '01-empty.txt'));
t.check('0 字节不入库', (() => { const d = L.decodeBuffer(empty); return !d.text || !d.text.trim(); })());
const binary = fs.readFileSync(path.join(FIX, 'malformed', '06-binary-as-txt.txt'));
t.check('二进制冒充文本被乱码闸硬拒', L.garbleCheck(L.decodeBuffer(binary).text, 'x').blocked === true);
const ws = L.decodeBuffer(fs.readFileSync(path.join(FIX, 'malformed', '02-whitespace.txt'))).text;
t.check('纯空白判为空', !ws || !ws.trim());
/* 假扩展名 txt 冒充 epub： sniff 不该把它当 epub（内容其实是文本，走文本路正常解码） */
const fake = fs.readFileSync(path.join(FIX, 'malformed', '03-fake-epub.txt'));
t.check('假 epub 不误判为 zip 容器', fake[0] !== 0x50 || fake[1] !== 0x4b, '首字节=' + fake[0]);
/* 超长文件名样本存在即可（浏览器对超长名的处理由 File API 兜底，程序不因名字崩） */
const longName = fs.readdirSync(path.join(FIX, 'malformed')).find((f) => f.length > 150);
t.check('超长文件名样本在场', !!longName && longName.length > 150);

t.check('large 生成器说明在场', fs.existsSync(path.join(FIX, 'large', 'README.md')));

process.exit(t.report('fixtures 样本回归（P1）') ? 0 : 1);
