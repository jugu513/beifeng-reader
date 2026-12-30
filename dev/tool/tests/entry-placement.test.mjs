/* 入口收纳回归：扩展导入通道（剪贴板/链接）默认收进设置 + 批量导出 ZIP 进数据区。
   静态核对结构约束 + 行为核对门控真值；功能本身（命令表 / DSL）不受影响。 */
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
let pass = 0, fail = 0;
const T = (n, c, d) => { if (c) { pass++; } else { fail++; console.log('  FAIL ' + n + (d ? ' :: ' + d : '')); } };

/* ── 默认值：extImport 默认 true（剪藏/长文入口一级可达） ── */
T('DEFAULTS 含 extImport: true', /extImport:\s*true/.test(SRC));

/* ── 三处入口都受 extImport 门控 ── */
// 首页快捷格
const _qjAt = SRC.indexOf("const _extImp = !!BF.settings.get('extImport');");
const qj = SRC.slice(_qjAt, _qjAt + 1300);
T('首页快捷格用 extImport 过滤', /_extImp\s*=\s*!!BF\.settings\.get\('extImport'\)/.test(qj) && /filter\(function \(x\)/.test(qj));
T('首页快捷格过滤的是 clip/url 两项', /x\.cmd !== 'import\.clipboard' && x\.cmd !== 'import\.url'/.test(qj));
// 导入卡
const addCard = SRC.slice(SRC.indexOf("const addCard = '<div class=\"add-card\""), SRC.indexOf("const addCard = '<div class=\"add-card\"") + 1000);
T('导入卡按钮用 extImport 包裹', /BF\.settings\.get\('extImport'\)/.test(addCard));
T('导入卡两个按钮仍在（开启时渲染）', /data-clipboard-import/.test(addCard) && /data-url-import/.test(addCard));
// 更多菜单
const shelfStart = SRC.indexOf("if (ctx === 'shelf')");
/* 轮11 菜单加了「导入历史」项，固定 1200 字符切片会把尾部 .filter 截掉——
   改用「.common,」后的 .filter 作结束锚点，覆盖整个 shelf 数组。 */
const shelfEnd = SRC.indexOf('.filter(function (it) { return _extImp', shelfStart);
const shelf = SRC.slice(shelfStart, shelfEnd > shelfStart ? shelfEnd + 120 : shelfStart + 1600);
T('更多菜单 shelf 用 extImport 过滤', /BF\.settings\.get\('extImport'\)/.test(shelf) && /it\.id !== 'clip' && it\.id !== 'url'/.test(shelf));

/* ── 设置开关本身 ── */
T('设置数据区含 extImport 开关（默认显示）', /_sel\('extImport', \[\['true', '显示入口（默认）'\], \['false', '隐藏入口'\]\]\)/.test(SRC));
T('开关文案说明「关闭只隐藏入口，功能可用」', /关掉只隐藏首页快捷格 \/ 导入卡 \/ 更多菜单三处入口，功能始终可用/.test(SRC));

/* ── 功能本身不受影响：命令表仍注册两条通道 ── */
T('命令表保留 import.clipboard', /id: 'import\.clipboard'/.test(SRC));
T('命令表保留 import.url', /id: 'import\.url'/.test(SRC));
T('底层功能 importClipboard 仍在', /BF\.library\.importClipboard\s*=/.test(SRC));
T('底层功能 promptImportURL 仍在', /BF\.library\.promptImportURL\s*=/.test(SRC));

/* ── 批量导出 ZIP 入口进设置数据区 ── */
const dataSec = SRC.slice(SRC.indexOf("BF.settingsUI.register('data'"), SRC.indexOf("BF.settingsUI.register('data'") + 1800);
T('数据区含批量导出 ZIP 按钮', /data-export-all-zip/.test(dataSec));
T('按钮文案为「批量导出 ZIP」', /批量导出 ZIP<\/button>/.test(dataSec));
T('委托仍在（data-export-all-zip → exportAllBooks(true)）', /\(\s*'\[data-export-all-zip\]'\s*\)\)\s*\{\s*BF\.enh\.exportAllBooks\(true\)/.test(SRC));

console.log('=== 入口收纳（设置门控）: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
