/* 正文替换规则判据（只读母本，不改产品）。
   段内替换、结果不带换行；正则先拦嵌套重复与空串匹配，避免同步回溯冻住页面。 */
import vm from 'node:vm';
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';

let pass = 0, fail = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const src = readMaster(TXT);
const A = src.indexOf('BF.reader.replace = (function () {');
const B = src.indexOf('/* 章节元信息条', A);
if (A < 0 || B < 0) { console.error('找不到替换模块（母本结构变了？）'); process.exit(2); }
const store = new Map();
const localStorage = {
  get length() { return store.size; },
  key: (i) => [...store.keys()][i] || null,
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const BF = { reader: {}, store: { lsGet: (k, d) => (store.has(k) ? store.get(k) : d), lsSet: (k, v) => store.set(k, v) }, dom: { escAttr: (s) => String(s == null ? '' : s).replace(/"/g, '&quot;') } };
const sb = { BF, console, localStorage, Math, Number, String, Array, Object, JSON, Date, Set, RegExp };
vm.createContext(sb);
vm.runInContext(src.slice(A, B) + '\nthis.__r = BF.reader.replace;', sb);
const R = sb.__r;

ok('空查找拒绝', !R.validateRule({ pattern: '' }).ok);
ok('超长查找拒绝', !R.validateRule({ pattern: 'a'.repeat(513) }).ok);
ok('替换含换行拒绝', !R.validateRule({ pattern: 'a', replacement: 'b\nc' }).ok);
ok('嵌套量词拒绝', !R.validateRule({ pattern: '(a+)+', regex: true }).ok && R.hasNestedQuantifier('(\\w*)*'));
ok('空串匹配拒绝', !R.validateRule({ pattern: 'a*', regex: true }).ok);
ok('普通正则通过', R.validateRule({ pattern: '第(\\d+)章', regex: true }).ok);
ok('非法正则拒绝', !R.validateRule({ pattern: '[', regex: true }).ok);

const rules = [
  { id: 'a', pattern: '￥', replacement: '$', enabled: true },
  { id: 'b', pattern: '第(\\d+)章', replacement: '第$1回', regex: true, enabled: true },
  { id: 'c', pattern: '禁用', replacement: 'X', enabled: false },
];
const compiled = R.compileRules(rules);
ok('停用规则跳过', compiled.length === 2);
ok('普通文本 $ 原样保留', R.applyRules('￥10', compiled) === '$10');
ok('正则分组引用生效', R.applyRules('第3章', compiled) === '第3回');
const noNL = R.applyRules('a\nb', [{ id: 'x', regex: /a/g, replacement: '1\n2', literal: false }]);
ok('替换结果不带换行', noNL === '1 2 b' && !/[\r\n]/.test(noNL));
ok('替换不改变段落数', R.applyActive(['第一段￥5', '第2章正文']).length === 2);
ok('默认关闭时原文不动', R.applyActive('第3章') === '第3章');

const many = Array.from({ length: 80 }, (_, i) => ({ pattern: 'x' + i, replacement: 'y' + i, enabled: true }));
ok('规则上限 50', R.normalizeConfig({ enabled: true, rules: many }).rules.length === 50);
R.set({ enabled: true, rules });
ok('开启后按段替换', R.applyActive(['￥10', '第7章']).join('|') === '$10|第7回');
ok('关闭后原文不动', (R.set({ enabled: false, rules }), R.applyActive('￥10') === '￥10'));

const p = R.preview([{ pattern: '(a+)+', regex: true, enabled: true }, { pattern: '好', replacement: '棒', enabled: true }], '你好');
ok('预览同时给出结果与错误', p.output === '你棒' && p.errors.length === 1 && p.errors[0].includes('嵌套重复'));
ok('表单入口存在', typeof R.formHTML === 'function' && R.formHTML().includes('data-rr-preview'));

console.log('替换规则：' + pass + '/' + (pass + fail));
process.exit(fail ? 1 : 0);
