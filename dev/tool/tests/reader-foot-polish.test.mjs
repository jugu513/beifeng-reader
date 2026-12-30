/* 阅读器页脚打磨回归：内联 style 外提为类（棘轮下降）+ 类样式在场。 */
import { makeTally } from '../harness.mjs';
import { ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';
const t = makeTally();
const tpl = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'index.template.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'styles', '01.css'), 'utf8');

/* DOM：两处内联 style 已移除，改用类 */
t.check('reader-remain 无内联 color', !/<span class="time muted" id="reader-remain"[^>]*style=/.test(tpl));
t.check('reader-remain 带 muted 类', /class="time muted" id="reader-remain"/.test(tpl));
t.check('chap-indicator 无内联 style', !/id="reader-chap-indicator"[^>]*style=/.test(tpl));
t.check('chap-indicator 带 chap-ind 类', /class="chap-ind" id="reader-chap-indicator"/.test(tpl));
t.check('章节指示仍可访问(aria-live)', /id="reader-chap-indicator"[^>]*aria-live="polite"/.test(tpl));

/* CSS：两个类都有定义，颜色走令牌 */
t.check('muted 类定义', /\.reader-bottom \.muted \{ color: var\(--text-weak\)/.test(css));
t.check('chap-ind 类定义', /\.reader-bottom \.chap-ind \{[^}]*font-size: var\(--fs-2xs\)/.test(css));

/* 简约/深色主题对 reader-remain 的隐藏规则仍按 id 生效（没被 class 改动打断） */
t.check('简约模式隐藏规则仍在', /body\.simple \.reader-bottom #reader-remain/.test(fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'styles', '01.css'), 'utf8')));

t.report('阅读器页脚打磨');
