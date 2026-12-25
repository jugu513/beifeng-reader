/* 强化版绿色启动器：一键启动北风.bat 用包内自带运行时起守护服务，
   不依赖系统环境；守护服务脚本作为独立文件随包，不再从 bat 抽取。
   断言读真实交付物（bat / 守护脚本 / 运行时目录 / 打包清单）。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, PKG } from '../patch.mjs';

let pass = 0, fail = 0, skip = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const PUB = path.dirname(ROOT);
const bat = fs.existsSync(path.join(PUB, '一键启动北风.bat')) ? fs.readFileSync(path.join(PUB, '一键启动北风.bat'), 'utf8') : '';
const guard = fs.existsSync(path.join(PUB, '北风服务.py')) ? fs.readFileSync(path.join(PUB, '北风服务.py'), 'utf8') : '';
const rtDir = path.join(PUB, '运行时', 'python');

/* ① 一键启动器存在且自带运行时 */
ok('一键启动北风.bat 存在', !!bat);
/* 成品文件名随版本走，从 PKG 派生断言——此前写死版本号，改版号必红。 */
ok('启动器在顶层，程序收进「程序」子目录', /set "APPDIR=%~dp0程序"/.test(bat) && bat.includes('set "APP=%APPDIR%\\' + PKG + '.html"'));
ok('引用包内运行时 python.exe（程序子目录下）', /%APPDIR%\\运行时\\python\\python\.exe/.test(bat));
ok('真探测自带运行时能跑（非只看存在）', /import sys;sys\.stdout\.write\('bfok'\)/.test(bat));
ok('用自带运行时起守护服务', /%PYEXE%" -u "%GUARD%/.test(bat));
ok('自带运行时缺失时回退兼容启动器', /call "%APPDIR%\\启动北风\.bat"/.test(bat));

/* ② 一键完成四件事：解除印记 / 起 http / 打开网页 / 转发器（守护服务默认开） */
/* 2026-12-05 修正：旧断言锁死 `-Recurse -File`，实测会漏 NTFS 目录级 ADS 与隐藏文件，
   且旧 try/catch 多一个 } 导致整条命令 no-op。新版递归枚举「文件+目录、含隐藏/系统」并覆盖根目录自身。
   断言改为守业务事实（递归 + 覆盖目录/隐藏 + Zone.Identifier），不锁死某个会漏的实现细节。 */
ok('解除 Zone.Identifier 印记（递归含运行时、含目录与隐藏项）', /-Recurse -Force/.test(bat) && /Get-Item -LiteralPath \$root -Force/.test(bat) && /Zone\.Identifier/.test(bat));
/* P0-2：app-dir 不能以裸 "%~dp0" 传给服务（尾反斜杠吃收尾引号 → 数据目录变脏、PUT 500）。 */
ok('app-dir 传 "%~dp0."（不裸传尾反斜杠）', /"%APP%" "%~dp0\."/.test(bat));
ok('等端口起来再开浏览器（加轮询延迟）', /for \/L %%i in \(1,1,30\)/.test(bat) && /ping -n 2 127\.0\.0\.1/.test(bat));
ok('主用 PowerShell Start-Process 打开浏览器', /Start-Process -FilePath '!URL!'/.test(bat));
ok('start 兜底 + .url 快捷方式人工兜底', /if errorlevel 1 start "" "!URL!"/.test(bat) && /打开北风\.url/.test(bat) && /\[InternetShortcut\]/.test(bat));
ok('醒目打印访问地址', /北风地址：!URL!/.test(bat));
ok('端口 8791 顺延', /8791,1,8811/.test(bat));
ok('延迟展开正确（for 块内读新值）', /setlocal enabledelayedexpansion/.test(bat) && /!PORT!/.test(bat));
ok('提示界面可控转发器', /设置 → 本机服务/.test(bat));

/* ③ 运行时目录完整（Windows embeddable Python 关键件）
   运行时随绿色包分发、不入源码仓库（.gitignore）；仓库/CI 里没有该目录时这 8 项跳过并明确标注，
   避免把「环境没带运行时」误报成代码退化，也不放宽任何已有断言。 */
if (!fs.existsSync(rtDir)) {
  skip += 8;
  console.log('  · 跳过 8 项运行时文件检查：仓库未附 运行时/python（随绿色包分发）');
} else {
  ok('运行时目录存在', true);
  ['python.exe', 'python312.dll', 'python312.zip', '_ssl.pyd', '_socket.pyd', '_hashlib.pyd', 'libssl-3.dll'].forEach(function (f) {
    ok('运行时含 ' + f, fs.existsSync(path.join(rtDir, f)));
  });
}
ok('守护脚本用 hmac.compare_digest 不用 secrets', /hmac\.compare_digest/.test(guard) && !/^import secrets|^from secrets/m.test(guard) && !/secrets\.(token_hex|compare_digest)/.test(guard));

/* ④ 打包清单纳入强化版文件，且启动器在上层、程序进子目录 */
const pack = fs.readFileSync(path.join(ROOT, 'tool', 'pack.mjs'), 'utf8');
ok('打包清单一键启动bat', /const LAUNCHER = '一键启动北风\.bat'/.test(pack));
ok('打包清单诊断工具', /诊断北风\.bat/.test(pack) && /const TOP_FILES = \['诊断北风\.bat'\]/.test(pack));
ok('诊断工具在发布根存在', fs.existsSync(path.join(PUB, '诊断北风.bat')));
ok('打包定义程序子目录', /const SUBDIR = '程序'/.test(pack));
ok('启动器复制到最外层', /copyFileSync\(path\.join\(PUB, LAUNCHER\), path\.join\(stage, LAUNCHER\)\)/.test(pack));
ok('守护脚本在清单内', /北风服务\.py/.test(pack));
ok('打包清单运行时目录', /const DIRS = \['运行时'\]/.test(pack));
ok('打包递归复制目录并进子目录', /function copyDir/.test(pack) && /copyDir\(path\.join\(PUB, d\), path\.join\(sub, d\)\)/.test(pack));

console.log('\n=== 强化版启动器: ' + pass + ' pass / ' + fail + ' fail' + (skip ? ' / ' + skip + ' skip（未附运行时）' : '') + ' ===');
process.exit(fail ? 1 : 0);
