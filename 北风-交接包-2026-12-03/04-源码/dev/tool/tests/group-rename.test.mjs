/* 书架分组重命名校验回归（轮5）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const a = SRC.indexOf('function rename(id, name)', SRC.indexOf('书架分组') > 0 ? SRC.indexOf('书架分组') : 0);
/* 取到 rename 之后的 remove 前 */
const b = SRC.indexOf('function remove(id)', a);
const blk = SRC.slice(a, b > a ? b : a + 900);

t.check('rename 有同名校验', /groups\(\)\.some\(function \(g\) \{ return g\.id !== id && g\.name === t; \}\)/.test(blk));
t.check('同名校验排除自身', /g\.id !== id/.test(blk));
t.check('同名报错带分组名', /已有同名分组/.test(blk));
t.check('rename 接住 mutate 落盘结果', /\.then\(function \(ok\)/.test(blk));
t.check('写失败有可见提示', /重命名未生效/.test(blk));

process.exit(t.report('分组重命名校验（轮5）') ? 0 : 1);
