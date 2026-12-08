/* data-ui 界面方案轴（classic / gazette 并存）：对母本源码文本的结构断言。
   守住四件事：① 默认 classic 当前界面原封不动；② gazette CSS 全作用域化、不泄漏到 classic；
   ③ BF.uiStyle 门面与落点正确；④ 构建链/闸门对第 10 样式块的适配在场。
   改坏了这里就红。 */
import fs from 'node:fs';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const full = fs.readFileSync(TXT, 'utf8');
const src = readMaster(TXT);   /* 内联 script 部分：JS 契约断言用 */

/* ① 默认与作用点 */
ok('DEFAULTS 默认界面方案 = classic', /uiStyle:\s*'classic'/.test(src));
ok('uiStyle 合法值登记 classic/gazette', /regEnum\(['"]uiStyle['"]\s*,\s*\[['"]classic['"]\s*,\s*['"]gazette['"]\]\)/.test(src));
ok('落点：gazette 时写 data-ui 属性', /setAttribute\(['"]data-ui['"]\s*,\s*['"]gazette['"]\)/.test(src));
ok('落点：非 gazette 时移除 data-ui（默认零影响）', /removeAttribute\(['"]data-ui['"]\)/.test(src));
ok('BF.uiStyle 门面在场', /BF\.uiStyle\s*=/.test(src));
ok('uiStyle.set 只认 classic/gazette', /BF\.uiStyle[\s\S]{0,400}k !== 'classic' && k !== 'gazette'/.test(src));

/* ② gazette 样式块与作用域化 */
const styleBlocks = [...full.matchAll(/<style([^>]*)>([\s\S]*?)<\/style>/gi)];
ok('新增 gazette 样式块（总计 11 块 = 基线 10 + 1）', styleBlocks.length === 11, '实得 ' + styleBlocks.length);
const gzBlock = styleBlocks.map((m) => m[2]).find((b) => b.includes('data-ui="gazette"')) || '';
ok('gazette 样式块在场', !!gzBlock, gzBlock.length + ' 字符');
const gzSelectors = (gzBlock.match(/body\[data-ui="gazette"\]/g) || []).length;
ok('gazette 规则全作用域化（≥1000 条）', gzSelectors >= 1000, gzSelectors + ' 条');
/* 关键：gazette 块内不得有裸 @keyframes（应全部改名 gz-，避免与 classic 撞名） */
const bareKf = (gzBlock.match(/@keyframes\s+(?!gz-)[A-Za-z]/g) || []).length;
ok('gazette 关键帧全部 gz- 改名（无裸名）', bareKf === 0, bareKf + ' 处裸名');
ok('gazette animation 引用 gz- 关键帧', /animation:\s*gz-/.test(gzBlock));
/* 作用域化脚本剥了注释：gazette 块不应含 /* ... *\/ 注释块残留导致的选择器断裂 */
ok('gazette 块无注释断裂（html 规则已作用域）', /body\[data-ui="gazette"\]\s*\{\s*font-size:\s*100%/.test(gzBlock));

/* ③ classic 界面零改动：gazette 规则只在 data-ui 时匹配 */
ok('作用域前缀是 body[data-ui="gazette"]（非叠加覆盖层）', /body\[data-ui="gazette"\]\s/.test(gzBlock));
ok('classic 令牌块仍在（并存非替换）', /\[data-material="apple"\]\s*\{/.test(full) && gzBlock.includes('body[data-ui="gazette"] [data-material="apple"]'));

/* ④ 构建链适配 */
const buildSrc = (await import('node:fs')).readFileSync(new URL('../build.mjs', import.meta.url), 'utf8');
ok('build.mjs 循环到 10 块', /i <= 10/.test(buildSrc));

console.log('\n' + (fail ? '✗' : '✓') + ` data-ui 界面方案：${pass} pass / ${fail} fail`);
process.exitCode = fail ? 1 : 0;
