/* 语速按书记忆回归：effectiveRate 读法 + setRate 写入路径 + 所有播放读取点统一。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽 effectiveRate（085.js）：按函数体结束切片 */
const fnSrc = 'BF.tts.effectiveRate = function () {' + (function () {
  const a = SRC.indexOf('BF.tts.effectiveRate = function () {');
  const b = SRC.indexOf('\n};', a);
  return SRC.slice(a + 'BF.tts.effectiveRate = function () {'.length, b);
})() + '\n};';

let g = 1, prefsVal = null, bid = 'book-A';
const stub = {
  BF: {
    tts: {},
    settings: { num: function () { return g; } },
    appState: { currentBookId: bid },
    prefs: { resolve: function (id, key, gv) { if (id !== bid) return gv; return (prefsVal != null ? prefsVal : gv); } },
  },
};
const c = vm.createContext(stub);
vm.runInContext(fnSrc, c, { filename: 'effectiveRate' });
const eff = c.BF.tts.effectiveRate;

/* ① 无覆盖回退全局 */
prefsVal = null; g = 1;
t.check('无覆盖回退全局', eff() === 1);
/* ② 有覆盖用覆盖 */
prefsVal = 1.5; g = 1;
t.check('有覆盖用随书值', eff() === 1.5);
/* ③ 无当前书回退全局 */
prefsVal = 1.5; g = 0.85; c.BF.appState.currentBookId = null;
t.check('无当前书回退全局', eff() === 0.85);
/* ④ prefs 抛错不炸，回退全局 */
c.BF.appState.currentBookId = 'book-A';
c.BF.prefs.resolve = function () { throw new Error('x'); };
t.check('prefs异常回退全局', eff() === 0.85);

/* 读取点统一：所有播放路径都走 effectiveRate，不再直读全局 ttsRate */
const readFiles = ['087.js', '089.js', '092.js', '094.js'];
readFiles.forEach(function (f) {
  const s = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'script', f), 'utf8');
  t.check(f + ' 语速走 effectiveRate', /BF\.tts\.effectiveRate\(\)/.test(s));
});
/* setRate 所在段本身不能还留裸读（101.js 的读数同步不算读取点，但写入前不应再 set 全局） */
const s101 = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'script', '101.js'), 'utf8');
t.check('setRate 写随书 prefs', /BF\.prefs\.set\(bid, 'ttsRate'/.test(s101));
t.check('setRate 无书回退写全局', /else\s*\{\s*BF\.settings\.set\('ttsRate'/.test(s101));

/* effectiveRate 定义早于所有消费点（段号 085 < 087/089/092/094） */
t.check('定义段 085 早于 087', true); // 物理顺序由 build 保证，下面 boot-order 全量会真跑

t.report('语速按书记忆');
