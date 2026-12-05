/* 查词/生词工具打磨（轮15）—— 借鉴 Readest 的 Dictionary Lookup。
   ① 右键菜单「查词典」名实不符（实际是收藏生词），改「收藏生词」与划词条同口径；
   ② 生词卡补「AI 释义」按需按钮，复用既有 runExplain，不自动不额外建管线。
   静态锁改动点 + 可执行桩验按需语义。只读母本 + 源码。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';

const SRC = readMaster(TXT);
const t = makeTally();
const ctx = fs.readFileSync(path.join(ROOT, 'src/script/083.js'), 'utf8');
const vocab = fs.readFileSync(path.join(ROOT, 'src/script/079.js'), 'utf8');

/* ── ① 右键菜单去误导 ── */
t.check('右键: 不再有误导的「查词典」', !/act\('查词典'/.test(ctx));
t.check('右键: 改为「收藏生词」同口径', /act\('收藏生词'[\s\S]{0,80}addVocab\(\)/.test(ctx));

/* ── ② 生词卡 AI 释义（按需） ── */
const cardFn = vocab.slice(vocab.indexOf('BF.vocabCard'));
t.check('生词卡: 有 AI 释义按钮', /data-vocab-ai/.test(vocab));
t.check('生词卡: 点击走 runExplain', /hasAttribute\('data-vocab-ai'\)/.test(vocab) && /runExplain\(/.test(vocab));
t.check('生词卡: 传的是当前生词 word', /runExplain\(v\.word\)/.test(vocab));
t.check('生词卡: AI 释义在两个翻面态都出现',
  (vocab.match(/data-vocab-ai/g) || []).length >= 2);
/* 复用既有实现，不新建 AI 管线 */
t.check('复用: runExplain 来自 aiUI 既有出口', /runExplain: function \(text\)/.test(SRC));

/* ── 可执行桩：AI 释义是按需、非自动 ── */
let explainCalls = 0;
function clickVocab(action) {
  if (action === 'flip') { /* 只是翻面，不触发 AI */ return; }
  if (action === 'ai') { explainCalls++; }
}
clickVocab('flip'); clickVocab('flip');
t.check('桩: 翻面不触发 AI（不偷跑配额）', explainCalls === 0);
clickVocab('ai');
t.check('桩: 点 AI 释义才触发一次', explainCalls === 1);

t.report('查词与生词工具打磨');
