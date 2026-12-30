/* 帮助手册与 README 同步本批改动：失实的「不内置密钥」声明必须清零，
   新增操作（免费 AI、语速按书、笔记过滤、启动器）必须在用户可见处出现。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';

const SRC = readMaster(TXT);
const TPL = fs.readFileSync(path.join(ROOT, 'src/index.template.html'), 'utf8');
const t = makeTally();

/* ① 失实声明清零（手册 + 工具面板两处曾写「不含任何内置 API 密钥」） */
t.check('成品无「不含任何内置密钥」失实声明', !/程序不含任何内置 API 密钥|程序本身不内置任何密钥/.test(SRC));

/* ② 手册如实声明内置免费 AI（统一「已配备免费模型」口径，不提凭据/加密） */
t.check('手册声明北风内置免费模型', /已配备「北风内置」免费档/.test(SRC) && /无需注册或填写/.test(SRC));
t.check('手册不再提内置凭据/还原/加密', !/不显示、不提供复制|拿到文件的人仍可从代码还原/.test(SRC));
t.check('AI 助手入口已接线', /id: 'ai\.assistant'/.test(SRC) && /data-bwcmd="ai\.assistant"/.test(TPL) && /data-cmd="ai\.assistant"/.test(TPL));
t.check('手册声明自填密钥边界', /自填密钥只存本机，导出设置或备份会包含密钥/.test(SRC));

/* ③ 本批新增操作进手册 */
t.check('手册：语速按书记忆', /语速每本书独立记忆/.test(SRC));
t.check('手册：笔记过滤', /笔记页可按文字、类型或书名过滤/.test(SRC));
t.check('手册：启动器数据镜像', /程序目录的 <code>data\/<\/code> 文件夹/.test(SRC));
t.check('手册：Ctrl+滚轮速查条目', /Ctrl\/⌘ \+ 滚轮/.test(SRC));

/* ④ README 同步 */
const readme = fs.readFileSync(path.join(ROOT, '..', 'README.md'), 'utf8');
t.check('README 无失实声明', !/程序本身不内置任何密钥/.test(readme));
t.check('README 列 sh 启动器', /启动北风\.sh/.test(readme));
t.check('README 格式清单含 ODT/PDB/PRC', /PDB/.test(readme) && /PRC/.test(readme) && /ODT/.test(readme));
t.check('README 内置免费 AI 说明', /内置免费/.test(readme));

const ok = t.report('manual-sync');
if (!ok) process.exit(1);
