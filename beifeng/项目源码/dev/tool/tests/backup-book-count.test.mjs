/* 第29轮：备份历史显示书数。
   借鉴 calibre 官方「备份要完整，在隔离位置验证书目/标签/书档可访问」——
   用户想确认「这份备份全不全」，最直观的是书数。
   真实缺口：备份清单 _entry 已记录 books 字段（144.js），但备份面板（158.js）
   和 DSL listBackups（116.js）都不显示它，用户只能恢复后才知道备份了了几本。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* ── 158.js 备份历史列表 ── */
const s = SRC.indexOf('h += \'<div class="pane-sec pane-sec-gap">备份历史</div>\'');
const e = SRC.indexOf('/* ============ 视图 3', s);
const ui = SRC.slice(s, e > 0 ? e : s + 2500);
t.check('备份UI: 历史列表读 b.books', /b\.books/.test(ui));
t.check('备份UI: 显示书数文案', /[0-9]+\s*本| book|本/.test(ui) && /books/.test(ui));

/* ── 116.js DSL listBackups ── */
const d = SRC.indexOf('listBackups: function ()');
const dBlk = SRC.slice(d, d + 400);
t.check('DSL: listBackups 显示书数', /books/.test(dBlk) && /本/.test(dBlk));

/* ── 不回潮：备份清单仍记录 books 字段 ── */
t.check('数据: _entry 仍含 books 字段', /books: \(bk\.data && Object\.keys\(bk\.data\)\.length\)/.test(SRC));

process.exit(t.report('备份书数可见（第29轮）') ? 0 : 1);
