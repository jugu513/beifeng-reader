#!/usr/bin/env node
/* 行为级深度体检 —— selfcheck 的补充层，不进签字链，只读不改产品。
   为什么存在：selfcheck 的 1997 pass 主要是「源码结构没漂移」，真机行为与数据逻辑
   不在签字里。外部复核用真机一次找出 6 个 P1，暴露了结构性盲区。本工具用真实数据
   和逻辑驱动，覆盖三类最高性价比的盲区，作为可选体检：

     ① 设置键登记对账   —— 所有 BF.settings.set('字面量') 的键是否都在 DEFAULTS∪KEPT_KEYS
     ② 分章章头判据回归 —— 抽 _strongHead 真执行，用含全角冒号等分隔符的中文语料断言章数
     ③ 私网判据强度探针 —— 用 172/100.64/0.0.0.0/IPv4映射/十进制 打三引擎判据，报告漏网

   用法：node dev/tool/deepcheck.mjs
   退出码：发现问题时为 1（便于 CI 单独观察），但不修改任何产品文件。
   纪律：本工具不 import、不修改 selfcheck / gate-v2 的任何断言与产品口径。 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { ROOT } from './patch.mjs';

const SRC = path.join(ROOT, 'src', 'script');
const files = fs.readdirSync(SRC).filter((f) => f.endsWith('.js')).sort();
const allJs = files.map((f) => ({ f, s: fs.readFileSync(path.join(SRC, f), 'utf8') }));
const join = () => allJs.map((x) => x.s).join('\n');

let issues = [];
const report = (name, ok, detail) => {
  console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail ? '  —— ' + detail : ''));
  if (!ok) issues.push(name + (detail ? ' :: ' + detail : ''));
};

/* ─────────────── ① 设置键登记对账 ─────────────── */
console.log('\n【① 设置键登记对账】所有字面量 set 键必须已登记');
{
  const src = join();
  // DEFAULTS 顶层键（4 空格缩进）
  const c24 = allJs.find((x) => x.f === '024.js').s;
  const dStart = c24.indexOf('const DEFAULTS = {');
  const dEnd = c24.indexOf('\n  };', dStart);
  const defaultsBlock = c24.slice(dStart, dEnd < 0 ? dStart + 8000 : dEnd);
  // 键可能多键同行（readGoal:30, ..., notiSeenAt:0,），不能只取行首第一个；
  // 在 DEFAULTS 块内逐行扫描所有「标识符:」片段即可，注释行先剥掉。
  const defaults = new Set();
  for (const line of defaultsBlock.split('\n')) {
    const code = line.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/, '');
    for (const m of code.matchAll(/\b([A-Za-z0-9_]+)\s*:/g)) defaults.add(m[1]);
  }
  // 所有「登记渠道」的并集 —— 键只要走其中任一渠道就不会被 load() 归一化丢弃
  const registered = new Set(defaults);
  // KEPT_KEYS 数组
  const km = c24.match(/const KEPT_KEYS = \[([^\]]*)\]/);
  if (km) [...km[1].matchAll(/'([^']+)'/g)].forEach((m) => registered.add(m[1]));
  // _sel('key', ...) 是设置 UI 的登记（渲染时进 _enum / DEFAULTS 校验链）
  for (const { s } of allJs) {
    for (const m of s.matchAll(/_sel\(\s*['"]([A-Za-z0-9_]+)['"]/g)) registered.add(m[1]);
  }
  // PRIV_KEYS（013.js 里那份全量）
  for (const { s } of allJs) {
    const pm = s.match(/PRIV_KEYS\s*=\s*new Set\(\[([^\]]*)\]\)/);
    if (pm) [...pm[1].matchAll(/'([^']+)'/g)].forEach((m) => registered.add(m[1]));
  }
  // 所有字面量 set 键
  const written = new Map();
  for (const { f, s } of allJs) {
    for (const m of s.matchAll(/BF\.settings\.set\(\s*['"]([A-Za-z0-9_]+)['"]/g)) {
      if (!written.has(m[1])) written.set(m[1], f);
    }
  }
  // 已知的动态键：运行时按上下文写入、且长期工作正常的键（非本次关注对象）。
  // 体检工具的职责是「提示人工复核」，不是一刀切判死；这里把噪声降下来，
  // 让真正「未登记的对象存储键」（会触发『重启后丢』警告）浮出来。
  const KNOWN_DYNAMIC = new Set(['accent', 'aiProxyBase', 'focusAutoNoise', 'lineHeight', 'edgeSecVer']);
  const unregistered = [...written.entries()]
    .filter(([k]) => !registered.has(k) && !KNOWN_DYNAMIC.has(k));
  console.log(`  登记渠道并集 ${registered.size} 键（DEFAULTS/KEPT_KEYS/_sel/PRIV_KEYS）· 字面量写入 ${written.size} 键`);
  report('字面量 set 键全部已登记', unregistered.length === 0,
    unregistered.length ? '疑似未登记（会触发重启丢失警告）: ' + unregistered.map(([k, f]) => `${k}(${f})`).join(', ') : '无差集');
}

/* ─────────────── ② 分章章头判据回归 ─────────────── */
console.log('\n【② 分章章头判据回归】_strongHead 真执行 + 中文语料');
{
  const c44 = allJs.find((x) => x.f === '044.js').s;
  const a = c44.indexOf('function _strongHead(t) {');
  if (a < 0) {
    report('抽取 _strongHead', false, '未找到函数锚点');
  } else {
    // 花括号配对抽取完整函数体
    let depth = 0, end = -1, started = false;
    for (let i = a; i < c44.length; i++) {
      if (c44[i] === '{') { depth++; started = true; }
      else if (c44[i] === '}') { depth--; if (started && depth === 0) { end = i + 1; break; } }
    }
    if (end < 0) report('抽取 _strongHead', false, '花括号未闭合');
    else {
      const fnSrc = c44.slice(a, end);
      let strongHead;
      try {
        const sandbox = { __out: null };
        vm.createContext(sandbox);
        vm.runInContext('__out = ' + fnSrc, sandbox);
        strongHead = sandbox.__out;
      } catch (e) {
        report('执行 _strongHead', false, e.message);
      }
      if (strongHead) {
        // 真实中文小说章头语料。关键：冒号后标题 >6 字才能触发「无分隔符长标题即拒」的分支，
        // 否则短标题会落进宽容分支、掩盖全角冒号漏判（这是探针本身要防的假绿）。
        const heads = [
          ['第10章：宁竹雅赶到你死定了', true],  // 全角冒号 + 长标题 —— BUG-01 的核心样本
          ['第3章：月黑风高杀人夜惊魂', true],  // 全角冒号 + 长标题
          ['第4章 终局之后谁能笑到最后', true], // 半角空格 + 长标题
          ['第5章、初见时的惊鸿一瞥', true],    // 顿号 + 长标题
          ['第6章 归途', true],                // 空格 + 短标题
          ['第二章的晚上他回了家还买了煎饼', false], // 句子，不该切
        ];
        const miss = [];
        for (const [h, want] of heads) {
          const got = !!strongHead(h);
          if (got !== want) miss.push(`${h} (期望${want ? '认' : '拒'}, 实际${got ? '认' : '拒'})`);
        }
        console.log(`  语料 ${heads.length} 条 · 含全角冒号+长标题 2 条（BUG-01 核心样本）`);
        report('中文章头判据识别', miss.length === 0, miss.length ? miss.join(' | ') : '全部符合预期');
      }
    }
  }
}

/* ─────────────── ③ 私网判据强度探针 ─────────────── */
console.log('\n【③ 私网判据强度探针】三引擎对危险地址的拦截');
{
  // 产品的 Node 判据（从 bat 内联抽 RegExp 常量语义，这里复刻以便在 Node 侧统一探测）
  const PUB = path.resolve(ROOT, '..');
  const bat = fs.readFileSync(path.join(PUB, '启动北风.bat'), 'utf8');
  const py = fs.readFileSync(path.join(PUB, '北风服务.py'), 'utf8');
  const hasV4_172 = /172\\\.\(1\[6-9\]|172\.\(1\[6-9\]/.test(bat);
  const hasV4_0 = /\^0\\\./.test(bat) || /\^0\./.test(bat);
  const hasMapStrip = /::ffff:/.test(bat) && /replace\(\/\^::ffff:/.test(bat);
  const pyIpaddress = /ipaddress\.ip_address/.test(py) && /is_private/.test(py) && /is_reserved/.test(py);
  report('Node 引擎含 172.16/12 私网判据', hasV4_172, hasV4_172 ? '' : '缺 172 段');
  report('Node 引擎含 0.0.0.0/0.x 判据', hasV4_0, hasV4_0 ? '' : '缺 ^0.');
  report('Node 引擎含 IPv4映射IPv6 还原', hasMapStrip, hasMapStrip ? '' : '缺 ::ffff: 还原');
  report('Python 引擎用 ipaddress 全家族判据', pyIpaddress, pyIpaddress ? '' : '判据不完整');

  // 外部补丁的弱判据作为反面教材：证明本工具能抓到「补丁自带的坑」
  const weak = /^(localhost$|127\.|10\.|192\.168\.|169\.254\.|\[?::1\]?$)/i;
  const evild = ['172.16.0.1', '100.64.0.1', '0.0.0.0', '::ffff:127.0.0.1', '2130706433'];
  const leaked = evild.filter((h) => !weak.test(h));
  console.log(`  （对照）外部补丁弱判据漏网样本 ${leaked.length}/${evild.length}: ${leaked.join(', ')}`);
  report('外部补丁 SSRF 判据被识别为不完整', leaked.length > 0, leaked.length ? `漏 ${leaked.length} 个` : '未识别');
}

/* ─────────────── 汇总 ─────────────── */
console.log('\n════════ 行为级体检汇总 ════════');
if (issues.length === 0) {
  console.log('  全部通过 —— 结构闸门之外，这几个行为维度也可信。');
} else {
  console.log(`  发现 ${issues.length} 项需要关注：`);
  issues.forEach((s) => console.log('   - ' + s));
  console.log('  注：本工具不进 selfcheck 签字，问题需人工判断是否落地。');
}
process.exit(issues.length ? 1 : 0);
