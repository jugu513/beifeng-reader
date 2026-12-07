/* 出站 URL 安全判据（Node 预览用）。
   为什么单独成文件：代理是最容易被做成 SSRF 跳板的地方，判据必须可单测。
   覆盖：IPv4 私有/保留/回环/链路本地/组播、IPv6 回环/ULA/链路本地/组播、
   IPv4 映射与 NAT64、十进制/八进制/十六进制/省略写法、DNS 多答案、重定向逐跳。 */
'use strict';
const dns = require('node:dns').promises;
const net = require('node:net');

function normalize(host) {
  let h = String(host || '').trim().toLowerCase();
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  while (h.endsWith('.')) h = h.slice(0, -1);
  return h;
}

function v4ToInt(s) {
  const parts = String(s).split('.');
  if (parts.length < 1 || parts.length > 4) return null;
  /* 单段 32 位整数写法（0x7f000001 / 2130706433 / 017700000001）：
     旧实现逐段 ≤255 校验，把整串十六进制直接判死 → 纯函数层 allow。
     真实 URL 会被规范化，但判据本身不该留洞。 */
  if (parts.length === 1) {
    const p = parts[0];
    if (!/^(0x[0-9a-f]{1,8}|0[0-7]{1,11}|[0-9]{1,10})$/i.test(p)) return null;
    let n;
    if (/^0x/i.test(p)) n = parseInt(p, 16);
    else if (/^0[0-7]+$/.test(p)) n = parseInt(p, 8);
    else n = parseInt(p, 10);
    if (!Number.isFinite(n) || n < 0 || n > 0xffffffff) return null;
    return n >>> 0;
  }
  const nums = [];
  for (const p of parts) {
    if (!/^(0x[0-9a-f]+|0[0-7]*|[0-9]+)$/i.test(p)) return null;
    let n;
    if (/^0x/i.test(p)) n = parseInt(p, 16);
    else if (/^0[0-7]+$/.test(p)) n = parseInt(p, 8);
    else n = parseInt(p, 10);
    if (!Number.isFinite(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  if (nums.length === 1) return nums[0];
  if (nums.length === 2) return (nums[0] << 24) | (nums[1] << 16);
  if (nums.length === 3) return (nums[0] << 24) | (nums[1] << 16) | (nums[2] << 8);
  return ((nums[0] << 24) | (nums[1] << 16) | (nums[2] << 8) | nums[3]) >>> 0;
}

const V4_BLOCKS = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
].map(([base, bits]) => {
  const b = v4ToInt(base);
  return { base: b, mask: bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0 };
});

function v4Blocked(int) {
  if (int === 0xffffffff) return 'broadcast';
  for (const r of V4_BLOCKS) {
    if (((int & r.mask) >>> 0) === ((r.base & r.mask) >>> 0)) return 'private/reserved';
  }
  return null;
}

function ipv6Groups(s) {
  const h = normalize(s);
  if (!h.includes(':')) return null;
  const dbl = h.split('::');
  if (dbl.length > 2) return null;
  const left = dbl[0] ? dbl[0].split(':') : [];
  const right = dbl.length === 2 && dbl[1] ? dbl[1].split(':') : [];
  /* 点分十进制那一段占两个 16 位组，fill 要按组数算，不按字符串段数算。 */
  const rightCount = right.reduce((n, g) => n + (g.includes('.') ? 2 : 1), 0);
  const fill = 8 - left.length - rightCount;
  if (fill < 0) return null;
  const groups = [...left, ...Array(dbl.length === 2 ? fill : 0).fill('0'), ...right];
  /* ::ffff:127.0.0.1 这类「IPv6 里嵌 IPv4」：最后一段是点分十进制，
     parseInt(…,16) 只会得到 127，映射判据永远命中不了。 */
  const last = groups[groups.length - 1];
  if (last && last.includes('.')) {
    const v4 = v4ToInt(last);
    if (v4 === null) return null;
    groups.splice(groups.length - 1, 1, ((v4 >>> 16) & 0xffff).toString(16), (v4 & 0xffff).toString(16));
  }
  if (groups.length !== 8) return null;
  return groups.map(g => parseInt(g || '0', 16));
}

function v6Blocked(s) {
  const g = ipv6Groups(s);
  if (!g) return null;
  if (g.every(x => x === 0)) return 'unspecified';
  if (g.slice(0, 7).every(x => x === 0) && g[7] === 1) return 'loopback';
  /* IPv4 映射 ::ffff:a.b.c.d */
  if (g.slice(0, 5).every(x => x === 0) && g[5] === 0xffff) {
    const int = ((g[6] << 16) | g[7]) >>> 0;
    const r = v4Blocked(int);
    if (r) return 'mapped ' + r;
  }
  /* NAT64 64:ff9b::/96 */
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every(x => x === 0)) {
    const int = ((g[6] << 16) | g[7]) >>> 0;
    const r = v4Blocked(int);
    if (r) return 'nat64 ' + r;
  }
  if ((g[0] & 0xfe00) === 0xfc00) return 'ula';
  if ((g[0] & 0xffc0) === 0xfe80) return 'link-local';
  if ((g[0] & 0xff00) === 0xff00) return 'multicast';
  return null;
}

/* 同步判据：只判字面量，不查 DNS。 */
function ipBlocked(host) {
  const h = normalize(host);
  if (net.isIPv4(h)) { const r = v4Blocked(v4ToInt(h)); return r ? { blocked: true, reason: r } : { blocked: false }; }
  if (h.includes(':')) {
    const r = v6Blocked(h);
    return r ? { blocked: true, reason: r } : { blocked: false };
  }
  /* 可能是十进制/八进制/十六进制 IPv4（URL 解析器会保留原样） */
  if (/^[0-9a-fx.]+$/i.test(h) && h.includes('.')) {
    const int = v4ToInt(h);
    if (int !== null) { const r = v4Blocked(int); if (r) return { blocked: true, reason: r }; }
  }
  if (/^(0x[0-9a-f]{1,8}|0[0-7]{1,11})$/i.test(h)) {
    const int = v4ToInt(h);
    if (int !== null) { const r = v4Blocked(int); if (r) return { blocked: true, reason: r }; }
  }
  if (/^[0-9]+$/.test(h)) {
    const int = Number(h);
    if (Number.isFinite(int) && int <= 0xffffffff) { const r = v4Blocked(int >>> 0); if (r) return { blocked: true, reason: r }; }
  }
  return { blocked: false };
}

async function checkUrl(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { return { ok: false, reason: 'bad url' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, reason: 'protocol ' + u.protocol };
  if (u.username || u.password) return { ok: false, reason: 'credentials in url' };
  const host = normalize(u.hostname);
  const lit = ipBlocked(host);
  if (lit.blocked) return { ok: false, reason: 'blocked host: ' + lit.reason };
  if (!net.isIP(host)) {
    let addrs = [];
    try { addrs = await dns.lookup(host, { all: true, verbatim: true }); } catch (e) { return { ok: false, reason: 'dns failed' }; }
    if (!addrs.length) return { ok: false, reason: 'dns empty' };
    for (const a of addrs) {
      const r = net.isIPv4(a.address) ? (v4Blocked(v4ToInt(a.address)) ? { blocked: true, reason: 'resolved private' } : { blocked: false })
        : (v6Blocked(a.address) ? { blocked: true, reason: 'resolved private' } : { blocked: false });
      if (r.blocked) return { ok: false, reason: 'dns ' + a.address + ': ' + r.reason };
    }
  }
  return { ok: true, url: u, host };
}

module.exports = { checkUrl, ipBlocked, v4Blocked, v6Blocked, normalize };