/* Ctrl/⌘+滚轮调字号回归：三道防线 + 节流，读真实母本与源码，改坏就红。 */
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽 onWheel（175.js），连同它上方的节流变量 */
/* overlayOpen 是 175.js 同闭包内的兄弟函数，测试桩里给个可控替身 */
const block = 'let _zwAt = 0;\nfunction overlayOpen(){ return BF.sheet.anyOpen(); }\nfunction onWheel(e) {' + extract(SRC, 'function onWheel(e) {', '/* ---------- 5. 笔记/书签导出 Markdown ---------- */');
let zooms = 0, prevented = 0, clock = 1000;
const stub = {
  BF: {
    appState: { currentPage: 'reader' },
    enh: { zoomBy: function (d) { zooms += (d > 0 ? 1 : -1); } },
    sheet: { anyOpen: function () { return false; } },
  },
  Date: { now: function () { return clock; } },
};
const c = vm.createContext(stub);
vm.runInContext(block + '\nthis.__onWheel = onWheel;', c, { filename: 'onWheel' });
const wheel = c.__onWheel;
const ev = function (o) { return Object.assign({ ctrlKey: false, metaKey: false, deltaY: 0, preventDefault: function () { prevented++; } }, o); };
/* 每次 reset 把时钟推进 100ms（>节流阈值 70ms），让下一次 wheel 能过节流 */
const reset = function (advance) { zooms = 0; prevented = 0; clock += (advance === false ? 0 : 100); };
/* 触发一次「新时刻」的 wheel（推进时钟越过节流窗口） */
const fire = function (o) { clock += 100; wheel(ev(o)); };

/* ① 普通滚轮不拦不缩放 */
wheel(ev({ deltaY: 100 }));
t.check('普通滚轮不缩放', zooms === 0);
t.check('普通滚轮不 preventDefault', prevented === 0);

/* ② 非阅读页不生效 */
stub.BF.appState.currentPage = 'shelf';
wheel(ev({ ctrlKey: true, deltaY: -100 }));
t.check('非阅读页不缩放', zooms === 0);
stub.BF.appState.currentPage = 'reader';

/* ③ Ctrl 上滚放大、下滚缩小（各自推进时钟越过节流） */
reset(); fire({ ctrlKey: true, deltaY: -100 });
t.check('Ctrl上滚放大', zooms === 1, 'zooms=' + zooms);
fire({ ctrlKey: true, deltaY: 100 });
t.check('Ctrl下滚缩小', zooms === 0, 'zooms=' + zooms);

/* ④ Meta（macOS ⌘）同样生效 */
reset(); fire({ metaKey: true, deltaY: -50 });
t.check('⌘+滚轮生效', zooms === 1);

/* ⑤ preventDefault：Ctrl 滚轮必须阻止浏览器整页缩放 */
reset(); fire({ ctrlKey: true, deltaY: -100 });
t.check('Ctrl滚轮 preventDefault', prevented >= 1);

/* ⑥ 节流：同一时刻连续多次只认一次（用 ev 但不推进时钟） */
reset();
wheel(ev({ ctrlKey: true, deltaY: -100 }));
wheel(ev({ ctrlKey: true, deltaY: -100 }));
wheel(ev({ ctrlKey: true, deltaY: -100 }));
t.check('同帧多次只缩放一档（节流）', zooms === 1, 'zooms=' + zooms);

/* ⑦ 面板打开时不缩放 */
reset(); stub.BF.sheet.anyOpen = function () { return true; };
fire({ ctrlKey: true, deltaY: -100 });
t.check('面板打开时不缩放', zooms === 0);

/* ⑧ 复用唯一实现 zoomBy，不自带钳位 */
const src175 = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'script', '175.js'), 'utf8');
t.check('onWheel 走 BF.enh.zoomBy', /BF\.enh\.zoomBy\(e\.deltaY/.test(src175));
t.check('节流阈值在场', /now - _zwAt < 70/.test(src175));
t.check('wheel 注册 passive:false + capture', /passive: false, capture: true/.test(src175));
t.check('用模块资源系统登记（可卸载）', /'wheel', safe\(onWheel/.test(src175));

/* ⑨ 微读 wheel 让位 Ctrl/⌘ */
const src069 = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'script', '069.js'), 'utf8');
t.check('微读 wheel 让位 Ctrl/⌘', /if \(e\.ctrlKey \|\| e\.metaKey\) return;/.test(src069));

t.report('Ctrl+滚轮调字号');
