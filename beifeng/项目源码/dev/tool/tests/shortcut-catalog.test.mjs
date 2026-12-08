/* 速查/手册目录同步回归：新增的 Ctrl+滚轮缩放进入唯一行为键表，两处消费者共用。 */
import { makeTally } from '../harness.mjs';
import { ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';
const t = makeTally();
const S = path.join(ROOT, '..', 'dev', 'src', 'script');
const read = function (f) { return fs.readFileSync(path.join(S, f), 'utf8'); };

const hk = read('171.js');
t.check('行为键表含 Ctrl+滚轮', /\['阅读', 'Ctrl\/⌘ \+ 滚轮', '放大 \/ 缩小字号'\]/.test(hk));
t.check('原有 5 条仍在(空格)', /'空格 \/ Shift\+空格', '向下 \/ 向上翻一页'/.test(hk));
t.check('原有 Ctrl+G 仍在', /'Ctrl\/⌘ \+ G', '跳转到指定章节'/.test(hk));
t.check('behaviorKeys 仍返回副本', /behaviorKeys: function \(\) \{ return BEHAVIOR_KEYS\.slice\(\); \}/.test(hk));

/* 两处消费者都从 behaviorKeys 读，不另维护静态表 */
const v4 = read('175.js');
t.check('速查面板读 behaviorKeys', /BF\.hotkeys\.behaviorKeys\(\)/.test(v4));
const help = read('173.js');
t.check('帮助手册读 behaviorKeys', /BF\.hotkeys\.behaviorKeys\(\)/.test(help));

/* Ctrl+滚轮的实现仍在（速查条目不能是空承诺） */
t.check('onWheel 实现在场', /function onWheel\(e\)/.test(v4));
t.check('zoomBy 复用唯一实现', /BF\.enh\.zoomBy\(e\.deltaY/.test(v4));

t.report('快捷键目录同步');
