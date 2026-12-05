/* 第25轮：查找导航可见反馈 + 摘要全命中高亮。
   借鉴 tbr 的 / n N 搜索导航契约 + appinn 用户对 Readest 的真实吐槽
   「搜索能不能加高亮，比如男A都蓝色，男B黄色，颜色多点」。
   真实缺口1：章内查找无结果时 ↑↓ 按钮照常可点但点了没反应，用户不知是没结果还是坏了。
   真实缺口2：searchExcerpt 只 <mark> 第一个命中，摘要里重复出现的词只标一处。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* ── 081.js 章内查找：无结果禁用导航按钮 ── */
const s = SRC.indexOf('BF.findInPage = (function ()');
const e = SRC.indexOf('/* =================', s + 20);
const find = SRC.slice(s, e > 0 ? e : s + 9000);
t.check('查找: updateCount 管按钮 disabled', /function updateCount/.test(find) && /disabled/.test(find.slice(find.indexOf('function updateCount'))));
t.check('查找: 无结果时禁用 prev/next', /data-find="prev"/.test(find) === false || /querySelectorAll\('\[data-find/.test(find) || /\[data-find="(prev|next)"\]/.test(find));
/* 两种按钮都要覆盖 */
t.check('查找: prev 与 next 都被同步', /querySelectorAll\('\[data-find="prev"\],\[data-find="next"\]'\)/.test(find));
t.check('查找: 开框即同步按钮初态', /input\.focus\(\)[\s\S]{0,300}updateCount\(\)/.test(find));

/* ── 075.js searchExcerpt：全部命中高亮（不是只第一个 indexOf） ── */
const x = SRC.indexOf('BF.reader.searchExcerpt = function (ctx, q)');
let depth = 0, started = false, end = -1;
for (let i = x; i < SRC.length; i++) {
  const c = SRC[i];
  if (c === '{') { depth++; started = true; }
  else if (c === '}') { depth--; if (started && depth === 0) { end = i + 1; break; } }
}
const excerptSrc = SRC.slice(x, end);
const sandbox = {
  BF: {
    reader: {},
    dom: { esc: (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') },
    library: { _foldSearch: (v) => String(v).toLowerCase() },
  },
  String, Math, Object, Array,
};
vm.createContext(sandbox);
vm.runInContext(excerptSrc + '\n;globalThis.__fn = BF.reader.searchExcerpt;', sandbox);
const fn = sandbox.__fn;
t.check('摘要: 函数可加载', typeof fn === 'function');
if (typeof fn === 'function') {
  /* 多处命中：摘要里应出现多个 <mark> */
  const ctx = '甲和乙和丙和丁，再说一次甲和乙的结尾。';
  const out = fn(ctx, '甲');
  const markCount = (out.match(/<mark>/g) || []).length;
  t.check('摘要: 多次命中标多处', markCount >= 2, '实得 ' + markCount + ' 处：' + out);
  /* 转义安全：命中词含 < 时，输出里除 <mark>/</mark> 外不应出现裸 <b */
  const out2 = fn('a<b & x 和 <b 结束', '<b');
  t.check('摘要: 转义后无注入', out2.replace(/<\/?mark>/g, '').indexOf('<b') === -1, out2);
  t.check('摘要: 空查询不报错', typeof fn(ctx, '') === 'string');
}

process.exit(t.report('查找导航与摘要高亮（第25轮）') ? 0 : 1);
