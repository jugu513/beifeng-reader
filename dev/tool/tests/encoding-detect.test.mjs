/* 编码嗅探回归（P1）：从母本抽 decodeBuffer/textScore/garbleCheck，
   用真实编码字节样本验证 BOM / UTF-8 / GB18030 / GBK / UTF-16 / Shift-JIS / 乱码闸。
   只读母本，不抄实现。非 UTF-8 字节用系统 iconv 生成，缺 iconv 时对应断言跳过。 */
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const ctx = vm.createContext({
  BF: { library: {}, log: { warn() {}, info() {} }, err: { report() {} },
        settings: { get() { return undefined; } } },
  console, TextDecoder, JSON, Math, Date, Object, Array, String, Number, RegExp, Error,
});
const _s = SRC.indexOf('BF.library.detectEncoding = ');
const _e = SRC.indexOf('/* 编码历史记忆 */');
vm.runInContext(SRC.slice(_s, _e), ctx, { filename: 'encoding:block' });
const L = ctx.BF.library;
const t = makeTally();
const utf8 = (s) => Buffer.from(s, 'utf8');
let hasIconv = true;
try { execFileSync('iconv', ['--version'], { stdio: 'ignore' }); } catch (e) { hasIconv = false; }
function iconvEnc(s, label) {
  if (!hasIconv) return null;
  try { return execFileSync('iconv', ['-f', 'UTF-8', '-t', label], { input: Buffer.from(s, 'utf8') }); }
  catch (e) { return null; }
}
/* 有样本才断言；缺 iconv 时跳过（不算失败） */
function testEnc(name, label, text, assertFn) {
  const b = iconvEnc(text, label);
  if (!b) { console.log('  - ' + name + ' 跳过（无样本）'); return; }
  assertFn(L.decodeBuffer(b));
}

/* ---- 真实语料（长到能过置信度门槛）---- */
const ZH = ('第一章 初见。他走进房间，看见窗外的月光洒在地上，像一层薄薄的霜。' +
  '这是故事的开头，所有人都还不知道接下来会发生什么。他坐下，翻开那本旧书，' +
  '书页里夹着一片干枯的叶子。窗外的风轻轻吹过，树影摇动。他想起很多年前，' +
  '也是这样一个夜晚，母亲坐在灯下给他缝补衣裳。那些日子已经很久很远了。').repeat(20);
const JA = ('第一章 初見。彼は部屋に入り、窓の外の月明かりが地面に降り注ぐのを見た。' +
  'これは物語の始まりであり、誰もこれから何が起こるかを知らなかった。彼は座り、' +
  '古い本を開いた。ページの間には枯れた葉が一枚挟まれていた。窓の外の風が優しく吹き、' +
  '木々の影が揺れた。ずっと昔、同じような夜に母がランプの下で服を縫ってくれたことを思い出した。').repeat(20);

/* ---- ① BOM 直判 ---- */
t.check('UTF-8 BOM 直判', L.decodeBuffer(Buffer.concat([Buffer.from([0xEF,0xBB,0xBF]), utf8(ZH)])).enc === 'UTF-8');
t.check('UTF-16LE BOM 直判', L.decodeBuffer(Buffer.concat([Buffer.from([0xFF,0xFE]), Buffer.from(ZH,'utf16le')])).enc === 'UTF-16LE');
/* ---- ② 严格 UTF-8 ---- */
{
  const d = L.decodeBuffer(utf8(ZH));
  t.check('UTF-8 正确解码', d.enc === 'UTF-8' && d.text.includes('第一章') && d.text.includes('月光'));
}
/* ---- ③ GB18030 / GBK ---- */
testEnc('GB18030', 'GB18030', ZH, (d) => t.check('GB18030 → GB18030/GBK', (d.enc === 'GB18030' || d.enc === 'GBK') && d.text.includes('第一章'), 'enc=' + d.enc));
testEnc('GBK', 'GBK', ZH, (d) => t.check('GBK → GB18030/GBK', (d.enc === 'GB18030' || d.enc === 'GBK') && d.text.includes('第一章'), 'enc=' + d.enc));
/* ---- ④ 无 BOM UTF-16LE ---- */
{
  const d = L.decodeBuffer(Buffer.from(ZH, 'utf16le'));
  t.check('无 BOM UTF-16LE 探测', d.enc === 'UTF-16LE' && d.text.includes('第一章'), 'enc=' + d.enc);
}
/* ---- ⑤ Shift-JIS（任务书 P1 点名）---- */
testEnc('Shift-JIS', 'SHIFT_JIS', JA, (d) => t.check('Shift-JIS 日文解码（任务书 P1）',
  d.text.includes('初見') || d.text.includes('物語'),
  'enc=' + d.enc + ' 首40=' + d.text.slice(0,40).replace(/[\uFFFD]/g,'?')));
/* ---- ⑥ 乱码闸 ---- */
{
  const g = L.garbleCheck(utf8(ZH), '测试');
  t.check('正常中文不触发乱码闸', !g.suspect && !g.blocked && g.report === '');
  const bad = '\uFFFD'.repeat(2000) + ZH.slice(0,100);
  const g2 = L.garbleCheck(bad, '测试');
  t.check('满屏替换符触发乱码闸', g2.suspect === true && g2.fffd > 0.01);
  const bin = '\u0000'.repeat(500) + ZH.slice(0,100);
  const g3 = L.garbleCheck(bin, '测试');
  t.check('NUL 二进制硬拒', g3.blocked === true && g3.nul > 0.001);
}
/* ---- ⑦ 置信度回执 ---- */
testEnc('GB18030 长文', 'GB18030', ZH, (d) => t.check('长文本判为有把握', d.confident === true, 'margin=' + (d.margin != null ? d.margin.toFixed(1) : '?')));
testEnc('GB18030 短文', 'GB18030', '第一章 初见。', (d) => t.check('短文本判为没把握（如实回执依据）', d.confident === false, 'margin=' + (d.margin != null ? d.margin.toFixed(1) : '?')));

console.log('\n=== 编码嗅探: ' + t.report('编码嗅探（P1）') + ' ===');
