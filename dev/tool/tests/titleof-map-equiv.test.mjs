/* titleOf 线性查找 → Map 查表的等价性证明：新旧实现在同一组数据上输出必须逐项一致。
   从真实母本抽新实现，与旧实现并在 vm 里比对，改坏就红。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽取新的 titleOf 及其 Map 预处理（在 _gather 内） */
const mapStart = 'const _titleById = new Map();';
const mapEnd = 'const items = [];';
const newBlock = SRC.slice(SRC.indexOf(mapStart, SRC.indexOf('function _gather()')), SRC.indexOf(mapEnd, SRC.indexOf(mapStart, SRC.indexOf('function _gather()'))));
t.check('抽到 Map 预处理块', /_titleById\.set/.test(newBlock), 'block=' + newBlock.slice(0, 80));

/* 在 vm 里同时定义新实现与旧实现，给定 books 后比对 titleOf 的输出 */
const harness = `
  var books = __books;
  ${newBlock}
  var oldTitleOf = function (bid) {
    var b = books.find(function (x) { return x && x.id === bid; });
    return (b && b.title) || '（未知书）';
  };
  var newTitleOf = function (bid) {
    var v = _titleById.get(bid);
    return v || '（未知书）';
  };
  var probes = __probes;
  globalThis.__pairs = probes.map(function (bid) {
    return [oldTitleOf(bid), newTitleOf(bid)];
  });
`;
function compare(books, probes) {
  const sandbox = { __books: books, __probes: probes, Map };
  vm.createContext(sandbox);
  vm.runInContext(harness, sandbox, { filename: 'titleof-equiv' });
  return sandbox.__pairs;
}

/* ① 正常场景：多本书、重复 id（首个胜出）、缺失 id */
const books = [
  { id: 'a', title: '三体' },
  { id: 'b', title: '北风' },
  { id: 'a', title: '三体·重复条目' },   // 重复 id，find 取第一个「三体」
  { id: 'c', title: '' },                  // 空标题，应回退
  { id: 'd', title: 0 },                   // 假值标题，应回退
];
const probes = ['a', 'b', 'c', 'd', '不存在', undefined, null];
const pairs = compare(books, probes);
const allEqual = pairs.every(function (p) { return p[0] === p[1]; });
t.check('新旧实现逐项等价', allEqual, JSON.stringify(pairs));
t.check('重复 id 取第一个', pairs[0][1] === '三体', 'a→' + pairs[0][1]);
t.check('空标题回退', pairs[2][1] === '（未知书）');
t.check('假值标题回退', pairs[3][1] === '（未知书）');
t.check('未关联 id 回退', pairs[4][1] === '（未知书）' && pairs[5][1] === '（未知书）');

/* ② 空书库 */
const emptyPairs = compare([], ['a', undefined]);
t.check('空库也逐项等价', emptyPairs.every(p => p[0] === p[1]), JSON.stringify(emptyPairs));

/* ③ 证明是查表而非线性：源码里 titleOf 内不再出现 books.find */
const tofIdx = SRC.indexOf('const titleOf = function (bid) {', SRC.indexOf('function _gather()'));
const tofBody = SRC.slice(tofIdx, SRC.indexOf('};', tofIdx) + 2);
t.check('titleOf 内无线性 find', !/find\(/.test(tofBody), tofBody);
t.check('titleOf 走 Map.get', /_titleById\.get\(bid\)/.test(tofBody));

/* ④ 渲染热路径确实调用 titleOf（优化的价值前提） */
t.check('渲染每条标注调 titleOf', /_shown\.map\(function \(it\) \{ return _row\(it, _idxOf\.get\(it\), _d\.titleOf\(it\.bookId\)\)/.test(SRC));

const ok = t.report('titleof-map-equiv');
if (!ok) process.exit(1);
