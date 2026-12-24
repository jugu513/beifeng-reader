/* V4 第 2 批 · H1 元数据修复回归：
   容器格式（EPUB/HTML/DOCX…）解析层已抽出 title / creator，但 047.js 原先只用文件名当书名、作者永远为空；
   另外 EPUB 章节正文把 <head><title> 也抽进来，与 h1 标题重复成「第二章 第二章 落雨」。
   本测试固化：① 容器元数据优先 + 清洗/截断 + 作者写入 book；② EPUB 抽正文前剥 <head>。
   运行态证据：测试记录/import-h1-batch2.log（GBK/UTF-16LE 无 BOM/UTF-16BE/Big5/HTML/EPUB 六样本实测）。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../patch.mjs';

const SRC = path.join(ROOT, 'src', 'script');
const r = (p) => fs.readFileSync(p, 'utf8');
const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => { cond ? t.pass++ : t.fail++; console.log('  ' + (cond ? '✓' : '✗') + ' ' + name + (extra ? ' — ' + extra : '')); };

const s047 = r(path.join(SRC, '047.js'));
ok('047：声明 _metaTitle/_metaAuthor + _metaClean（控制字符→空格、截断）', s047.includes('let _metaTitle = \'\';') && s047.includes("return String(x == null ? '' : x).replace(/[\\u0000-\\u001f\\u007f]+/g, ' ').replace(/\\s+/g, ' ').trim().slice(0, max);"));
ok('047：解析后取 parsed.title / parsed.creator，书名 120 / 作者 80 截断', s047.includes("_metaTitle = _metaClean(parsed && parsed.title, 120);") && s047.includes("_metaAuthor = _metaClean(parsed && (parsed.creator || parsed.author), 80);"));
ok('047：书名容器优先、文件名兜底；作者写入 book.author', s047.includes("BF.library._newBookRecord({ id: id, title: _metaTitle || name, size: file.size, chapters: chapters, enc: enc, src: 'file' });") && s047.includes('if (_metaAuthor) book.author = _metaAuthor;'));

const s181 = r(path.join(SRC, '181.js'));
ok('181：EPUB 章节抽正文前剥掉 <head>…</head>（<title> 不再混进首行）', s181.includes("let text = this._html2Text(html.replace(/<head[\\s\\S]*?<\\/head>/i, ''));"));
ok('181：EPUB 返回 title / creator（供 047 使用）', /return \{ title: title, creator: creator, chapters: chapters \};/.test(s181));
const s186 = r(path.join(SRC, '186.js'));
ok('186：HTML 解析取 <title> 作为书名（与 047 配套）', s186.includes("const tm = html0.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i);") && s186.includes('return { title: title, chapters: chapters };'));

console.log('H1 元数据回归：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
