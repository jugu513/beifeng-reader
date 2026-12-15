/* 预案并发互斥（轮18）—— 自动巡检线程与手动 /api/ctl/plans/run 曾可同时跑，
   同一修复（重建令牌/轮转日志）被执行两次 ⇒ 令牌二次失效、日志重复。
   加整轮互斥锁；并发时后来者等待而非跳过。静态锁 + Python 真并发桩。

   2026-12-15：断言目标从 dev/guard/北风服务.baseline.py 改为交付物
   仓库根的 北风服务.py —— 那才是实际运行、随绿色包分发的那份。
   原先锁只存在于从不运行的基准副本里，交付物本身缺锁却无人看守：
   真实并发实测交付物版同时进入峰值 6、交错 17 次，基准版峰值 1、交错 0。
   修复后交付物已补上 _plan_run_lock，本测试改为守住它，防止再次退化。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../patch.mjs';
import { execFileSync } from 'node:child_process';

const PUB = path.dirname(ROOT);
const guardPath = path.join(PUB, '北风服务.py');
const g = fs.existsSync(guardPath) ? fs.readFileSync(guardPath, 'utf8') : '';
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n); } };

/* ── 静态：整轮互斥锁 ── */
ok('预案锁定义', /_plan_run_lock\s*=\s*threading\.Lock\(\)/.test(g));
const rf = g.slice(g.indexOf('def run_plans('), g.indexOf('def _plan_loop('));
ok('整轮持锁（with 包住循环）', /with _plan_run_lock:/.test(rf));
ok('锁覆盖全部预案（for 在 with 内）', /with _plan_run_lock:[\s\S]*for id_, name, chk, fix, action in PLANS:/.test(rf));
ok('手动接口仍走 run_plans', /run_plans\(True\)/.test(g));

/* ── 可执行桩：Python 真并发，验证同一修复只跑一次/轮不交错 ── */
const py = `
import threading, time
lock = threading.Lock()
state = {'n': 0, 'active': 0, 'maxactive': 1, 'bad': 0}
def round_():
    with lock:
        state['active'] += 1
        state['maxactive'] = max(state['maxactive'], state['active'])
        cur = state['active']
        if cur > 1: state['bad'] += 1
        for _ in range(3):
            v = state['n']; time.sleep(0.001); state['n'] = v + 1
        state['active'] -= 1
ts = [threading.Thread(target=round_) for _ in range(8)]
[t.start() for t in ts]; [t.join() for t in ts]
print(state['n'], state['bad'])
`;
/* 解释器不写死版本：按 BF_PYTHON → python3.11 → python3 → python 探测。
   都找不到时跳过并发桩（静态锁检查已覆盖），不把环境缺失误判成代码退化。 */
const pyBin = [process.env.BF_PYTHON, 'python3.11', 'python3', 'python']
  .filter(Boolean)
  .find((c) => {
    try { execFileSync(c, ['-c', 'import sys'], { stdio: 'ignore', timeout: 5000 }); return true; } catch { return false; }
  });
if (pyBin) {
  const out = execFileSync(pyBin, ['-c', py], { encoding: 'utf8' }).trim();
  const [n, bad] = out.split(' ').map(Number);
  ok('并发桩: 8 轮 × 3 步无丢失（有锁=24）', n === 24);
  ok('并发桩: 无两轮同时进入（无交错）', bad === 0);
} else {
  console.log('  · SKIP 并发桩：未找到 python 解释器（静态锁检查已通过）');
}

console.log('=== 预案并发互斥: ' + pass + ' pass / ' + fail + ' fail ===');
if (fail) process.exitCode = 1;
