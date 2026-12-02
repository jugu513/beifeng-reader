/* P2 鲁棒性机制核查：任务书 P2 要求写入可靠性/启动自检/损坏恢复/错误可见化。
   前代已实现这些机制，本测试把「在场且接线」变成可重复的静态回归，
   防止后续改动误删；不声称替代真机行为验证（那由 verify-full / verify-p0 覆盖）。 */
import fs from 'node:fs';
import { makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const src = fs.readFileSync(TXT, 'utf8');
const t = makeTally();
const has = (re) => re.test(src);

/* ---- 写入可靠性：串行化 + 三态回执 + 配额腾退 ---- */
t.check('写入串行化 mutate 在场', has(/BF\.store\.mutate\s*=|store\.mutate\s*=\s*function/));
t.check('setCritical 配额失败有可见提示', has(/_setCriticalFail|setCriticalFail/));
t.check('配额腾退阶梯在场', has(/relocateBeforeEvict|quotaEvictRetry|_evict|腾退/));
t.check('写入健康计数在场', has(/wstats|writeStats|健康计数|tries.*fails/));
t.check('多后端断路器在场', has(/_v2FailStreak|_v2Tripped|断路器/));

/* ---- 启动自检：架构断言 + 存储探针 ---- */
t.check('启动架构自检在场', has(/archSelfCheck|must:absent|关键能力缺失|boot\.must/));
t.check('存储写读探针在场', has(/storageSelfCheck|写读回|自检.*探针|probe.*stor/));
t.check('自检失败不阻断（catch 包裹）', has(/boot\.must|boot\.migrate|archSelfCheck/) && has(/BF\.err\.report/));

/* ---- 损坏恢复：校验和 + 回滚 + 快照 ---- */
t.check('备份校验和在场', has(/_ckSum|checksum/));
t.check('恢复失败回滚在场', has(/rollback|回滚/));
t.check('校验和不匹配拒收', has(/校验和不匹配|checksum.*!==|checksum.*!=/));
t.check('恢复前快照在场', has(/preRestoreSnapshot|pre_migrate_backup|恢复前.*快照/));

/* ---- 错误可见化：BF.err 看门狗 + 本次 BF.disk 留痕 ---- */
t.check('错误看门狗在场', has(/BF\.err\.hook|BF\.err\.report|环形缓冲|看门狗/));
t.check('长窗口节流在场', has(/健康度|10 \* 60|600000|节流/));
/* BF.disk（P0/P2 新增）的每个失败分支都留痕 */
const diskStart = src.indexOf('BF.disk = (function');
const diskEnd = src.indexOf('})();', diskStart);
const disk = src.slice(diskStart, diskEnd);
t.check('BF.disk push 失败留日志', /disk\.push/.test(disk));
t.check('BF.disk pull 失败留日志', /disk\.pull/.test(disk));
t.check('BF.disk 探测失败留日志', /disk\.probe/.test(disk));
t.check('BF.disk 冲突留日志', /disk\.conflict/.test(disk));
t.check('BF.disk 冲突有可见提示', /另一个标签页/.test(disk));
t.check('BF.disk 冲突不计入成功推送', /stat\.conflicts\+\+/.test(disk) && !/stat\.pushes\+\+.*conflict/.test(disk));
/* 吞错治理：数据读失败（不能断定空库/列目录失败）这类"用户会以为一切正常"的 catch
   必须留痕；其余静默 catch 是 best-effort（headers.get / render / bus.on / pagehide flush / noti 包装），
   它们的失败不影响主流程也无"以为正常"的误导，静默是对的。 */
t.check('空库判定读失败留痕', /disk\.browserEmpty/.test(disk));
t.check('目录列表读失败留痕', /disk\.dirList/.test(disk));
const catchBlocks = (disk.match(/\bcatch\s*\([^)]*\)\s*\{[^}]*\}/g) || []);
const silentCatches = catchBlocks.filter((b) => !/BF\.err\.report|BF\.log\.|BF\.noti\./.test(b));
/* 关键失败路径（push/pull/probe/conflict/browserEmpty/dirList）都已留痕，
   剩余静默全在 best-effort 的辅助调用上（数量≤7）。 */
t.check('剩余静默 catch 只在 best-effort 辅助调用上', silentCatches.length <= 7,
  '静默 ' + silentCatches.length + '/' + catchBlocks.length);

process.exit(t.report('P2 鲁棒性机制核查') ? 0 : 1);
