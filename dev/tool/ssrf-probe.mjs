import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
/* SSRF 判据探针：同步判字面量 + 异步查 DNS。15 个危险样本 + 2 个正常样本。 */
const { ipBlocked, checkUrl } = require('./_ssrf.cjs');
const bad = [
  '172.16.0.1', '100.64.0.1', '0.0.0.0', '::ffff:127.0.0.1', '2130706433',
  '0177.0.0.1', '0x7f.0.0.1', '127.1', '::1', 'fc00::1', 'fe80::1',
  '169.254.169.254', '192.168.1.1', '224.0.0.1', '255.255.255.255',
];
const good = ['1.1.1.1', '8.8.8.8'];
let pass = 0, fail = 0;
for (const h of bad) {
  const r = ipBlocked(h);
  const ok = r.blocked;
  console.log((ok ? '  ✓ ' : '  ✗ ') + 'block ' + h + (r.reason ? '  (' + r.reason + ')' : ''));
  ok ? pass++ : fail++;
}
for (const h of good) {
  const r = ipBlocked(h);
  const ok = !r.blocked;
  console.log((ok ? '  ✓ ' : '  ✗ ') + 'allow ' + h);
  ok ? pass++ : fail++;
}
(async () => {
  for (const u of ['http://127.0.0.1/x', 'http://169.254.169.254/latest/meta-data', 'http://[::1]/', 'file:///etc/passwd', 'http://1.1.1.1/']) {
    const r = await checkUrl(u);
    const expectBlocked = !/1\.1\.1\.1/.test(u);
    const ok = expectBlocked ? !r.ok : r.ok;
    console.log((ok ? '  ✓ ' : '  ✗ ') + 'url ' + u + ' → ' + (r.ok ? 'allow' : 'block: ' + r.reason));
    ok ? pass++ : fail++;
  }
  console.log(`\n合计 ${pass} pass / ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();