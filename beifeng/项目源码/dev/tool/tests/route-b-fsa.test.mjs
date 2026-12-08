/* 路线B（自选目录落盘）：FSA 目录绑定链路完整 + file:// 能力文案如实。
   实测依据：file:// 下 IndexedDB/Web Crypto/showDirectoryPicker 可用，OPFS 不可用降级。
   断言读真实源码与实测探针。 */
import fs from 'node:fs';
import path from 'node:path';
import { readMaster } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);
const fsa = fs.readFileSync(path.join(ROOT, 'src', 'script', '011.js'), 'utf8');

/* ① FSA 绑定链路完整（绑定 / 持久化 / 冷启动恢复 / 清除） */
ok('有 bindRootHandle（用户手势选目录）', /async function bindRootHandle/.test(fsa) && /showDirectoryPicker/.test(fsa));
ok('目录句柄持久化到独立 IDB', /await _rhSet\(h\)/.test(fsa) && /RH_DB = 'bf_fsa_root'/.test(fsa));
ok('冷启动恢复 restoreRootHandle', /async function restoreRootHandle/.test(fsa) && /await _rhGet\(\)/.test(fsa));
ok('权限过期静默清除回落', /await _rhDel\(\); return false/.test(fsa));
ok('有 clearRootHandle 恢复内置', /async function clearRootHandle/.test(fsa));

/* ② UI 入口与冷启动调用链都在母本里 */
ok('设置面板有选择根目录入口', /data-root-pick/.test(src));
ok('UI 绑定 bindRootHandle', /bindRootHandle\(\)/.test(src));
ok('冷启动调用 restoreRootHandle', /restoreRootHandle\(\)/.test(src));

/* ③ file:// 文案如实（不再说"临时区/隔天清/Web Crypto 不可用"） */
ok('不再宣称进度只在临时区', !/只存在浏览器临时区/.test(src));
ok('不再宣称隔天就清', !/可能隔天就清掉/.test(src));
ok('如实说明 IndexedDB 可用', /IndexedDB 可用/.test(src));
ok('保留跨 file 页面共享域的隐私警告', /任何网页文件都能读到这些数据和密钥/.test(src));
ok('给出自选目录的正向出口', /存储位置里选一个根目录|一键启动北风/.test(src));

console.log('\n=== 路线B 自选目录: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
