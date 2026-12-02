/* 缩放立即落盘回归（轮15）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const a = SRC.indexOf('BF.enh.zoomBy = function');
const blk = SRC.slice(a, a + 700);

t.check('缩放设字号', /BF\.settings\.set\('fontSize', next\)/.test(blk));
t.check('缩放后立即落盘', /BF\.settings\.save\(true\)/.test(blk));
t.check('save 有防御包裹', /try \{ if \(BF\.settings\.save\)/.test(blk));
t.check('落盘在提示之前', blk.indexOf('save(true)') < blk.indexOf("字号 ' + next + 'px"));

process.exit(t.report('缩放立即落盘（轮15）') ? 0 : 1);
