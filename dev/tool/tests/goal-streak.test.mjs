/* 阅读目标口径统一回归（轮12）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* 夜间提醒用 todayMin */
const night = SRC.indexOf('const got = BF.goal.todayMin()');
const nightBlk = SRC.slice(night, night + 220);
t.check('夜间提醒用 todayMin（含专注）', /BF\.goal\.todayMin\(\)/.test(nightBlk));
/* 只查代码行（注释里说明「原来读 todayDisplay」不算残留） */
const nightCode = nightBlk.split('\n').filter(function (l) { return !/^\s*(\/\/|\/\*|\*)/.test(l); }).join('\n');
t.check('夜间提醒代码不用 todayDisplay', !/todayDisplay\(\)/.test(nightCode));

/* streak 把今天 pending 计入 */
const st = SRC.indexOf('function streak()');
const stBlk = SRC.slice(st, st + 700);
t.check('streak 今日判断含 pending', /pending\(\) > 0/.test(stBlk));
t.check('历史天仍只读日账', /while \(s\[todayKey\(d\)\] > 0\)/.test(stBlk));

process.exit(t.report('阅读目标口径统一（轮12）') ? 0 : 1);
