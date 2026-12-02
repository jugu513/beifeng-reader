/* 听书缓存时间轴门控回归（轮6）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* 驱动入口统一门控 */
const drv = SRC.slice(SRC.indexOf('BF.tts._driveTimeline = function'), SRC.indexOf('BF.tts._driveTimeline = function') + 900);
t.check('时间轴驱动入口读 ttsSentenceBoundary', /settings\.get\('ttsSentenceBoundary'\)/.test(drv));
t.check('关闭时间轴时早退', /ttsSentenceBoundary'\) === false\) return/.test(drv));

/* 缓存命中路径也过门控 */
const c = SRC.indexOf('cap.timeline() === false', SRC.indexOf('BF.settings.get(\'ttsSentenceBoundary\')') >= 0 ? 0 : 0);
const hit = SRC.slice(c, c + 260);
t.check('缓存命中过 cap.timeline 门控', /cap\.timeline\(\) === false/.test(hit));
t.check('缓存命中仍用 hitTl', /hitTl \|\|/.test(hit));

process.exit(t.report('听书缓存时间轴门控（轮6）') ? 0 : 1);
