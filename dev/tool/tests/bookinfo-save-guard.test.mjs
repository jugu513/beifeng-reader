/* 第23轮：书籍信息弹窗保存健壮性。
   借鉴 Calibre-Web-NextGen 私人书评（保存失败保留草稿可重试、取消只丢当前编辑、
   删除需确认）与 ebmeta/metadata-editor（保存前校验、备份、撤销）。
   真实缺口：155.js 点保存先 dismiss() 关窗再异步 save()，写失败弹窗已关、草稿丢失、
   无从重试；书名为空静默吞掉；无未保存改动提示；无防重复点击。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

const s = SRC.indexOf('BF.enh.showBookInfo = function (id)');
const e = SRC.indexOf('/* =================', s + 20);
const blk = SRC.slice(s, e > 0 ? e : s + 5000);

/* ── 校验：书名为空拦截 ── */
t.check('校验: 书名为空拒绝保存', /trim\(\)[^\n]*emptyTitle|!_title|书名为空|书名不能为空|titleEmpty/.test(blk));
/* ── 校验：字段长度上限 ── */
t.check('校验: 书名/作者有长度上限', /MAX_TITLE|MAX_AUTHOR/.test(blk) && /\.(slice|substring)\(0,/.test(blk));

/* ── 保存时序：成功才关窗，失败保留草稿 ── */
t.check('时序: save 返回 thenable/promise', /return BF\.store\.mutate|return new Promise|async function save|save = (async|function)/.test(blk));
t.check('时序: 先 save 成功后才 dismiss', /\.then\(/.test(blk) && /dismiss\(\)/.test(blk));
t.check('时序: 保存失败有提示且留窗', /ok === false|catch/.test(blk) && /(未保存|失败|重新|重试)/.test(blk));
/* 关键回归：不能在点击回调里先 dismiss 再 save（旧 bug） */
const okClick = (blk.match(/data-modal-ok\]'\)\.onclick[\s\S]{0,160}/) || [''])[0];
t.check('时序: 保存点击回调不先关窗', !/dismiss\(\); *save\(\)/.test(okClick));

/* ── 未保存改动提示 ── */
t.check('草稿: 取消时有未保存改动确认', /dirty|未保存|改动|changed/.test(blk) && /confirm|ask/.test(blk));

/* ── 防重复点击 ── */
t.check('并发: 保存期间禁用按钮', /disabled/.test(blk));

/* ── 输入元素存在 ── */
t.check('表单: 书名/作者/标签三个输入', /bi-title/.test(blk) && /bi-author/.test(blk) && /bi-tags/.test(blk));

process.exit(t.report('书籍信息保存健壮性（第23轮）') ? 0 : 1);
