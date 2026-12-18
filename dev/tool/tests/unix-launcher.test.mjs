/* macOS/Linux 启动器契约：读真实交付物 启动北风.sh，改坏就红。
   数据服务本体是仓库根唯一的 北风服务.py（由 guard-service.test.mjs 守），
   sh 只做壳层——探测、端口、起服务、浏览器降级。2026-12-17 起不再内嵌服务副本：
   三端共用同一份守护服务，sh 直接调用它，避免能力分叉。 */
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

/* ④ 服务实现：不再内嵌，直接调用仓库根唯一的 北风服务.py */
ok('不再内嵌服务副本（无 PYEOF heredoc）', !/<<'PYEOF'/.test(src));
ok('指向唯一守护服务 北风服务.py', /GUARD="北风服务\.py"/.test(src));
ok('用 python 起根服务', /"\$PYBIN" -u "\$GUARD"/.test(src));
ok('服务缺失给人话提示', /找不到 \$GUARD/.test(src));
/* 根服务本体在场且带完整能力（三端共用这一份） */
const GUARD_FILE = path.join(PUB, '北风服务.py');
const guard = fs.readFileSync(GUARD_FILE, 'utf8');
ok('根服务存在', fs.existsSync(GUARD_FILE));
ok('根服务带数据 API boot', /api\/boot/.test(guard));
ok('根服务带数据 API data', /api\/data/.test(guard));
ok('根服务带同源代理 to=', /\?to=/.test(guard));
ok('根服务带 OPTIONS 预检', /do_OPTIONS/.test(guard));
ok('根服务只绑 127.0.0.1', /127\.0\.0\.1/.test(guard));
ok('根服务带控制接口 ctl', /api\/ctl/.test(guard));
ok('根服务带自动预案', /run_plans|plan_loop/.test(guard));

/* ⑤ 起服务 + 等就绪 + 浏览器降级 */
ok('后台起服务并记 PID', /&\s*\nSVPID=\$!/.test(src));
ok('等就绪最多 8 秒', /seq 1 40/.test(src));
ok('macOS 用 open', /uname -s.*Darwin/.test(src) && /\bopen /m.test(src));
ok('Linux 用 xdg-open', /xdg-open/.test(src));
ok('无浏览器给手动地址', /手动在浏览器打开/.test(src));

/* ⑥ 清理：不再需要临时文件兜底，Ctrl+C 前台停服务 */
ok('不再生成临时服务文件', !/PYF=/.test(src) && !/rm -f "\$PYF"/.test(src));
ok('Ctrl+C 停服务表述如实', /Ctrl\+C.+即停止服务/.test(src));

/* ⑦ bash 语法真检查（不执行内嵌服务，只解析） */
const syn = spawnSync('bash', ['-n', SH], { encoding: 'utf8' });
ok('bash -n 语法通过', syn.status === 0);

/* ⑧ 打包清单：sh 只在顶层单独放一份（不在程序/里重复），服务必须随包 */
const pack = fs.readFileSync(path.join(HERE, '..', 'pack-unix.mjs'), 'utf8');
const packFilesBlock = pack.slice(pack.indexOf('const FILES'), pack.indexOf('const EXPECT_MD5'));
ok('pack-unix 程序清单不含 启动北风.sh（避免程序/里重复副本）', !/'启动北风\.sh'/.test(packFilesBlock));
ok('pack-unix 顶层单独放 启动北风.sh', /const LAUNCHER = '启动北风\.sh'/.test(pack));
ok('pack-unix 清单含 北风服务.py', /'北风服务\.py'/.test(packFilesBlock));

console.log('\n=== macOS/Linux 启动器: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
