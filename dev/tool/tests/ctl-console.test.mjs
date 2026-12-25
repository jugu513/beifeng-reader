/* HTML 端本机服务控制台 BF.ctl：页面经同源守护服务的 /api/ctl/* 控制转发器/服务/数据目录。
   只在守护服务模式工作，file:// 与在线版优雅降级。断言读真实母本。 */
import fs from 'node:fs';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);

/* ① 模块存在且暴露能力 */
ok('BF.ctl 模块存在', /BF\.ctl = \(function \(\)/.test(src));
['available', 'status', 'refresh', 'setProxy', 'openFolder', 'quit', 'render'].forEach(function (k) {
  ok('BF.ctl 暴露 ' + k, new RegExp('return \\{ available: available, status: status, refresh: refresh, setProxy: setProxy, openFolder: openFolder, quit: quit, transfer: transfer, render: render \\}').test(src));
});

/* ② 令牌来自 /api/boot 的 guard.ctlToken，不带则降级 */
ok('从 boot 读 ctlToken', /guard && j\.guard\.ctlToken/.test(src) && /j && j\.guard && j\.guard\.ctlToken/.test(src));
ok('请求带 X-BF-Token', /'X-BF-Token': t/.test(src));
ok('令牌拿不到时本地报错不崩', /拿不到本地控制令牌/.test(src));

/* ③ 只在守护服务模式工作 + 优雅降级 */
ok('available() 依赖 BF.disk', /BF\.disk && BF\.disk\.available/.test(src));
ok('非服务模式面板如实提示', /当前不是本地服务模式/.test(src));
ok('非服务模式 refresh 返回 null', /if \(!available\(\)\) \{ _status = null; return _status; \}/.test(src));

/* ④ 三个控制能力都接到对应接口 */
ok('开关转发器 → /api/ctl/proxy', /_call\('\/api\/ctl\/proxy'/.test(src));
ok('打开数据目录 → /api/ctl/open-folder', /_call\('\/api\/ctl\/open-folder'/.test(src));
ok('退出服务 → /api/ctl/quit', /_call\('\/api\/ctl\/quit'/.test(src));
ok('刷新状态 → /api/ctl/status', /_call\('\/api\/ctl\/status'/.test(src));

/* ⑤ 面板 UI 入口与确认 */
ok('有刷新/开关/打开/退出按钮', /data-ctl-refresh/.test(src) && /data-ctl-proxy-toggle/.test(src) && /data-ctl-open-folder/.test(src) && /data-ctl-quit/.test(src));
ok('退出走 BF.ask.confirm', /BF\.ask && BF\.ask\.confirm/.test(src) && /guard\.quit/.test(src));
ok('注册到设置面板', /settingsUI\.register\('guard', 5\.5/.test(src));

/* ⑥ 关闭转发器后如实说明（不静默失败） */
ok('面板说明关闭后明确报错', /关闭后再调用会明确报错而不是静默失败/.test(src));

/* ⑦ 健壮性：控制请求带超时，服务半死不活时按钮不无限转圈 */
ok('fetch 用 AbortController 加超时', /typeof AbortController === 'function'/.test(src) && /ctrl\.abort\(\)/.test(src) && /o\.signal = ctrl\.signal/.test(src));
ok('超时后清理定时器', /clearTimeout\(tid\)/.test(src));
ok('超时给出明确中文提示', /请求超时（.*秒/.test(src));
ok('退出成功后本地状态标记为已停', /_status = \{ ok: false, proxy: \{ enabled: false/.test(src));

console.log('\n=== 本机服务控制台: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
