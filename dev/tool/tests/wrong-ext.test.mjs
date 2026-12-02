/* 错扩展名友好提示回归 —— TXT 误命名 .epub 时给「改名 .txt」出口，真损坏容器不误报。
   用真实 decodeBuffer/garbleCheck 语义的桩跑判据逻辑。 */
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
let pass = 0, fail = 0;
const T = (n, c, d) => { if (c) { pass++; } else { fail++; console.log('  FAIL ' + n + (d ? ' :: ' + d : '')); } };

/* 静态核对：解析失败 catch 里有内容探测 + 提示文案 */
T('解析失败分支有错扩展名探测', /这看起来是纯文本，改名为 \.txt/.test(SRC));
T('探测限定容器格式', /\/\^\(epub\|docx\|mobi\|pdf\|cbz\|fb2\)\$/.test(SRC));
T('探测要求无乱码', /!BF\.library\.garbleCheck\(_txt, '文件'\)\.blocked/.test(SRC));

/* 行为：复刻判据，验证对可读文本给 hint、对乱码/二进制不给 */
function judge(buf, decode, garble) {
  let tip = '';
  const binFmt = 'epub';
  try {
    if (/^(epub|docx|mobi|pdf|cbz|fb2)$/.test(binFmt) && buf && buf.length > 20) {
      const d = decode(buf, 'auto');
      const txt = d && d.text;
      if (txt && txt.trim().length > 20 && !garble(txt).blocked) tip = 'rename';
    }
  } catch (e) {}
  return tip;
}
const enc = (s) => new TextEncoder().encode(s);
const decodeOk = (buf) => ({ text: new TextDecoder('utf-8', { fatal: false }).decode(buf) });
const garblePlain = () => ({ blocked: false });
const garbleBlocked = () => ({ blocked: true });

/* TXT 改名 epub：字节是可读中文 → 给提示 */
const txtAsEpub = enc('第一章 初见。他走进房间，看见窗外的月光洒在地上。'.repeat(5));
T('TXT 误命名 .epub → 给改名提示', judge(txtAsEpub, decodeOk, garblePlain) === 'rename');

/* 真损坏 zip（乱码）→ 不给提示 */
const broken = new Uint8Array([0x50, 0x4b, 3, 4, 0, 0, 0xff, 0xfe, 0x00, 0x01, 0x02, 0x03, 0xff, 0xff, 0x80, 0x81, 0x82, 0x83, 0xff, 0xfe, 0xfd, 0xfc, 0xfb, 0xfa, 0xf9, 0xf8]);
T('损坏容器（乱码）→ 不给改名提示', judge(broken, decodeOk, garbleBlocked) === '');

/* 短内容 → 不给提示 */
T('过短内容 → 不给改名提示', judge(enc('short'), decodeOk, garblePlain) === '');

/* 探测自身抛错 → 安全降级无提示 */
const decodeThrow = () => { throw new Error('decode failed'); };
T('探测抛错 → 安全降级', judge(txtAsEpub, decodeThrow, garblePlain) === '');

console.log('=== 错扩展名提示（轮5）: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
