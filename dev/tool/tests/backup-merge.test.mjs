/* 合并恢复判据（只读母本，不改产品）。
   只并 UGC 白名单，设置与安全键不跨机；同 id 保留本机书、笔记取新、日账取大、
   进度取 lastRead 新者；同一包导两次结果不变。 */
import vm from 'node:vm';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);
const A = src.indexOf('const MERGE_ARR_LOCAL =');
const B = src.indexOf('async function mergeApply(bk)', A);
if (A < 0 || B < 0) { console.error('找不到合并规则段（母本结构变了？）'); process.exit(2); }
const K = {
  BOOKS_META: 'books_meta', TRASH: 'trash', BOOKMARKS: 'bookmarks', HIGHLIGHTS: 'highlights',
  NOTES: 'notes', VOCAB: 'vocab', AI_SESSIONS: 'ai_sessions', AI_ASK_SESSIONS: 'ai_ask_sessions',
  DAILY: 'daily', FOCUS_DAILY: 'focus_daily', BOOK_TIME: 'book_time', READING_STATE: 'reading_state',
};
const BF = { store: { K } };
const sandbox = { BF, console, Math, Number, String, Array, Object, JSON, Map, Set };
vm.createContext(sandbox);
sandbox.BF = BF;
vm.runInContext(src.slice(A, B) + '\nthis.__merge = mergeData;', sandbox);
const merge = sandbox.__merge;

const cur = {
  settings: { theme: 'dark', aiApiKey: 'local-key' },
  books_meta: [{ id: 'b1', title: '本机书' }],
  notes: [{ id: 'n1', text: '本机旧', updatedAt: 100 }, { id: 'n2', text: '本机独有', updatedAt: 100 }],
  daily: { '2027-01-01': 600, '2027-01-02': 120 },
  reading_state: { b1: { currentChapter: 3, lastRead: 500 } },
};
const inc = {
  settings: { theme: 'light', aiApiKey: 'other-key' },
  books_meta: [{ id: 'b1', title: '备份书' }, { id: 'b2', title: '备份独有' }],
  notes: [{ id: 'n1', text: '备份新', updatedAt: 200 }, { id: 'n3', text: '备份独有', updatedAt: 150 }],
  daily: { '2027-01-01': 300, '2027-01-03': 900 },
  reading_state: { b1: { currentChapter: 9, lastRead: 100 }, b2: { currentChapter: 1, lastRead: 800 } },
};
const once = merge(cur, inc);
const twice = merge(once, inc);
ok('幂等：同包导两次结果不变', JSON.stringify(once) === JSON.stringify(twice));
ok('设置与密钥不并入', once.settings.aiApiKey === 'local-key' && once.settings.theme === 'dark');
ok('同 id 书保留本机', once.books_meta.find((x) => x.id === 'b1').title === '本机书');
ok('补入备份独有书', once.books_meta.some((x) => x.id === 'b2'));
ok('同 id 笔记取新', once.notes.find((x) => x.id === 'n1').text === '备份新');
ok('双方独有笔记都在', once.notes.some((x) => x.id === 'n2') && once.notes.some((x) => x.id === 'n3'));
ok('日账取较大值', once.daily['2027-01-01'] === 600 && once.daily['2027-01-03'] === 900);
ok('进度取 lastRead 新者', once.reading_state.b1.currentChapter === 3 && once.reading_state.b2.currentChapter === 1);
ok('不修改原对象', cur.books_meta.length === 1 && cur.notes.length === 2);

console.log('  ' + pass + ' pass / ' + fail + ' fail');
process.exit(fail ? 1 : 0);
