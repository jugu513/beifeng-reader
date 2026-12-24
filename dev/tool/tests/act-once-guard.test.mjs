/* BF.act.run 在途锁（第五轮第 1 批 P4）——
   按钮 disable 拦不住菜单 / 命令 / DSL，连点「导出 · 备份 · 导入」会各起一份完整流程。
   这份测试直接把母本里的 BF.act 整段 IIFE 装进桩里跑，锁住：
     ① opts.once 时同一 label 在途 → 第二次返回 false 且 fn 不执行；
     ② 跑完（含失败 / resolve(false)）必须放行，不能把动作永久锁死；
     ③ 不带 once 的照旧并行（AI 分章等可并行动作不受影响）；
     ④ 不同 label 互不干扰。 */
import vm from 'node:vm';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

const a = SRC.indexOf('BF.act = (function () {');
const b = SRC.indexOf('\n})();', a) + 6;
if (a < 0 || b < 6) { console.error('找不到 BF.act 段'); process.exit(2); }
const block = SRC.slice(a, b);

const calls = { jobsBegin: 0, jobsEnd: 0, jobsFail: 0, fail: 0, info: 0 };
const box = {
  console, Promise, Error, String, Object, JSON, Date, setTimeout,
  BF: {
    jobs: {
      begin: () => { calls.jobsBegin++; return 'j' + calls.jobsBegin; },
      end: () => { calls.jobsEnd++; },
      fail: () => { calls.jobsFail++; },
    },
    feedback: { fail: () => { calls.fail++; }, info: () => { calls.info++; } },
    undo: { push: () => {} },
    err: { report: () => {} },
  },
};
vm.createContext(box);
vm.runInContext(block, box);
const act = box.BF.act;

const flush = () => new Promise((r) => setTimeout(r, 0));

/* ① 在途时第二次被挡回 */
let n = 0;
let release;
const first = act.run('导出全部备份', () => { n++; return new Promise((r) => { release = r; }); }, { once: true, job: true });
const second = act.run('导出全部备份', () => { n++; }, { once: true });
t.check('在途时同一 label 第二次返回 false', second === false);
t.check('在途时第二次不执行 fn', n === 1);
release(true);
await flush();
t.check('失败前的成功路径放行（任务芯片收到 end）', calls.jobsEnd >= 1);

/* ② 放行之后可以再跑 */
const third = act.run('导出全部备份', () => { n++; }, { once: true });
t.check('放行后可以再次触发', third !== false && n === 2);
await flush();

/* ③ 抛异常也要放行，不能把动作永久锁死 */
act.run('导入文件', () => { throw new Error('boom'); }, { once: true });
await flush();
const afterThrow = act.run('导入文件', () => 'ok', { once: true });
t.check('fn 抛异常后锁放行（不会永久锁死导入入口）', afterThrow !== false);
await flush();

/* ④ resolve(false)（操作未生效）也放行 */
act.run('导出全部备份', () => Promise.resolve(false), { once: true });
await flush();
const afterFalse = act.run('导出全部备份', () => 'ok', { once: true });
t.check('resolve(false) 后锁放行', afterFalse !== false);
await flush();

/* ⑤ 不带 once：并行照旧 */
let m = 0;
const p1 = act.run('AI 分章', () => { m++; return new Promise(() => {}); });
const p2 = act.run('AI 分章', () => { m++; return new Promise(() => {}); });
t.check('不带 once 的同一 label 照旧并行（不被在途锁误伤）', p1 !== false && p2 !== false && m === 2);

/* ⑥ 不同 label 互不干扰 */
const q1 = act.run('重新分章', () => new Promise(() => {}), { once: true });
const q2 = act.run('立即备份', () => new Promise(() => {}), { once: true });
t.check('不同 label 各自独立在途', q1 !== false && q2 !== false);

/* ⑦ 失败路径仍走 BF.feedback.fail（在途锁不吞掉失败回执）。
   用一个还没被占住的 label：⑥ 里「导出全部备份」的假任务故意永不 resolve，锁仍在。 */
const before = calls.fail;
act.run('清理朗读缓存', () => Promise.reject(new Error('bad')), { once: true });
await flush();
t.check('失败仍报 BF.feedback.fail', calls.fail === before + 1);

/* ⑧ 源码侧：接入点确实是三处（立即备份 / 导出全部备份 / 导入文件） */
t.check('三处命令入口带 once', (SRC.match(/\{ once: true \}/g) || []).length >= 3);
t.check('导出全部备份走 act.run 通道（不再裸调）', /BF\.act\.run\('导出全部备份'/.test(SRC));

process.exit(t.report('BF.act.run 在途锁') ? 0 : 1);
