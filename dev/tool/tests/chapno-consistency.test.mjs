/* B2 跨文件一致性：真实章号（伪章不占号）只有一个口径来源 —— BF.library.chapNo / chapTotal（044.js）。
   ① 逻辑：伪章 / 书名扉页 / 无伪章 / 只有元数据缓存四种形态下 chapNo、chapTotal 的取值；
   ② 静态：064/066/075/175 四个展示文件都走 chapNo（不再各自写 (idx + 1)）、063 写回 pseudoHead 缓存。 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from '../patch.mjs';

const SRC = path.join(path.dirname(ROOT), 'dev', 'src', 'script');
const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => {
  if (cond) { t.pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { t.fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

/* —— ① 逻辑：把 044.js 的判据/助手段放进沙箱跑 —— */
const s044 = fs.readFileSync(path.join(SRC, '044.js'), 'utf8');
const cut = s044.indexOf('/* 站点导出的书籍信息块');
const prefix = cut > 0 ? s044.slice(0, cut) : s044;
const sandbox = { BF: { library: {} } };
vm.runInNewContext(prefix, sandbox);
const L = sandbox.BF.library;

ok('044.js 导出 chapNo / chapTotal / pseudoOffset', typeof L.chapNo === 'function' && typeof L.chapTotal === 'function' && typeof L.pseudoOffset === 'function');

/* 「书籍信息」信息块章在 0：openBook 探测后写回 book.infoHead = true */
const T1 = ['书籍信息', '第1章 起', '第2章 承'];
const b1 = { title: '某本书', infoHead: true };
ok('书籍信息章在 0：chapNo(1)=1（第 1 章不再显示成第 2 章）', L.chapNo(1, b1, T1) === 1, 'chapNo(1)=' + L.chapNo(1, b1, T1));
ok('书籍信息章在 0：chapNo(2)=2', L.chapNo(2, b1, T1) === 2);
ok('书籍信息章在 0：chapTotal(3)=2（共 2 章，不是 3 章）', L.chapTotal(3, b1, T1) === 2, 'chapTotal=' + L.chapTotal(3, b1, T1));

/* 扉页章（标题命中 TITLEPAGE_MARKS）：字面判据，不需要缓存 */
const T1b = ['正文', '第1章 起', '第2章 承'];
ok('扉页章在 0（首章「正文」）：同样扣 1', L.pseudoOffset(T1b, { title: '某本书' }) === 1 && L.chapNo(1, { title: '某本书' }, T1b) === 1);

const T2 = ['我的书', '第1章 甲', '第2章 乙'];
ok('书名扉页（首章 = 书名）：同样扣 1', L.pseudoOffset(T2, { title: '我的书' }) === 1 && L.chapNo(1, { title: '我的书' }, T2) === 1);

const T3 = ['第1章 甲', '第2章 乙'];
ok('无伪章：chapNo(0)=1 / chapNo(1)=2 / chapTotal(2)=2', L.chapNo(0, { title: '我的书' }, T3) === 1 && L.chapNo(1, { title: '我的书' }, T3) === 2 && L.chapTotal(2, { title: '我的书' }, T3) === 2);
ok('正常首章「第1章」不被误判为伪章', L.pseudoOffset(T3, { title: '我的书' }) === 0);

ok('读不到章标题时退回书籍元数据 pseudoHead / infoHead 缓存', L.chapNo(3, { title: 'x', pseudoHead: true }) === 3 && L.chapTotal(10, { title: 'x', pseudoHead: true }) === 9 && L.chapNo(2, { title: 'x', infoHead: true }) === 2);
ok('无缓存无标题：按未偏移处理（不凭空扣 1）', L.chapNo(0, { title: 'x' }) === 1 && L.chapTotal(5, { title: 'x' }) === 5);
ok('伪章自身 idx=0：chapNo 钳到 1（不会出现第 0 章）', L.chapNo(0, b1, T1) === 1);

/* —— ② 静态：四个展示文件都走同一口径 —— */
for (const f of ['064.js', '066.js', '075.js', '175.js']) {
  const s = fs.readFileSync(path.join(SRC, f), 'utf8');
  ok(f + ' 引用 BF.library.chapNo', s.includes('BF.library.chapNo('));
}
const s063 = fs.readFileSync(path.join(SRC, '063.js'), 'utf8');
ok('063.js 把伪章/信息块判定写回书籍元数据（pseudoHead / infoHead）', s063.includes('pseudoHead = _isPseudo') && s063.includes('x.pseudoHead') && s063.includes('x.infoHead = _isInfo'));
const s066 = fs.readFileSync(path.join(SRC, '066.js'), 'utf8');
ok('066.js 章号条不再直接写 (idx + 1) 作章号', !s066.includes("chap.textContent = '第 ' + (idx + 1)") && !s066.includes("chap.textContent = (idx + 1) + ' / '"));
const s064 = fs.readFileSync(path.join(SRC, '064.js'), 'utf8');
ok('064.js 章标题兜底不再直接写 (idx + 1)', !/return .*'\\u7b2c' \\+ \\(idx \\+ 1\\) \\+ '章'/.test(s064));
console.log('B2 章号口径一致性：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
