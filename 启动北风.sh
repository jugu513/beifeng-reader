#!/usr/bin/env bash
# 北风 · macOS / Linux 一键启动器（零依赖，只用系统自带 python3）
# ---------------------------------------------------------------------------
# 为什么需要它：双击 HTML 是 file://，Chromium 把 file:// 当不透明源，会禁用
# IndexedDB —— 书和笔记存不住。这个脚本在本机回环起一个只绑 127.0.0.1 的服务，
# 它带数据 API（把书/笔记/设置镜像到包目录旁的 data/）和同源 AI 代理，
# 再替你打开浏览器。关掉终端窗口（Ctrl+C）服务即停，不留后台进程。
#
# 依赖：只要 python3（macOS 装 Xcode Command Line Tools 后自带，Linux 多自带）。
# 没有 python3 也不硬装，会给出人话提示。端口 8791 起顺延到 8811。
set -u
cd "$(dirname "$0")" || exit 1

APP="北风V0.0.1-alpha.html"
PYF="${TMPDIR:-/tmp}/bf_serve_$$.py"

cleanup() { [ -n "${PYF:-}" ] && rm -f "$PYF" 2>/dev/null; }
trap cleanup EXIT INT TERM

# ---- ① 找 python3（真探测：跑一句看输出，不认只会占位的假别名）----
PYBIN=""
for c in python3 python; do
  if command -v "$c" >/dev/null 2>&1; then
    if "$c" -c "import sys;sys.stdout.write('bfok')" 2>/dev/null | grep -q bfok; then
      PYBIN="$c"; break
    fi
  fi
done
if [ -z "$PYBIN" ]; then
  echo "[X] 没找到可用的 python3。" >&2
  echo "    macOS：xcode-select --install 装一下 Command Line Tools；" >&2
  echo "    Linux：用系统包管理器装 python3。装完再双击本脚本。" >&2
  echo "    临时办法：也可直接用浏览器打开 $APP，但那样书和笔记存不进本地数据库。" >&2
  exit 1
fi

if [ ! -f "$APP" ]; then
  echo "[X] 找不到 $APP，请把本脚本和 HTML 放在同一个文件夹里。" >&2
  exit 1
fi

# ---- ② 选空闲端口（8791→8811，用 python 自己探，跨平台一致）----
PORT=$("$PYBIN" - <<'PICK'
import socket
port = 0
for p in range(8791, 8812):
    s = socket.socket()
    try:
        s.bind(('127.0.0.1', p)); port = p; break
    except OSError:
        pass
    finally:
        s.close()
print(port)
PICK
)
if [ -z "$PORT" ] || [ "$PORT" = "0" ]; then
  echo "[X] 8791-8811 都被占用了，关掉占端口的程序再试。" >&2
  exit 1
fi

# ---- ③ 把内嵌的数据服务写到临时文件（每次现写，跑完即删）----
cat > "$PYF" <<'PYEOF'
# -*- coding: utf-8 -*-
"""北风数据服务 · Python 引擎（内嵌进启动 bat，自包含，仅标准库）
用法: python bf_serve.py <port> <html-file> [app-dir]
路由: /api/boot、/api/data/*（GET/PUT/DELETE）、/?to=<url> 同源代理、静态首页。只绑 127.0.0.1。
数据根: BEIFENG_DATA_DIR > <app-dir>/data-dir.txt > <app-dir>/data。
"""
import sys, os, re, json, tempfile, ssl, socket, ipaddress, hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs, urlparse

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
HTML_FILE = sys.argv[2] if len(sys.argv) > 2 else 'index.html'
APP_DIR = os.path.abspath(sys.argv[3]) if len(sys.argv) > 3 else os.path.dirname(os.path.abspath(HTML_FILE))
KEY_RE = re.compile(r'^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$')
MAX_BODY = 256 * 1024 * 1024
PROXY_MAX = 25 * 1024 * 1024
BAD_SUFFIX = re.compile(r'\.(local|internal|localhost|test)$', re.I)
FWD_HDR = re.compile(r'^(authorization|api-key|content-type|accept|accept-language)$', re.I)

def _is_private(raw):
    try:
        ip = ipaddress.ip_address(str(raw).lower().replace('::ffff:', ''))
    except ValueError:
        return True
    return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified

def _public_target(u):
    if u.scheme != 'https':
        raise ValueError('只允许 https 目标')
    host = u.hostname or ''
    if not host or BAD_SUFFIX.search(host):
        raise ValueError('目标主机名被拒')
    try:
        lit = ipaddress.ip_address(host)
    except ValueError:
        lit = None
    if lit:
        if _is_private(host):
            raise ValueError('目标是内网/环回地址')
        return host, host
    infos = socket.getaddrinfo(host, 443, socket.AF_UNSPEC, socket.SOCK_STREAM)
    ips = []
    for fam, _, _, _, sa in infos:
        if sa[0] not in ips:
            ips.append(sa[0])
    if not ips:
        raise ValueError('目标解析不到地址')
    if any(_is_private(ip) for ip in ips):
        raise ValueError('目标解析到内网地址')
    return host, ips[0]   # 钉住校验过的 IP，防 DNS 重绑定

def resolve_data_dir():
    env = os.environ.get('BEIFENG_DATA_DIR')
    if env and env.strip():
        p = env.strip()
        return p if os.path.isabs(p) else os.path.join(APP_DIR, p), 'env'
    cfg = os.path.join(APP_DIR, 'data-dir.txt')
    try:
        if os.path.exists(cfg):
            with open(cfg, 'r', encoding='utf-8') as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith('#'):
                        p = line if os.path.isabs(line) else os.path.join(APP_DIR, line)
                        return p, 'file'
    except Exception:
        pass
    return os.path.join(APP_DIR, 'data'), 'default'

DATA_DIR, DATA_SOURCE = resolve_data_dir()
try:
    os.makedirs(DATA_DIR, exist_ok=True)
except Exception:
    pass

def list_keys():
    out = []
    try:
        for f in os.listdir(DATA_DIR):
            if f.endswith('.json') and KEY_RE.match(f[:-5]):
                out.append(f[:-5])
    except Exception:
        pass
    return sorted(out)

def etag_of(path):
    try:
        with open(path, 'rb') as f:
            return '"' + hashlib.sha1(f.read()).hexdigest()[:16] + '"'
    except Exception:
        return None

def atomic_write(path, text):
    d = os.path.dirname(path)
    tmp = None
    try:
        os.makedirs(d, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix='.' + os.path.basename(path) + '.tmp-', dir=d)
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(text); f.flush(); os.fsync(f.fileno())
        os.replace(tmp, path)
        return True
    except Exception:
        try:
            if tmp: os.unlink(tmp)
        except Exception:
            pass
        return False

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a):
        pass
    def _json(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('content-type', 'application/json; charset=utf-8')
        self.send_header('cache-control', 'no-store')
        self.send_header('content-length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)
    def _static(self):
        try:
            with open(HTML_FILE, 'rb') as f:
                b = f.read()
        except Exception:
            self.send_response(500); self.end_headers(); return
        self.send_response(200)
        self.send_header('content-type', 'text/html; charset=utf-8')
        self.send_header('cache-control', 'no-store')
        self.send_header('content-length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)
    def _proxy(self, method, target):
        """同源代理：把请求发给公网 https 目标，回传状态/正文；不记正文与凭据。"""
        try:
            u = urlparse(target)
            host, ip = _public_target(u)
            n = int(self.headers.get('content-length') or 0)
            if n > PROXY_MAX:
                raise ValueError('请求体超过上限')
            body = self.rfile.read(n) if n and method not in ('GET', 'HEAD') else None
            fwd = {k: v for k, v in self.headers.items() if FWD_HDR.match(k)}
            fwd['Host'] = u.netloc
            ctx = ssl.create_default_context()
            ctx.check_hostname = True
            ctx.verify_mode = ssl.CERT_REQUIRED
            path = u.path or '/'
            if u.query:
                path += '?' + u.query
            with socket.create_connection((ip, 443), timeout=120) as sock:
                with ctx.wrap_socket(sock, server_hostname=host) as ssock:
                    lines = ['%s %s HTTP/1.1' % (method, path)]
                    for k, v in fwd.items():
                        lines.append('%s: %s' % (k, v))
                    lines += ['Content-Length: %d' % len(body or b''), 'Connection: close', '', '']
                    ssock.sendall('\r\n'.join(lines).encode('utf-8') + (body or b''))
                    chunks = []
                    while True:
                        c = ssock.recv(65536)
                        if not c:
                            break
                        chunks.append(c)
                        if sum(len(x) for x in chunks) > PROXY_MAX:
                            raise ValueError('响应体超过上限')
                    raw = b''.join(chunks)
            head, _, resp_body = raw.partition(b'\r\n\r\n')
            hlines = head.split(b'\r\n')
            try:
                status = int(hlines[0].split()[1])
            except Exception:
                status = 502
            ctype = 'application/octet-stream'
            for ln in hlines[1:]:
                if ln.lower().startswith(b'content-type:'):
                    ctype = ln.split(b':', 1)[1].strip().decode('latin-1')
                    break
            if any(ln.lower() == b'transfer-encoding: chunked' for ln in hlines[1:]):
                try:
                    out = bytearray(); rest = resp_body
                    while rest:
                        sz_line, _, rest = rest.partition(b'\r\n')
                        sz = int(sz_line.split(b';')[0], 16)
                        if sz == 0:
                            break
                        out += rest[:sz]; rest = rest[sz + 2:]
                    resp_body = bytes(out)
                except Exception:
                    pass
            self.send_response(status)
            self.send_header('content-type', ctype)
            self.send_header('content-length', str(len(resp_body)))
            self.end_headers()
            if method != 'HEAD':
                self.wfile.write(resp_body)
        except Exception as e:
            msg = str(e)[:200]
            print('代理被拒：' + (urlparse(target).hostname or '?') + ' · ' + msg)
            self._json(502, {'ok': False, 'error': msg})
    def do_OPTIONS(self):
        # 同源代理：本页发出的请求本就同源，一般无需预检；这里仍规范应答，避免个别浏览器对带自定义头的 POST 预检。
        self.send_response(204)
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization, api-key, X-Proxy-Target')
        self.send_header('Access-Control-Max-Age', '600')
        self.end_headers()
    def do_GET(self):
        parts = urlsplit(self.path)
        qs = parse_qs(parts.query)
        to = (qs.get('to') or [''])[0]
        if to:
            return self._proxy('GET', to)
        url = parts.path
        try:
            if url == '/api/boot':
                return self._json(200, {'ok': True, 'version': 1, 'dataDir': DATA_DIR, 'source': DATA_SOURCE, 'mode': 'dir', 'keys': list_keys(), 'cap': MAX_BODY, 'snapshotEtag': etag_of(os.path.join(DATA_DIR, 'snapshot.json'))})
            if url in ('/api/data', '/api/data/'):
                return self._json(200, {'ok': True, 'keys': list_keys()})
            m = re.match(r'^/api/data/([A-Za-z0-9_-]+)$', url)
            if m:
                key = m.group(1)
                fp = os.path.join(DATA_DIR, key + '.json')
                try:
                    with open(fp, 'r', encoding='utf-8') as f:
                        b = f.read().encode('utf-8')
                except Exception:
                    return self._json(404, {'ok': False, 'error': 'not found'})
                self.send_response(200)
                self.send_header('content-type', 'application/json; charset=utf-8')
                self.send_header('cache-control', 'no-store')
                et = etag_of(fp)
                if et: self.send_header('ETag', et)
                self.send_header('content-length', str(len(b)))
                self.end_headers()
                self.wfile.write(b)
                return
            return self._static()
        except Exception as e:
            self._json(500, {'ok': False, 'error': str(e)})
    def do_POST(self):
        parts = urlsplit(self.path)
        to = (parse_qs(parts.query).get('to') or [''])[0]
        if to:
            return self._proxy('POST', to)
        self._json(404, {'ok': False, 'error': 'not found'})
    def do_PUT(self):
        url = urlsplit(self.path).path
        m = re.match(r'^/api/data/([A-Za-z0-9_-]+)$', url)
        if not m:
            return self._json(400, {'ok': False, 'error': 'bad key'})
        key = m.group(1)
        fp = os.path.join(DATA_DIR, key + '.json')
        if_match = self.headers.get('If-Match')
        if if_match:
            cur = etag_of(fp)
            if (cur and cur != if_match) or (not cur and if_match != '*'):
                return self._json(409, {'ok': False, 'error': 'conflict', 'etag': cur})
        try:
            n = int(self.headers.get('content-length', '0'))
        except Exception:
            return self._json(400, {'ok': False, 'error': 'bad length'})
        if n <= 0 or n > MAX_BODY:
            return self._json(413, {'ok': False, 'error': 'too large'})
        body = self.rfile.read(n).decode('utf-8', 'replace')
        try:
            json.loads(body)
        except Exception:
            return self._json(400, {'ok': False, 'error': 'invalid json'})
        if not atomic_write(fp, body):
            return self._json(500, {'ok': False, 'error': 'write failed'})
        return self._json(200, {'ok': True, 'key': key, 'etag': etag_of(fp)})
    def do_DELETE(self):
        url = urlsplit(self.path).path
        m = re.match(r'^/api/data/([A-Za-z0-9_-]+)$', url)
        if not m:
            return self._json(400, {'ok': False, 'error': 'bad key'})
        key = m.group(1)
        try:
            os.unlink(os.path.join(DATA_DIR, key + '.json'))
        except Exception:
            pass
        return self._json(200, {'ok': True, 'key': key})

if __name__ == '__main__':
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    print('Beifeng (python+proxy) -> http://127.0.0.1:%d/  data=%s' % (PORT, DATA_DIR))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
PYEOF

echo "[*] 引擎：Python ($PYBIN) · 端口：$PORT"
# ---- ④ 起服务（前台运行，Ctrl+C 停；trap 负责清理临时文件）----
"$PYBIN" -u "$PYF" "$PORT" "$APP" "$(pwd)" &
SVPID=$!

# ---- ⑤ 等服务就绪再开浏览器（最多等 8 秒）----
URL="http://127.0.0.1:$PORT/"
ok=0
for i in $(seq 1 40); do
  if "$PYBIN" -c "import socket;s=socket.socket();s.settimeout(.2)
try:
 s.connect(('127.0.0.1',$PORT));s.close();raise SystemExit(0)
except Exception:
 raise SystemExit(1)" 2>/dev/null; then ok=1; break; fi
  sleep 0.2
done
if [ "$ok" = "0" ]; then
  echo "[X] 服务没起来——看看上面有没有报错。" >&2
  kill "$SVPID" 2>/dev/null
  exit 1
fi

# ---- ⑥ 打开浏览器：macOS 用 open，Linux 用 xdg-open；都没有就打印地址 ----
if command -v open >/dev/null 2>&1 && [ "$(uname -s)" = "Darwin" ]; then
  open "$URL" >/dev/null 2>&1 &
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 &
else
  echo "[!] 没找到 open / xdg-open，请手动在浏览器打开：$URL"
fi

echo "北风 → $URL"
echo "关闭本窗口（Ctrl+C）即停止服务。"
wait "$SVPID"
