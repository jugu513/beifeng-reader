/* 导入进度「已用时间」回归：计时格式正确、计时器成对起停、不进 aria-live。
   从真实母本抽 _fmtElapsed 在 vm 里跑，改坏就红。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* ① 抽 _fmtElapsed 验证格式 */
const a = SRC.indexOf('function _fmtElapsed(sec) {');
const b = SRC.indexOf('BF.app.openImport', a);
const fnBlock = SRC.slice(a, b);
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(fnBlock + '\nglobalThis.__fmt = _fmtElapsed;', sandbox, { filename: 'fmtElapsed' });
const fmt = sandbox.__fmt;

t.check('不足1分钟显示秒', fmt(0) === '已用 0 秒' && fmt(9) === '已用 9 秒', 'fmt(9)=' + fmt(9));
t.check('满1分钟显示分秒', fmt(60) === '已用 1 分 00 秒', 'fmt(60)=' + fmt(60));
t.check('分钟+秒补零', fmt(125) === '已用 2 分 05 秒', 'fmt(125)=' + fmt(125));
t.check('两位数秒不补零', fmt(132) === '已用 2 分 12 秒', 'fmt(132)=' + fmt(132));

/* ② 计时器成对起停 */
const openIdx = SRC.indexOf('BF.app.openImport = function');
const closeIdx = SRC.indexOf('BF.app.closeImport = function');
const openBody = SRC.slice(openIdx, closeIdx);
const closeBody = SRC.slice(closeIdx, closeIdx + 400);
t.check('openImport 启动 interval', /_importTimer = setInterval/.test(openBody));
t.check('openImport 记录起始时间', /_importStart = Date\.now\(\)/.test(openBody));
t.check('openImport 重入先清旧计时器', /if \(_importTimer\) \{ clearInterval\(_importTimer\); _importTimer = 0; \}/.test(openBody));
t.check('closeImport 清理 interval', /if \(_importTimer\) \{ clearInterval\(_importTimer\); _importTimer = 0; \}/.test(closeBody));

/* ③ 不进 aria-live：只写独立 span，import-text 文案不被读秒覆盖 */
t.check('计时写独立 span', /getElementById\('import-elapsed'\)/.test(openBody));
t.check('计时 span 不进 aria-live 文本', !/import-text.*textContent.*_fmtElapsed/.test(SRC));

/* ④ DOM 与 CSS 在场 */
const tpl = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'index.template.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'styles', '02.css'), 'utf8');
t.check('模板有已用时间 span', /id="import-elapsed"[^>]*aria-hidden="true"/.test(tpl));
t.check('span 无内联 style（守棘轮）', !/<span[^>]*id="import-elapsed"[^>]*style=/.test(tpl));
t.check('CSS 有对应规则', /\.import-elapsed \{/.test(css));
t.check('空内容时隐藏', /\.import-elapsed:empty \{ display: none \}/.test(css));

const ok = t.report('import-elapsed');
if (!ok) process.exit(1);
