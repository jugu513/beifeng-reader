/* 第四阶段闸门：三引擎入站 Host/Origin 一致性、SSRF 整数写法完备性、
   按字数分章的兜底阈值、CSS 片段结构。都是「改坏不冒烟」的静默风险。 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { makeTally } from '../harness.mjs';

const require = createRequire(import.meta.url);
const t = makeTally();
const rd = p => fs.readFileSync(new URL('../../../' + p, import.meta.url), 'utf8');
const py = rd('北风服务.py');
const core = rd('dev/tool/_dataserver_core.cjs');
const bat = rd('启动北风.bat');
const ssrf = require('../_ssrf.cjs');
const ch = rd('dev/src/script/044.js');

/* —— A1：三引擎同一套入站闸门 —— */
for (const [name, src] of [['Python', py], ['Node', core], ['PS', bat]]) {
  t.check(`${name} 有 forbidden host 分支`, /forbidden host/.test(src));
  t.check(`${name} 有 forbidden origin 分支`, /forbidden origin/.test(src));
  t.check(`${name} 白名单含 127.0.0.1 与 ::1`, /127\.0\.0\.1/.test(src) && /::1/.test(src));
}
t.check('Node 闸门挂在 handler 入口', /return async function handler\(req, res\) \{\s*\n\s*if \(!guard\(req, res\)\) return;/.test(core));
t.check('PS 闸门在 /api/boot 路由之前', bat.indexOf('forbidden host') > 0 && bat.indexOf('forbidden host') < bat.indexOf("if ($p -eq '/api/boot')"));
t.check('Node 响应带 nosniff/frame', /x-frame-options/.test(core) && /nosniff/.test(core));

/* —— A2：单段 32 位整数写法 —— */
for (const h of ['0x7f000001', '2130706433', '017700000001']) {
  t.check('SSRF 拦 ' + h, ssrf.ipBlocked(h).blocked === true);
}
for (const h of ['0x08080808', '134744072', '1.1.1.1']) {
  t.check('SSRF 放 ' + h, ssrf.ipBlocked(h).blocked === false);
}

/* —— B5：29 万字切 6 章是设计（5 万字兜底），不是 bug —— */
t.check('按字数分章默认 50000', /chapterWordCount: 50000/.test(rd('dev/src/script/024.js')));
t.check('分章正则不含「段」（不把「这是第N段」当章头）', !/\[章节回卷集部篇话幕段\]/.test(ch));

/* —— F2：CSS 片段 `</style>` 之后不得再有内容 —— */
for (let i = 1; i <= 9; i++) {
  const name = `dev/src/styles/0${i}.css`;
  const s = rd(name);
  const j = s.lastIndexOf('</style>');
  t.check(`${name} 尾干净`, j >= 0 && s.slice(j + 8).trim() === '');
}

process.exit(t.report('阶段四加固闸门') ? 0 : 1);