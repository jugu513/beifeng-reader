/* 跨书搜索结果可见性回归（轮4）：16-30 条可从折叠区展开。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const a = SRC.indexOf('function renderAcross(res, q)');
const blk = SRC.slice(a, a + 3600);

/* 前 15 条仍直接渲染 */
t.check('前 15 条直接渲染', /_ranked\.slice\(0, 15\)/.test(blk));
/* 其余条目放原生 details 折叠，可展开 */
t.check('其余条目用 details 折叠', /<details[^>]*class="[^"]*across-more"/.test(blk));
t.check('summary 提示可展开', /其余 .* 处（点击展开）/.test(blk));
t.check('复用 bf-fold 折叠样式', /class="bf-fold across-more"/.test(blk));
/* 折叠区内条目仍带 data-across-goto 委托（可点击定位） */
const restPart = blk.slice(blk.indexOf('const rest'), blk.indexOf("html += '<details"));
t.check('折叠条目保留定位委托', /data-across-goto/.test(restPart));
t.check('折叠条目渲染全部剩余', /_ranked\.slice\(15\)/.test(restPart));
/* 不再有无可展开的「略」提示 */
t.check('不再显示「其余 N 处略」', !/处略<\/div>/.test(blk));

process.exit(t.report('跨书搜索展开（轮4）') ? 0 : 1);
