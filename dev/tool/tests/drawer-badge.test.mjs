/* 标注徽标计数与抽屉列表同源回归（轮3）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const a = SRC.indexOf('BF.reader.updateDrawerTabBadges = function');
const blk = SRC.slice(a, a + 2400);

/* 标注 tab 渲染四类，徽标须累加四类而非只数 HIGHLIGHTS。
   轮16 把四个 store 计数各算一次存局部量（_h/_b/_v/_n）复用，语义不变。 */
t.check('marks 徽标累加四类局部量', /counts\.marks = _h \+ _b \+ _v \+ _n/.test(blk));
t.check('四类各有计数来源', /const _h = _cnt\(BF\.store\.K\.HIGHLIGHTS\)/.test(blk)
  && /const _b = _cnt\(BF\.store\.K\.BOOKMARKS\)/.test(blk)
  && /const _v = _cnt\(BF\.store\.K\.VOCAB\)/.test(blk)
  && /const _n = _cnt\(BF\.store\.K\.NOTES\)/.test(blk));
/* notes 徽标保持与 renderNotes 同源（HIGHLIGHTS），未被误改 */
t.check('notes 徽标仍只有 HIGHLIGHTS', /counts\.notes = _h;/.test(blk));
/* aria-label 用真实数 n（非 99+ 文本），读屏可报准确条数 */
t.check('aria-label 用真实计数', /_lbl\[t\] \+ \(n > 0 \? \('，' \+ n/.test(blk));

process.exit(t.report('标注徽标计数（轮3）') ? 0 : 1);
