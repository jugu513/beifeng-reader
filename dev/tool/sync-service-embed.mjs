#!/usr/bin/env node
/* 内嵌服务「单一真源」同步器（A1）
   ------------------------------------------------------------
   真源：仓库根 北风服务.py（功能最全的参考实现）
   目标：启动北风.sh  的 Python 内嵌块（heredoc，'PYEOF' 起止）
         启动北风.bat 的 ::PY_ENGINE_BELOW … ::NODE_ENGINE_BELOW 段
   Node / PowerShell 引擎是独立语言实现，不由本脚本生成（契约由
   tests/service-parity.test.mjs 对齐）。

   用法：
     node tool/sync-service-embed.mjs           # 把真源写进两份启动器
     node tool/sync-service-embed.mjs --check   # 只比对，不写（selfcheck 闸门用）
   退出码：0 已同步/已一致；1 --check 发现漂移；2 结构异常（找不到标记）。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const SRC = path.join(REPO, '北风服务.py');
const SH = path.join(REPO, '启动北风.sh');
const BAT = path.join(REPO, '启动北风.bat');
const ENGINE = path.join(REPO, 'dev', 'tool', '_dataserver_engine.py');
const CHECK = process.argv.includes('--check');

const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');

/* 把整段内容放进 heredoc / bat 段：统一换行，去掉尾部多余空行，保持末尾一个换行 */
function norm(src, eol) {
  const body = src.replace(/\r\n/g, '\n').replace(/\n+$/, '\n');
  return eol === '\r\n' ? body.replace(/\n/g, '\r\n') : body;
}

function syncSh(canon) {
  const raw = fs.readFileSync(SH, 'utf8');
  const lines = raw.split('\n');
  const a = lines.findIndex((l) => /<<'PYEOF'/.test(l));
  const b = lines.findIndex((l, i) => i > a && l.trim() === 'PYEOF');
  if (a < 0 || b < 0) throw new Error('启动北风.sh 找不到 heredoc 标记（<<\'PYEOF\' … PYEOF）');
  const body = norm(canon, '\n').split('\n');
  body.pop();                                   /* 末尾换行由 join 后的换行复原 */
  const out = lines.slice(0, a + 1).concat(body, lines.slice(b)).join('\n');
  return { file: SH, changed: out !== raw, out, label: '启动北风.sh ← 北风服务.py' };
}

function syncBat(canon) {
  const raw = fs.readFileSync(BAT, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(eol);
  const a = lines.findIndex((l) => l.trim() === '::PY_ENGINE_BELOW');
  const b = lines.findIndex((l, i) => i > a && l.trim() === '::NODE_ENGINE_BELOW');
  if (a < 0 || b < 0) throw new Error('启动北风.bat 找不到 ::PY_ENGINE_BELOW / ::NODE_ENGINE_BELOW 标记');
  const body = norm(canon, eol).split(eol);
  body.pop();
  const out = lines.slice(0, a + 1).concat(body, lines.slice(b)).join(eol);
  return { file: BAT, changed: out !== raw, out, label: '启动北风.bat ← 北风服务.py' };
}

let canon;
try {
  canon = fs.readFileSync(SRC, 'utf8');
} catch (e) {
  console.error('[X] 读不到真源 ' + SRC);
  process.exit(2);
}
function syncEngine(canon) {
  let cur = '';
  try { cur = fs.readFileSync(ENGINE, 'utf8'); } catch (e) {}
  const out = norm(canon, '\n');
  return { file: ENGINE, changed: out !== cur, out, label: 'dev/tool/_dataserver_engine.py ← 北风服务.py' };
}
const jobs = [syncSh(canon), syncBat(canon), syncEngine(canon)];
let drift = 0;
for (const j of jobs) {
  if (!j.changed) {
    console.log('  ✓ 已一致  ' + j.label + '  (md5 ' + md5(norm(canon, j.file.endsWith('.bat') ? '\r\n' : '\n')) + ')');
    continue;
  }
  drift++;
  if (CHECK) {
    console.log('  ✗ 已漂移  ' + j.label + ' —— 运行 node tool/sync-service-embed.mjs 重新生成');
  } else {
    fs.writeFileSync(j.file, j.out, 'utf8');
    console.log('  ✓ 已同步  ' + j.label + '  (' + j.out.length + ' B)');
  }
}
if (CHECK && drift > 0) process.exit(1);
console.log('内嵌服务同步：' + (drift === 0 ? '一致' : (CHECK ? '发现 ' + drift + ' 处漂移' : '已更新 ' + drift + ' 处')));
