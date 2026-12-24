/* 批量导出回执 + 文件名口径回归（轮8）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* downloadBook 返回真实落盘结果 */
const dlAt = SRC.indexOf('BF.library.downloadBook = async function');
const dl = SRC.slice(dlAt, dlAt + 1400);
t.check('downloadBook 成功返回 true', /return !!_ok/.test(dl));
t.check('downloadBook 异常返回 false', /导出失败'.*return false/.test(dl));

/* 批量非 ZIP 按真实成功数出声 */
const ex = SRC.indexOf('BF.enh.exportAllBooks = async function');
const exAt = ex >= 0 ? ex : SRC.indexOf('exportAllBooks =');
/* 按函数自结尾切片，不用固定 4000 字窗口：函数加了取消/进度登记后超过 4k，
   定长窗口会把尾部断言（ZIP 条目名）切出去，红的会是窗口而不是代码。 */
const _exEnd = SRC.indexOf('\n};', exAt);
const exblk = SRC.slice(exAt, _exEnd > exAt ? _exEnd + 3 : exAt + 6000);
t.check('按 downloadBook 返回值计数', /await BF\.library\.downloadBook\(b\.id\)\) _done\+\+/.test(exblk));
t.check('全成功报 N 本', /_done === _n\b/.test(exblk) && /const _n = books\.length/.test(exblk));
t.check('导出登记进 BF.jobs（可取消 + 逐本进度）', /BF\.jobs\.begin\(/.test(exblk) && /BF\.jobs\.setDetail\(/.test(exblk) && /ctrl: _ctrl/.test(exblk));
t.check('取消在每本边界检查，不撕半本', /if \(_ctrl\.aborted\) break;/.test(exblk) && (exblk.match(/if \(_ctrl\.aborted\) break;/g) || []).length === 2);
t.check('单飞：同一时刻只跑一份导出', /if \(BF\.enh\._exportAllBusy\)/.test(exblk) && /finally \{[\s\S]*_exportAllBusy = false/.test(exblk));
t.check('部分成功如实提示', /已导出 .* 本，另有/.test(exblk));

/* ZIP 条目名统一走 sanitizeFilename */
t.check('ZIP 条目名走 sanitizeFilename', /BF\.sanitizeFilename\(b\.title \|\| '未命名'\)\.slice\(0, 80\)/.test(exblk));

process.exit(t.report('批量导出回执与文件名（轮8）') ? 0 : 1);
