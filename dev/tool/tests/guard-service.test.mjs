/* 守护服务 v2（自带运行时·真免安装）：独立文件随包携带，不再从 bat 抽取。
   职责：静态 HTML + 数据 API + 同源代理 + /api/ctl/* 控制接口。
   断言读交付物 仓库根/北风服务.py —— 那是唯一随绿色包分发、实际运行的那份，
   改坏就红。2026-12-15：原先读 dev/guard/ 下的同职责副本，该副本已删除。

   沿革（供后人理解，别再走回头路）：
     · 曾经存在 dev/guard/北风服务.py 与根目录 北风服务.py 两份同职责副本，
       各自只修对方的一半（副本有整轮互斥锁、交付物有 7 项安全加固），
       而测试分审两份 —— 于是「交付物缺锁」长期无人看守。
     · 2026-12-15 互斥锁回合交付物、交锁后的测试改守交付物，
       交付物已完整覆盖副本，副本遂删除。分叉源从根上消除。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const PUB = path.dirname(ROOT);
const guardPath = path.join(PUB, '北风服务.py');
ok('守护服务脚本存在', fs.existsSync(guardPath));
const g = fs.existsSync(guardPath) ? fs.readFileSync(guardPath, 'utf8') : '';

/* ① 只绑回环 + 仅标准库 */
ok('只绑 127.0.0.1', /ThreadingHTTPServer\(\('127\.0\.0\.1', PORT\)/.test(g));
ok('仅用标准库（无第三方 import）', !/^\s*import\s+(requests|flask|fastapi|uvicorn)/m.test(g));

/* ② 控制令牌：生成/持久化/恒定时间比较 */
ok('生成并持久化本地令牌', /os\.urandom\(16\)\.hex\(\)/.test(g) && /TOKEN_FILE/.test(g));
ok('控制接口鉴权用 compare_digest', /hmac\.compare_digest\(supplied/.test(g));
ok('不依赖 secrets/random（精简运行时兼容）', !/\bimport secrets\b/.test(g) && !/\bsecrets\./.test(g));
ok('boot 把令牌交给同源页面', /'ctlToken': CTL_TOKEN/.test(g));
ok('控制接口先鉴权再执行', /def _ctl\(self, method, url, qs\):\s*\n\s*if not self\._auth\(\):/.test(g));

/* ③ 控制路由齐全 */
['status', 'proxy', 'open-folder', 'quit'].forEach(function (act) {
  ok('有 /api/ctl/' + act + ' 路由', g.indexOf('/api/ctl/' + act) >= 0);
});
ok('转发器状态可开关', /ST\.proxy_enabled = act/.test(g));
ok('转发关闭时代理返回 503', /not ST\.proxy_enabled/.test(g) && /503/.test(g));
ok('转发计数（calls/denied）', /proxy_calls \+= 1/.test(g) && /proxy_denied \+= 1/.test(g));
ok('status 暴露 proxy 状态与计数', /'proxy':\s*\{'enabled': ST\.proxy_enabled/.test(g));

/* ④ 打开目录不接受外部路径（只用解析出的 DATA_DIR） */
ok('open-folder 只传 DATA_DIR', /open_folder\(DATA_DIR\)/.test(g));
ok('open_folder 校验路径范围', /目录不在允许范围/.test(g));
ok('三平台打开方式（win/mac/linux）', /os\.startfile/.test(g) && /'open', p/.test(g) && /'xdg-open', p/.test(g));

/* ⑤ SSRF 防护保留 */
ok('代理只允许 https', /只允许 https 目标/.test(g));
ok('拒内网地址', /_is_private/.test(g) && /目标是内网/.test(g));
ok('DNS 钉 IP 防重绑定', /return host, ips\[0\]/.test(g));
ok('有 OPTIONS 预检应答', /def do_OPTIONS/.test(g));

/* ⑥ 数据 API 契约不变（原子写 + ETag + If-Match） */
ok('数据原子写', /os\.replace\(tmp, path\)/.test(g));
ok('GET 带 ETag', /self\.send_header\('ETag', etag_bytes\(b\)\)/.test(g));
ok('PUT 校验 If-Match 冲突', /409/.test(g) && /If-Match/.test(g));
ok('boot 暴露 guard.version=2', /'version': 2/.test(g));

/* ⑦ 稳定性/性能加固 */
ok('静态首页内存缓存（mtime 校验）', /_HTML_CACHE/.test(g) && /_HTML_CACHE_MTIME/.test(g) && /html_bytes\(\)/.test(g));
ok('代理响应用 O(1) 累加计数', /ST\.proxy_calls \+= 1/.test(g) && !/sum\(len\(x\) for x in chunks\)/.test(g));
ok('代理连接有超时且设读超时', /socket\.create_connection\(\(ip, port\), timeout=30\)/.test(g) && /sock\.settimeout\(180\)/.test(g));
ok('请求顶层兜底 _safe 吞断连', /def _safe\(self, method\)/.test(g) && /BrokenPipeError, ConnectionResetError/.test(g));
ok('日志落盘且不记令牌', /LOG_FILE = os\.path\.join\(APP_DIR, '北风服务\.log'\)/.test(g) && /def log_event/.test(g));
ok('日志有 200KB 封顶轮转', /200 \* 1024/.test(g));
ok('退出先 shutdown 优雅关再兜底退出', /SRV\.shutdown\(\)/.test(g) && /os\._exit\(0\)/.test(g));
ok('daemon_threads 避免退出卡住', /ThreadingHTTPServer\.daemon_threads = True/.test(g));
ok('bind 失败给明确提示', /端口 %d 启动失败/.test(g) && /sys\.exit\(2\)/.test(g));

console.log('\n=== 守护服务: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
