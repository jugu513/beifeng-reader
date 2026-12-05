/* 绿色版同源代理：三引擎数据服务都带 /?to= 代理路由 + SSRF 防护；
   前端启动器环境自动填 aiProxyBase；用户清空后不再回填（aiProxyAuto）。
   全部断言读真实交付物（启动北风.bat 与母本），改坏就红。 */
import fs from 'node:fs';
import path from 'node:path';
import { readMaster } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const PUB = path.dirname(ROOT);
const batRaw = fs.readFileSync(path.join(PUB, '启动北风.bat'), 'utf8');
const bat = batRaw.replace(/\r\n/g, '\n');
/* 与 bat 自身的抽取逻辑一致：按「整行精确等于标记」定位。
   用 indexOf 会命中开头注释里提到的标记字符串，截错段。 */
const batLines = bat.split('\n');
function seg(startMark, endMark) {
  const a = batLines.indexOf(startMark);
  const b = endMark ? batLines.indexOf(endMark) : batLines.length;
  return (a >= 0 && b > a) ? batLines.slice(a + 1, b).join('\n') : '';
}
const py = seg('::PY_ENGINE_BELOW', '::NODE_ENGINE_BELOW');
const nd = seg('::NODE_ENGINE_BELOW', '::PS_ENGINE_BELOW');
const ps = seg('::PS_ENGINE_BELOW', null);

/* ① 标记唯一、三段都在 */
ok('PY_ENGINE_BELOW 唯一', (bat.match(/^::PY_ENGINE_BELOW$/gm) || []).length === 1);
ok('NODE_ENGINE_BELOW 唯一', (bat.match(/^::NODE_ENGINE_BELOW$/gm) || []).length === 1);
ok('PS_ENGINE_BELOW 唯一', (bat.match(/^::PS_ENGINE_BELOW$/gm) || []).length === 1);
ok('三段引擎都非空', py.length > 1000 && nd.length > 1000 && ps.length > 1000,
  'py=' + py.length + ' node=' + nd.length + ' ps=' + ps.length);

/* ② 三引擎都带同源代理路由与 SSRF 防护 */
[[py, 'Python', 'to'], [nd, 'Node', 'to'], [ps, 'PowerShell', "'to'"]].forEach(function ([code, name]) {
  ok(name + ' 有 /?to= 代理路由', /to/.test(code) && /(proxy|Write-Proxy|_proxy|proxyRequest)/i.test(code));
  ok(name + ' 拒非 https', /只允许 https/.test(code));
  ok(name + ' 拒内网 IP', /内网|private|PRIV_V4|Test-PrivateIp|_is_private/.test(code));
  ok(name + ' 钉住解析 IP 防重绑定', /ips\[0\]|_public_target|GetHostAddresses|钉住/.test(code));
  ok(name + ' 有 OPTIONS 预检应答', /OPTIONS/.test(code));
});

/* ③ 前端自动配置：boot 里探测到数据服务后自动填 aiProxyBase，并记 aiProxyAuto */
const src = readMaster(TXT);
ok('boot 自动填 aiProxyBase 为 location.origin', /BF\.settings\.set\('aiProxyBase',\s*location\.origin\)/.test(src));
ok('仅在 mode=dir 且未填过时自动填', /aiProxyAuto'\) !== 'off'/.test(src) && /aiProxyBase'\)\s*\|\|\s*''/.test(src));
ok('自动填后记 aiProxyAuto=on', /BF\.settings\.set\('aiProxyAuto',\s*'on'\)/.test(src));
ok('用户改转发地址后关掉自动标记（UI 层）', /_k === 'aiProxyBase'\)\s*BF\.settings\.set\('aiProxyAuto',\s*'off'\)/.test(src));
ok('清空转发地址关掉自动标记（settings 层兜底）', /k === 'aiProxyBase' && !String\(_cv/.test(src) && /_s\.aiProxyAuto = 'off'/.test(src));
ok('aiProxyAuto 进 KEPT_KEYS 可持久化', /'aiProxyAuto'\]/.test(src));
ok('设置页文案说明绿色版自动配置', /绿色版.*自动填同源地址|自动填同源地址/.test(src));

console.log('\n=== 绿色版同源代理: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
