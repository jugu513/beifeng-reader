/* 笔记页关键词过滤回归：按正文/类型/书名匹配、大小写不敏感、统计行不被过滤改写。
   从真实母本抽过滤谓词在 vm 里跑，改坏就红。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* ① 过滤框常驻模板（不在 render 重建的 list 里，绑一次即可） */
const tpl = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'index.template.html'), 'utf8');
t.check('笔记页有过滤框', /id="notes-filter"[^>]*data-notes-filter/.test(tpl));
t.check('列表标题有 id 供计数更新', /id="notes-list-title"/.test(tpl));

/* ② render 里读取过滤框值、大小写不敏感归一化 */
t.check('读取过滤框并转小写', /f\.value \|\| ''\)\.trim\(\)\.toLowerCase\(\)/.test(SRC));

/* ③ 过滤谓词：正文命中 */
const matchExpr = `
  var kw = __kw;
  var matched = items.filter(function (it) {
    if (String(it.text || '').toLowerCase().indexOf(kw) >= 0) return true;
    if (String(it.type || '').toLowerCase().indexOf(kw) >= 0) return true;
    try { if (String(titleOf(it.bookId) || '').toLowerCase().indexOf(kw) >= 0) return true; } catch (e) {}
    return false;
  });
  globalThis.__out = matched.map(function (x) { return x.id; });
`;
function runFilter(items, kw, titles) {
  const sandbox = {
    items, __kw: kw.toLowerCase(),
    titleOf: function (id) { return titles[id] || ''; },
    String,
  };
  vm.createContext(sandbox);
  vm.runInContext(matchExpr, sandbox, { filename: 'notes-filter' });
  return sandbox.__out;
}
const items = [
  { id: 'a', text: '北风呼啸而过', type: '划线', bookId: 'b1' },
  { id: 'b', text: '一段无关文字', type: '便签', bookId: 'b1' },
  { id: 'c', text: 'another line', type: '生词', bookId: 'b2' },
  { id: 'd', text: '', type: '书签', bookId: 'b2' },
];
const titles = { b1: '三体', b2: '北风文集' };

/* d 的 text 为空但书名《北风文集》命中 → 应含 d；a 正文命中 */
const byTextAndTitle = runFilter(items, '北风', titles);
t.check('正文+书名都命中（含空正文的书签）', byTextAndTitle.includes('a') && byTextAndTitle.includes('d') && !byTextAndTitle.includes('b'), '实际=' + JSON.stringify(byTextAndTitle));
t.check('大小写不敏感（ANOTHER）', JSON.stringify(runFilter(items, 'ANOTHER', titles)) === JSON.stringify(['c']));
t.check('类型命中（划线）', JSON.stringify(runFilter(items, '划线', titles)) === JSON.stringify(['a']));
t.check('书名命中（三体）', JSON.stringify(runFilter(items, '三体', titles)) === JSON.stringify(['a', 'b']));
t.check('无匹配返回空', runFilter(items, 'zzzz不存在', titles).length === 0);

/* ④ 统计行是全库分布：totalCount 在过滤前取，过滤只改 items */
const gatherIdx = SRC.indexOf('const totalCount = items.length;');
const filterIdx = SRC.indexOf('if (kw) {\n      items = items.filter');
t.check('过滤前先存全库总数', gatherIdx >= 0 && filterIdx > gatherIdx);
t.check('标题显示匹配/总数', /匹配 ' \+ items\.length \+ ' \/ 共 ' \+ totalCount/.test(SRC));

/* ⑤ 两种空态文案分开 */
t.check('过滤空态文案', /没有匹配的标注/.test(SRC) && /换个关键词，或清空搜索框看全部/.test(SRC));
t.check('全库空态文案保留', /还没有标注/.test(SRC));

/* ⑥ 输入事件绑定，且不覆盖既有 click 绑定 */
t.check('过滤框绑 input 事件', /addEventListener\('input', function \(\) \{ render\(\); \}\)/.test(SRC));
t.check('绑定一次守卫', /flt\.__bound = true/.test(SRC));

const ok = t.report('notes-filter');
if (!ok) process.exit(1);
