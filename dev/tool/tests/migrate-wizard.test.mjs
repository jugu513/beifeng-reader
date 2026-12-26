/* 搬家向导（换机迁移）：纯结构 + 预览纯逻辑断言。
   不新开存储写口：导出走 BF.bk.exportFull，恢复走 BF.bk._apply；
   预览阶段不写盘，加密包明确引导回既有导入通道。真机交互归浏览器验证。 */
import fs from 'node:fs';
import vm from 'node:vm';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const FULL = fs.readFileSync(TXT, 'utf8');
const CSS = fs.readFileSync(new URL('../../../dev/src/styles/02.css', import.meta.url), 'utf8');
const t = makeTally();
const T = (n, c, d) => t.check(n, !!c, d);

const a = SRC.indexOf('BF.migrate = (function () {');
const b = SRC.indexOf('\n})();', a);
if (a < 0 || b < 0) throw new Error('找不到 BF.migrate 块');
const box = {
  BF: {
    dom: { esc: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;') },
    store: { K: { BOOKS_META: 'books_meta', HIGHLIGHTS: 'highlights', NOTES: 'notes', SETTINGS: 'settings' }, lsGetArray: () => [] },
    bk: { PRIV_KEYS: ['aiApiKey', 'pinHash'], exportFull: () => {}, _apply: () => {} },
    disk: { status: () => ({ mode: 'browser' }) },
    err: { report: () => {} }, noti: { success: () => {}, error: () => {} },
    sheet: { open: () => {}, close: () => {} }, act: { run: () => {} }, ask: { confirm: () => Promise.resolve(false) },
    _panel: () => {},
  },
  console, Date, String, Object, Array, Number, Promise,
};
vm.createContext(box);
vm.runInContext(SRC.slice(a, b + 6), box, { filename: 'migrate' });
const M = box.BF.migrate;

T('BF.migrate 暴露 open / _summary / _curStats', M && typeof M.open === 'function' && typeof M._summary === 'function' && typeof M._curStats === 'function');
T('导出复用 BF.bk.exportFull（含密钥与不含密钥两档）', /BF\.bk\.exportFull\(null, btn\.getAttribute\('data-mig-export'\) === '1', '搬家'\)/.test(SRC));
T('恢复复用 BF.bk._apply（与导入备份同一通道，不另开写口）', /await BF\.bk\._apply\(pending\.raw\)/.test(SRC) && !/lsSet\(.*migrate/.test(SRC));
T('确认后才写入：先 BF.ask.confirm 再 _apply，并过 BF.act.run 在途锁', /BF\.ask\.confirm\(\{[\s\S]{0,320}BF\.act\.run\('搬家恢复'[\s\S]{0,160}BF\.bk\._apply/.test(SRC) && /once: true/.test(SRC));
T('破坏性操作有危险等级与后果说明（op 复用已登记的 bk.migrate）', /confirmText: '覆盖并恢复', danger: 2, op: 'bk\.migrate'/.test(SRC) && /恢复将覆盖本机当前数据/.test(SRC));
T('预览阶段只解析不写盘，加密包如实指向既有导入通道', /raw\.encrypted === true/.test(SRC) && /设置 → 数据 → 导入备份/.test(SRC) && /未做任何改动/.test(SRC));
T('目录直拷与无云同步边界如实说明', /data\/ 目录拷到新版同位置/.test(SRC) && /当前数据存在浏览器里/.test(SRC));
T('样式走 02.css 的 mig-* 类，面板不新增内联 style', /\.mig-step \{/.test(CSS) && /\.mig-preview \{/.test(CSS) && !/style="/.test(SRC.slice(a, b)));
T('入口：设置数据区按钮 + 点击委托 + 命令面板', /data-open-migrate/.test(SRC) && /d\.onClick\('\[data-open-migrate\]'/.test(SRC) && /id: 'data\.migrate'/.test(SRC));

const sample = {
  at: 1766600000000,
  checksum: 'abcd1234ef',
  sha256: '0123456789abcdef',
  data: {
    books_meta: [{ id: '1' }, { id: '2' }],
    highlights: [{ id: 'h1' }, { id: 'h2' }, { id: 'h3' }],
    notes: [{ id: 'n1' }],
    settings: { fontSize: 18, aiApiKey: '', pinHash: 'x' },
  },
};
const info = M._summary(sample);
T('_summary 统计书名/划线/便签与校验码', info.books === 2 && info.hls === 3 && info.notes === 1 && info.sha === '01234567', JSON.stringify(info));
T('_summary 识别是否含密钥（空 apiKey 不算，pinHash 算）', info.hasSecrets === true);
const clean = JSON.parse(JSON.stringify(sample));
delete clean.data.settings.pinHash;
T('_summary 对不含密钥的搬家包如实标注', M._summary(clean).hasSecrets === false);

process.exit(t.report('搬家向导') ? 0 : 1);
