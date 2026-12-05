/* macOS/Linux 启动器契约：读真实交付物 启动北风.sh，改坏就红。
   内嵌的 Python 数据服务本体由 green-proxy.test.mjs 守 Python 引擎，这里只守 sh 壳层
   ——探测、端口、内嵌注入、起服务、浏览器降级、清理这些「启动器自己」的责任。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUB = path.join(HERE, '..', '..', '..');
const SH = path.join(PUB, '启动北风.sh');
let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; } else { fail++; console.log('  ✗ ' + name); } }

const src = fs.readFileSync(SH, 'utf8');

/* ① 文件本身 */
ok('sh 存在', fs.existsSync(SH));
ok('shebang 是 bash', /^#!\/usr\/bin\/env bash/.test(src));
ok('带 set -u（严格模式）', /set -u/.test(src));

/* ② 引擎探测：真跑一句看输出，不认假别名 */
ok('探测 python3/python 两个名字', /for c in python3 python/.test(src));
ok('真探测认 bfok 输出', /bfok/.test(src) && /grep -q bfok/.test(src));
ok('缺 python3 给人话提示', /xcode-select --install/.test(src) && /包管理器装 python3/.test(src));

/* ③ 端口顺延 8791→8811，python 自己探 */
ok('端口范围 8791..8811', /range\(8791, 8812\)/.test(src));
ok('端口被占提示', /8791-8811 都被占用/.test(src));

/* ④ 内嵌数据服务：heredoc 注入 + 关键路由在场 */
ok('内嵌服务用引号 heredoc（防变量展开）', /<<'PYEOF'/.test(src));
ok('内嵌数据 API boot', /api\/boot/.test(src));
ok('内嵌数据 API data', /api\/data/.test(src));
ok('内嵌同源代理 to=', /\?to=/.test(src) || /to=/.test(src));
ok('内嵌 OPTIONS 预检', /do_OPTIONS/.test(src));
ok('内嵌只绑 127.0.0.1', /127\.0\.0\.1/.test(src));

/* ⑤ 起服务 + 等就绪 + 浏览器降级 */
ok('后台起服务并记 PID', /&\s*\nSVPID=\$!/.test(src));
ok('等就绪最多 8 秒', /seq 1 40/.test(src));
ok('macOS 用 open', /uname -s.*Darwin/.test(src) && /\bopen /m.test(src));
ok('Linux 用 xdg-open', /xdg-open/.test(src));
ok('无浏览器给手动地址', /手动在浏览器打开/.test(src));

/* ⑥ 清理：trap 删临时文件 */
ok('trap 清理临时文件', /trap cleanup EXIT INT TERM/.test(src) && /rm -f "\$PYF"/.test(src));
ok('Ctrl+C 停服务表述如实', /Ctrl\+C.+即停止服务/.test(src));

/* ⑦ bash 语法真检查（不执行内嵌服务，只解析） */
const syn = spawnSync('bash', ['-n', SH], { encoding: 'utf8' });
ok('bash -n 语法通过', syn.status === 0);

/* ⑧ 打包清单含 sh */
const pack = fs.readFileSync(path.join(HERE, '..', 'pack.mjs'), 'utf8');
ok('pack 清单含 启动北风.sh', /'启动北风\.sh'/.test(pack));

console.log('\n=== macOS/Linux 启动器: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
