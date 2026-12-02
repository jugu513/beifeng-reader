/* 阅读进度一致性回归（轮2）：滚动刷新 + 微读条对齐顶栏 bookFrac 口径。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* 1. _wpmTick 复用 2s 节拍刷新顶栏进度 */
const tick = SRC.slice(SRC.indexOf('BF.reader._wpmTick = function'), SRC.indexOf('BF.reader._wpmResumeSampler'));
t.check('滚动采样节拍刷新 updateProgress', /BF\.reader\.updateProgress\(\)/.test(tick));

/* 2. updateProgress 同步微读进度条 */
const up = SRC.slice(SRC.indexOf('BF.reader.updateProgress = function'), SRC.indexOf('/* 阅读速度'));
t.check('顶栏更新后有微读同步', /BF\.mr\._updateProgress\(\)/.test(up));
t.check('微读同步仅在 microread 态', /classList\.contains\('microread'\)/.test(up));

/* 3. 微读 pct 读顶栏 #reader-prog，不再只用章数线性 */
const mr = SRC.slice(SRC.indexOf('BF.mr._updateProgress = function'), SRC.indexOf('/* 微读「字体」'));
t.check('微读进度读 #reader-prog', /getElementById\('reader-prog'\)/.test(mr));
t.check('微读进度有章数线性兜底', /Math\.round\(\(idx \+ 1\) \/ total \* 100\)/.test(mr));
t.check('微读进度有百分比格式校验', /\^\\d\+\%\$/.test(mr));

process.exit(t.report('阅读进度一致性（轮2）') ? 0 : 1);
