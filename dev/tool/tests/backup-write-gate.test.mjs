/* 备份自愈写门控回归（轮13）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* repairDaily 按 lsSet 返回值门控 */
const rd = SRC.indexOf('function repairDaily()');
const rdB = SRC.slice(rd, rd + 700);
t.check('repairDaily 检查 lsSet 返回值', /if \(BF\.store\.lsSet\(BF\.store\.K\.DAILY, daily\)\)/.test(rdB));
t.check('写失败 fixed 归零', /fixed = 0;/.test(rdB));
t.check('写失败有告警', /未清理/.test(rdB));

/* _saveAuto 孤儿回收 */
const sa = SRC.indexOf('async function _saveAuto(bk)');
const saB = SRC.slice(sa, sa + 4200);
t.check('记录本次 OPFS 文件名', /_wroteName = _name/.test(saB));
t.check('降级到单份时回收孤儿', /lsSet\(AUTO_KEY, \[bk\]\)[\s\S]*?_wroteName && BF\.snap[\s\S]*?snap\.remove/.test(saB));
t.check('全失败出口也回收孤儿', (saB.match(/_wroteName && BF\.snap/g) || []).length >= 2);

process.exit(t.report('备份自愈写门控（轮13）') ? 0 : 1);
