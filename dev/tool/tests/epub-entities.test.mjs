/* EPUB Latin-1 实体解码回归（轮10）：实际执行 _ent 验证解码。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
const t = makeTally();

/* 与 epub-parse 测试同款：整体抽 BF.epub 对象 eval，_ENT_MAP 作为对象属性一并带走 */
const a = SRC.indexOf('BF.epub = ');
const b = SRC.indexOf('/* EPUB 段结束 */', a);
const ctx = vm.createContext({ Object, String, isFinite, parseInt });
vm.runInContext('BF = {}; BF.epub = ' + SRC.slice(a + 10, b > a ? b : undefined), ctx, { filename: 'epub:ent' });
const ent = ctx.BF.epub._ent.bind(ctx.BF.epub);

t.check('基础实体 &amp;', ent('a &amp; b') === 'a & b');
t.check('eacute 解码', ent('caf&eacute;') === 'café');
t.check('ouml 解码', ent('sch&ouml;n') === 'schön');
t.check('ntilde 解码', ent('a&ntilde;o') === 'año');
t.check('大写 Agrave', ent('&Agrave;') === 'À');
t.check('数字实体仍可用', ent('&#233;') === 'é');
t.check('未知实体原样保留', ent('&nbspfoo;') === '&nbspfoo;');
t.check('映射键名无乱码（无 À 裸键）', !/^\s*À\s*:/m.test(SRC.slice(a, b)));

process.exit(t.report('EPUB Latin-1 实体（轮10）') ? 0 : 1);
