/* V4 第 2 批 · 第 2 部分回归：
   H1 剩余的格式缺口（RTF 负数 \uN、FB2 作者）；H2 新增（全书 Markdown 导出 + 打印/PDF 样式）。
   运行态证据：测试记录/h1-h2-batch2.log（RTF 中文不再乱码、FB2 作者「作者测试」、MD 导出 2 个 ## 标题、print 媒体下 topbar/fab 为 none）。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../patch.mjs';

const SRC = path.join(ROOT, 'src', 'script');
const STY = path.join(ROOT, 'src', 'styles');
const r = (p) => fs.readFileSync(p, 'utf8');
const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => { cond ? t.pass++ : t.fail++; console.log('  ' + (cond ? '✓' : '✗') + ' ' + name + (extra ? ' — ' + extra : '')); };

const s189 = r(path.join(SRC, '189.js'));
ok('189：RTF \\uN 允许负号（Word 对 U+8000+ 的汉字写负数）', s189.includes("if (i < n && s[i] === '-') { num += '-'; i++; }") && s189.includes('if (code < 0) code += 65536;'));

const s187 = r(path.join(SRC, '187.js'));
ok('187：FB2 取 <title-info><author>（last/first/middle-name）→ creator', s187.includes("const am = xml.match(/<title-info[\\s\\S]*?<author[\\s>][\\s\\S]*?<\\/author>/);") && s187.includes("const last = pick('last-name'), first = pick('first-name'), mid = pick('middle-name');"));
ok('187：两个返回分支都带 creator', s187.includes('if (chapters.length) return { title: title, creator: creator, chapters: chapters };') && s187.includes("return { title: title, creator: creator, text: all.join('\\n') };"));

const s054 = r(path.join(SRC, '054.js'));
ok('054：downloadBookMarkdown 存在，md 结构（# 书名 / > 作者 / ## 章）', s054.includes('BF.library.downloadBookMarkdown = async function (id)') && s054.includes("let md = '# ' + (b.title || '未命名') + '\\n\\n';") && s054.includes("md += '## ' + title + '\\n\\n' + String(r.text || '') + '\\n\\n';"));
ok('054：md 走 BF.exportBlob（mime text/markdown）且按成功门控回执', s054.includes("BF.exportBlob(_safe + '.md', md, { mime: 'text/markdown;charset=utf-8' })") && s054.includes("BF.noti.success('已导出《' + b.title + '》Markdown（' + (b.totalChapters || 0) + ' 章）')"));

const s040 = r(path.join(SRC, '040.js'));
ok('040：书架菜单新增 exportmd → downloadBookMarkdown', s040.includes("{ id: 'exportmd', label: '导出 Markdown'") && s040.includes('BF.library.downloadBookMarkdown(id)'));

const s132 = r(path.join(SRC, '132.js'));
ok('132：命令 read.exportMd 已注册（且带空态提示）', s132.includes("id: 'read.exportMd'") && s132.includes('BF.library.downloadBookMarkdown(BF.appState.currentBookId)'));
ok('132：命令 read.print 已注册（window.print + 非阅读页提示）', s132.includes("id: 'read.print'") && s132.includes('window.print()') && s132.includes("BF.noti.warn('请先打开一本书')"));

const css = r(path.join(STY, '02.css'));
const i = css.indexOf('@media print');
ok('02.css：@media print 在 <style> 块内（后面才出现 </style>），否则整段无效', i > 0 && css.indexOf('</style>', i) > i);
ok('02.css：打印时隐藏 topbar/fab/弹层、正文放开滚动', css.includes('body.reading .topbar,') && css.includes('overflow: visible !important') && css.includes('display: none !important'));

const s047 = r(path.join(SRC, '047.js'));
ok('047：批量 TXT 包（.zip 里有 .txt/.md）拆成同批文件，不再静默丢包', s047.includes("const _znames = Object.keys(_zmap).filter(function (n) {") && s047.includes("files = _znames.map(function (n) { return new File([_zmap[n]], String(n).split('/').pop(), { type: 'text/plain' }); });"));
ok('047：只对 .zip 生效且排除 .fb2.zip（EPUB/DOCX/CBZ 的 zip 里无 .txt，不误伤）', s047.includes("/\\.zip$/i.test(String(files[0].name || '')) && !/\\.fb2\\.zip$/i.test(String(files[0].name || ''))"));

console.log('H2 导出/打印 + H1 缺口：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
