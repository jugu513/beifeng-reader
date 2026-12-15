/* 自动预案体系：用户要的「预案自动执行、多种预案」。
   守护服务侧（Python）：巡检线程 + 多种预案 + 留痕 + 控制接口，断言读真实脚本。
   浏览器侧（母本）：BF.plans 登记已有自愈能力，统一 detect→run→留痕，用户可见面板。 */
import fs from 'node:fs';
import path from 'node:path';
import { readMaster } from '../harness.mjs';
import { ROOT, TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const PUB = path.dirname(ROOT);
const g = fs.readFileSync(path.join(PUB, 'dev', 'guard', '北风服务.baseline.py'), 'utf8');
const src = readMaster(TXT);

/* ① 守护服务：自动巡检线程常驻 */
ok('预案：导入 threading', /import threading/.test(g));
ok('预案：登记多种预案 PLANS', /PLANS = \[/.test(g) && /'data-dir'/.test(g) && /'html'/.test(g) && /'token'/.test(g) && /'log'/.test(g));
ok('预案：自动巡检循环', /def _plan_loop\(\)/.test(g) && /_plan_stop\.wait\(300\)/.test(g));
ok('预案：后台线程启动', /start_plan_loop\(\)/.test(g) && /threading\.Thread\(target=_plan_loop/.test(g));
ok('预案：daemon 线程不阻塞退出', /name='bf-plans', daemon=True/.test(g));
ok('预案：巡检间隔注释（5 分钟）', /每 5 分钟巡检一次/.test(g));

/* ② 每种预案有检测+修复函数 */
for (const id of ['data_dir', 'html', 'token', 'log', 'counters']) {
  ok('预案有 _chk_' + id, new RegExp('def _chk_' + id + '\\(\\)').test(g));
  ok('预案有 _fix_' + id, new RegExp('def _fix_' + id + '\\(\\)').test(g));
}
ok('预案：run_plans 检测命中才修', /def run_plans\(force=False\)/.test(g) && /need = True if force else bool\(chk\(\)\)/.test(g));
ok('预案：幂等且只动本机（无外网写入）', /probe = os\.path\.join\(DATA_DIR/.test(g));

/* ③ 执行留痕 */
ok('预案：环形缓冲留痕', /PLAN_LOG_MAX = 40/.test(g) && /_plan_log\.append\(entry\)/.test(g));
ok('预案：留痕记时间/名字/动作/结果', /'t': time\.strftime/.test(g) && /'action': action/.test(g) && /'ok': bool\(ok\)/.test(g));
ok('预案：留痕不记正文凭据', !/plan_record\([^)]*content/.test(g));

/* ④ 控制接口：读历史、手动触发、status 概览 */
ok('预案：/api/ctl/plans 读历史', g.indexOf("/api/ctl/plans'") >= 0 && /'history': plan_history\(\)/.test(g));
ok('预案：/api/ctl/plans/run 手动触发', g.indexOf("/api/ctl/plans/run'") >= 0 && /run_plans\(True\)/.test(g));
ok('预案：status 带预案概览', /'plans':\s*\{'count': len\(PLANS\)/.test(g));
ok('预案：auto 标志如实（服务端确实自动）', /'auto': True/.test(g));

/* ⑤ 浏览器侧 BF.plans：登记已有能力，不重写 */
ok('浏览器：BF.plans 模块存在', /BF\.plans = \(function \(\)/.test(src));
['register', 'history', 'runAll', 'render', 'autoCheck', 'refreshService'].forEach(function (k) {
  ok('浏览器：BF.plans 暴露 ' + k, new RegExp(k + ': ' + k).test(src));
});
ok('浏览器：登记数据体检复用 BF.heal', /'data-heal'/.test(src) && /BF\.heal && BF\.heal\.run/.test(src));
ok('浏览器：登记存储降级复用 BF.fsync', /'storage-fallback'/.test(src) && /BF\.fsync\.available/.test(src));
ok('浏览器：登记 AI 换道复用 BF.net', /'ai-reroute'/.test(src) && /BF\.net\.statusText/.test(src));
ok('浏览器：登记本机服务自恢复', /'service-heartbeat'/.test(src) && /BF\.ctl\.refresh\(\)/.test(src));
ok('浏览器：启动后自动巡检一次', /setTimeout\(autoCheck, 1500\)/.test(src));
ok('浏览器：focus 每 10 分钟补检', /now - _lastFocus > 600000/.test(src));

/* ⑥ 用户可见：设置面板 + 手动体检按钮 */
ok('浏览器：注册到设置面板', /BF\.settingsUI\.register\('plans', 5\.6/.test(src));
ok('浏览器：面板标题「自动预案」', /自动预案<\/h4>/.test(src));
ok('浏览器：手动体检按钮', /data-plans-run/.test(src) && /立即体检一次/.test(src));
ok('浏览器：执行记录列表', /bf-plans-list/.test(src));
ok('浏览器：如实标注执行环境', /r\.env === 'service' \? '本机 · ' :/.test(src));
ok('浏览器：不谎报——非服务模式如实说明', /用「一键启动北风.bat」打开可启用本机服务巡检/.test(src));

/* ⑦ 首次提示节流，不轰炸 */
ok('浏览器：每类预案只提示一次', /_lastPrompt\[id\]/.test(src) && /if \(_lastPrompt\[id\]\) return/.test(src));

/* ⑧ 体检三态：跳过不算失败（file:// 下没有本机服务是正常的） */
ok('体检：记录支持 null=跳过三态', /ok: ok === null \? null : !!ok/.test(src));
ok('体检：service 预案跳过用 skipped 语义', /skipped: true, action: '非本机服务模式，不适用'/.test(src));
ok('体检：面板三态标记 ✓/!/–', /const mark = skip \? '–' : \(r\.ok \? '✓' : '!'\)/.test(src));
ok('体检：计数把跳过单列不算异常', /skip \? ' · ' \+ skip \+ ' 项不适用（已跳过）'/.test(src));
ok('体检：CSS 中性色标跳过', /\.bf-plans-mark\.skip\{color:var\(--text-dim\)\}/.test(fs.readFileSync(TXT, 'utf8')));

/* ⑨ 运行中自愈留痕：AI 换道写入预案记录（不只在巡检时被动发现） */
ok('预案：暴露 note() 供其它模块写记录', /function note\(id, name, action, ok, env\)/.test(src) && /note: note/.test(src));
const aiGate = fs.readFileSync(path.join(PUB, 'dev', 'src', 'script', '110.js'), 'utf8');
ok('AI 换道写入预案留痕', /BF\.plans\.note\('ai-reroute'/.test(aiGate) && /已自动改走本机转发/.test(aiGate));
ok('AI 换道留痕有防御性守卫', /if \(BF\.plans && BF\.plans\.note\)/.test(aiGate));

/* ⑩ 更多运行中自愈留痕 */
const healSrc = fs.readFileSync(path.join(PUB, 'dev', 'src', 'script', '145.js'), 'utf8');
const ttsSrc = fs.readFileSync(path.join(PUB, 'dev', 'src', 'script', '092.js'), 'utf8');
ok('数据体检完成写入预案留痕', /BF\.plans\.note\('data-heal'/.test(healSrc));
ok('数据体检留痕有防御守卫', /if \(BF\.plans && BF\.plans\.note\)/.test(healSrc));
ok('朗读引擎降级写入预案留痕', /BF\.plans\.note\('tts-fallback'/.test(ttsSrc));
ok('朗读降级留痕有防御守卫', /if \(BF\.plans && BF\.plans\.note\)/.test(ttsSrc));

/* ⑪ 顶栏常驻出口：后台跑着的东西按项目原则要有顶栏门 */
const topSrc = fs.readFileSync(path.join(PUB, 'dev', 'src', 'script', '152.js'), 'utf8');
ok('预案有顶栏常驻出口', /data-plans-chip/.test(topSrc) && /PLANS_HTML/.test(topSrc));
ok('预案顶栏按钮有读屏名', /aria-label="打开自动预案"/.test(topSrc));
ok('预案顶栏按钮无角标不打扰', !/plans-chip.*noti-bell__n/.test(topSrc));
ok('预案顶栏插入在铃铛防重 return 之前', /data-plans-chip[\s\S]{0,400}if \(bar\.querySelector\('\[data-noti-bell\]'\)\) return/.test(topSrc));
ok('点击直达预案面板', /BF\.settingsUI\.open\('plans'\)/.test(topSrc));
ok('面板未注册时退回普通设置', /BF\.settingsUI\.open\(\)/.test(topSrc));

/* ⑫ 执行记录跨会话持久化 */
ok('预案：执行记录持久化键', /HIST_KEY = 'plans_hist'/.test(src) && /BF\.store\.lsSet\(HIST_KEY/.test(src));
ok('预案：启动时恢复历史', /_loadHist\(\)/.test(src) && /BF\.store\.lsGetArray\(HIST_KEY/.test(src));
ok('预案：恢复时过滤脏数据只留三态', /r\.ok === true \|\| r\.ok === false \|\| r\.ok === null/.test(src));
ok('预案：持久化失败静默不影响自愈', !/lsSet\(HIST_KEY[^;]*\);\s*throw/.test(src));

console.log('\n=== 自动预案体系: ' + pass + ' pass / ' + fail + ' fail ===');
if (fail) process.exit(1);
