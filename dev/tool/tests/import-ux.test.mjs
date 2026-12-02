/* 导入体验增强中改进组（轮11）—— 导入历史 / 三通道失败一键重试 /
   按格式分类统计 / 历史面板状态筛选。静态锁改动点 + 可执行桩验纯逻辑。只读母本。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML } from '../patch.mjs';
import fs from 'node:fs';

const SRC = readMaster(TXT);
const CSS = fs.readFileSync(HTML, 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf(b, i + a.length)); };

/* ── 静态：K 表 + 白名单 ── */
t.check('K表: IMPORT_HIST 定义', /IMPORT_HIST: 'import_hist'/.test(SRC));
t.check('UGC 排除: IMPORT_HIST 不镜像 IDB', /_UGC_EXCLUDE = new Set\(\[[^\]]*K\.IMPORT_HIST/.test(SRC));

/* ── 静态：历史读写函数（043.js） ── */
const hist = between('BF.library.IMPORT_HIST_MAX', '\nBF.library.detectEncoding') ;
const histBlk = between('BF.library.IMPORT_HIST_MAX', '\n/* ③ 乱码');
const histSrc = histBlk.length > 100 ? histBlk : hist;
t.check('历史: 上限 30', /IMPORT_HIST_MAX = 30/.test(histSrc));
t.check('历史: importHistAll 读数组', /importHistAll = function/.test(histSrc) && /lsGetArray\(BF\.store\.K\.IMPORT_HIST/.test(histSrc));
t.check('历史: importHistAdd 写台账字段', /name: String\(rec\.name\)/.test(histSrc) && /status: String\(rec\.status/.test(histSrc) && /ms: Number\(rec\.ms/.test(histSrc));
t.check('历史: 裁剪到上限', /hist\.length > BF\.library\.IMPORT_HIST_MAX/.test(histSrc));
t.check('历史: importHistClear', /importHistClear = function/.test(histSrc));

/* ── 静态：格式推导 / 一键重试（047.js） ── */
const fmt = between('BF.library.fmtOfName = function', '\nBF.library.__importing');
t.check('格式推导: 文本类映射', /txt: 'TXT'/.test(fmt) && /md: 'Markdown'/.test(fmt));
t.check('格式推导: 容器类映射', /epub: 'EPUB'/.test(fmt) && /docx: 'DOCX'/.test(fmt) && /odt: 'ODT'/.test(fmt));
const retry = between('BF.library._lastRetry = null', '\nBF.library.cancelImport');
t.check('重试: _lastRetry 单一出口', /_lastRetry = null/.test(retry));
t.check('重试: retryLast 取出即清空', /_lastRetry = null;/.test(retry.split('retryLast')[1] || ''));
t.check('重试: 无缓存时如实提示', /没有可重试的导入/.test(retry));

/* ── 静态：文件通道埋点 ── */
const importFiles = between('BF.library.importFiles = async function', '\n/* 书 id 的唯一生成入口');
t.check('埋点: 每本 format/status/ms 入历史', /importHistAdd\(\{ name: _fName/.test(importFiles) && /ms: Date\.now\(\) - _fT0/.test(importFiles));
t.check('埋点: 失败 File 缓存', /failedFiles\.push\(f\)/.test(importFiles));
t.check('统计: 按格式 okFmt 累加', /okFmt\[_fFmt\] = \(okFmt\[_fFmt\] \|\| 0\) \+ 1/.test(importFiles));
t.check('统计: 汇总附格式分布', /格式 ' \+ _fmtParts\.join/.test(importFiles));
t.check('失败回执: 重试缓存登记', /_lastRetry = \{ run: function \(\) \{ BF\.library\.importFiles\(failedFiles/.test(importFiles));
t.check('失败回执: 走 retryLast 出口', /retryLast\(\)/.test(importFiles));

/* ── 静态：剪贴板 / URL 通道 ── */
const clip = between('BF.library.importClipboard = async function', '\n/* ===');
t.check('剪贴板: 成功入历史', /importHistAdd\(\{ name: name, size: _bytes, fmt: '剪贴板'/.test(clip));
t.check('剪贴板: 失败登记重试', /_lastRetry = \{ run: function \(\) \{ BF\.library\.importClipboard/.test(clip));
const url = between('BF.library.importURL = async function', '\nBF.library.promptImportURL');
t.check('在线: 成功入历史', /importHistAdd\(\{ name: name, size: buf\.byteLength, fmt: '在线'/.test(url));
t.check('在线: 失败登记重试', /_lastRetry = \{ run: function \(\) \{ BF\.library\.promptImportURL/.test(url));

/* ── 静态：历史面板 + 菜单 ── */
const panel = between('BF.library.openImportHist = function', '\n/* ===');
t.check('面板: _panel 动态创建', /BF\._panel\('bf-import-hist'/.test(panel));
t.check('面板: 状态筛选 chips', /data-ih-filter/.test(panel) && /\['all', '全部'\], \['ok', '成功'\]/.test(panel));
t.check('面板: 筛选态挂库对象', /BF\.library\._histFilter/.test(panel));
t.check('面板: 打开书按书名找', /b\.title === nm/.test(panel) && /BF\.app\.openBook/.test(panel));
t.check('面板: 清空走撤销栈', /BF\.act\.run\('清空导入历史'/.test(panel) && /undo: function/.test(panel));
t.check('面板: 失败原因展示', /ih-err/.test(panel) && /BF\.dom\.esc\(x\.err\)/.test(panel));
t.check('菜单: 导入历史入口', /id: 'importHist'/.test(SRC) && /BF\.library\.openImportHist\(\)/.test(SRC));
t.check('CSS: 历史面板样式', /\.ih-row\s*\{/.test(CSS) && /\.ih-ok\s*\{/.test(CSS) && /\.ih-failed\s*\{/.test(CSS));

/* ── 可执行桩：格式推导 ── */
function fmtOfName(name) {
  const ext = String(name || '').split('.').pop().toLowerCase();
  const map = { txt: 'TXT', text: 'TXT', md: 'Markdown', markdown: 'Markdown', mdown: 'Markdown', mkd: 'Markdown', mkdn: 'Markdown',
    html: 'HTML', htm: 'HTML', xhtml: 'HTML', rtf: 'RTF', epub: 'EPUB', pdf: 'PDF', mobi: 'MOBI', azw: 'MOBI', azw3: 'MOBI',
    docx: 'DOCX', odt: 'ODT', fb2: 'FB2', cbz: 'CBZ' };
  return map[ext] || (ext ? ext.toUpperCase() : 'TXT');
}
t.check('格式桩: 常见格式', fmtOfName('book.txt') === 'TXT' && fmtOfName('a.epub') === 'EPUB' && fmtOfName('b.docx') === 'DOCX');
t.check('格式桩: azw3 归 MOBI', fmtOfName('x.azw3') === 'MOBI');
t.check('格式桩: 未知扩展大写', fmtOfName('x.xyz') === 'XYZ');
t.check('格式桩: 无扩展名按整名大写', fmtOfName('README') === 'README');

/* ── 可执行桩：历史上限裁剪 ── */
function addHist(hist, rec, MAX) {
  const out = hist.slice();
  out.unshift({ name: String(rec.name), status: String(rec.status || 'ok'), at: 1 });
  if (out.length > MAX) out.length = MAX;
  return out;
}
let H = [];
for (let i = 0; i < 35; i++) H = addHist(H, { name: 'b' + i, status: 'ok' }, 30);
t.check('历史桩: 上限 30', H.length === 30);
t.check('历史桩: 最新在前', H[0].name === 'b34' && H[29].name === 'b5');
t.check('历史桩: 最早被淘汰', !H.some(x => x.name === 'b0'));

/* ── 可执行桩：重试一次即清空 ── */
function makeRetry() {
  const R = { _lastRetry: null };
  R.retryLast = function () { const r = R._lastRetry; if (!r) return 'no'; R._lastRetry = null; r.run(); return 'ok'; };
  return R;
}
const R = makeRetry();
let ran = 0;
R._lastRetry = { run: function () { ran++; } };
const r1 = R.retryLast(), r2 = R.retryLast();
t.check('重试桩: 首次成功', r1 === 'ok' && ran === 1);
t.check('重试桩: 二次无动作（防重复点）', r2 === 'no' && ran === 1);

/* ── 可执行桩：按格式统计 ── */
const okFmt = {};
['TXT', 'TXT', 'EPUB', 'DOCX'].forEach(function (k) { okFmt[k] = (okFmt[k] || 0) + 1; });
const parts = Object.keys(okFmt).map(function (k) { return k + ' ' + okFmt[k]; });
t.check('统计桩: 格式分布', parts.join(' / ') === 'TXT 2 / EPUB 1 / DOCX 1');

t.report('导入体验增强中改进组（轮11）');
