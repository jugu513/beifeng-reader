/* 动态键名单一来源 + 章节缓存上限（第五轮第 1 批 P1/Q1）——
   ① 'chap_' / 'body_ls:' / 'body:' 这类带 id 的键只在 BF.store 的构造函数里拼；
   ② 预取缓存的 LRU 上限只有 BF.CONFIG.CHAPTER_CACHE_MAX 一处；
   ③ 构造函数本身的语义（键长成什么样）用桩求值钉住。 */
import vm from 'node:vm';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* —— ① 键名只在构造函数里手拼 —— */
/* 取构造函数定义段（013.js 的 BF.store 内部），段外的调用点不得再出现手拼。 */
const defA = SRC.indexOf('function chapId(bookId, idx)');
const defB = SRC.indexOf('function bodyLsKey(bookId)', defA);
t.check('五个构造函数齐备（chapId/chapLsKey/chapLsPrefix/bodyId/bodyLsKey）',
  ['function chapId(bookId, idx)', 'function chapLsKey(bookId, idx)', 'function chapLsPrefix(bookId)', 'function bodyId(bookId)', 'function bodyLsKey(bookId)']
    .every((s) => SRC.includes(s)) && defA > 0 && defB > defA);
t.check('构造函数挂到 BF.store 出口（调用点才够得着）',
  /chapId, chapLsKey, chapLsPrefix, bodyId, bodyLsKey,/.test(SRC) || /chapId:/.test(SRC));

/* 去掉注释再数：删书清理那段代码的注释里留着旧写法 `lsRemove('chap_'+id+'_'+i)`
   作为历史说明（「这里原本是固定次数循环」），注释不是调用点。 */
const strip = SRC.replace(SRC.slice(defA, SRC.indexOf('return {', defB)), '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
const stray = [
  /['"]chap_['"]\s*\+/,
  /['"]body_ls:['"]\s*\+/,
  /['"]body:['"]\s*\+/,
];
let strayHits = 0;
for (const re of stray) {
  const m = strip.match(new RegExp(re.source, 'g'));
  if (m) strayHits += m.length;
}
t.check('构造函数之外没有手拼 chap_/body_ls:/body: 键', strayHits === 0);
t.check('按书枚举用前缀构造，不写死 chap_', /BF\.store\.chapLsPrefix\(id\)/.test(SRC));

/* 预取缓存键也走 chapId（内存键与 IDB 主键同形，两处一旦各拼一处就会错位） */
t.check('预取缓存键用 BF.store.chapId', /const key = BF\.store\.chapId\(b\.id, idx\)/.test(SRC)
  && /const key = BF\.store\.chapId\(book\.id, idx\)/.test(SRC)
  && /BF\.reader\.__prefetchPut\(BF\.store\.chapId\(b\.id, idx\)/.test(SRC));

/* —— ② 缓存上限单一口径 —— */
const capM = SRC.match(/CHAPTER_CACHE_MAX:\s*(\d+)/);
t.check('BF.CONFIG.CHAPTER_CACHE_MAX 有定义', !!capM);
const CAP = capM ? Number(capM[1]) : 9;
t.check('LRU 淘汰判据引用常量，不写字面量', new RegExp('__prefetchOrder\\.length > BF\\.CONFIG\\.CHAPTER_CACHE_MAX').test(SRC));
t.check('源码里没有第二个「> 9」式的字面量上限', !/__prefetchOrder\.length > 9\b/.test(SRC));

/* —— ③ 语义：桩里求值构造函数 —— */
const fnSrc = SRC.slice(defA, SRC.indexOf('return {', defB));
const box = { console, String };
vm.createContext(box);
vm.runInContext(fnSrc + '\nglobalThis.__k = {chapId, chapLsKey, chapLsPrefix, bodyId, bodyLsKey};', box);
const K = box.__k;
t.check('chapId = 书id_章序（IDB 主键 / 预取键）', K.chapId('bk1', 7) === 'bk1_7');
t.check('chapLsKey = chap_书id_章序', K.chapLsKey('bk1', 7) === 'chap_bk1_7');
t.check('chapLsPrefix 是 chapLsKey 的前缀（枚举能对上落盘的键）', K.chapLsKey('bk1', 7).startsWith(K.chapLsPrefix('bk1')));
t.check('bodyId = body:书id', K.bodyId('bk1') === 'body:bk1');
t.check('bodyLsKey = body_ls:书id', K.bodyLsKey('bk1') === 'body_ls:bk1');
t.check('书 id 里有下划线也不会串键（前缀 + 全量 id 可反向切出）', K.chapLsKey('b_k', 1) === 'chap_b_k_1');
t.check('LRU 上限与常量值一致（写死的断言跟着常量走）', CAP >= 2 && CAP <= 64);

process.exit(t.report('动态键名单一来源与缓存上限') ? 0 : 1);
