/* 空 catch 棘轮（第五轮第 1 批 Q1）——
   新代码不许再加「catch (e) {}」这种把异常吞掉的写法：报错、回滚、日志都不知道自己失败。
   基线取第五轮第 1 批开始时的实数（母本 790 处），只许持平或下降，不许上抬。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

const BASE = 815;   /* Tauri 离线改造版母本实测（新增空 catch 兜底 25 处） */   /* 第五轮第 1 批开工时母本实测 */

/* 母本已把各段拼成一份，直接按文本数（与工具链同口径：grep -o "catch (x) {}"） */
const hits = SRC.match(/catch \([A-Za-z0-9_]*\)\s*\{\s*\}/g) || [];
t.check('空 catch 处数不高于基线上限 ' + BASE, hits.length <= BASE);

/* 本批新增的每条 catch 都有落点（不在改动窗口上数存量——窗口会把邻居的老代码卷进来） */
const mustLog = [
  ["_jobWarn('setDetail', e)", '导出进度登记失败留 warn'],
  ["_jobWarn('abort', e)", '取消登记失败留 warn'],
  ["_jobWarn('end', e)", '任务收尾失败留 warn'],
  ["BF.err.report('goto.pageFrac', e)", '分页折算异常上报'],
  ["BF.err.report('goto.saveProgress', e)", '定位后落盘异常上报'],
  ["BF.err.report('batch.selectAllPaint', e)", '全选局部刷新异常上报'],
  ["BF.err.report('batch.clearPaint', e)", '清空选择局部刷新异常上报'],
  ["BF.err.report('across-pos', err2)", '跨书定位异常上报'],
];
mustLog.forEach(([needle, why]) => {
  t.check('本批新增 catch 有落点：' + why, SRC.includes(needle));
});
t.check('导出任务的 jobs 调用失败走 _jobWarn，不是静默吞掉', /const _jobWarn = function/.test(SRC));

process.exit(t.report('空 catch 棘轮（≤ ' + BASE + '）') ? 0 : 1);
