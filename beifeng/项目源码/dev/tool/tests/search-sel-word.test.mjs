/* 选中词「在本书搜索」回归：右键菜单入口 + searchSel(text) 传参契约。
   读真实母本与源码段，改坏就红。 */
import { readMaster, extract, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 抽 searchSel 函数（080.js），在最小桩里跑 */
const block = 'BF.reader.searchSel = function (text) {' + extract(SRC, 'BF.reader.searchSel = function (text) {', 'BF.reader.speakSel = function');
const out = { opened: '', searched: '', hidden: false };
const stub = {
  BF: {
    reader: {
      __lastSelText: '',
      openDrawer: function (tab) { out.opened = tab; },
      searchAll: function (q) { out.searched = q; },
      hideSel: function () { out.hidden = true; },
    },
  },
  window: { getSelection: function () { return { toString: function () { return ''; } }; } },
  document: { getElementById: function () { out.input = { value: '' }; return out.input; } },
  setTimeout: function (fn) { fn(); },
};
const ctxVm = vm.createContext(stub);
vm.runInContext(block, ctxVm, { filename: 'searchSel' });
const sel = ctxVm.BF.reader.searchSel;
const reset = function () { out.opened = ''; out.searched = ''; out.hidden = false; };

/* ① 传入文字优先 */
ctxVm.BF.reader.__lastSelText = '旧值';
sel('北风');
t.check('传入文字作为搜索词', out.searched === '北风', 'searched=' + out.searched);
t.check('打开搜索抽屉', out.opened === 'search');
t.check('搜索后收起选区工具条', out.hidden === true);
t.check('搜索词填入输入框', out.input && out.input.value === '北风');

/* ② 无参时回退到备份选区 */
reset(); ctxVm.BF.reader.__lastSelText = '备份词';
sel();
t.check('无参回退 __lastSelText', out.searched === '备份词', 'searched=' + out.searched);

/* ③ 传入空白则回退备份，不是搜空格 */
reset(); sel('   ');
t.check('纯空白回退备份', out.searched === '备份词', 'searched=' + out.searched);

/* ④ 全空不动作 */
reset(); ctxVm.BF.reader.__lastSelText = '';
sel();
t.check('全空不搜', out.searched === '');
t.check('全空不开抽屉', out.opened === '');

/* ⑤ 右键菜单源码：新增入口且复用 searchSel(t)，不是另写搜索 */
const ctx = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'script', '083.js'), 'utf8');
t.check('右键菜单含「在本书搜索此词」', /act\('在本书搜索此词'/.test(ctx));
t.check('右键菜单复用 searchSel(t) 传参', /在本书搜索此词'[\s\S]{0,120}searchSel\(t\)/.test(ctx));

/* ⑥ 工具条原入口仍在（没被这次改动挤掉） */
const tpl = fs.readFileSync(path.join(ROOT, '..', 'dev', 'src', 'index.template.html'), 'utf8');
t.check('工具条「搜索」按钮仍在', /data-sel="search"/.test(tpl));

t.report('选中词在本书搜索');
