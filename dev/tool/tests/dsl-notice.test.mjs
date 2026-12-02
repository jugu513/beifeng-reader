/* DSL 补全 + 通知截断提示回归（轮14）。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();

/* tts 命令 args 含 status */
const ttsLine = SRC.slice(SRC.indexOf("{ name: 'tts'"), SRC.indexOf("{ name: 'tts'") + 260);
t.check('tts args 含 status', /'stop', 'status'/.test(ttsLine));

/* 通知中心截断提示 */
const nc = SRC.indexOf('BF.notiCenter = ');
const ncB = SRC.slice(nc, nc + 3600);
t.check('先算 filtered 全量', /const _shown = hist\.filter/.test(ncB));
t.check('列表只取前 50', /_shown\.slice\(0, 50\)/.test(ncB));
t.check('截断有未列出提示', /条未列出/.test(ncB));
t.check('提示真实剩余数', /_shown\.length - 50/.test(ncB));

process.exit(t.report('DSL补全+通知截断（轮14）') ? 0 : 1);
