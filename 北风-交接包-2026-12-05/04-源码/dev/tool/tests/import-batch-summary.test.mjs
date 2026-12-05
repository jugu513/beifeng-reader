/* 第28轮：批量导入汇总的耗时与大批量提示。
   借鉴 Koodo 用户实测「几千本一次性拖进去会慢、首次入库要等一会儿」。
   真实缺口：047.js 定义了 _t0（整批起始）却从未用于批量汇总——
   多本导入完只报"成功 N 本"，用户不知道等了多久；大批量也无"分批更稳"的提示。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

const s = SRC.indexOf('BF.library.importFiles = async function (files, batchOpts)');
const e = SRC.indexOf('/* 书 id 的唯一生成入口', s);
const blk = SRC.slice(s, e > 0 ? e : s + 12000);

/* ── 耗时：_t0 在汇总里被用上 ── */
const summary = blk.slice(blk.indexOf('} else if (ok || dup || skipped)'), blk.indexOf('else BF.noti.info'));
t.check('耗时: 汇总里计算用时', /Date\.now\(\) - _t0/.test(summary) || /_t0/.test(summary));
t.check('耗时: 用时写进汇总文案', /[用耗]时|秒|elapsed/.test(summary));

/* ── 大批量提示 ── */
t.check('大批量: 有分批提示口径', /分批|50|批量.{0,8}较|较多/.test(summary));

/* ── 不回潮：原有损坏检测还在 ── */
t.check('既有: 重复/跳过/失败分类仍在', /重复跳过/.test(summary) && /跳过/.test(summary) && /失败/.test(summary));
t.check('既有: 格式分布统计仍在', /okFmt/.test(summary));

process.exit(t.report('批量导入汇总（第28轮）') ? 0 : 1);
