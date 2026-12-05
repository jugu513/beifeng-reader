/* 搜索相关性排序回归 —— searchScore 打分 + 展示排序稳定性。 */
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽 _foldSearch + searchScore 两块（都在 060.js，相邻） */
const foldBlock = 'BF.library._foldSearch = function (s) {' + extract(SRC, 'BF.library._foldSearch = function (s) {', '/* 搜索结果相关性打分');
const scoreBlock = 'BF.library.searchScore = function (ctx, q) {' + extract(SRC, 'BF.library.searchScore = function (ctx, q) {', 'BF.library.scanBatchOnMain');
const sb = vm.createContext({ BF: { library: {} }, console, String, Math, RegExp });
vm.runInContext(foldBlock + '\n' + scoreBlock, sb, { filename: 'score' });
const S = sb.BF.library.searchScore;

/* 打分基本性质 */
t.check('无命中返回 0', S('一段完全无关的文字', '北风') === 0);
t.check('单次命中 > 0', S('他看见了北风的身影', '北风') > 0);
const one = S('………………………………北风出现在远处', '北风');
const three = S('北风呼啸。北风卷着雪。北风不停。', '北风');
t.check('高词频 > 低词频', three > one, one + ' vs ' + three);
const front = S('北风是主角，他走在长街上', '北风');
const back = S('他走在长街上，远处是北风', '北风');
t.check('靠前命中 >= 靠后命中', front >= back, front + ' vs ' + back);

/* 全半角/大小写折叠一致 */
t.check('大小写折叠一致', S('BEIFENG is here', 'beifeng') === S('beifeng is here', 'beifeng'));
t.check('全角折叠命中', S('ｂｅｉｆｅｎｇ 来了', 'beifeng') > 0);

/* 空值安全 */
t.check('空 ctx 安全', S('', 'x') === 0 && S(null, 'x') === 0);
t.check('空 q 安全', S('text', '') === 0);

/* 展示排序用了 searchScore + 稳定次序 */
const show = SRC.slice(SRC.indexOf('const _ranked ='), SRC.indexOf("html += _ranked.slice"));
t.check('展示排序用 searchScore（预计算分数）', /searchScore\(h\.ctx, q\)/.test(show));
t.check('同分按章节序稳定', /a\.h\.idx - b\.h\.idx/.test(show) && /a\.i - b\.i/.test(show));

process.exit(t.report('搜索相关性（轮6）') ? 0 : 1);
