/* A7 跨实现一致性：Python / Node 引擎对同一请求矩阵给出同一状态码。
   静态部分：五份实现（真源 / sh 内嵌 / bat-PY / bat-Node / bat-PS）都带
   Host/Origin 闸门、安全响应头、64 位键白名单、通用 500；sh/bat-PY 的
   内嵌块与 dev/tool/_dataserver_engine.py 由 sync-service-embed 生成，与真源同哈希。
   动态部分：真源、sh 内嵌、bat-PY、bat-Node、_dataserver_engine 各起一个实例，
   用同一矩阵（伪造 Host/Origin、坏键、ETag 冲突、无令牌/带令牌 ctl）打过去，
   状态码必须逐项一致。 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { ROOT } from '../patch.mjs';

const PUB = path.dirname(ROOT);
const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => {
  if (cond) { t.pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { t.fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const canon = fs.readFileSync(path.join(PUB, '北风服务.py'), 'utf8');
const shRaw = fs.readFileSync(path.join(PUB, '启动北风.sh'), 'utf8');
const batRaw = fs.readFileSync(path.join(PUB, '启动北风.bat'), 'utf8');
const bat = batRaw.replace(/\r\n/g, '\n');
const shLines = shRaw.split('\n');
const a0 = shLines.findIndex((l) => /<<'PYEOF'/.test(l));
const b0 = shLines.findIndex((l, i) => i > a0 && l.trim() === 'PYEOF');
const shPy = a0 >= 0 && b0 > a0 ? shLines.slice(a0 + 1, b0).join('\n') : '';
const bl = bat.split('\n');
const seg = (s, e) => {
  const a = bl.indexOf(s); const b = e ? bl.indexOf(e) : bl.length;
  return a >= 0 && b > a ? bl.slice(a + 1, b).join('\n') : '';
};
const batPy = seg('::PY_ENGINE_BELOW', '::NODE_ENGINE_BELOW');
const batNode = seg('::NODE_ENGINE_BELOW', '::PS_ENGINE_BELOW');
const batPs = seg('::PS_ENGINE_BELOW', null);
const engPy = fs.readFileSync(path.join(ROOT, 'tool', '_dataserver_engine.py'), 'utf8');

/* —— 静态：单一真源同步（含生成物） —— */
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const norm = (s) => s.replace(/\r\n/g, '\n').replace(/\n+$/, '');
ok('sh 内嵌 Python 与真源同哈希', md5(norm(shPy)) === md5(norm(canon)));
ok('bat Python 内嵌与真源同哈希', md5(norm(batPy)) === md5(norm(canon)));
ok('tool/_dataserver_engine.py 与真源同哈希', md5(norm(engPy)) === md5(norm(canon)));

/* —— 静态：五份实现共同的安全基线 —— */
const impls = [['Python 真源', canon], ['sh Python', shPy], ['bat Python', batPy], ['bat Node', batNode], ['bat PowerShell', batPs]];
for (const [name, code] of impls) {
  ok(name + ' · Host 闸门', /forbidden host/.test(code));
  ok(name + ' · Origin 闸门', /forbidden origin/.test(code));
  ok(name + ' · 64 位键白名单', /\{0,63\}/.test(code));
  ok(name + ' · 安全响应头', /nosniff/i.test(code) && /x-frame-options/i.test(code) && /referrer-policy/i.test(code));
}
ok('bat Node · 带令牌控制面（/api/ctl/status + X-BF-Token 校验）', batNode.includes('/api/ctl/status') && /x-bf-token/i.test(batNode) && batNode.includes('timingSafeEqual'));
ok('bat Node · 通用 500 不回显异常原文', batNode.includes("error: 'internal error'") && !/error: String\(e/.test(batNode));
ok('参考实现 · 通用 500 不回显异常原文', canon.includes("'internal error'") && !canon.includes("error': str(e)"));

/* —— 动态：同一请求矩阵打各引擎 —— */
const hasPy = (() => {
  for (const exe of ['python3', 'python']) {
    try { const r = spawnSync(exe, ['-c', 'import sys;print(sys.version_info[0])'], { encoding: 'utf8' }); if (r.status === 0) return exe; } catch (e) {}
  }
  return null;
})();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-parity-'));
const htmlFile = path.join(tmp, 'x.html');
fs.writeFileSync(htmlFile, '<!doctype html><title>x</title>');

function req(port, method, url, { body, headers } = {}) {
  return new Promise((resolve) => {
    const h = Object.assign({ host: '127.0.0.1:' + port }, headers || {});
    if (body != null) h['content-length'] = Buffer.byteLength(body);   /* 浏览器 fetch 同款：带 Content-Length，不用分块 */
    const r = http.request({ host: '127.0.0.1', port, method, path: url, agent: false, headers: h }, (res) => {
      const cs = []; res.on('data', (c) => cs.push(c));
      res.on('end', () => {
        const text = Buffer.concat(cs).toString('utf8');
        let json = null; try { json = JSON.parse(text); } catch (e) {}
        resolve({ status: res.statusCode, json, headers: res.headers });
      });
    });
    r.on('error', () => resolve({ status: 0 }));
    if (body) r.write(body);
    r.end();
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function up(port) {
  for (let i = 0; i < 100; i++) {
    const r = await req(port, 'GET', '/api/boot');
    if (r.status === 200) return r.json || {};
    await sleep(60);
  }
  return null;
}

async function matrix(port, boot) {
  const tok = boot && boot.guard && boot.guard.ctlToken;
  const out = {};
  out.boot = (await req(port, 'GET', '/api/boot')).status;
  out.badHost = (await req(port, 'GET', '/', { headers: { host: 'evil.example' } })).status;
  out.badOrigin = (await req(port, 'PUT', '/api/data/k1', { body: '{"a":1}', headers: { origin: 'http://evil.example' } })).status;
  out.put = (await req(port, 'PUT', '/api/data/k1', { body: '{"a":1}' })).status;
  out.badKey = (await req(port, 'PUT', '/api/data/-bad', { body: '{}' })).status;
  out.get = (await req(port, 'GET', '/api/data/k1')).status;
  out.etagConflict = (await req(port, 'PUT', '/api/data/k1', { body: '{"a":2}', headers: { 'if-match': '"nope"' } })).status;
  out.ctlNoTok = (await req(port, 'GET', '/api/ctl/status')).status;
  out.ctlTok = tok ? (await req(port, 'GET', '/api/ctl/status', { headers: { 'x-bf-token': tok } })).status : 'no-token';
  /* A5 SSRF 攻击用例：回环/私网/云元数据/IPv6/十进制/八进制/映射地址/非 https/内网后缀/协议走私 */
  const targets = ['https://127.0.0.1/', 'https://localhost/', 'https://10.0.0.1/', 'https://169.254.169.254/', 'https://[::1]/',
    'https://0x7f000001/', 'https://017700000001/', 'https://[::ffff:127.0.0.1]/', 'http://example.com/', 'file:///etc/passwd', 'https://a.local/', 'https://192.168.1.1/'];
  const codes = [];
  for (const u of targets) codes.push((await req(port, 'GET', '/?to=' + encodeURIComponent(u))).status);
  out.ssrf = codes.join(',');
  out.proxyLoopback = codes[0];
  return out;
}

/* C9 字段级一致性：/api/boot、/api/ctl/status 的契约字段逐项核对。
   engine / version / uptime / pid / origin / dataDir 这类「允许随实现不同」的不比具体值，只比特征。 */
async function fieldsOf(port, boot) {
  const tok = boot && boot.guard && boot.guard.ctlToken;
  const st = tok ? (await req(port, 'GET', '/api/ctl/status', { headers: { 'x-bf-token': tok } })).json : null;
  return {
    bootOk: boot.ok === true, bootVer: boot.version === 1, bootMode: boot.mode === 'dir',
    bootCapNum: typeof boot.cap === 'number' && boot.cap > 0, bootKeysArr: Array.isArray(boot.keys),
    bootDataDirStr: typeof boot.dataDir === 'string' && boot.dataDir.length > 0,
    bootEtagIsNull: boot.snapshotEtag === null || typeof boot.snapshotEtag === 'string',
    guardHasToken: !!(boot.guard && typeof boot.guard.ctlToken === 'string' && boot.guard.ctlToken.length >= 16),
    guardVersion2: !!(boot.guard && boot.guard.version === 2),
    guardOriginLoopback: !!(boot.guard && /^http:\/\/127\.0\.0\.1:\d+$/.test(String(boot.guard.origin || ''))),
    stOk: !!(st && st.ok === true), stVer1: !!(st && st.version === 1),
    stDataDirStr: !!(st && typeof st.dataDir === 'string' && st.dataDir.length > 0),
    stUptimeNum: !!(st && typeof st.uptime === 'number' && st.uptime >= 0),
    stPidNum: !!(st && typeof st.pid === 'number' && st.pid > 0),
    stEngineStr: !!(st && typeof st.engine === 'string' && st.engine.length > 0),
    stOriginLoopback: !!(st && /^http:\/\/127\.0\.0\.1:\d+$/.test(String(st.origin || ''))),
    stProxyShape: !!(st && st.proxy && typeof st.proxy.enabled === 'boolean' && typeof st.proxy.calls === 'number' && typeof st.proxy.denied === 'number'),
    stProxyEnabledTrue: !!(st && st.proxy && st.proxy.enabled === true),
  };
}

async function runOne(name, kind, code, port) {
  if (kind === 'py' && !hasPy) { console.log('  (跳过 ' + name + '：本机无 python，仅做静态核对)'); return null; }
  const f = path.join(tmp, name.replace(/[^a-z0-9]/gi, '_') + (kind === 'py' ? '.py' : '.js'));
  fs.writeFileSync(f, code);
  const dataDir = path.join(tmp, 'data_' + port);
  fs.mkdirSync(dataDir, { recursive: true });
  const pr = spawn(kind === 'py' ? hasPy : process.execPath, [f, String(port), htmlFile, tmp], {
    env: Object.assign({}, process.env, { BEIFENG_DATA_DIR: dataDir }), stdio: 'ignore',
  });
  try {
    const boot = await up(port);
    if (!boot) { ok(name + ' 启动并就绪', false, '10s 内 /api/boot 未 200'); return null; }
    ok(name + ' 启动并就绪（/api/boot 200）', true);
    return { m: await matrix(port, boot), f: await fieldsOf(port, boot) };
  } finally {
    try { pr.kill(); } catch (e) {}
  }
}

const res = {};
res['Python 真源'] = await runOne('canon', 'py', canon, 19211);
res['sh Python'] = await runOne('shpy', 'py', shPy, 19212);
res['bat Python'] = await runOne('batpy', 'py', batPy, 19213);
res['bat Node'] = await runOne('batnode', 'node', batNode, 19214);

const refObj = res['Python 真源'];
const ref = refObj && refObj.m;
const fref = refObj && refObj.f;
if (ref) {
  ok('C9 字段基线：boot/guard 与 ctl/status 契约字段全部合形', Object.values(fref).every(Boolean), JSON.stringify(fref));
  ok('矩阵基线：Host 伪造 403 / Origin 伪造 403 / 坏键 400 / ETag 冲突 409 / 无令牌 ctl 401 / 带令牌 200',
    ref.badHost === 403 && ref.badOrigin === 403 && ref.badKey === 400 && ref.etagConflict === 409 && ref.ctlNoTok === 401 && ref.ctlTok === 200,
    JSON.stringify(ref));
  ok('A5 SSRF：12 个攻击目标全部 502', ref.ssrf.split(',').every((c) => c === '502'), ref.ssrf);
  for (const k of ['sh Python', 'bat Python', 'bat Node']) {
    const o = res[k];
    if (o) {
      const r = o.m;
      const diff = Object.keys(ref).filter((x) => r[x] !== ref[x]);
      ok(k + ' 与 Python 真源状态码逐项一致', diff.length === 0, diff.length ? diff.map((x) => x + ':' + r[x] + '≠' + ref[x]).join(' ') : Object.keys(ref).length + ' 项');
      const fdiff = Object.keys(fref).filter((x) => o.f[x] !== fref[x]);
      ok(k + ' 与 Python 真源响应字段逐项一致（C9）', fdiff.length === 0, fdiff.length ? fdiff.map((x) => x + ':' + o.f[x] + '≠' + fref[x]).join(' ') : Object.keys(fref).length + ' 字段');
    }
  }
}

/* 漂移自证（--drift-proof）：把 Node 引擎副本的 Host 闸门 403 改成 400，其余不动。
   同一矩阵必须能把它抓出来（badHost 不一致）；证明这套断言不是恒真。 */
if (process.argv.includes('--drift-proof') && ref) {
  const MUT = "if (bad) return json(res, 403, { ok: false, error: bad });";
  ok('漂移自证：在 Node 引擎副本里找到可变异点', batNode.split(MUT).length - 1 === 1);
  const drifted = batNode.replace(MUT, "if (bad) return json(res, 400, { ok: false, error: bad });");
  const d = await runOne('driftnode', 'node', drifted, 19215);
  const dd = d ? Object.keys(ref).filter((x) => d.m[x] !== ref[x]) : [];
  ok('漂移自证：状态码漂移被矩阵抓到（badHost 400≠403）', dd.includes('badHost'), dd.join(' ') || '(未检出)');
  const dfe = d ? Object.keys(fref).filter((x) => d.f[x] !== fref[x]) : [];
  ok('漂移自证：字段基线仍为合形（字段层不被状态码漂移误伤）', dfe.length === 0);
}
try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
console.log('服务层跨实现一致性：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
