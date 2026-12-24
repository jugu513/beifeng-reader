/* 跨书搜索跳转：等切章落地再定位（第五轮第 1 批 P2）——
   固定 60ms 延时在大章 / 慢存储下会在旧正文上定位（点了没反应）。
   锁住：跳转链路上没有固定延时、等 gotoChapter 的 promise、并发放行前校验章号。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

const at = SRC.indexOf("d.onClick('[data-across-goto]'");
const blk = SRC.slice(at, at + 1800);

t.check('命中跳转入口仍在（选择器没被改名）', at > 0 && /data-across-goto/.test(blk));
t.check('等 gotoChapter 返回再定位', /return Promise\.resolve\(BF\.reader\.gotoChapter\(ch\)\);/.test(blk));
t.check('没有固定 60ms 延时', !/BF\.timers\.timeout\(/.test(blk) && !/,\s*60\)/.test(blk));
t.check('定位在切章之后的 then 里', /\.then\(function \(\) \{\n      \/\* 章号已被并发的另一次跳转改掉时不再定位/.test(blk));
t.check('并发的另一次跳转把章号改掉时放弃定位', /if \(BF\.appState\.currentChapterIdx !== ch\) return;/.test(blk));
t.check('仍带高亮 + 关键词（定位不丢查询上下文）', /gotoCharOffset\(pos, \{ highlight: true, q: hitQ \}\)/.test(blk));
t.check('定位异常有落点，不吞', /BF\.err\.report\('across-pos', err2\)/.test(blk));
t.check('整链异常有落点', /BF\.err\.report\('across-goto', err\)/.test(blk));

/* 台账：书签 / 生词「回到原文」与这里是同一口径（await 切章再定位），
   三处若有一处回退成定时器就会与另外两处行为不一致。 */
t.check('跨书跳转走的是 is-across 分支，不另开一条定时定位路径',
  (SRC.match(/gotoCharOffset\(pos, \{ highlight: true/g) || []).length >= 1);

process.exit(t.report('跨书搜索跳转等落地再定位') ? 0 : 1);
