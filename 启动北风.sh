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

APP="北风V0.1.0-Preview.html"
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
"""北风守护服务 · 自带运行时版（独立文件，随包携带，不再从 bat 抽取）
仅用 Python 标准库。职责：
  1. 静态托管单文件 HTML（/ 、/index.html）
  2. 数据 API：/api/boot、/api/data/*（GET/PUT/DELETE，原子写 + ETag）
  3. 同源转发代理：/?to=<url>（SSRF 防护：https、公网、DNS 钉 IP）
  4. 控制 API：/api/ctl/* —— 让页面能指挥转发器/服务/数据目录
只绑 127.0.0.1。控制接口带本地令牌，防其它网页 CSRF。
用法: python 北风服务.py <port> <html-file> [app-dir]
"""
import sys, os, re, json, tempfile, ssl, socket, ipaddress, hmac, subprocess, platform, time, threading, hashlib, html as _htmlmod
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs, urlparse, urljoin

# 说明：令牌生成用 os.urandom，比较用 hmac.compare_digest，二者都不依赖 random 模块。
# Windows embeddable Python 未带独立 _random.pyd（3.12 已静态编译进 dll），
# 这样写在任何精简运行时里都稳，不因 secrets→random 的间接依赖翻车。

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
HTML_FILE = sys.argv[2] if len(sys.argv) > 2 else 'index.html'
APP_DIR = os.path.abspath(sys.argv[3]) if len(sys.argv) > 3 else os.path.dirname(os.path.abspath(HTML_FILE))
KEY_RE = re.compile(r'^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$')
MAX_BODY = 256 * 1024 * 1024
PROXY_MAX = 25 * 1024 * 1024
BAD_SUFFIX = re.compile(r'\.(local|internal|localhost|test)$', re.I)
FWD_HDR = re.compile(r'^(authorization|api-key|content-type|accept|accept-language)$', re.I)
UNSAFE_CTYPE = re.compile(r'^(text/html|application/xhtml\+xml|image/svg\+xml|text/xml|application/xml|text/javascript|application/javascript|application/x-javascript)\b', re.I)

def _safe_ctype(ct):
    """代理回传的 content-type 不允许是可在本应用源执行的类型。"""
    ct = (ct or 'application/octet-stream').strip()
    if UNSAFE_CTYPE.match(ct):
        return 'text/plain; charset=utf-8'
    return ct

# ---- 本地控制令牌：随包目录持久化，只让同源页面拿到 ----
TOKEN_FILE = os.path.join(APP_DIR, '.bfctl-token')
def _load_or_make_token():
    try:
        if os.path.exists(TOKEN_FILE):
            with open(TOKEN_FILE, 'r', encoding='utf-8') as f:
                t = f.read().strip()
                if t:
                    return t
    except Exception:
        pass
    t = os.urandom(16).hex()
    try:
        fd, tmp = tempfile.mkstemp(prefix='.bfctl-', dir=APP_DIR)
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(t); f.flush(); os.fsync(f.fileno())
        os.replace(tmp, TOKEN_FILE)
        try:
            os.chmod(TOKEN_FILE, 0o600)
        except Exception:
            pass
    except Exception:
        pass
    return t
CTL_TOKEN = _load_or_make_token()

# ---- 转发器开关：内存态，重启即恢复默认开 ----
class State:
    def __init__(self):
        self.proxy_enabled = True
        self.started_at = time.time()
        self.proxy_calls = 0
        self.proxy_denied = 0
ST = State()
ST_LOCK = threading.Lock()  # 转发器计数跨线程累加：+1 在 GIL 下也非原子，统一加锁
SRV = None  # serve_forever 的实例，供 /api/ctl/quit 优雅关停

# ---- 隔空传书：显式触发才起的临时只读局域网服务（主服务仍只绑 127.0.0.1） ----
# 手机与电脑同一 Wi-Fi，扫页面上的二维码即可打开；每个链接随机 token、15 分钟过期。
# 只提供 GET /t/<token>，不列目录、不接受写入；不改变主服务的回环访问边界。
XFER = {'srv': None, 'port': 0, 'items': {}, 'idle_since': 0.0}
XFER_LOCK = threading.Lock()
def _lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.settimeout(0.2)
            s.connect(('10.255.255.255', 1))
            ip = s.getsockname()[0]
        finally:
            s.close()
        if ip and not ip.startswith('127.'):
            return ip
    except Exception:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith('127.'):
                return ip
    except Exception:
        pass
    return '127.0.0.1'

class _XferHandler(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass
    def _plain(self, code, text):
        b = text.encode('utf-8')
        self.send_response(code)
        self.send_header('content-type', 'text/plain; charset=utf-8')
        self.send_header('cache-control', 'no-store')
        self.send_header('x-content-type-options', 'nosniff')
        self.send_header('referrer-policy', 'no-referrer')
        self.send_header('content-length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)
    def do_GET(self):
        try:
            u = urlparse(self.path)
            if u.path == '/' or u.path == '':
                return self._plain(200, '北风 · 隔空传书（请扫页面上的二维码）')
            if not u.path.startswith('/t/'):
                return self._plain(404, 'not found')
            tid = u.path[3:].strip('/')
            with XFER_LOCK:
                item = XFER['items'].get(tid)
            if not item:
                return self._plain(404, '链接不存在或已过期，请回到电脑上重新扫码')
            if time.time() - item['at'] > 900:
                with XFER_LOCK:
                    XFER['items'].pop(tid, None)
                return self._plain(410, '链接已过期（15 分钟），请回到电脑上重新扫码')
            qs = parse_qs(u.query or '')
            raw = (qs.get('raw') or ['0'])[0] == '1'
            if item['kind'] == 'html' and not raw:
                body = item['body']
                self.send_response(200)
                self.send_header('content-type', 'text/html; charset=utf-8')
                self.send_header('cache-control', 'no-store')
                self.send_header('x-content-type-options', 'nosniff')
                self.send_header('referrer-policy', 'no-referrer')
                self.send_header('content-length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            if raw:
                body = item['body']
                self.send_response(200)
                self.send_header('content-type', 'application/json; charset=utf-8' if item['kind'] == 'json' else 'text/html; charset=utf-8')
                self.send_header('content-disposition', 'attachment; filename="beifeng-transfer.txt"')
                self.send_header('cache-control', 'no-store')
                self.send_header('content-length', str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
            text = item['body'].decode('utf-8', 'replace')
            try:
                pretty = json.dumps(json.loads(text), ensure_ascii=False, indent=2)
            except Exception:
                pretty = text
            nm = _htmlmod.escape(item['name'])
            esc = _htmlmod.escape(pretty)
            page = ('<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
                    '<meta name="viewport" content="width=device-width,initial-scale=1">'
                    '<title>北风 · 传笔记</title>'
                    '<body style="font-family:system-ui;padding:18px;background:#f8f2e8;color:#24211c">'
                    '<h2 style="font-size:18px">' + nm + '</h2>'
                    '<p style="font-size:13px;color:#7a6f5f">来自另一台设备的北风笔记 · 15 分钟内有效</p>'
                    '<textarea id="t" style="width:100%;height:52vh;font-size:13px;padding:10px;border:1px solid #ccc;border-radius:8px">' + esc + '</textarea>'
                    '<div style="display:flex;gap:8px;margin-top:10px">'
                    '<button onclick="navigator.clipboard.writeText(document.getElementById(\'t\').value)" style="flex:1;padding:10px;border:0;border-radius:8px;background:#b23a2e;color:#fff">复制笔记</button>'
                    '<a href="?raw=1" style="flex:1;text-align:center;padding:10px;border-radius:8px;background:#eee;color:#333;text-decoration:none">下载 JSON</a>'
                    '</div></body></html>')
            b = page.encode('utf-8')
            self.send_response(200)
            self.send_header('content-type', 'text/html; charset=utf-8')
            self.send_header('cache-control', 'no-store')
            self.send_header('x-content-type-options', 'nosniff')
            self.send_header('referrer-policy', 'no-referrer')
            self.send_header('content-length', str(len(b)))
            self.end_headers()
            self.wfile.write(b)
        except Exception:
            try:
                self._plain(500, 'error')
            except Exception:
                pass

def _xfer_reaper(srv):
    """所有传书链接过期后自动关掉局域网监听，不在后台长期开放 0.0.0.0。"""
    while True:
        time.sleep(20)
        with XFER_LOCK:
            if XFER['srv'] is not srv:
                return
            now = time.time()
            for k in [k for k, v in XFER['items'].items() if now - v['at'] > 900]:
                XFER['items'].pop(k, None)
            if XFER['items']:
                XFER['idle_since'] = 0.0
                continue
            if XFER['idle_since'] == 0.0:
                XFER['idle_since'] = now
                continue
            if now - XFER['idle_since'] < 60:
                continue
            XFER['srv'] = None
            XFER['port'] = 0
            XFER['idle_since'] = 0.0
        try:
            srv.shutdown()
        except Exception:
            pass
        try:
            srv.server_close()
        except Exception:
            pass
        return

def _ensure_xfer_server():
    with XFER_LOCK:
        if XFER['srv'] is not None:
            return XFER['port']
        try:
            srv = ThreadingHTTPServer(('0.0.0.0', 0), _XferHandler)
            srv.daemon_threads = True
            t = threading.Thread(target=srv.serve_forever, daemon=True)
            t.start()
            XFER['srv'] = srv
            XFER['port'] = srv.server_address[1]
            XFER['idle_since'] = 0.0
            threading.Thread(target=_xfer_reaper, args=(srv,), daemon=True).start()
            return XFER['port']
        except Exception:
            return 0

# ---- 日志落盘（预案）：只记事件与报错，绝不记正文/凭据/令牌 ----
LOG_FILE = os.path.join(APP_DIR, '北风服务.log')
def _rotate_log():
    try:
        if os.path.exists(LOG_FILE):
            try:
                os.replace(LOG_FILE, LOG_FILE + '.1')
            except Exception:
                pass
        with open(LOG_FILE, 'w', encoding='utf-8') as f:
            f.write('%s (日志已自动轮转，上一份见 北风服务.log.1)\n' % time.strftime('%Y-%m-%d %H:%M:%S'))
        return True
    except Exception:
        return False
def log_event(msg):
    try:
        try:
            big = os.stat(LOG_FILE).st_size > 200 * 1024  # 封顶，避免无限涨
        except Exception:
            big = False
        if big:
            _rotate_log()
        with open(LOG_FILE, 'a', encoding='utf-8') as f:
            f.write('%s %s\n' % (time.strftime('%Y-%m-%d %H:%M:%S'), str(msg)[:300]))
    except Exception:
        pass

# ---- 自动预案引擎（被动等待 → 主动巡检自愈）----
# 每种预案 = {id, 名字, 检查函数, 修复函数}。巡检线程定时跑检查，命中异常就自动执行修复，
# 结果记入环形缓冲，页面「设置→本机服务」可读。全程只动本机文件与内存态，不碰正文/凭据。
PLAN_LOG_MAX = 40
_plan_log = []          # 最近执行记录 [{t, id, name, action, ok}]
_plan_lock = threading.Lock()
_plan_stop = threading.Event()

def plan_record(id_, name, action, ok):
    try:
        entry = {'t': time.strftime('%H:%M:%S'), 'id': id_, 'name': name, 'action': action, 'ok': bool(ok)}
        with _plan_lock:
            _plan_log.append(entry)
            if len(_plan_log) > PLAN_LOG_MAX:
                del _plan_log[:len(_plan_log) - PLAN_LOG_MAX]
        log_event('预案[%s] %s · %s' % (id_, action, 'OK' if ok else 'FAIL'))
    except Exception:
        pass

def plan_history():
    try:
        with _plan_lock:
            return [dict(x) for x in _plan_log[-12:]]
    except Exception:
        return []

# 预案①：数据目录不可写/被删 —— 重建并回归默认目录
def _chk_data_dir():
    try:
        return not (os.path.isdir(DATA_DIR) and os.access(DATA_DIR, os.W_OK))
    except Exception:
        return True

def _fix_data_dir():
    try:
        os.makedirs(DATA_DIR, exist_ok=True)
        probe = os.path.join(DATA_DIR, '.bf-probe')
        with open(probe, 'w') as f:
            f.write('1')
        os.unlink(probe)
        return True
    except Exception:
        return False

# 预案②：HTML 缓存失效/源文件被换 —— html_bytes 内部按 mtime 自愈，这里主动触发一次校验
def _chk_html():
    return html_bytes() is None

def _fix_html():
    b = html_bytes()
    return b is not None and len(b) > 1000

# 预案③：控制令牌文件丢失 —— 重建并持久化（页面下次 boot 拿新的）
def _chk_token():
    return not os.path.exists(TOKEN_FILE)

def _fix_token():
    global CTL_TOKEN
    try:
        # 幂等：令牌文件还在且非空就复用，不重新生成。
        # 否则手动「立即体检一次」会换掉令牌，页面手里缓存的旧令牌立刻 401。
        if os.path.exists(TOKEN_FILE):
            with open(TOKEN_FILE, 'r', encoding='utf-8') as f:
                t = f.read().strip()
            if t:
                CTL_TOKEN = t
                return True
        t = os.urandom(16).hex()
        fd, tmp = tempfile.mkstemp(prefix='.bfctl-', dir=APP_DIR)
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(t); f.flush(); os.fsync(f.fileno())
        os.replace(tmp, TOKEN_FILE)
        try:
            os.chmod(TOKEN_FILE, 0o600)
        except Exception:
            pass
        # 同步内存真源：旧版只改磁盘，CTL_TOKEN 仍是旧值 → 磁盘/内存令牌永久分歧，
        # 页面拿到新令牌调 /api/ctl/quit 返 401（P2-4）。必须一并更新全局变量。
        CTL_TOKEN = t
        return True
    except Exception:
        return False

# 预案④：日志过大 —— 提前轮转（log_event 里也有兜底，这里主动巡检）
def _chk_log():
    try:
        return os.stat(LOG_FILE).st_size > 180 * 1024
    except Exception:
        return False

def _fix_log():
    try:
        # 幂等：只有真的超过阈值才轮转，手动体检不会平白截断日志
        if os.stat(LOG_FILE).st_size <= 180 * 1024:
            return True
    except Exception:
        return True
    return _rotate_log()

# 预案⑤：内存态计数异常膨胀（长期不重启时防御性归零，不影响功能）
def _chk_counters():
    return ST.proxy_calls > 10_000_000 or ST.proxy_denied > 10_000_000

def _fix_counters():
    with ST_LOCK:
        if ST.proxy_calls > 10_000_000:
            ST.proxy_calls = 0
        if ST.proxy_denied > 10_000_000:
            ST.proxy_denied = 0
    return True

# 登记表：巡检按序检查，命中即修；每次巡检至多跑完全部（成本低、幂等）
PLANS = [
    ('data-dir', '数据目录', _chk_data_dir, _fix_data_dir, '重建数据目录'),
    ('html', '主程序', _chk_html, _fix_html, '重新载入主程序'),
    ('token', '控制令牌', _chk_token, _fix_token, '重建控制令牌'),
    ('log', '运行日志', _chk_log, _fix_log, '轮转运行日志'),
    ('counters', '计数状态', _chk_counters, _fix_counters, '归零异常计数'),
]

# 执行互斥：自动巡检线程（_plan_loop → run_plans(False)）与手动接口
# （/api/ctl/plans/run → run_plans(True)）可能同时进 run_plans。
# 同一修复（重建令牌 / 轮转日志）跑两次 ⇒ 令牌二次失效、日志重复，故整轮串行。
# 与 _plan_lock（护历史表）分开，两把锁职责不同：
#   _plan_lock     —— 短临界区，只护 _plan_log 环形缓冲的读写
#   _plan_run_lock —— 长临界区，覆盖整轮预案执行
# 加锁顺序恒为 _plan_run_lock → _plan_lock，无反向路径，不存在死锁。
_plan_run_lock = threading.Lock()

def run_plans(force=False):
    """跑一轮自动预案；返回本轮触发并执行的结果列表。force=True 时忽略检查、全跑一遍（手动触发）。
       整轮持锁：后来者等待上一轮结束再跑，不丢弃任何一次体检请求。"""
    fired = []
    with _plan_run_lock:
        for id_, name, chk, fix, action in PLANS:
            try:
                need = True if force else bool(chk())
            except Exception:
                need = False
            if not need:
                continue
            try:
                ok = bool(fix())
            except Exception:
                ok = False
            plan_record(id_, name, action, ok)
            fired.append({'id': id_, 'name': name, 'action': action, 'ok': ok})
    return fired

def _plan_loop():
    # 启动后 20 秒首检，之后每 5 分钟巡检一次；异常频繁时也不加密（避免抖动期反复修）
    if _plan_stop.wait(20):
        return
    while not _plan_stop.is_set():
        try:
            run_plans(False)
        except Exception as e:
            log_event('预案巡检异常：' + str(e)[:120])
        _plan_stop.wait(300)

def start_plan_loop():
    try:
        threading.Thread(target=_plan_loop, name='bf-plans', daemon=True).start()
    except Exception as e:
        log_event('预案线程启动失败：' + str(e)[:120])

# ---- 静态 HTML 缓存：3.1MB 只读一次进内存，避免每次翻页重复读盘 ----
_HTML_CACHE = None
_HTML_CACHE_MTIME = None
def html_bytes():
    global _HTML_CACHE, _HTML_CACHE_MTIME
    try:
        mt = os.stat(HTML_FILE).st_mtime
        if _HTML_CACHE is not None and _HTML_CACHE_MTIME == mt:
            return _HTML_CACHE
        with open(HTML_FILE, 'rb') as f:
            _HTML_CACHE = f.read()
        _HTML_CACHE_MTIME = mt
        return _HTML_CACHE
    except Exception:
        return None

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
        port = u.port or 443
    except ValueError:
        raise ValueError('目标端口无效')
    if not (1 <= port <= 65535):
        raise ValueError('目标端口无效')
    try:
        lit = ipaddress.ip_address(host)
    except ValueError:
        lit = None
    if lit:
        if _is_private(host):
            raise ValueError('目标是内网/环回地址')
        return host, host, port
    infos = socket.getaddrinfo(host, port, socket.AF_UNSPEC, socket.SOCK_STREAM)
    ips = []
    for fam, _, _, _, sa in infos:
        if sa[0] not in ips:
            ips.append(sa[0])
    if not ips:
        raise ValueError('目标解析不到地址')
    if any(_is_private(ip) for ip in ips):
        raise ValueError('目标解析到内网地址')
    return host, ips[0], port   # 钉住校验过的 IP，防 DNS 重绑定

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
DATA_ERROR = ''
def _write_data_marker():
    marker = os.path.join(DATA_DIR, '.bf-data')
    with open(marker, 'w', encoding='utf-8') as f:
        json.dump({'app': 'beifeng', 'kind': 'data', 'version': '0.1.0-Preview'}, f, ensure_ascii=False, indent=2)
    probe = os.path.join(DATA_DIR, '.probe-' + str(os.getpid()))
    with open(probe, 'w', encoding='utf-8') as f:
        f.write('ok')
    os.unlink(probe)

try:
    os.makedirs(DATA_DIR, exist_ok=True)
    _write_data_marker()
except Exception as e:
    DATA_ERROR = str(e)

def list_keys():
    out = []
    try:
        for f in os.listdir(DATA_DIR):
            if f.endswith('.json') and KEY_RE.match(f[:-5]):
                out.append(f[:-5])
    except Exception:
        pass
    return sorted(out)

def etag_bytes(raw):
    return '"' + hashlib.sha1(raw).hexdigest()[:16] + '"'

def etag_of(path):
    try:
        with open(path, 'rb') as f:
            return etag_bytes(f.read())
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

def open_folder(path):
    """只打开自己解析出的数据目录，不接受外部传入路径。"""
    try:
        p = os.path.abspath(path)
        ap = os.path.abspath(APP_DIR)
        dp = os.path.abspath(DATA_DIR)
        # 允许 BEIFENG_DATA_DIR 指向的自定义目录（与解析结果一致即可）；
        # 归属判断用 commonpath，不用 startswith（后者会把 /app-evil 误判为 /app 的子路径）
        if p != dp:
            try:
                if os.path.commonpath([p, ap]) != ap:
                    return False, '目录不在允许范围'
            except Exception:
                return False, '目录不在允许范围'
        if not os.path.isdir(p):
            os.makedirs(p, exist_ok=True)
        sysp = platform.system()
        if sysp == 'Windows':
            os.startfile(p)  # noqa
        elif sysp == 'Darwin':
            subprocess.Popen(['open', p])
        else:
            subprocess.Popen(['xdg-open', p])
        return True, '已打开数据目录'
    except Exception as e:
        return False, '打开失败：' + str(e)[:120]

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a):
        pass
    def _json(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('content-type', 'application/json; charset=utf-8')
        self.send_header('cache-control', 'no-store')
        self.send_header('x-content-type-options', 'nosniff')
        self.send_header('x-frame-options', 'DENY')
        self.send_header('referrer-policy', 'no-referrer')
        self.send_header('content-length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)
    def _static(self):
        b = html_bytes()
        if b is None:
            self.send_response(500); self.end_headers(); return
        self.send_response(200)
        self.send_header('content-type', 'text/html; charset=utf-8')
        self.send_header('cache-control', 'no-store')
        self.send_header('x-content-type-options', 'nosniff')
        self.send_header('x-frame-options', 'DENY')
        self.send_header('referrer-policy', 'no-referrer')
        self.send_header('content-length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)
    def _auth(self):
        """控制接口鉴权：令牌只从 X-BF-Token 头传，恒定时间比较。"""
        supplied = self.headers.get('X-BF-Token') or ''
        if not supplied or not hmac.compare_digest(supplied.encode("utf-8"), CTL_TOKEN.encode("utf-8")):
            self._json(401, {'ok': False, 'error': '需要本地控制令牌'})
            return False
        return True
    def _guard(self):
        """入站 Host/Origin 闸门：挡 DNS rebinding 与跨站请求。

        只监听 127.0.0.1 并不能阻止恶意网页把域名解析到 127.0.0.1 再发请求；
        Host 头是浏览器强制带上、脚本改不了的那一项，因此以它为准，并且要求端口
        与本服务一致（避免别的本地端口冒充）。Origin 只要出现就必须精确等于本服务源。
        """
        host = (self.headers.get('Host') or '').strip().lower()
        if not host:
            self._json(403, {'ok': False, 'error': 'forbidden host'})
            return False
        if host.startswith('['):
            end = host.find(']')
            if end < 0:
                self._json(403, {'ok': False, 'error': 'forbidden host'})
                return False
            hostname = host[:end + 1]
            rest = host[end + 1:]
            port_s = rest[1:] if rest.startswith(':') else ''
        elif ':' in host:
            hostname, port_s = host.rsplit(':', 1)
        else:
            hostname, port_s = host, ''
        if hostname not in ('127.0.0.1', 'localhost', '::1', '[::1]'):
            self._json(403, {'ok': False, 'error': 'forbidden host'})
            return False
        if port_s:
            if not port_s.isdigit() or int(port_s) != PORT:
                self._json(403, {'ok': False, 'error': 'forbidden host'})
                return False
        elif PORT != 80:
            self._json(403, {'ok': False, 'error': 'forbidden host'})
            return False
        origin = (self.headers.get('Origin') or '').strip().lower()
        if origin:
            allowed = {
                'http://127.0.0.1:%d' % PORT,
                'http://localhost:%d' % PORT,
                'http://[::1]:%d' % PORT,
            }
            if origin not in allowed:
                self._json(403, {'ok': False, 'error': 'forbidden origin'})
                return False
        return True

    def _ctl(self, method, url, qs):
        if not self._auth():
            return
        if url == '/api/ctl/status':
            return self._json(200, {
                'ok': True, 'version': 1, 'engine': 'python', 'pid': os.getpid(),
                'protocol': 'http', 'origin': 'http://127.0.0.1:%d' % PORT,
                'dataDir': DATA_DIR, 'dataSource': DATA_SOURCE,
                'proxy': {'enabled': ST.proxy_enabled, 'calls': ST.proxy_calls, 'denied': ST.proxy_denied},
                'platform': platform.system(), 'uptime': int(time.time() - ST.started_at),
                'plans': {'count': len(PLANS), 'fired': len(plan_history()), 'last': plan_history()[-1] if plan_history() else None},
            })
        if url == '/api/ctl/plans':
            return self._json(200, {
                'ok': True,
                'defs': [{'id': p[0], 'name': p[1], 'fix': p[4]} for p in PLANS],
                'history': plan_history(),
                'auto': True,   # 巡检线程常驻，自动执行
            })
        if url == '/api/ctl/plans/run' and method == 'POST':
            fired = run_plans(True)   # 手动全跑一遍，便于用户验证预案引擎活着
            return self._json(200, {'ok': True, 'fired': fired, 'history': plan_history()})
        if url == '/api/ctl/proxy' and method == 'POST':
            try:
                n = int(self.headers.get('content-length') or 0)
                if n < 0:
                    raise ValueError('bad length')
                raw = self.rfile.read(n) if n else b''
                body = json.loads(raw.decode('utf-8') or '{}')
            except Exception:
                body = {}
            act = body.get('enabled')
            if isinstance(act, bool):
                ST.proxy_enabled = act
            elif isinstance(act, str):
                ST.proxy_enabled = act.lower() in ('on', '1', 'true', 'enable', '开')
            return self._json(200, {'ok': True, 'enabled': ST.proxy_enabled})
        if url == '/api/ctl/transfer' and method == 'POST':
            try:
                n = int(self.headers.get('content-length') or 0)
                if n < 0:
                    return self._json(400, {'ok': False, 'error': 'bad length'})
                if n > MAX_BODY:
                    return self._json(413, {'ok': False, 'error': 'too large'})
                raw = self.rfile.read(n) if n else b''
                body = json.loads(raw.decode('utf-8') or '{}')
            except Exception:
                return self._json(400, {'ok': False, 'error': 'bad body'})
            content = body.get('content') if isinstance(body, dict) else ''
            kind = body.get('kind') if isinstance(body, dict) else 'html'
            name = str((body.get('name') if isinstance(body, dict) else '') or '北风轻读包')[:120]
            if not isinstance(content, str) or not content:
                return self._json(400, {'ok': False, 'error': 'empty content'})
            if kind not in ('html', 'json'):
                kind = 'html'
            tid = os.urandom(6).hex()
            now = time.time()
            with XFER_LOCK:
                for k in [k for k, v in XFER['items'].items() if now - v['at'] > 900]:
                    XFER['items'].pop(k, None)
                XFER['items'][tid] = {'name': name, 'kind': kind, 'body': content.encode('utf-8'), 'at': now}
                XFER['idle_since'] = 0.0
            port = _ensure_xfer_server()
            if not port:
                return self._json(500, {'ok': False, 'error': '局域网传书服务启动失败（端口被占用或被防火墙拦截）'})
            ip = _lan_ip()
            return self._json(200, {'ok': True, 'url': 'http://%s:%d/t/%s' % (ip, port, tid), 'token': tid, 'port': port, 'lan': ip != '127.0.0.1', 'expires': 900})
        if url == '/api/ctl/open-folder':
            ok, msg = open_folder(DATA_DIR)
            return self._json(200 if ok else 400, {'ok': ok, 'msg': msg, 'path': DATA_DIR})
        if url == '/api/ctl/quit':
            self._json(200, {'ok': True, 'msg': '服务将在 1 秒后退出'})
            log_event('收到退出指令（page）')
            import threading
            def _do_quit():
                time.sleep(1)                       # 留时间让上面的响应 flush 出去
                try:
                    if SRV is not None:
                        SRV.shutdown()              # 优雅关：serve_forever 返回，handler 正常收尾
                except Exception:
                    pass
                time.sleep(0.3)
                # 「服务退出」不在这里写：本线程是 daemon，shutdown() 一让 serve_forever 返回，
                # 主线程就走到 finally 收尾并结束解释器，daemon 线程会被直接杀掉，
                # 这行永远写不出来（实测日志只有「收到退出指令」没有「服务退出」）。
                # 改由主线程 finally 落盘，见文件末尾。
                os._exit(0)                         # 兜底：确保进程一定退出
            threading.Thread(target=_do_quit, daemon=True).start()
            return
        return self._json(404, {'ok': False, 'error': '未知控制命令'})
    def _proxy_allowed(self):
        """只允许同源页面脚本 fetch 使用代理，挡掉顶层导航/图片等跨源滥用。

        同源 fetch：Sec-Fetch-Dest=empty、Mode=cors、Site=same-origin。
        顶层导航（window.open / 点击链接）：Dest=document，直接拒绝。
        """
        dest = (self.headers.get('Sec-Fetch-Dest') or '').strip().lower()
        mode = (self.headers.get('Sec-Fetch-Mode') or '').strip().lower()
        site = (self.headers.get('Sec-Fetch-Site') or '').strip().lower()
        if dest != 'empty':
            return False
        if mode not in ('cors', 'same-origin'):
            return False
        if site != 'same-origin':
            return False
        return True
    def _proxy(self, method, target):
        """同源代理：把请求发给公网 https 目标，流式回传状态/正文；不记正文与凭据。"""
        if not ST.proxy_enabled:
            with ST_LOCK:
                ST.proxy_denied += 1
            return self._json(503, {'ok': False, 'error': '转发器已关闭（可在程序内重新开启）'})
        if not self._proxy_allowed():
            with ST_LOCK:
                ST.proxy_denied += 1
            return self._json(403, {'ok': False, 'error': '转发器只接受本页脚本请求'})
        started = False
        host = '?'
        try:
            n = 0
            try:
                n = int(self.headers.get('content-length') or 0)
            except Exception:
                raise ValueError('Content-Length 无效')
            if n < 0:
                raise ValueError('Content-Length 无效')
            if n > PROXY_MAX:
                raise ValueError('请求体超过上限')
            body = self.rfile.read(n) if n and method not in ('GET', 'HEAD') else None
            fwd = {k: v for k, v in self.headers.items() if FWD_HDR.match(k)}
            ctx = ssl.create_default_context()
            ctx.check_hostname = True
            ctx.verify_mode = ssl.CERT_REQUIRED
            cur_url = target
            cur_method = method
            cur_body = body
            hops = 0
            while True:
                u = urlparse(cur_url)
                host, ip, port = _public_target(u)
                path = u.path or '/'
                if u.query:
                    path += '?' + u.query
                host_hdr = ('[' + host + ']') if ':' in host else host
                if port != 443:
                    host_hdr += ':%d' % port
                hdr = dict(fwd)
                hdr['Host'] = host_hdr
                hdr['Connection'] = 'close'
                lines = ['%s %s HTTP/1.1' % (cur_method, path)]
                for k, v in hdr.items():
                    lines.append('%s: %s' % (k, v))
                lines.append('Content-Length: %d' % len(cur_body or b''))
                lines.append('')
                lines.append('')
                sock = socket.create_connection((ip, port), timeout=30)
                ssock = None
                try:
                    sock.settimeout(180)  # 流式读取：单块停顿上限，避免挂死线程
                    ssock = ctx.wrap_socket(sock, server_hostname=host)
                    ssock.sendall('\r\n'.join(lines).encode('utf-8') + (cur_body or b''))
                    buf = b''
                    while b'\r\n\r\n' not in buf:
                        c = ssock.recv(8192)
                        if not c:
                            break
                        buf += c
                        if len(buf) > 128 * 1024:
                            raise ValueError('响应头过大')
                    head, sep, rest = buf.partition(b'\r\n\r\n')
                    if not sep:
                        raise ValueError('目标响应不完整')
                    hlines = head.split(b'\r\n')
                    try:
                        status = int(hlines[0].split()[1])
                    except Exception:
                        status = 502
                    # 代理内部跟随重定向（最多 3 跳），每跳都重新做 https + 公网校验
                    if status in (301, 302, 303, 307, 308) and hops < 3:
                        loc = None
                        for ln in hlines[1:]:
                            if ln.lower().startswith(b'location:'):
                                loc = ln.split(b':', 1)[1].strip().decode('latin-1')
                                break
                        if loc:
                            nxt = urljoin(cur_url, loc)
                            hops += 1
                            if status == 303 or (status in (301, 302) and cur_method not in ('GET', 'HEAD')):
                                cur_method = 'GET'
                                cur_body = None
                            cur_url = nxt
                            continue
                    ctype = 'application/octet-stream'
                    cenc = None
                    chunked = False
                    clen = None
                    for ln in hlines[1:]:
                        low = ln.lower()
                        if low.startswith(b'content-type:'):
                            ctype = ln.split(b':', 1)[1].strip().decode('latin-1')
                        elif low.startswith(b'content-encoding:'):
                            cenc = ln.split(b':', 1)[1].strip().decode('latin-1')
                        elif low.startswith(b'transfer-encoding:') and b'chunked' in low:
                            chunked = True
                        elif low.startswith(b'content-length:'):
                            try:
                                clen = int(ln.split(b':', 1)[1].strip())
                            except Exception:
                                clen = None
                    ctype = _safe_ctype(ctype)
                    with ST_LOCK:
                        ST.proxy_calls += 1
                    self.send_response(status)
                    self.send_header('content-type', ctype)
                    if cenc:
                        self.send_header('content-encoding', cenc)
                    if chunked:
                        self.send_header('transfer-encoding', 'chunked')
                    elif clen is not None and clen >= 0:
                        self.send_header('content-length', str(clen))
                    self.send_header('connection', 'close')
                    self.send_header('cache-control', 'no-store')
                    self.send_header('x-content-type-options', 'nosniff')
                    self.send_header('x-frame-options', 'DENY')
                    self.send_header('referrer-policy', 'no-referrer')
                    self.send_header('content-security-policy', "default-src 'none'; sandbox")
                    self.end_headers()
                    started = True
                    self.close_connection = True
                    if cur_method != 'HEAD':
                        if clen is not None and not chunked:
                            remaining = clen
                            if rest and remaining > 0:
                                part = rest[:remaining]
                                self.wfile.write(part)
                                self.wfile.flush()
                                remaining -= len(part)
                            while remaining > 0:
                                c = ssock.recv(min(65536, remaining))
                                if not c:
                                    break
                                self.wfile.write(c)
                                self.wfile.flush()
                                remaining -= len(c)
                        else:
                            if rest:
                                self.wfile.write(rest)
                                self.wfile.flush()
                            while True:
                                c = ssock.recv(65536)
                                if not c:
                                    break
                                self.wfile.write(c)
                                self.wfile.flush()
                    break
                finally:
                    if ssock is not None:
                        try:
                            ssock.close()
                        except Exception:
                            pass
                    else:
                        try:
                            sock.close()
                        except Exception:
                            pass
        except (BrokenPipeError, ConnectionResetError):
            return
        except Exception as e:
            msg = str(e)[:200]
            try:
                host = urlparse(target).hostname or host
            except Exception:
                pass
            print('代理被拒：' + host + ' · ' + msg)
            log_event('代理失败 ' + host + ' · ' + msg)
            # 内部解释器错误（如 [Errno 11001] getaddrinfo failed）不外泄给页面，
            # 只回通用文案（P3-1）；细节留在控制台与日志里供排障。
            if not started:
                try:
                    self._json(502, {'ok': False, 'error': '无法连接目标服务（请检查地址与网络）'})
                except Exception:
                    pass
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization, api-key, X-BF-Token')
        self.send_header('Access-Control-Max-Age', '600')
        self.end_headers()
    def _dispatch(self, method):
        parts = urlsplit(self.path)
        qs = parse_qs(parts.query)
        url = parts.path
        to = (qs.get('to') or [''])[0]
        if to:
            return self._proxy(method, to)
        if url.startswith('/api/ctl/'):
            return self._ctl(method, url, qs)
        if method == 'GET':
            return self._get(url)
        if method == 'POST':
            return self._json(404, {'ok': False, 'error': 'not found'})
        if method == 'PUT':
            return self._put(url)
        if method == 'DELETE':
            return self._delete(url)
        return self._json(404, {'ok': False, 'error': 'not found'})
    def _get(self, url):
        try:
            if url == '/api/boot':
                # 把控制令牌交给同源页面（只有能访问本服务的页面能读到）
                return self._json(200, {'ok': True, 'version': 1, 'dataDir': DATA_DIR, 'source': DATA_SOURCE,
                    'mode': 'dir', 'keys': list_keys(), 'cap': MAX_BODY,
                    'snapshotEtag': etag_of(os.path.join(DATA_DIR, 'snapshot.json')),
                    'guard': {'ctlToken': CTL_TOKEN, 'version': 2, 'origin': 'http://127.0.0.1:%d' % PORT}})
            if url in ('/api/data', '/api/data/'):
                return self._json(200, {'ok': True, 'keys': list_keys()})
            # 键白名单首字符字母数字、长度≤64（与 KEY_RE 同口径）。旧正则缺这两条，
            # 与 list_keys 的 KEY_RE 不一致 → 「写进去却列不出来」的数据黑洞（P1-4）。
            if url.startswith('/api/data/') and not re.match(r'^/api/data/[A-Za-z0-9][A-Za-z0-9_-]{0,63}$', url):
                return self._json(400, {'ok': False, 'error': 'bad key'})
            m = re.match(r'^/api/data/([A-Za-z0-9][A-Za-z0-9_-]{0,63})$', url)
            if m:
                key = m.group(1)
                fp = os.path.join(DATA_DIR, key + '.json')
                try:
                    with open(fp, 'rb') as f:
                        b = f.read()
                except Exception:
                    return self._json(404, {'ok': False, 'error': 'not found'})
                self.send_response(200)
                self.send_header('content-type', 'application/json; charset=utf-8')
                self.send_header('cache-control', 'no-store')
                self.send_header('ETag', etag_bytes(b))
                self.send_header('content-length', str(len(b)))
                self.end_headers()
                self.wfile.write(b)
                return
            return self._static()
        except Exception as e:
            log_event('GET 异常 %s · %s' % (urlsplit(self.path).path[:120], str(e)[:160]))
            self._json(500, {'ok': False, 'error': 'internal error'})
    def _put(self, url):
        m = re.match(r'^/api/data/([A-Za-z0-9][A-Za-z0-9_-]{0,63})$', url)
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
        if n > MAX_BODY:
            return self._json(413, {'ok': False, 'error': 'too large'})
        if n <= 0:
            # 0 字节请求体按「JSON 无效」处理；分块传输（chunked）不支持，回 411 而不是误报 413
            chunked = 'chunked' in (self.headers.get('transfer-encoding') or '').lower()
            return self._json(411 if chunked else 400, {'ok': False, 'error': 'length required' if chunked else 'invalid json'})
        body = self.rfile.read(n).decode('utf-8', 'replace')
        try:
            json.loads(body)
        except Exception:
            return self._json(400, {'ok': False, 'error': 'invalid json'})
        if not atomic_write(fp, body):
            return self._json(500, {'ok': False, 'error': 'write failed'})
        return self._json(200, {'ok': True, 'key': key, 'etag': etag_bytes(body.encode('utf-8'))})
    def _delete(self, url):
        m = re.match(r'^/api/data/([A-Za-z0-9][A-Za-z0-9_-]{0,63})$', url)
        if not m:
            return self._json(400, {'ok': False, 'error': 'bad key'})
        key = m.group(1)
        try:
            os.unlink(os.path.join(DATA_DIR, key + '.json'))
        except Exception:
            pass
        return self._json(200, {'ok': True, 'key': key})
    def _safe(self, method):
        """顶层兜底：客户端提前断开/异常不再冒到线程顶层刷堆栈，也不拖垮其它请求。"""
        try:
            if not self._guard():
                return
            self._dispatch(method)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:
            log_event('请求异常 %s %s · %s' % (method, self.path[:120], str(e)[:120]))
            try:
                self._json(500, {'ok': False, 'error': 'internal error'})
            except Exception:
                pass
    def do_GET(self): self._safe('GET')
    def do_POST(self): self._safe('POST')
    def do_PUT(self): self._safe('PUT')
    def do_DELETE(self): self._safe('DELETE')

if __name__ == '__main__':
    if DATA_ERROR:
        print('[X] 数据目录不可写：%s。把整个文件夹移到 D 盘后重试。' % DATA_ERROR)
        sys.exit(3)
    # daemon_threads：退出时不等挂起的请求线程，避免 Ctrl+C / quit 卡住
    ThreadingHTTPServer.daemon_threads = True
    try:
        SRV = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    except OSError as e:
        # 端口占用预案：给出明确原因与处理方向，而不是静默退出让启动器干等超时
        print('[X] 端口 %d 启动失败：%s' % (PORT, e))
        print('    可能已被另一个北风服务或别的程序占用；关掉后重试，或改用 8791-8811 段内其它端口。')
        sys.exit(2)
    print('Beifeng guard v2 -> http://127.0.0.1:%d/  data=%s  token=%s' % (PORT, DATA_DIR, CTL_TOKEN[:8] + '…'))
    log_event('服务启动 port=%d data=%s source=%s pid=%d' % (PORT, DATA_DIR, DATA_SOURCE, os.getpid()))
    start_plan_loop()   # 自动预案：常驻巡检，异常命中即自愈
    try:
        SRV.serve_forever()
    except KeyboardInterrupt:
        log_event('服务收到 Ctrl+C，退出')
    finally:
        # 退出标记必须由主线程写：页面点「退出本机服务」时 daemon 线程会被解释器先杀掉，
        # 写在那边等于永不落盘，日志里只剩「服务启动」没有配对的「服务退出」（P2-5）。
        log_event('服务退出')
        try:
            SRV.server_close()
        except Exception:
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
