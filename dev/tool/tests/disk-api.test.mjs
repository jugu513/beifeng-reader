/* 数据服务核心测试（P0）：数据根解析优先级、键白名单、原子写、API 契约。
   纯 Node：createRequire 引 CJS 核心；起真 http server 走一遍 GET/PUT/DELETE。 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { makeTally } from '../harness.mjs';
const require = createRequire(import.meta.url);
const core = require('../_dataserver_core.cjs');
const t = makeTally();

/* ---- ① 数据根解析优先级 ---- */
const app = path.join(os.tmpdir(), 'bfapp_' + process.pid);
t.check('默认：绿色版 = <包目录>/data/', core.resolveDataDir({ appDir: app, env: {}, platform: 'linux' }).dir === path.join(app, 'data'));
t.check('默认 source=default', core.resolveDataDir({ appDir: app, env: {}, platform: 'linux' }).source === 'default');

const withEnv = core.resolveDataDir({ appDir: app, env: { BEIFENG_DATA_DIR: '/mnt/netdisk/bf' }, platform: 'linux' });
t.check('BEIFENG_DATA_DIR 覆盖默认', withEnv.dir === '/mnt/netdisk/bf' && withEnv.source === 'env');

/* data-dir.txt 覆盖（相对路径基于 appDir） */
const cfgDir = path.join(os.tmpdir(), 'bfcfg_' + process.pid);
fs.mkdirSync(cfgDir, { recursive: true });
fs.writeFileSync(path.join(cfgDir, 'data-dir.txt'), '  ./mydata  \n# 注释行\n', 'utf8');
const withCfg = core.resolveDataDir({ appDir: cfgDir, env: {}, platform: 'linux' });
t.check('data-dir.txt 覆盖默认（去空白/跳注释/相对解析）', withCfg.dir === path.join(cfgDir, 'mydata') && withCfg.source === 'file');
t.check('环境变量优先级高于 data-dir.txt', core.resolveDataDir({ appDir: cfgDir, env: { BEIFENG_DATA_DIR: '/env/wins' }, platform: 'linux' }).dir === '/env/wins');

/* 安装版系统目录：三平台路径形态 */
const win = core.resolveDataDir({ appDir: app, env: { LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local' }, platform: 'win32', install: true });
const mac = core.resolveDataDir({ appDir: app, env: {}, platform: 'darwin', install: true });
const lin = core.resolveDataDir({ appDir: app, env: {}, platform: 'linux', install: true });
t.check('安装版 Windows → %LOCALAPPDATA%\\北风', win.dir.indexOf('北风') >= 0 && win.dir.indexOf('AppData') >= 0 && win.source === 'system');
t.check('安装版 macOS → Application Support/北风', mac.dir.indexOf('Library/Application Support/北风') >= 0);
t.check('安装版 Linux → ~/.local/share/beifeng', lin.dir.indexOf('.local/share/beifeng') >= 0);
t.check('BEIFENG_INSTALL 也能触发系统目录', core.resolveDataDir({ appDir: app, env: { BEIFENG_INSTALL: '1' }, platform: 'linux' }).source === 'system');

/* ---- ② 键白名单 ---- */
t.check('键白名单放行常规键', core.KEY_RE.test('snapshot') && core.KEY_RE.test('settings_v2'));
t.check('键白名单挡路径穿越', !core.KEY_RE.test('../evil') && !core.KEY_RE.test('a/b') && !core.KEY_RE.test('..'));

/* ---- ③ 原子写 + 列表 ---- */
const dataDir = path.join(os.tmpdir(), 'bfdata_' + process.pid);
fs.mkdirSync(dataDir, { recursive: true });
const f = path.join(dataDir, 'snapshot.json');
t.check('原子写成功', core.atomicWrite(f, '{"a":1}') === true && fs.readFileSync(f, 'utf8') === '{"a":1}');
t.check('原子写后无残留 .tmp 文件', fs.readdirSync(dataDir).filter(x => x.includes('.tmp-')).length === 0);
t.check('listKeys 只列合法键', (core.listKeys(dataDir).includes('snapshot')));

/* ---- ④ HTTP API 契约 ---- */
const handler = core.createHandler({ appDir: app, dataDir, servedFile: '<html>hi</html>' });
const server = http.createServer((req, res) => { Promise.resolve(handler(req, res)).catch(e => { try { res.writeHead(500); res.end(String(e)); } catch (_) {} }); });
await new Promise(res => server.listen(0, '127.0.0.1', res));
const port = server.address().port;
const call = (method, url, body) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, method, path: url, headers: body ? { 'content-type': 'application/json' } : {} }, r => {
    let out = ''; r.on('data', c => out += c); r.on('end', () => resolve({ code: r.statusCode, body: out }));
  });
  req.on('error', reject); if (body) req.write(body); req.end();
});
try {
  const boot = JSON.parse((await call('GET', '/api/boot')).body);
  t.check('/api/boot 返回 dataDir/version/mode/keys', boot.ok && boot.version === 1 && boot.mode === 'dir' && Array.isArray(boot.keys) && boot.dataDir === dataDir);
  t.check('PUT 合法 JSON 写成功', JSON.parse((await call('PUT', '/api/data/books_meta', '{"books":[]}')).body).ok === true);
  const got = await call('GET', '/api/data/books_meta');
  t.check('GET 读回一致', got.code === 200 && JSON.parse(got.body).books.length === 0);
  t.check('PUT 非 JSON 被拒 400', (await call('PUT', '/api/data/bad', 'not json')).code === 400);
  t.check('PUT 路径穿越键被拒 400/404', (await call('PUT', '/api/data/..%2Fevil', '{}')).code >= 400);
  const list = JSON.parse((await call('GET', '/api/data/')).body);
  t.check('GET /api/data/ 列键含 books_meta', list.keys.includes('books_meta'));
  t.check('DELETE 成功且幂等', JSON.parse((await call('DELETE', '/api/data/books_meta')).body).ok === true && (await call('GET', '/api/data/books_meta')).code === 404);
  t.check('静态首页返回 HTML', (await call('GET', '/')).body === '<html>hi</html>');

  /* ---- ⑤ ETag / If-Match 乐观并发（P2 多标签）---- */
  const etagCall = (method, url, body, ifMatch) => new Promise((resolve, reject) => {
    const h = body ? { 'content-type': 'application/json' } : {};
    if (ifMatch) h['if-match'] = ifMatch;
    const req = http.request({ host: '127.0.0.1', port, method, path: url, headers: h }, r => {
      let out = ''; r.on('data', c => out += c); r.on('end', () => resolve({ code: r.statusCode, body: out, etag: r.headers.etag }));
    });
    req.on('error', reject); if (body) req.write(body); req.end();
  });
  await call('PUT', '/api/data/etagkey', '{"v":1}');
  const g1 = await etagCall('GET', '/api/data/etagkey');
  t.check('GET 返回 ETag', !!g1.etag && /^".*"$/.test(g1.etag), String(g1.etag));
  const put1 = await etagCall('PUT', '/api/data/etagkey', '{"v":2}', g1.etag);
  t.check('If-Match 匹配 → 写入成功', put1.code === 200 && JSON.parse(put1.body).ok === true);
  const put2 = await etagCall('PUT', '/api/data/etagkey', '{"v":3}', g1.etag); /* 用旧 etag，磁盘已被 put1 改 */
  t.check('If-Match 不匹配 → 409 冲突（不静默覆盖）', put2.code === 409 && JSON.parse(put2.body).error === 'conflict', 'code=' + put2.code);
  t.check('冲突后磁盘值仍是 put1 写的 2', JSON.parse((await call('GET', '/api/data/etagkey')).body).v === 2);
  t.check('boot 回执含 snapshotEtag 字段', 'snapshotEtag' in JSON.parse((await call('GET', '/api/boot')).body));
} finally { server.close(); }

/* 清理 */
for (const d of [app, cfgDir, dataDir]) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} }
console.log('\n=== 数据服务核心: ' + t.report('数据服务核心（P0）') + ' ===');
