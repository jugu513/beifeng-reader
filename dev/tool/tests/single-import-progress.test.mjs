/* 单文件导入进度可见回归（轮7）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const a = SRC.indexOf('BF.library.pickAndImport');
const b = SRC.indexOf('BF.library.importFiles = async function', a);
const blk = SRC.slice(a, b > a ? b : a + 4000);

t.check('单本不再重复实现 importFile 分支', !/res = await BF\.library\.importFile\(files\[0\]\)/.test(blk));
t.check('单本统一走 importFiles（带进度层）', /await BF\.library\.importFiles\(files\)/.test(blk));
/* importFiles 内确实建进度层，且单本成功话术在 */
const im = SRC.slice(b, b + 9000);
t.check('importFiles 建进度层', /BF\.app\.openImport\(ctrl\)/.test(im));
t.check('importFiles 单本成功用同样话术', /ok === 1 && _firstBook/.test(im));
t.check('importFiles 失败有对症建议', /导入失败：/.test(im) && /重新选择文件/.test(im));

process.exit(t.report('单文件导入进度（轮7）') ? 0 : 1);
