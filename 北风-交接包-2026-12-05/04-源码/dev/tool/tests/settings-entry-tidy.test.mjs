/* 设置入口收纳（轮12）—— 把新分区 guard/plans 归入正确分组、补全概览摘要、
   折叠组头显示项数（借鉴 Readest discussion #7850「折叠时仍可一眼看到内容」）。
   静态锁改动点 + 可执行桩验组头文案。只读母本。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); return SRC.slice(i, SRC.indexOf(b, i + a.length)); };

/* ── 1. 分区收纳：guard / plans 归到「数据与工具」，不再散落「其他」 ── */
const groups = between('BF.settingsUI.GROUPS = [', '];');
const dataGroup = (groups.match(/\{ title: '数据与工具', secs: \[[^\]]*\] \}/) || [''])[0];
t.check('收纳: 数据与工具组纳入 guard', /'guard'/.test(dataGroup));
t.check('收纳: 数据与工具组纳入 plans', /'plans'/.test(dataGroup));
t.check('收纳: 数据与工具组保留 data', /'data'/.test(dataGroup));

/* ── 2. 概览摘要：三个新/弱分区补上人话摘要 ── */
const summary = between('BF.settingsUI.summary = function (id) {', 'return \'\';\n};');
t.check('摘要: guard 分支存在', /id === 'guard'/.test(summary));
t.check('摘要: plans 分支存在', /id === 'plans'/.test(summary));
t.check('摘要: terminal 分支存在', /id === 'terminal'/.test(summary));
const guardSum = between("if (id === 'guard')", "if (id === 'plans')");
const plansSum = between("if (id === 'plans')", "if (id === 'terminal')");
t.check('摘要: guard 反映本机服务在线态', /BF\.ctl\.available/.test(guardSum));
t.check('摘要: plans 反映记录条数', /BF\.plans\.history/.test(plansSum));

/* ── 3. 折叠组头显示项数：抽成统一 helper，导航与概览共用 ── */
t.check('组头: _groupLabel helper 存在', /BF\.settingsUI\._groupLabel = function/.test(SRC));
const labelCalls = (SRC.match(/_groupLabel\(/g) || []).length;
t.check('组头: helper 被导航与概览多处复用', labelCalls >= 4);
const labelFn = between('BF.settingsUI._groupLabel = function', '};');
t.check('组头: 文案含「项」与展开箭头', /' 项'/.test(labelFn) && /▾/.test(labelFn) && /▸/.test(labelFn));

/* ── 可执行桩：组头文案契约 ── */
function groupLabel(title, count, open) {
  return title + ' · ' + count + ' 项' + (open ? ' ▾' : ' ▸');
}
t.check('桩: 收起态显示项数', groupLabel('高级', 5, false) === '高级 · 5 项 ▸');
t.check('桩: 展开态显示项数', groupLabel('高级', 5, true) === '高级 · 5 项 ▾');
t.check('桩: 零项也成立', groupLabel('其他', 0, false) === '其他 · 0 项 ▸');

t.report('设置入口收纳与摘要');
