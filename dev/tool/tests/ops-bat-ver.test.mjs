/* 工程模式导出的启动器 bat：版本名必须由 BF.VERSION_DISPLAY 填进模板，
   不能在模板里写死，也不能留下未替换的占位符。

   这条链一旦断了，用户导出的 beifeng-tools.bat 会去找一个不存在的文件名
   （比如模板还写着旧版号，或占位符忘了替换），表现为「双击 bat 找不到母本」，
   而生成它的代码看起来完全正常 —— 所以用测试把它钉住。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, VER_DISPLAY } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = fs.readFileSync(path.join(ROOT, 'src', 'script', '109.js'), 'utf8');

/* 从源码里原样取出 batSource 的函数体并调用 —— 与运行时同一段代码，
   不重写一份「测试版实现」（重写就测不到真实行为）。 */
function callBatSource(versionDisplay) {
  const i = src.indexOf('batSource: function () {');
  if (i < 0) return null;
  const j = src.indexOf('\n  },', i);
  if (j < 0) return null;
  const body = src.slice(i + 'batSource: function () {'.length, j);
  const fn = new Function('BF', 'return function () {' + body + '}')({ VERSION_DISPLAY: versionDisplay });
  try { return fn(); } catch (e) { return null; }
}

const out = callBatSource(VER_DISPLAY);

ok('batSource 可执行', out !== null && typeof out === 'string');
if (out) {
  ok('占位符已全部替换', !/__VER__/.test(out), '残留 ' + (out.match(/__VER__/g) || []).length + ' 处');
  ok('bat 内含当前版本号', out.includes(VER_DISPLAY));
  /* bat 里的路径反斜杠必须完好：%~dp0work\北风...txt
     模板是 String.raw，少一个反斜杠路径就指向不存在的目录。 */
  ok('母本路径反斜杠完好', out.includes('%~dp0work\\北风' + VER_DISPLAY + '.txt'));
  ok('同目录母本路径反斜杠完好', out.includes('%~dp0北风' + VER_DISPLAY + '.txt'));
  ok('兜底提示含当前版本号', out.includes('work\\北风' + VER_DISPLAY + '.txt'));

  /* 版本名不写死：换一个版本号，bat 里应随之变化（证明它来自运行时而非模板常量） */
  const alt = callBatSource('V9.9.9-test');
  ok('版本名随 VERSION_DISPLAY 变化', alt !== null && alt.includes('V9.9.9-test') && !alt.includes(VER_DISPLAY));
}

console.log(`\n=== 工程模式启动器版本串: ${pass} pass / ${fail} fail ===`);
process.exit(fail ? 1 : 0);
