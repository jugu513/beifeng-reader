/* 根目录发布脚本的行尾符：cmd.exe 只认 CRLF。

   批处理文件被写成 LF 时，Windows 上会出现「命令被当成一条长命令执行」
   或「goto 标签找不到」这类怪现象，而文件内容看着完全正常 —— 本轮改版号时
   用脚本批量改写，就曾把 4 个 bat 从 CRLF 写成 LF，diff 显示「100 行改动」
   但内容只差一个版本号。

   这条测试把行尾符钉住：只要有 bat 被写成 LF 立刻报红。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const PUB = path.dirname(ROOT);

/* 要检查的批处理：Windows 双击执行的都在内。
   sh 是给 POSIX 的，LF 才对，不在此列。 */
const BATS = ['一键启动北风.bat', '启动北风.bat', '诊断北风.bat', '校验文件.bat',
  '安装环境.bat', '创建桌面快捷方式.bat'];

for (const name of BATS) {
  const p = path.join(PUB, name);
  if (!fs.existsSync(p)) { ok(name + ' 存在', false); continue; }
  const buf = fs.readFileSync(p);
  const crlf = buf.toString('latin1').split('\r\n').length - 1;
  const lfOnly = buf.toString('latin1').split('\n').length - 1 - crlf;
  ok(name + ' 为 CRLF 行尾', lfOnly === 0 && crlf > 0,
    `CRLF ${crlf} 行 / 裸LF ${lfOnly} 行`);
}

/* 附带的健壮性：版本号改动后，bat 里引用的成品名要与实际成品文件对得上。
   名字对不上时 bat 会去找一个不存在的文件，用户表现为「双击找不到程序」。 */
const html = fs.readFileSync(path.join(PUB, '北风V0.0.1-rc.html'), 'utf8');
ok('仓库根成品存在', fs.existsSync(path.join(PUB, '北风V0.0.1-rc.html')));

const refs = [];
for (const name of BATS) {
  const p = path.join(PUB, name);
  if (!fs.existsSync(p)) continue;
  const s = fs.readFileSync(p, 'utf8');
  const m = s.match(/北风V[0-9.]+-[a-z0-9]+\.html/g);
  if (m) for (const x of m) refs.push([name, x]);
}
const uniq = [...new Set(refs.map((r) => r[1]))];
for (const v of uniq) {
  ok('bat 引用的成品存在：' + v, fs.existsSync(path.join(PUB, v)));
}
ok('bat 引用与仓库根成品名一致',
  uniq.length === 1 && uniq[0] === '北风V0.0.1-rc.html', '实际 ' + uniq.join('、'));

console.log(`\n=== 发布脚本行尾与引用: ${pass} pass / ${fail} fail ===`);
process.exit(fail ? 1 : 0);
