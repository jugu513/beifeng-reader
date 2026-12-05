/* 坐标还原 线性→二分 的等价性证明：新旧实现在同一组 parts 上对所有坐标输出逐项一致。
   从真实母本抽新实现，与旧实现并在 vm 里比对，改坏就红。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽取 restoreMergedCoord 新实现 */
const fnStart = 'function restoreMergedCoord(rel, parts) {';
const fnBlock = SRC.slice(SRC.indexOf(fnStart), SRC.indexOf('\n  }', SRC.indexOf(fnStart)) + 4);
t.check('抽到新实现', /restoreMergedCoord/.test(fnBlock), fnBlock.slice(0, 60));

const harness = `
  ${fnBlock}
  var oldRestore = function (rel, parts) {
    if (typeof rel !== 'number' || !parts) return null;
    for (var p = 0; p < parts.length; p++) {
      var pt = parts[p];
      if (rel >= pt.base && rel < pt.base + pt.len) return { idx: pt.idx, off: rel - pt.base };
    }
    return null;
  };
  globalThis.__fnNew = restoreMergedCoord;
  globalThis.__fnOld = oldRestore;
`;
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(harness, sandbox, { filename: 'cfi-equiv' });
const fnNew = sandbox.__fnNew, fnOld = sandbox.__fnOld;

/* 构造分段表：3 章，长度 5/10/3，SEP=8 → base 0/13/31 */
const parts = [
  { idx: 0, base: 0, len: 5 },
  { idx: 1, base: 13, len: 10 },
  { idx: 2, base: 31, len: 3 },
];
/* 探测点覆盖：章内、章首、章末、分隔符区间、越界、负数、非数字 */
const probes = [-1, 0, 1, 4, 4.5, 5, 8, 12, 12.9, 13, 20, 22.9, 23, 30, 31, 33, 33.5, 34, 100];
const pairs = probes.map(function (rel) {
  const a = fnOld(rel, parts), b = fnNew(rel, parts);
  return { rel: rel, old: a, neo: b, same: JSON.stringify(a) === JSON.stringify(b) };
});
const bad = pairs.filter(p => !p.same);
t.check('新旧实现逐项等价', bad.length === 0, bad.length ? JSON.stringify(bad) : '');

/* 具体边界语义不能变 */
t.check('章首归属正确', JSON.stringify(fnNew(13, parts)) === JSON.stringify({ idx: 1, off: 0 }));
t.check('章末内容归属正确', JSON.stringify(fnNew(22, parts)) === JSON.stringify({ idx: 1, off: 9 }));
t.check('分隔符区间不归属', fnNew(5, parts) === null && fnNew(23, parts) === null);
t.check('越界返回 null', fnNew(100, parts) === null);
t.check('负数返回 null', fnNew(-1, parts) === null);
t.check('非数字返回 null', fnNew('13', parts) === null && fnNew(null, parts) === null);
t.check('空 parts 返回 null', fnNew(5, []) === null && fnNew(5, null) === null);

/* 空章（len=0）场景：base 仍递增（SEP=8），语义不变 */
const parts2 = [
  { idx: 0, base: 0, len: 0 },
  { idx: 1, base: 8, len: 4 },
  { idx: 2, base: 20, len: 6 },
];
const probes2 = [0, 1, 7, 8, 11, 12, 19, 20, 25, 26];
t.check('含空章也逐项等价', probes2.every(rel => JSON.stringify(fnOld(rel, parts2)) === JSON.stringify(fnNew(rel, parts2))));

/* 证明是二分而非线性：源码含中点计算与左右收缩，不含 for 全扫 */
t.check('实现用二分（中点+收缩）', /Math\.floor\(\(lo \+ hi\) \/ 2\)/.test(fnBlock) && /lo = mid \+ 1|hi = mid/.test(fnBlock), fnBlock.slice(0, 200));
t.check('实现无 for 全扫', !/for \(let p = 0; p < parts\.length/.test(fnBlock));

const ok = t.report('cfi-restore-binary');
if (!ok) process.exit(1);
