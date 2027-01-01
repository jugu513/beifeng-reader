#!/usr/bin/env node
/* 交付前唯一签字入口 —— 闸门与报告分家（2026-11-23 重建）。
   用法：node tool/selfcheck.mjs [--quick]

   核心机制：
     · 闸门白名单 GATE_WHITELIST —— 只有名单内的检查失败才写 failures[]、才卡签字。
       新增闸门必须先加进白名单（改白名单 = 评审动作，须先验证它真能红、修复后真能绿）。
     · 报告清单 REPORT_TOOLS —— L4 只读诊断工具，退出码非 0 只渲染高亮、不卡签字，
       汇总单列「报告（不卡）」栏提示人工复核。彻底解决"清单冒充闸门"。
     · 每步打印 [GATE]/[REPORT] 角色标签，签字结论只看闸门栏。

   做什么：⓪a build(src→母本)  ⓪b deploy(母本→三份派生物)  ① 四份指纹  ② gate-v2  ③ acceptance  ④ dup-scan
           ⑤ build-check  ⑤b repo-boundary(存储库与发布资产边界)  ⑥ src-gate
           ⑥b layer-gate(方案B分层清单)  ⑦ parity(G21,--strict)
           ⑦b regress(行为回归汇总闸，纯逻辑套组)
           —— 以上闸门（14 道）；⑧ L4 报告工具（不卡）。
           注：能力声明↔代码事实对账不单设闸，已强化进 acceptance 硬闸（新增一条红线判据）。
   退出码：任一【闸门】硬失败 → 1；仅报告红 → 0（签字通过 + 高亮提示）。

   三档用法（2026-11-25 P2 分层减负）：
     · 默认（发布前签字）：全部闸门 + 行为回归完整档 + 12 项报告；
     · --quick（日常迭代）：全部闸门 + 行为回归快组（跳过 retrieval 慢项）+ 跳过报告层；
       适合改完立刻自查，秒级反馈；发布前必须用默认档跑全。
   纪律：新增检查必须先能红（2026-12-11 起无历史快照工具，用临时脏数据验证、验完恢复）；
         本脚本对"指纹不一致/闸门崩/验收红/重复组>0/回归 fail"都真判红。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { ROOT, TXT, HTML, TARGET, TARGET_HTML, GATE_COUNT, PKG } from './patch.mjs';

const md5 = (b) => crypto.createHash('md5').update(b).digest('hex');
const run = (script, args = []) => {
  try {
    const out = execFileSync(process.execPath, [path.join(ROOT, 'tool', script)].concat(args), {
      cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, out };
  } catch (e) {
    return { code: e.status == null ? -1 : e.status, out: String(e.stdout || '') + String(e.stderr || '') };
  }
};

/* ══════════ 闸门白名单（唯一真源 · 改这里即评审） ══════════
   只有下列 id 的失败会写进 failures[]、导致签字失败。
   摘掉任一 id = 把该检查降级为报告（须显式评审 + 留痕 + 先证红）。 */
const GATE_WHITELIST = Object.freeze([
  'build', 'deploy', 'fingerprint', 'gate-v2', 'acceptance', 'dup-scan', 'build-check', 'src-gate', 'layer', 'service-sync', 'parity', 'regress', 'boundary', 'release',
]);
const isGate = (id) => GATE_WHITELIST.includes(id);

/* ══════════ 报告清单（只出数，永不卡签字） ══════════
   退出码非 0 只进 reportWarns 渲染高亮；即使全红，签字仍可通过。 */
const REPORT_TOOLS = [
  { id: 'fact-check', label: '文案对账' },
  { id: 'dead-fn', label: '死函数' },
  { id: 'empty-catch', label: '空 catch' },
  { id: 'scan-comments', label: '注释空洞' },
  { id: 'comment-facts', label: '注释失实' },
  { id: 'aa-skins', label: '皮肤对比度' },
  { id: 'ui-copy-flags', label: 'UI 文案标志' },
  { id: 'ui-strings', label: 'UI 字符串' },
  { id: 'copy-audit', label: '文案审计' },
  { id: 'copy-consistency', label: '文案一致性' },
  { id: 'undeclared-assign', label: '未声明赋值' },
  { id: 'polish-audit', label: '润色审计' },
];
const QUICK = process.argv.includes('--quick');

const lines = [];
const say = (s = '') => { lines.push(s); console.log(s); };
const fails = [];         // 闸门失败 → 卡签字
const reportWarns = [];   // 报告异常 → 只提示
const gateFail = (id, msg) => { if (isGate(id)) fails.push(id + ': ' + msg); else reportWarns.push(id + '(非白名单): ' + msg); };

say('══ 北风 交付前自检 · 唯一签字入口 · ' + new Date().toISOString().slice(0, 19).replace('T', ' ') + ' ══');
say('   node ' + process.version + ' · ' + process.platform + ' ' + process.arch);
say('   闸门白名单：' + GATE_WHITELIST.join(' · '));
say('');

/* ⓪ 先构建母本（真源已反转到 src/）再同步测试输入（P1 · 2026-11-25） */
say('[GATE] 【⓪a 从 src 构建母本 build】');
const bld = run('build.mjs');
bld.out.split('\n').filter(Boolean).forEach((l) => say('  ' + l));
if (bld.code !== 0) gateFail('build', 'src 构建失败（占位符/分段异常）');
say('');
say('[GATE] 【⓪b 发布测试输入 deploy】');
const dep = run('deploy.mjs');
dep.out.split('\n').filter(Boolean).forEach((l) => say('  ' + l));
if (dep.code !== 0) gateFail('deploy', '同步失败');
say('');

/* ① 四份成品指纹（dev 根母本 + 双生 + 仓库根发布两份）
   2026-12-15 副本层收敛：原先审八份（dev 契约六份 + 仓库根发布两份），
   现 work/ 与 pre/target/ 两层已移除，母本唯一，四份即可覆盖全部同步面。 */
const PUB = path.dirname(ROOT);
const files = [
  TXT, HTML,
  path.join(PUB, PKG + '.html'), path.join(PUB, 'index.html'),
];
say('[GATE] 【① 母本指纹】');
const hashes = [];
for (const f of files) {
  if (!fs.existsSync(f)) { say('  ✗ 缺失 ' + path.relative(ROOT, f)); gateFail('fingerprint', '母本缺失'); continue; }
  const b = fs.readFileSync(f);
  const h = md5(b);
  hashes.push(h);
  say('  ' + h + '  ' + path.relative(ROOT, f) + '  (' + (b.toString('utf8').split('\n').length - 1) + ' 行 / ' + b.length + ' B)');
}
const consistent = hashes.length === 4 && hashes.every((h) => h === hashes[0]);
if (consistent) say('  ✓ 四份一致（dev 母本 + 双生 + 仓库根发布 2）');
else { say('  ✗ 四份不一致 —— dev↔仓库根未同步 / html 未重生成'); gateFail('fingerprint', '成品指纹不一致'); }
/* 五处指纹的第五处（2026-12-11 纳入）：根 README 的「# 期望：xxxx 行 / yyyy 字节」。
   此前只有四处 MD5 上闸门、行数靠人工同步，rc7 就漏过一次（停在 rc5 旧值）。
   这里从实际母本 TXT 现算行列与 README 声明比对，不一致即红——隐性纪律显性化。 */
const readmePath = path.join(PUB, 'README.md');
if (fs.existsSync(readmePath)) {
  const rm = fs.readFileSync(readmePath, 'utf8');
  const mLines = rm.match(/期望[：:]\s*(\d+)\s*行\s*\/\s*(\d+)\s*字节/);
  const actualTxt = fs.readFileSync(TXT);
  const aLines = actualTxt.toString('utf8').split('\n').length - 1, aBytes = actualTxt.length;
  if (!mLines) { say('  ✗ README 未找到「期望：N 行 / M 字节」声明'); gateFail('fingerprint', 'README 期望行列声明缺失'); }
  else if (+mLines[1] !== aLines || +mLines[2] !== aBytes) {
    say(`  ✗ README 期望 ${mLines[1]} 行/${mLines[2]} 字节 ≠ 实际 ${aLines} 行/${aBytes} 字节（第五处指纹漏同步）`);
    gateFail('fingerprint', 'README 期望行列与实际母本不符');
  } else say(`  ✓ 第五处指纹：README 期望 ${aLines} 行/${aBytes} 字节 与实际一致`);
} else { say('  ✗ 根 README 缺失，无法核对第五处指纹'); gateFail('fingerprint', '根 README 缺失'); }
say('');

/* ② gate-v2 */
say('[GATE] 【② 闸门 gate-v2】');
const g = run('gate-v2.mjs');
const gSummary = g.out.split('\n').find((l) => /═\s*\d+\/\d+/.test(l)) || '(无汇总行)';
g.out.split('\n').filter((l) => /^\s+(PASS|FAIL)\s/.test(l)).forEach((l) => say('  ' + l.trim()));
say('  ' + (g.code === 0 ? '✓' : '✗') + ' ' + gSummary.trim());
if (g.code !== 0) gateFail('gate-v2', '闸门有 FAIL');
/* 判据数对齐唯一真源 GATE_COUNT（patch.mjs），不再各自写死 19/19 或 18/18——
   此前 ledger 漏改 19/19 就是散落硬编码的代价。gate-v2 文末自身也有一道
   results.length===GATE_COUNT 的自检，这里再卡一道汇总行，双保险。 */
const gateExpect = GATE_COUNT + '/' + GATE_COUNT + ' 通过';
if (!g.out.includes(gateExpect)) { say(`  ⚠ 未见 ${gateExpect}——判据数可能被摘或漏接`); gateFail('gate-v2', '闸门判据数不符'); }
say('');

/* ③ acceptance */
say('[GATE] 【③ 验收 acceptance】');
const a = run('acceptance.mjs');
const aBody = a.out.split('\n');
aBody.filter((l) => /^\s+[✓✗·]/.test(l)).forEach((l) => say('  ' + l.trim()));
const aVerdict = aBody.find((l) => /══ (红线全过|未过)/.test(l)) || '(无结论行)';
say('  ' + (a.code === 0 ? '✓' : '✗') + ' ' + aVerdict.trim());
if (a.code !== 0) gateFail('acceptance', '验收有未过红线');
say('');

/* ④ dup-scan 显式传参 */
say('[GATE] 【④ 重复组 dup-scan（显式传参）】');
const d = run('dup-scan.mjs', ['18', path.relative(ROOT, TARGET)]);
const dHead = d.out.split('\n').find((l) => /^\[输入\]/.test(l)) || '(无输入抬头)';
const dSum = d.out.split('\n').find((l) => /重复组/.test(l)) || '(无结果行)';
say('  ' + dHead.trim());
say('  ' + dSum.trim());
const dMatch = dSum.match(/重复组\s*(\d+)\s*处/);
if (!dMatch) gateFail('dup-scan', 'dup-scan 未产出结果');
else if (Number(dMatch[1]) !== 0) gateFail('dup-scan', '重复组 ' + dMatch[1] + ' 处');
else say('  ✓ 0 处重复组，且抬头确认了实际读取的文件');
say('');

/* ⑤ build-check */
say('[GATE] 【⑤ src 构建一致性 build-check】');
const bc = run('build-check.mjs');
bc.out.split('\n').filter(Boolean).forEach((l) => say('  ' + l.trim()));
if (bc.code !== 0) gateFail('build-check', 'src 构建与母本不一致');
say('');

/* ⑤b 仓库边界 */
say('[GATE] 【⑤b 仓库边界 repo-boundary】');
const rb = run('repo-boundary.mjs');
rb.out.split('\n').filter(Boolean).forEach((l) => say('  ' + l.trim()));
/* 缺 git（exit 2）≠ 边界被破坏：闸门照样卡（不放宽判据，仍计入 fails），
   但文案必须区分「无法核验」与「违规」，否则使用者会去查仓库而不是查环境。 */
if (rb.code === 2) gateFail('boundary', '无法核验：本机缺 git，无法执行 git ls-files（未判违规，也未判通过）');
else if (rb.code !== 0) gateFail('boundary', '存储库与发布资产的边界被破坏');
say('');

/* ⑥ src-gate */
say('[GATE] 【⑥ src 结构闸门 src-gate】');
const sg = run('src-gate.mjs');
sg.out.split('\n').filter(Boolean).forEach((l) => say('  ' + l.trim()));
if (sg.code !== 0) gateFail('src-gate', 'src 结构有幽灵');
say('');

/* ⑥b 方案B 分层清单审计 layer-gate */
say('[GATE] 【⑥b 分层清单 layer-gate（方案B 2b）】');
const lg = run('layer-gate.mjs');
lg.out.split('\n').filter(Boolean).forEach((l) => say('  ' + l.trim()));
if (lg.code !== 0) gateFail('layer', '分层清单与段定义漂移');
say('');

/* ⑥c 内嵌服务同步（A1）：sh / bat 的 Python 内嵌块与 dev/tool/_dataserver_engine.py
   必须与唯一真源 北风服务.py 同哈希（生成方式：node tool/sync-service-embed.mjs）。 */
say('[GATE] 【⑥c 内嵌服务同步 service-sync】');
const ss = run('sync-service-embed.mjs', ['--check']);
ss.out.split('\n').filter(Boolean).forEach((l) => say('  ' + l.trim()));
if (ss.code !== 0) gateFail('service-sync', '启动器内嵌服务与真源 北风服务.py 不同步（运行 node tool/sync-service-embed.mjs）');
say('');

/* ⑦ 契约一致 G21 —— 修完 readerFilter 漂移后升格入硬链（2026-11-23） */
say('[GATE] 【⑦ 契约一致 parity G21（--strict）】');
const pg = run('parity-gate.mjs', ['--strict']);
pg.out.split('\n').filter((l) => /^(✓|✗|⚠|小结：|\[GATE\])/.test(l.trim()) || /处不一致|抽取失败/.test(l)).forEach((l) => say('  ' + l.trim()));
if (pg.code !== 0) gateFail('parity', '同一事实多处声明不一致（readerFilter 漂移已修，若再红必是新引入）');
say('');

/* ⑦b 行为回归汇总闸（P0）—— --quick 下跑快组，其余同 */
say('[GATE] 【⑦b 行为回归 regress（' + (QUICK ? '快组' : '完整档') + '）】');
const rg = run('regress-gate.mjs', QUICK ? ['--quick'] : []);
rg.out.split('\n').filter((l) => /^(行为回归|  (PASS|FAIL)|══)/.test(l)).forEach((l) => say('  ' + l.trim()));
if (rg.code !== 0) gateFail('regress', '行为回归有 fail（纯逻辑内核语义退化）');
say('');

/* ⑦c 发版一致性（指纹/版本/文档引用/资产清单） */
say('[GATE] 【⑦c 发版一致性 check-release】');
const cr = run('check-release.mjs');
cr.out.split('\n').filter((l) => /^(  (ok|FAIL)|结果：|北风 ·)/.test(l)).forEach((l) => say('  ' + l.trim()));
if (cr.code !== 0) gateFail('release', '发版一致性有漏同步（见 check-release.mjs 输出）');
say('');

/* ⑧ L4 报告层 —— 只渲染，退出码非 0 不写 failures */
say('[REPORT] 【⑧ L4 报告工具（不卡签字 · 红项提示人工复核）】' + (QUICK ? ' [--quick 跳过]' : ''));
if (!QUICK) {
  for (const t of REPORT_TOOLS) {
    const r = run(t.id + '.mjs');
    const bad = r.code !== 0;
    // 取一行摘要：优先含小结/结论/合计/通过的行，否则取最后一行非空
    const body = r.out.split('\n').map((l) => l.trim()).filter(Boolean);
    const sum = body.find((l) => /小结|结论|合计|共|通过|处不一致|命中/.test(l)) || body[body.length - 1] || '(无输出)';
    say('  ' + (bad ? '⚠' : '·') + ' [' + t.id + '] ' + t.label + ' → ' + sum.slice(0, 110));
    if (bad) {
      reportWarns.push(t.id + ': 退出码 ' + r.code + ' —— ' + sum.slice(0, 90));
      body.slice(-3).forEach((l) => say('      ' + l.slice(0, 120)));
    }
  }
} else {
  say('  （--quick 已跳过报告层；签字结论不含报告层）');
}
say('');

/* ══════════ 汇总结论 ══════════ */
say('══ 签字结论 ══');
say('  [闸门·卡] ' + (fails.length === 0
  ? GATE_WHITELIST.map((id) => id + '✓').join('  ')
  : '✗ 未过：' + fails.join(' / ')));
say('  [报告·不卡] ' + (reportWarns.length === 0
  ? '全部 ' + REPORT_TOOLS.length + ' 项正常（或 --quick 跳过）'
  : reportWarns.length + ' 项红，仅提示人工复核，不影响签字：' + reportWarns.map((w) => w.split(':')[0]).join(', ')));
if (fails.length === 0) {
  say('  ✓ 签字通过（闸门全绿）——可以交付' + (reportWarns.length ? '；报告层红项请人工过目' : ''));
} else {
  say('  ✗ 未过：' + fails.join(' / '));
  say('  没到就是没到：先修这些闸门，再交付。');
}
process.exitCode = fails.length ? 1 : 0;
