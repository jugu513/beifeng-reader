/* 阶段三新增闸门：SSRF 判据、入站 Host/Origin 闸门、窄屏顶栏收纳。
   这三处都是「改坏了不会立刻有 UI 症状」的静默风险，纳入 selfcheck 防止回退。 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const require = createRequire(import.meta.url);
const t = makeTally();
const ssrf = require('../_ssrf.cjs');
const py = fs.readFileSync(new URL('../../../北风服务.py', import.meta.url), 'utf8');
const html = fs.readFileSync(TXT, 'utf8');

const bad = ['172.16.0.1', '100.64.0.1', '0.0.0.0', '::ffff:127.0.0.1', '2130706433',
  '0177.0.0.1', '0x7f.0.0.1', '127.1', '::1', 'fc00::1', 'fe80::1', '169.254.169.254',
  '192.168.1.1', '224.0.0.1', '255.255.255.255'];
for (const h of bad) {
  t.check('SSRF 拦截 ' + h, ssrf.ipBlocked(h).blocked === true);
}
for (const h of ['1.1.1.1', '8.8.8.8']) {
  t.check('SSRF 放行公网 ' + h, ssrf.ipBlocked(h).blocked === false);
}
t.check('代理逐跳重判（checkUrl 存在）', typeof ssrf.checkUrl === 'function');
t.check('Host 闸门在场', /def _guard\(self\)/.test(py));
t.check('Host 白名单收口', /127\.0\.0\.1'\, 'localhost'/.test(py) && /forbidden host/.test(py));
t.check('写方法校验 Origin', /forbidden origin/.test(py));
t.check('安全响应头 nosniff/ frame', /x-content-type-options/.test(py) && /x-frame-options/.test(py));
t.check('窄屏顶栏规则在产物内', /@media \(max-width: 480px\)[\s\S]{0,400}\.topbar \.bf-sel-trigger/.test(html));
t.check('窄屏筛选器确实隐藏', /\.topbar \.bf-sel-trigger[\s\S]{0,320}display: none !important/.test(html));
t.check('窄屏规则不在 </style> 之外', !/<\/style>[\s\S]{0,40}窄屏顶栏/.test(html));

process.exit(t.report('阶段三加固闸门') ? 0 : 1);