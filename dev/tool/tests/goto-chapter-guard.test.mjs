/* Ctrl+G 跳章边界：无章节时不弹不可能的输入框 + 超范围提示带可填范围。 */
import { makeTally } from '../harness.mjs';
import { ROOT } from '../patch.mjs';
import fs from 'node:fs';
const t = makeTally();
const s = fs.readFileSync(ROOT + '/src/script/175.js', 'utf8');
const seg = s.slice(s.indexOf("if (inReader && (e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'g'"), s.indexOf('/* 字号微调'));

t.check('无章节时不弹输入框', /if \(total < 1\)[\s\S]{0,80}return;/.test(seg));
t.check('无章节如实提示', /这本书还没有可跳转的章节/.test(seg));
t.check('提示在 prompt 之前（先守卫后弹）', seg.indexOf('total < 1') < seg.indexOf('BF.modal.prompt'));
t.check('超范围提示带范围区间', /章节号超出范围（1 ~ ' \+ total/.test(seg));
t.check('正常跳转仍在', /BF\.app\.gotoChapter\(n - 1\)/.test(seg));
t.check('取消输入不误报', /v != null && v !== ''/.test(seg));

t.report('Ctrl+G 跳章边界守卫');
