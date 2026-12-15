#!/usr/bin/env node
/* 发布到测试环境 —— 本包的唯一「同步/替换」入口。
   owner 2026-11-23 定的规矩：工具只读被测试的程序；程序有更改，就重新替换为最新的一份。
   这个脚本就是那个「替换」动作。

   2026-12-15 副本层收敛（owner 定）：原设计是「dev 根 TXT 为编辑真源，其余七份为派生物」，
   逐字节复制并校验 md5。实测证明 work/ 与 pre/target/ 两层与母本恒等（同 md5），
   且它们本质是构建产物不是独立真源——留着只会让人误以为「要改三处」。
   遂删掉这两层：工具改为直接审 dev 根母本（TXT/TARGET 同指一份）。
   现在本脚本只负责两件事：
     ① dev 根 TXT → dev 根 HTML（双生，闸门④审两者逐字节一致）
     ② dev 根 TXT → 仓库根发布两份（北风V*.html 用户下载件 + index.html Pages 入口）
   pre/target/ 与 work/ 已于 2026-12-15 从版本控制移除，不再复制。

   幂等：内容相同的派生物跳过写入，只报「已一致」；反复跑不改动任何字节。
   用法：node tool/deploy.mjs [--force]   （--force 即使一致也强制重写，通常不需要）
   退出码：全部一致 → 0；同步后仍不一致或读写失败 → 1。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, TXT, HTML, PKG } from './patch.mjs';

const hash = (b) => crypto.createHash('md5').update(b).digest('hex');
const force = process.argv.includes('--force');

let bad = false;
try {
  if (!fs.existsSync(TXT)) { console.error('✗ 编辑母本缺失：' + TXT); process.exit(1); }
  const src = fs.readFileSync(TXT);
  const sh = hash(src);
  console.log('  编辑母本 · ' + PKG + '.txt · md5 ' + sh + ' · ' + (src.toString('utf8').split('\n').length - 1) + ' 行');

  const PUB = path.dirname(ROOT);   /* 仓库根：面向使用者的发布成品放这里 */
  const deriv = [
    [PKG + '.html（dev 根双生）', HTML],
    ['../' + PKG + '.html（发布成品）', path.join(PUB, PKG + '.html')],
    ['../index.html（Pages 入口）', path.join(PUB, 'index.html')],
  ];
  for (const [label, dst] of deriv) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    let dh = null;
    if (fs.existsSync(dst)) dh = hash(fs.readFileSync(dst));
    if (dh === sh && !force) { console.log('  ✓ ' + label + ' 已一致'); continue; }
    fs.writeFileSync(dst, src);
    const now = hash(fs.readFileSync(dst));
    const ok = now === sh;
    console.log('  ' + (ok ? '✓' : '✗') + ' ' + label + ' ' + (dh ? '已更新' : '已写入') + ' · md5 ' + now);
    if (!ok) bad = true;
  }
  console.log(bad ? '✗ 同步后仍有不一致，勿信后续工具结论' : '✓ 三份派生物全部就位（dev 根双生 1 + 仓库根发布 2）· 工具唯一输入＝母本，无需再同步副本');
} catch (e) {
  console.error('✗ 同步失败：' + e.message);
  bad = true;
}
process.exit(bad ? 1 : 0);
