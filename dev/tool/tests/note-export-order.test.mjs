/* 笔记导出按章排序回归（轮9）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const a = SRC.indexOf('BF.enh.exportNotes = function');
/* 轮10 加了 HTML 导出分支，固定长度切片会把末尾 MD 分支截掉——
   改用函数内成功提示作结束锚点，覆盖整个 exportNotes 且不受分支增减影响。 */
const z = SRC.indexOf("BF.noti.success('笔记已导出（'", a);
const blk = SRC.slice(a, z > a ? z : a + 6000);

t.check('划线/书签/便签按章排序', /hls\.sort\(byCh\); bms\.sort\(byCh\); notes\.sort\(byCh\)/.test(blk));
t.check('排序函数按 chapterIdx', /byCh = function \(a, c\) \{ return \(a\.chapterIdx \|\| 0\) - \(c\.chapterIdx \|\| 0\)/.test(blk));
t.check('章节标签辅助函数', /_chap = function \(n\)/.test(blk));
/* CSV 便签带章节，老数据无 chapterIdx 时留空 */
t.check('CSV 便签带章节', /_f\(n\.chapterIdx != null \? _chap\(n\) : ''\)/.test(blk));
/* MD 便签带章节前缀 */
t.check('MD 便签带章节前缀', /_chap\(n\) \+ '：'/.test(blk));

process.exit(t.report('笔记导出按章排序（轮9）') ? 0 : 1);
