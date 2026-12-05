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
const ex = SRC.indexOf('BF.library.exportAllBooks = function');
const exAt = ex >= 0 ? ex : SRC.indexOf('exportAllBooks =');
const exblk = SRC.slice(exAt, exAt + 4000);
t.check('按 downloadBook 返回值计数', /await BF\.library\.downloadBook\(b\.id\)\) _done\+\+/.test(exblk));
t.check('全成功报 N 本', /_done === books\.length/.test(exblk));
t.check('部分成功如实提示', /已导出 .* 本，另有/.test(exblk));

/* ZIP 条目名统一走 sanitizeFilename */
t.check('ZIP 条目名走 sanitizeFilename', /BF\.sanitizeFilename\(b\.title \|\| '未命名'\)\.slice\(0, 80\)/.test(exblk));

process.exit(t.report('批量导出回执与文件名（轮8）') ? 0 : 1);
