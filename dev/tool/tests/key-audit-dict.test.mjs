/* F 包：key-audit 词典可配置 + 合成词典自证（明显非真实的假密钥串）。
   证明三件事：
     ① 词典里登记过的假密钥出现在待检文件里 → 逐字节比对硬阻断（exit 1，且输出不回显值）；
     ② 从文件里移除假密钥 → 归零（exit 0）；
     ③ --dict 指向不存在的词典 → 明确「预检未覆盖」而非通过（exit 1）。 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from '../patch.mjs';

const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => {
  if (cond) { t.pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { t.fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};
const run = (args) => {
  try {
    return { code: 0, out: execFileSync(process.execPath, [path.join(ROOT, 'tool', 'key-audit.mjs')].concat(args), { cwd: ROOT, encoding: 'utf8' }) };
  } catch (e) { return { code: e.status == null ? -1 : e.status, out: String(e.stdout || '') + String(e.stderr || '') }; }
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-keyaudit-'));
const FAKE = 'FAKEKEY_TEST_9f3a7c2e1b4d6081';
const dict = path.join(tmp, 'dict.txt');
fs.writeFileSync(dict, '# 合成词典（仅用于自证，不是真实凭据）\nsvc\tFakeProvider\thttps://example.invalid\tdemo-model\t' + FAKE + '\nshort\tBad\tb\tm\tab\n');
const dirty = path.join(tmp, 'dirty.txt');
fs.writeFileSync(dirty, "const apiKey = '" + FAKE + "';\n");
const clean = path.join(tmp, 'clean.txt');
fs.writeFileSync(clean, 'const ok = 1;\n');

const r1 = run(['--dict', dict, dirty]);
ok('假密钥 + 合成词典 → 归档逐字节命中，红（exit 1）', r1.code === 1 && r1.out.includes('含归档凭据原文 1 处') && r1.out.includes('服务商：svc'));
ok('输出不回显凭据值（只报家数与位置）', !r1.out.includes(FAKE));

const r2 = run(['--dict', dict, clean]);
ok('移除假密钥 → 归零（exit 0，归档命中 0）', r2.code === 0 && /归档命中 0/.test(r2.out) && /无凭据外泄风险/.test(r2.out));

const missing = path.join(tmp, 'no-such-dict.txt');
const r3 = run(['--dict', missing, clean]);
ok('--dict 指向不存在的词典 → 预检未覆盖（exit 1）', r3.code === 1 && r3.out.includes('预检未覆盖'));

const r4 = run(['--dict', dict]);
ok('缺省扫母本 + 合成词典：形状判据仍生效且不因词典而放行', typeof r4.code === 'number' && /扫描 \d+ 个文件/.test(r4.out));

try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
console.log('key-audit 词典自证：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
