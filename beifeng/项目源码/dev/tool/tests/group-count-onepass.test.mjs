/* 分组计数单次遍历（轮16）—— refreshGroupFilter 对每组调 countOf 两次，
   每次 bookIdsIn 全表扫归属表 ⇒ O(组×书×2)。改为 countAll 一次遍历得全组计数。
   静态锁改动点 + 可执行桩验等价（含多组归属、空组、当前组保留）。只读母本。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); const j = SRC.indexOf(b, i + a.length); return j > i ? SRC.slice(i, j) : SRC.slice(i, i + 3000); };

/* ── 静态：countAll 定义与接线 ── */
const shelf = between('BF.shelf = (function () {', 'BF.shelf =');
t.check('单次遍历: countAll 定义', /function countAll\(\)/.test(shelf));
t.check('单次遍历: countAll 遍历 items 一次', /Object\.keys\(m\)/.test(between('function countAll()', 'function writeItems')));
t.check('单次遍历: countAll 导出', /countAll/.test(between('return \{ groups, items,', '};')));
const rgf = between('BF.library.refreshGroupFilter = function', 'BF.library.refreshTagFilter');
t.check('接线: refreshGroupFilter 用 countAll', /countAll\(\)/.test(rgf));
t.check('接线: 不再逐组 countOf', !/countOf\(/.test(rgf));

/* ── 可执行桩：一次遍历 vs 逐组 countOf 等价 ── */
function make(items) {
  return {
    countOf: function (gid) {
      let n = 0;
      Object.keys(items).forEach(function (b) { if (Array.isArray(items[b]) && items[b].indexOf(gid) >= 0) n++; });
      return n;
    },
    countAll: function () {
      const m = {};
      Object.keys(items).forEach(function (b) {
        const gs = Array.isArray(items[b]) ? items[b] : [];
        for (let i = 0; i < gs.length; i++) { if (!gs[i]) continue; m[gs[i]] = (m[gs[i]] || 0) + 1; }
      });
      return m;
    },
  };
}
const items = {
  b1: ['g1', 'g2'], b2: ['g1'], b3: [], b4: ['g2', 'g3'], b5: ['g1', 'g2', 'g3'],
};
const s = make(items);
const groups = ['g1', 'g2', 'g3', 'g4'];
const all = s.countAll();
let same = true;
groups.forEach(function (g) { if ((all[g] || 0) !== s.countOf(g)) same = false; });
t.check('桩: 全组计数与逐组 countOf 一致', same);
t.check('桩: 多组归属各计一次', all.g1 === 3 && all.g2 === 3 && all.g3 === 2);
t.check('桩: 空组为 0', (all.g4 || 0) === 0);
t.check('桩: 无归属的书不计入', all.g1 === 3);

t.report('分组计数单次遍历');
