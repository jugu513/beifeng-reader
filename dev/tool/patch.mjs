import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/* 路径唯一真源：编辑母本与双生在工程根目录（beifeng/），闸门 ③ 的密钥参照基线在 pre/。
   历史：曾迁入 work/，2026-11-14 清理后回归根目录，本文件位置推导即可定位。

   2026-12-15 副本层收敛（owner 定）：原先有八份字节相同的成品——dev 根 TXT/HTML、
   work/ 两份、pre/target/ 两份、仓库根发布两份。work/ 与 pre/target/ 两层本质是
   「测试输入」＝构建产物的副本，不是独立真源，工具审它们与审母本等价（已实测同 md5）。
   遂删掉这两层：工具直接审 dev 根母本（TXT），少一次复制、少一份入库体积、
   也杜绝了「改了母本忘了同步 target」这类事故。
   现在入库的成品只剩三份：dev 根 TXT（唯一母本）+ dev 根 HTML（双生校验）
   + 仓库根发布两份（北风V*.html + index.html，供 Pages 与下载）。
   pre/ 目录保留（密钥参照基线等本地材料），但 pre/target/ 不再入库——它是构建产物。 */
export const ROOT = path.resolve(import.meta.dirname, '..');   /* 脚本住在 beifeng/tool/ 下，工程根是它的上一级 */
/* 版本名单一真源：改版号只动这三行。此前文件名里的版本号散落在 35 个文件
   （工具链 / 成品 / 文档 / 测试），改一次要处处跟着改，漏一处就出现
   「工具找的是旧名、成品是新名」的错配。文件名与显示串都从这里派生。 */
export const VER = '0.1.0-Preview';                                  /* 机器读：BF.version */
export const VER_DISPLAY = 'V0.1.0-Preview';                        /* 人读：界面上的版本串 */
export const PKG = '北风' + VER_DISPLAY;                        /* 文件名主干：北风V0.1.0-Preview */
export const TXT = path.join(ROOT, PKG + '.txt');
export const HTML = path.join(ROOT, PKG + '.html');
export const PRE = path.join(ROOT, 'pre');
/* 测试输入＝唯一编辑母本本身（2026-12-15 起）。工具恒审这一份，
   不再有 pre/target/ 副本层，也不再需要「改完先 deploy 同步 target」这一步。 */
export const TARGET = TXT;
export const TARGET_HTML = HTML;
export const GATE = path.join(ROOT, 'tool', 'gate-v2.mjs');
/* 闸门判据数唯一真源：③ 2026-12-11 停用后为 18。凡需「判据齐全」断言的脚本一律引用此值，
   不再各自硬编码 19/19 或 18/18——此前 ledger.mjs 漏改就是硬编码散落的代价。改判据数只动这里。 */
export const GATE_COUNT = 18;

export const read = () => fs.readFileSync(TXT, 'utf8');
export const lineOf = (src, needle) => src.split('\n').findIndex((l) => l.includes(needle)) + 1;

/** 按行区间替换：起止各给一个「文件内唯一」的短锚点，避免把上百字符的块抄进 find 串。
    抄错一个百分号编码就会静默失配，而这类块正是要删的东西。 */
export function cut(src, startNeedle, endNeedle, replace, opts = {}) {
  const lines = src.split('\n');
  const hits = (n) => lines.map((l, i) => (l.includes(n) ? i : -1)).filter((i) => i >= 0);
  const sh = hits(startNeedle), eh = hits(endNeedle);
  if (sh.length !== 1) throw new Error(`起点锚命中 ${sh.length} 次（须恰好 1）：${startNeedle}`);
  const a = sh[0] - (opts.startMinus || 0);
  let b = -1;
  for (const i of eh) if (i >= sh[0]) { b = i; break; }
  if (b < 0) throw new Error(`终点锚在起点之后未命中：${endNeedle}`);
  b += (opts.endPlus || 0);
  const removed = b - a + 1;
  const out = lines.slice(0, a).concat(replace === null ? [] : replace.split('\n'), lines.slice(b + 1)).join('\n');
  console.log(`  cut 删 ${removed} 行 @L${a + 1} → ${replace === null ? '（删除）' : replace.split('\n').length + ' 行'}`);
  return out;
}

/** ops: [{ find, replace, count?, where? }]  —— find 必须唯一命中（默认 1 次），否则整体中止 */
export function apply(src, ops) {
  let out = src;
  const log = [];
  for (const [i, op] of ops.entries()) {
    const { find, replace, count = 1 } = op;
    if (!out.includes(find)) throw new Error(`op#${i} 「${find.slice(0, 70)}」 未找到`);
    const hits = out.split(find).length - 1;
    if (hits !== count) throw new Error(`op#${i} 命中 ${hits} 次，期望 ${count}：${find.slice(0, 70)}`);
    out = out.split(find).join(replace);
    log.push(`op#${i} ok ×${count} @L${lineOf(out, replace.split('\n')[0].trim()) || '?'}`);
  }
  return { out, log };
}

export function write(src) {
  fs.writeFileSync(TXT, src, 'utf8');
  fs.writeFileSync(HTML, src, 'utf8');
}

export function gate() {
  try {
    return { ok: true, out: execFileSync(process.execPath, [GATE], { encoding: 'utf8' }) };
  } catch (e) {
    return { ok: false, out: String(e.stdout || '') + String(e.stderr || '') };
  }
}

export function snapshot(tag) {
  fs.mkdirSync(PRE, { recursive: true });
  fs.copyFileSync(TXT, path.join(PRE, `step-${tag}.txt`));
  return path.join(PRE, `step-${tag}.txt`);
}
