@echo off
chcp 65001 >nul
title 北风 · 本地启动
cd /d "%~dp0"
rem ---- ⓪ 解除下载印记：去掉本目录文件的 Zone.Identifier（网上下载文件的「来自互联网」标记）----
rem    第一次双击仍可能弹蓝色安全警告，点「更多信息 → 仍要运行」即可；跑过一次后本程序自动解除，以后不再弹。
rem （修正：旧版 try/catch 花括号多一个 } → 整条命令语法错、被静默吞掉；且只 -File、
rem   无 -Recurse、无 -Force，漏掉「程序/运行时」子层、目录级 ADS 与隐藏文件。
rem   新版递归覆盖本目录自身 + 全部子项（文件与目录、含隐藏/系统），SilentlyContinue 静默不中断。）
rem （再修正：Get-Item -Stream 对「目录」恒返回 null —— 实测目录级 ADS 一个都删不掉，
rem   而注释却声称覆盖了它。改为直接按 <路径>:Zone.Identifier 删流，目录与文件同一口径。）
powershell -NoProfile -Command "$root='%~dp0'; $items=@(Get-Item -LiteralPath $root -Force -ErrorAction SilentlyContinue) + @(Get-ChildItem -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue); foreach($i in $items){ $p=$i.FullName; if($i.PSIsContainer){ $p=$p.TrimEnd('\') }; Remove-Item -LiteralPath ($p + ':Zone.Identifier') -Force -ErrorAction SilentlyContinue }" >nul 2>&1
setlocal
rem 北风启动器（引擎路由器）：起一个本机服务再打开浏览器。
rem 为什么要服务：双击 HTML 属于 file:// 方式，浏览器会禁用本地数据库，书和笔记存不住。
rem 数据落地（P0）：本地服务带数据 API，把书/笔记/设置镜像到数据根目录（绿色版=包目录\data）。
rem 引擎路由：Python → Node → Windows 自带（PowerShell，零安装保底）。
rem   探测是"真探测"：真跑一句再认输出——Windows 商店的 python.exe 假别名
rem   存在、退出码 0、但什么都不起，只 where 一下会拿到死窗口。
rem 缺环境时先问你要不要装：Y 走 winget 装完复验，N 或装失败走自带方式。
rem 端口 8791 起顺延到 8811；引擎各开独立窗口（cmd /k），关窗即停，报错留得住。
rem 数据根可用 BEIFENG_DATA_DIR 环境变量或包目录旁的 data-dir.txt 覆盖。

set "SELF=%~f0"
set "NODEF=%TEMP%\bf_serve.js"
set "PYF=%TEMP%\bf_serve.py"
set "PSF=%TEMP%\bf_serve.ps1"
set "APP=北风V0.0.1-alpha.html"

rem ---- ① 引擎探测 ----
call :probe
if defined ENGINE goto engine_ok

rem ---- ② 都没有 → 交互式装环境 ----
echo [!] 未检测到 Python 或 Node，本地服务暂时起不来。
echo     选项一：现在自动安装 Python（推荐，走 winget，装完自动验证）
echo     选项二：不装任何东西，用 Windows 自带方式启动（能用，功能略简）
set "ANS="
set /p "ANS=现在安装 Python 吗？(Y/N): "
if /i "%ANS%"=="Y" (
  call "%~dp0安装环境.bat" py
  call :probe
)
if defined ENGINE goto engine_ok
echo [*] 将使用 Windows 自带方式（PowerShell，无需安装任何东西）。
set "ENGINE=ps"

:engine_ok
if "%ENGINE%"=="py" set "ELABEL=Python（%PYCMD%）"
if "%ENGINE%"=="node" set "ELABEL=Node.js"
if "%ENGINE%"=="ps" set "ELABEL=Windows 自带"

rem ---- ③ 选空闲端口（8791→8811，全占则退出）----
call :pick_port
if not defined PORT (
  echo [X] 8791-8811 都被占用了，关掉占端口的程序再试。
  pause
  exit /b 1
)

rem ---- ④ 按引擎启动（独立窗口，出错看得见）----
if "%ENGINE%"=="py" (
  call :extract_py
  if errorlevel 1 exit /b 1
)
if "%ENGINE%"=="node" (
  call :extract_node
  if errorlevel 1 exit /b 1
)
if "%ENGINE%"=="ps" (
  call :extract_ps
  if errorlevel 1 exit /b 1
)
echo [*] 引擎：%ELABEL% · 端口：%PORT%
rem 引擎 app-dir 一律传 "%~dp0."（非 "%~dp0"）：后者尾反斜杠在 cmd/argv 里会吃掉收尾引号，
rem 使 app-dir 末尾多一个字面引号 → GetFullPath 崩（PS 引擎）/ 数据目录变脏 PUT 500（P0-2）。
if "%ENGINE%"=="py" start "北风·本地服务" cmd /k %PYCMD% "%PYF%" %PORT% "%~dp0%APP%" "%~dp0."
if "%ENGINE%"=="node" start "北风·本地服务" cmd /k node "%NODEF%" %PORT% "%~dp0%APP%" "%~dp0."
if "%ENGINE%"=="ps" start "北风·本地服务" cmd /k powershell -NoProfile -ExecutionPolicy Bypass -File "%PSF%" %PORT% "%~dp0%APP%" "%~dp0."

rem 等服务真起来再开浏览器（用 ping 不用 timeout：stdin 被重定向时 timeout.exe 会报错退出）
ping -n 3 127.0.0.1 >nul
powershell -NoProfile -Command "$c=New-Object Net.Sockets.TcpClient;try{$c.Connect('127.0.0.1',%PORT%);$c.Close();exit 0}catch{exit 1}" >nul 2>&1
if errorlevel 1 (
  echo [X] 服务没起来——看「北风·本地服务」窗口里的报错。
  echo     急用可直接双击同目录的 %APP%（file:// 方式，数据不持久）。
  pause
  exit /b 1
)
set "URL=http://127.0.0.1:%PORT%/"
echo   ============================================================
echo    北风地址：%URL%
echo   ============================================================
echo [*] 正在打开浏览器...
rem 主：PowerShell Start-Process 走系统 ShellExecute；start 兜底；再落一个 .url 人工兜底
powershell -NoProfile -Command "Start-Process -FilePath '%URL%'" >nul 2>&1
if errorlevel 1 start "" "%URL%"
> "%~dp0打开北风.url" echo [InternetShortcut]
>>"%~dp0打开北风.url" echo URL=%URL%
>>"%~dp0打开北风.url" echo IconIndex=0
echo [OK] 已在浏览器打开北风。数据存到包目录的 data\ 文件夹（可用 data-dir.txt 改位置）。
echo      浏览器没弹？双击「打开北风.url」或把上面的地址复制到浏览器。
echo      关闭「北风·本地服务」窗口即停止服务。
ping -n 3 127.0.0.1 >nul
exit /b 0

rem ══════════ 子过程 ══════════

:probe
rem 预设 ENGINE（set ENGINE=ps / node）优先：外部显式指定引擎时直接采信，不再真探测。
rem 旧版这里无条件 set "ENGINE=" 把它清掉，导致「想强制走 PowerShell 保底」无路可走，
rem 只能靠把 PATH 削到不含 C:\WINDOWS 才能绕开 py.exe —— 实机复验踩过这个坑。
rem 只认这两个合法值并归一化大小写（下游 if "%ENGINE%"=="ps" 是大小写敏感的）；
rem 其它值（含拼错）当作没预设，照旧真探测，避免静默走到「服务没起来」。
rem 预设 py 不短路：启动行直接用 %PYCMD%，不探测就拿不到它，短路等于起不来。
if /i "%ENGINE%"=="ps" goto probe_preset
if /i "%ENGINE%"=="node" goto probe_preset
set "ENGINE="
set "PYCMD="
where py >\\.\NUL 2>\\.\NUL
if not errorlevel 1 (
  py -3 -c "import sys;sys.stdout.write('bfprobe')" 2>\\.\NUL | findstr /c:"bfprobe" >\\.\NUL && set "PYCMD=py -3"
)
if defined PYCMD set "ENGINE=py"
if defined ENGINE exit /b 0
where python >\\.\NUL 2>\\.\NUL
if not errorlevel 1 (
  python -c "import sys;sys.stdout.write('bfprobe')" 2>\\.\NUL | findstr /c:"bfprobe" >\\.\NUL && set "PYCMD=python"
)
if defined PYCMD set "ENGINE=py"
if defined ENGINE exit /b 0
where node >\\.\NUL 2>\\.\NUL
if not errorlevel 1 (
  node -e "process.stdout.write('bfprobe')" 2>\\.\NUL | findstr /c:"bfprobe" >\\.\NUL && set "ENGINE=node"
)
exit /b 0
:probe_preset
if /i "%ENGINE%"=="ps" set "ENGINE=ps"
if /i "%ENGINE%"=="node" set "ENGINE=node"
exit /b 0

:port_free
powershell -NoProfile -Command "$c=New-Object Net.Sockets.TcpClient;try{$c.Connect('127.0.0.1',%1);$c.Close();exit 1}catch{exit 0}" >nul 2>&1
if not errorlevel 1 set "PORT=%1"
exit /b 0

:pick_port
set "PORT="
for /l %%p in (8791,1,8811) do if not defined PORT call :port_free %%p
exit /b 0

:extract_py
rem Python 引擎夹在两个标记之间，用 PowerShell 切片落盘（Windows 自带）。
powershell -NoProfile -Command "$s=[Environment]::GetEnvironmentVariable('SELF'); $o=[Environment]::GetEnvironmentVariable('PYF'); if(-not $s -or -not $o){exit 2}; $l=[IO.File]::ReadAllLines($s, [Text.Encoding]::UTF8); $a=[array]::IndexOf($l,'::PY_ENGINE_BELOW'); $b=[array]::IndexOf($l,'::NODE_ENGINE_BELOW'); if($a -lt 0 -or $b -le $a){exit 1}; [IO.File]::WriteAllLines($o, $l[($a+1)..($b-1)])"
if errorlevel 1 (
  echo [X] 自解出 Python 引擎失败（标记切片不成功，本文件可能被改动过）。
  pause
  exit /b 1
)
if not exist "%PYF%" (
  echo [X] 自解出 Python 引擎没落盘：%PYF%
  pause
  exit /b 1
)
exit /b 0

:extract_node
rem Node 引擎夹在两个标记之间，用 PowerShell 切片（Windows 自带；-Command 不受执行策略限制）。
rem 路径一律从环境变量取，不拼进命令串：拼进去时空格、&、单引号都会改写这条命令。
powershell -NoProfile -Command "$s=[Environment]::GetEnvironmentVariable('SELF'); $o=[Environment]::GetEnvironmentVariable('NODEF'); if(-not $s -or -not $o){exit 2}; $l=[IO.File]::ReadAllLines($s, [Text.Encoding]::UTF8); $a=[array]::IndexOf($l,'::NODE_ENGINE_BELOW'); $b=[array]::IndexOf($l,'::PS_ENGINE_BELOW'); if($a -lt 0 -or $b -le $a){exit 1}; [IO.File]::WriteAllLines($o, $l[($a+1)..($b-1)])"
if errorlevel 1 (
  echo [X] 自解出 Node 引擎失败（标记切片不成功，本文件可能被改动过）。
  pause
  exit /b 1
)
if not exist "%NODEF%" (
  echo [X] 自解出 Node 引擎没落盘：%NODEF%
  pause
  exit /b 1
)
exit /b 0

:extract_ps
rem PowerShell 引擎是文件尾部整段，more +N 跳过前 N 行落盘（与产品内置启动器同款做法）。
set "PSL="
for /f "tokens=1 delims=:" %%a in ('findstr /n /b "::PS_ENGINE_BELOW" "%SELF%"') do set "PSL=%%a"
if not defined PSL (
  echo [X] 本文件损坏：找不到内嵌引擎标记。
  pause
  exit /b 1
)
more +%PSL% "%SELF%" > "%PSF%"
if not exist "%PSF%" (
  echo [X] 自解出 PowerShell 引擎没落盘：%PSF%
  pause
  exit /b 1
)
exit /b 0
::PY_ENGINE_BELOW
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
            if url.startswith('/api/data/') and not re.match(r'^/api/data/[A-Za-z0-9][A-Za-z0-9_-]{0,63}$', url):
                return self._json(400, {'ok': False, 'error': 'bad key'})
            m = re.match(r'^/api/data/([A-Za-z0-9][A-Za-z0-9_-]{0,63})$', url)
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
        m = re.match(r'^/api/data/([A-Za-z0-9][A-Za-z0-9_-]{0,63})$', url)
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
::NODE_ENGINE_BELOW
/* Beifeng built-in data server · Node engine (extracted by the launcher bat)
   Usage: node bf_serve.js <port> <html-file> [app-dir]
   Routes: /api/boot, /api/data/* (GET/PUT/DELETE), /?to=<url> 同源代理, static home. Binds 127.0.0.1 only.
   Data root: BEIFENG_DATA_DIR > <app-dir>/data-dir.txt > <app-dir>/data. */
'use strict';
const http = require('http');
const https = require('https');
const net = require('net');
const dns = require('dns').promises;
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const port = Number(process.argv[2]);
const file = process.argv[3];
const appDir = path.resolve(process.argv[4] || (file ? path.dirname(file) : process.cwd()));
if (!port || !file) { console.error('usage: node bf_serve.js <port> <html-file> [app-dir]'); process.exit(1); }
try { fs.readFileSync(file); } catch (e) { console.error('[X] cannot read ' + file + ': ' + e.message); process.exit(1); }
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const MAX_BODY = 256 * 1024 * 1024;
const PROXY_MAX = 25 * 1024 * 1024;
const PRIV_V4 = [/^10\./, /^127\./, /^169\.254\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./, /^0\./];
const PRIV_V6 = [/^::1$/, /^fe80/i, /^fc/i, /^fd/i, /^::$/];
function isPrivateIp(raw) {
  const ip = String(raw == null ? '' : raw).toLowerCase().replace(/^::ffff:/, '');
  return net.isIPv4(ip) ? PRIV_V4.some(r => r.test(ip)) : net.isIPv6(ip) ? PRIV_V6.some(r => r.test(ip)) : true;
}
async function assertPublicTarget(u) {
  if (u.protocol !== 'https:') throw new Error('只允许 https 目标');
  const host = u.hostname;
  if (!host || /\.(local|internal|localhost|test)$/i.test(host)) throw new Error('目标主机名被拒');
  if (net.isIP(host)) { if (isPrivateIp(host)) throw new Error('目标是内网/环回地址'); return { host, ip: host }; }
  const recs = await Promise.all([dns.resolve4(host).catch(() => []), dns.resolve6(host).catch(() => [])]);
  const ips = recs.flat();
  if (!ips.length) throw new Error('目标解析不到地址');
  if (ips.some(isPrivateIp)) throw new Error('目标解析到内网地址');
  return { host, ip: ips[0] };   // 钉住校验过的 IP，防 DNS 重绑定
}
const FWD = /^(authorization|api-key|content-type|accept|accept-language)$/i;
function proxyRequest(req, res, target) {
  let u;
  try { u = new URL(target); } catch (e) { return json(res, 502, { ok: false, error: '目标地址格式错误' }); }
  assertPublicTarget(u).then(pinned => new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    const done = () => resolve(Buffer.concat(chunks));
    req.on('data', c => { n += c.length; if (n > PROXY_MAX) { reject(new Error('请求体超过上限')); req.destroy(); } else chunks.push(c); });
    req.on('end', done);
    req.on('error', reject);
  }).then(body => new Promise((resolve, reject) => {
    const headers = {};
    for (const k of Object.keys(req.headers)) if (FWD.test(k)) headers[k] = req.headers[k];
    headers.host = u.host;
    const r = https.request({
      hostname: pinned.ip, port: 443, path: u.pathname + (u.search || ''), method: req.method,
      headers, servername: pinned.host, timeout: 120000,
    }, upstream => {
      const cs = []; let size = 0;
      upstream.on('data', c => { size += c.length; if (size > PROXY_MAX) { reject(new Error('响应体超过上限')); upstream.destroy(); } else cs.push(c); });
      upstream.on('end', () => resolve({ status: upstream.statusCode || 0, headers: upstream.headers || {}, body: Buffer.concat(cs) }));
      upstream.on('error', reject);
    });
    r.on('timeout', () => r.destroy(new Error('目标超时')));
    r.on('error', reject);
    if (body.length) r.write(body);
    r.end();
  })).then(up => {
    res.writeHead(up.status, { 'content-type': up.headers['content-type'] || 'application/octet-stream', 'content-length': up.body.length });
    res.end(up.body);
  })).catch(e => {
    const msg = String((e && e.message) || '转发失败').slice(0, 200);
    console.error('代理被拒：' + (u.hostname || '?') + ' · ' + msg);
    json(res, 502, { ok: false, error: msg });
  });
}
function resolveDataDir() {
  const env = process.env.BEIFENG_DATA_DIR;
  if (env && String(env).trim()) { const p = String(env).trim(); return { dir: path.resolve(appDir, p), source: 'env' }; }
  const cfg = path.join(appDir, 'data-dir.txt');
  try {
    if (fs.existsSync(cfg)) {
      const line = fs.readFileSync(cfg, 'utf8').split(/\r?\n/).map(s => s.trim()).find(s => s && s.charAt(0) !== '#');
      if (line) return { dir: path.resolve(appDir, line), source: 'file' };
    }
  } catch (e) {}
  return { dir: path.join(appDir, 'data'), source: 'default' };
}
const resolved = resolveDataDir();
const DATA_DIR = resolved.dir;
try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {}
function listKeys() {
  const out = [];
  try { for (const f of fs.readdirSync(DATA_DIR)) { if (f.endsWith('.json') && KEY_RE.test(f.slice(0, -5))) out.push(f.slice(0, -5)); } } catch (e) {}
  return out.sort();
}
function etagOf(file) {
  try { return '"' + crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 16) + '"'; } catch (e) { return null; }
}
function atomicWrite(fp, text) {
  let tmp;
  try {
    fs.mkdirSync(path.dirname(fp), { recursive: true });
    tmp = path.join(path.dirname(fp), '.' + path.basename(fp) + '.tmp-' + process.pid + '-' + Math.random().toString(36).slice(2));
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, fp);
    return true;
  } catch (e) { try { if (tmp) fs.unlinkSync(tmp); } catch (_) {} return false; }
}
function json(res, code, obj) {
  const b = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': b.length });
  res.end(b);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(new Error('too large')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
const server = http.createServer(async (req, res) => {
  const full = req.url || '/';
  const qIndex = full.indexOf('?');
  const url = qIndex >= 0 ? full.slice(0, qIndex) : full;
  const method = (req.method || 'GET').toUpperCase();
  const to = new URLSearchParams(qIndex >= 0 ? full.slice(qIndex + 1) : '').get('to') || '';
  if (to) return proxyRequest(req, res, to);          // 同源代理优先于所有静态/数据路由
  if (method === 'OPTIONS') {
    res.writeHead(204, { 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'Content-Type, Authorization, api-key, X-Proxy-Target', 'access-control-max-age': '600' });
    return res.end();
  }
  try {
    if (url === '/api/boot') return json(res, 200, { ok: true, version: 1, dataDir: DATA_DIR, source: resolved.source, mode: 'dir', keys: listKeys(), cap: MAX_BODY, snapshotEtag: etagOf(path.join(DATA_DIR, 'snapshot.json')) });
    if (url === '/api/data' || url === '/api/data/') return json(res, 200, { ok: true, keys: listKeys() });
    const m = url.match(/^\/api\/data\/([A-Za-z0-9_-]+)$/);
    if (m) {
      const key = m[1];
      if (!KEY_RE.test(key)) return json(res, 400, { ok: false, error: 'bad key' });
      const fp = path.join(DATA_DIR, key + '.json');
      if (method === 'GET') {
        try {
          const t = fs.readFileSync(fp, 'utf8');
          const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
          const et = etagOf(fp); if (et) h.etag = et;
          res.writeHead(200, h); return res.end(t);
        } catch (e) { return json(res, 404, { ok: false, error: 'not found' }); }
      }
      if (method === 'PUT') {
        const ifMatch = req.headers['if-match'];
        if (ifMatch) {
          const cur = etagOf(fp);
          if ((cur && cur !== ifMatch) || (!cur && ifMatch !== '*')) return json(res, 409, { ok: false, error: 'conflict', etag: cur });
        }
        let body; try { body = await readBody(req); } catch (e) { return json(res, 413, { ok: false, error: 'too large' }); }
        try { JSON.parse(body); } catch (e) { return json(res, 400, { ok: false, error: 'invalid json' }); }
        if (!atomicWrite(fp, body)) return json(res, 500, { ok: false, error: 'write failed' });
        return json(res, 200, { ok: true, key: key, etag: etagOf(fp) });
      }
      if (method === 'DELETE') { try { fs.unlinkSync(fp); } catch (e) {} return json(res, 200, { ok: true, key: key }); }
      return json(res, 405, { ok: false, error: 'method not allowed' });
    }
    if (url === '/' || url === '/index.html' || /\.(html?|txt)$/.test(url)) {
      const b = fs.readFileSync(file);
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-length': b.length });
      return res.end(b);
    }
    res.writeHead(404); res.end('404');
  } catch (e) { try { json(res, 500, { ok: false, error: String(e && e.message || e) }); } catch (_) {} }
});
server.on('error', (e) => { console.error('[X] server failed: ' + e.message); process.exit(1); });
server.listen(port, '127.0.0.1', () => { console.log('Beifeng (node+proxy) -> http://127.0.0.1:' + port + '/  data=' + DATA_DIR); });
::PS_ENGINE_BELOW
# Beifeng data server · PowerShell engine (self-contained, built-in on Windows)
# Usage: powershell -File bf_serve.ps1 <port> <html-file> [app-dir]
# Routes: /api/boot, /api/data/* (GET/PUT/DELETE), /?to=<url> 同源代理, static home. Binds 127.0.0.1 only.
# Data root: BEIFENG_DATA_DIR > <app-dir>/data-dir.txt > <app-dir>/data.
param([int]$Port, [string]$File, [string]$AppDir)
$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $File)) { Write-Host "[X] file not found: $File"; exit 1 }
if (-not $AppDir) { $AppDir = Split-Path -Parent $File }
# 容错：脏路径（如尾部多了字面引号）曾让 GetFullPath 抛 "Illegal characters in path."，
# 配合 $ErrorActionPreference='Stop' 令整个 PS 引擎启动即崩（P0-5①）。P0-2 已在调用侧
# 改传 "%~dp0." 根治；这里再兜一层，清洗尾引号并容错，避免引擎再因单个坏参数全崩。
$AppDir = ($AppDir -replace '["'']+$','')
try { $AppDir = [IO.Path]::GetFullPath($AppDir) } catch { $AppDir = Split-Path -Parent $File }
function Resolve-DataDir {
  $envDir = $env:BEIFENG_DATA_DIR
  if ($envDir -and $envDir.Trim()) {
    $p = $envDir.Trim()
    if (-not [IO.Path]::IsPathRooted($p)) { $p = Join-Path $AppDir $p }
    return @([IO.Path]::GetFullPath($p), 'env')
  }
  $cfg = Join-Path $AppDir 'data-dir.txt'
  if (Test-Path -LiteralPath $cfg) {
    foreach ($line in [IO.File]::ReadAllLines($cfg)) {
      $s = $line.Trim()
      if ($s -and -not $s.StartsWith('#')) {
        if (-not [IO.Path]::IsPathRooted($s)) { $s = Join-Path $AppDir $s }
        return @([IO.Path]::GetFullPath($s), 'file')
      }
    }
  }
  return @((Join-Path $AppDir 'data'), 'default')
}
$dd = Resolve-DataDir
$DATA_DIR = $dd[0]; $DATA_SOURCE = $dd[1]
try { [IO.Directory]::CreateDirectory($DATA_DIR) | Out-Null } catch {}
function Get-Keys {
  $out = @()
  try { foreach ($f in [IO.Directory]::GetFiles($DATA_DIR, '*.json')) {
    $n = [IO.Path]::GetFileNameWithoutExtension($f)
    if ($n -match '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$') { $out += $n }
  } } catch {}
  return @($out | Sort-Object)
}
function Write-Json($code, $obj) {
  $b = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Compress -Depth 12))
  $r = $ctx.Response
  $r.StatusCode = $code
  $r.ContentType = 'application/json; charset=utf-8'
  $r.Headers.Add('Cache-Control', 'no-store')
  $r.ContentLength64 = $b.Length
  $r.OutputStream.Write($b, 0, $b.Length)
  $r.OutputStream.Close()
}
function Get-ETag($path) {
  try {
    $h = (Get-FileHash -LiteralPath $path -Algorithm SHA1).Hash
    return '"' + $h.Substring(0, 16).ToLower() + '"'
  } catch { return $null }
}
function Atomic-Write($path, $text) {
  try {
    $dir = [IO.Path]::GetDirectoryName($path)
    [IO.Directory]::CreateDirectory($dir) | Out-Null
    $tmp = Join-Path $dir ('.' + [IO.Path]::GetFileName($path) + '.tmp-' + [Guid]::NewGuid().ToString('N'))
    [IO.File]::WriteAllText($tmp, $text, (New-Object Text.UTF8Encoding($false)))
    # .NET Framework 4.x（Windows PowerShell 5.1）只有 Move(String,String) 两参重载，
    # 三参 Move(src,dst,overwrite) 是 .NET Core 3.0+ 才有：实机实测抛
    # "Cannot find an overload for Move and the argument count: 3"，吞掉后所有 PUT 500。
    # 改为先删已存在目标再两参 Move，达到同样的覆盖语义（同一目录内 rename，原子）。
    if (Test-Path -LiteralPath $path) { [IO.File]::Delete($path) }
    [IO.File]::Move($tmp, $path)
    return $true
  } catch {
    # 失败要清掉临时文件，否则每次失败 PUT 都留一个 .tmp-*，长期泄漏磁盘（P0-5 附带）。
    try { if ($tmp -and (Test-Path -LiteralPath $tmp)) { [IO.File]::Delete($tmp) } } catch {}
    return $false
  }
}
# ---- 同源代理安全判据（与 Node/Python 版同边界，Windows .NET Framework 可行）----
function Test-PrivateIp([string]$raw) {
  # 先解析成 IPAddress，再按「规范化后的地址」判私有 —— 不能拿原始字符串直接比。
  # 实测：Uri.Host 对 IPv6 字面量返回带方括号的全展开大写形态（[0000:0000:...:0001]），
  # 旧版拿它去比 '^fe80' / '::1' 全部落空，::1 / fe80::1 / fd00::1 / :: / ::ffff:127.0.0.1
  # 一律被判成公网（SSRF 判据对 IPv6 整体失效）。v4 走原正则，行为不变。
  $s = $raw.Trim()
  if ($s.StartsWith('[') -and $s.EndsWith(']')) { $s = $s.Substring(1, $s.Length - 2) }
  [Net.IPAddress]$parsed = $null
  if (-not [Net.IPAddress]::TryParse($s, [ref]$parsed)) { return $true }   # 认不出按私有处理
  # v4 映射地址（::ffff:127.0.0.1）还原成 v4 再判，否则内网/环回能借映射形态绕过。
  if ($parsed.IsIPv4MappedToIPv6) {
    try { $parsed = $parsed.MapToIPv4() } catch { return $true }
  }
  $ip = $parsed.IPAddressToString.ToLower()
  if ($parsed.AddressFamily -eq [Net.Sockets.AddressFamily]::InterNetwork) {
    foreach ($re in @('^10\.','^127\.','^169\.254\.','^192\.168\.','^172\.(1[6-9]|2\d|3[01])\.','^0\.')) {
      if ($ip -match $re) { return $true }
    }
    return $false
  }
  if ($parsed.AddressFamily -eq [Net.Sockets.AddressFamily]::InterNetworkV6) {
    if ($ip -eq '::1' -or $ip -match '^fe80' -or $ip -match '^fc' -or $ip -match '^fd' -or $ip -eq '::') { return $true }
    return $false
  }
  return $true
}
function Resolve-PublicTarget([Uri]$u) {
  if ($u.Scheme -ne 'https') { throw '只允许 https 目标' }
  # $Host 是 PowerShell 内置只读自动变量，赋值即抛 SessionStateUnauthorizedAccessException，
  # 导致 SSRF 判据一行都跑不到（实机 P0-5）。改名 $tHost 避开保留字。
  $tHost = $u.Host
  if (-not $tHost -or $tHost -match '\.(local|internal|localhost|test)$') { throw '目标主机名被拒' }
  # 返回三段：Host 头用原样（IPv6 字面量必须带方括号）、连接用的规范化 IP、TLS 校验用的名字。
  [Net.IPAddress]$lit = $null
  if ([Net.IPAddress]::TryParse($tHost, [ref]$lit)) {
    if (Test-PrivateIp $tHost) { throw '目标是内网/环回地址' }
    $canon = $lit.IPAddressToString
    return @($tHost, $canon, $canon)
  }
  $addrs = [Net.Dns]::GetHostAddresses($tHost)
  $ips = @()
  foreach ($a in $addrs) { if ($ips -notcontains $a.IPAddressToString) { $ips += $a.IPAddressToString } }
  if ($ips.Count -eq 0) { throw '目标解析不到地址' }
  foreach ($ip in $ips) { if (Test-PrivateIp $ip) { throw '目标解析到内网地址' } }
  return @($tHost, $ips[0], $tHost)   # 钉住校验过的 IP，防 DNS 重绑定
}
function Write-Proxy($method, $target) {
  try {
    $u = New-Object Uri($target)
    $pt = Resolve-PublicTarget $u
    $tHost = $pt[0]; $ip = $pt[1]; $tlsName = $pt[2]
    $req = $ctx.Request
    $len = $req.ContentLength64
    if ($len -gt 25 * 1024 * 1024) { throw '请求体超过上限' }
    $body = $null
    if ($len -gt 0 -and $method -notin @('GET','HEAD')) {
      $buf = New-Object byte[] $len; $read = 0
      while ($read -lt $len) { $n = $req.InputStream.Read($buf, $read, $len - $read); if ($n -le 0) { break }; $read += $n }
      $body = $buf[0..($read-1)]
    }
    # 钉住 IP 建 TCP，SNI/证书校验用真实主机名
    # 默认 TcpClient() 只支持 IPv4，连 AAAA 目标直接抛
    # "An address incompatible with the requested protocol was used" —— 公网 v6 目标一个都代理不了。
    if ($ip -match ':') { $client = New-Object Net.Sockets.TcpClient([Net.Sockets.AddressFamily]::InterNetworkV6) }
    else { $client = New-Object Net.Sockets.TcpClient }
    $client.Connect($ip, 443)
    $stream = $client.GetStream()
    $ssl = New-Object Net.Security.SslStream($stream, $false)
    $ssl.AuthenticateAsClient($tlsName)
    $path = $u.AbsolutePath; if (-not $path) { $path = '/' }
    if ($u.Query) { $path += $u.Query }
    $lines = New-Object System.Collections.Generic.List[string]
    $lines.Add("$method $path HTTP/1.1")
    $fwdNames = @('authorization','api-key','content-type','accept','accept-language')
    foreach ($k in $fwdNames) { $v = $req.Headers[$k]; if ($v) { $lines.Add("$k`: $v") } }
    $bodyLen = 0; if ($body) { $bodyLen = $body.Length }
    $lines.Add("Host`: $($u.Host)")
    $lines.Add("Content-Length`: $bodyLen")
    $lines.Add("Connection`: close")
    $lines.Add(''); $lines.Add('')
    $headBytes = [Text.Encoding]::ASCII.GetBytes(($lines -join "`r`n"))
    $ssl.Write($headBytes, 0, $headBytes.Length)
    if ($body) { $ssl.Write($body, 0, $body.Length) }
    $ms = New-Object IO.MemoryStream
    $tmp = New-Object byte[] 65536
    while (($n = $ssl.Read($tmp, 0, $tmp.Length)) -gt 0) {
      $ms.Write($tmp, 0, $n)
      if ($ms.Length -gt 25 * 1024 * 1024) { throw '响应体超过上限' }
    }
    $ssl.Dispose(); $client.Close()
    $raw = $ms.ToArray()
    $sep = [Text.Encoding]::ASCII.GetBytes("`r`n`r`n")
    $idx = -1
    for ($i=0; $i -lt $raw.Length - 3; $i++) { if ($raw[$i] -eq $sep[0] -and $raw[$i+1] -eq $sep[1] -and $raw[$i+2] -eq $sep[2] -and $raw[$i+3] -eq $sep[3]) { $idx = $i; break } }
    if ($idx -lt 0) { throw '上游响应格式错误' }
    $headText = [Text.Encoding]::ASCII.GetString($raw, 0, $idx)
    $respBody = $raw[($idx+4)..($raw.Length-1)]
    $hlines = $headText -split "`r`n"
    $status = 502
    if ($hlines[0] -match 'HTTP/\d\.\d\s+(\d+)') { $status = [int]$Matches[1] }
    $ctype = 'application/octet-stream'
    foreach ($ln in $hlines) { if ($ln -match '(?i)^content-type:\s*(.+)$') { $ctype = $Matches[1].Trim(); break } }
    # 解一层 chunked
    if ($hlines -match '(?i)^transfer-encoding:\s*chunked') {
      try {
        $txt = [Text.Encoding]::GetEncoding(28591).GetString($respBody)
        $out = New-Object IO.MemoryStream
        $pos = 0
        while ($pos -lt $txt.Length) {
          $eol = $txt.IndexOf("`r`n", $pos); if ($eol -lt 0) { break }
          $szLine = $txt.Substring($pos, $eol - $pos); $pos = $eol + 2
          $sz = [Convert]::ToInt32(($szLine -split ';')[0], 16)
          if ($sz -eq 0) { break }
          $b = [Text.Encoding]::GetEncoding(28591).GetBytes($txt.Substring($pos, $sz))
          $out.Write($b, 0, $b.Length); $pos += $sz + 2
        }
        $respBody = $out.ToArray()
      } catch {}
    }
    $r = $ctx.Response; $r.StatusCode = $status; $r.ContentType = $ctype
    $r.Headers.Add('Cache-Control','no-store'); $r.ContentLength64 = $respBody.Length
    $r.OutputStream.Write($respBody,0,$respBody.Length); $r.OutputStream.Close()
  } catch {
    $msg = [string]$_.Exception.Message
    if ($msg.Length -gt 200) { $msg = $msg.Substring(0,200) }
    Write-Host ('代理被拒：' + $(try {(New-Object Uri($target)).Host} catch {'?'}) + ' · ' + $msg)
    # 内部异常（如 .NET 的 Exception calling "Connect"… / No such host is known）不外泄给页面，
    # 只回通用文案（P3-1，与 Python 引擎同口径）；细节留在控制台供排障。
    Write-Json 502 @{ ok=$false; error='无法连接目标服务（请检查地址与网络）' }
  }
}
$l = New-Object Net.HttpListener
$l.Prefixes.Add("http://127.0.0.1:$Port/")
try { $l.Start() } catch {
  Write-Host "[X] cannot listen on port ${Port}: $_"
  Write-Host "    degraded mode: open the file directly (books/notes will NOT persist):"
  Write-Host "    $File"
  Start-Process -FilePath $File
  exit 1
}
$bytes = [IO.File]::ReadAllBytes($File)
Write-Host "Beifeng (windows built-in+proxy) -> http://127.0.0.1:$Port/  data=$DATA_DIR"
while ($true) {
  $ctx = $l.GetContext()
  try {
    $p = $ctx.Request.Url.AbsolutePath
    $m = $ctx.Request.HttpMethod
    # 入站 Host/Origin 闸门（与 Python/Node 同口径）：挡 DNS rebinding 与跨站写。
    $hn = [string]$ctx.Request.Headers['Host']
    if ($hn.StartsWith('[')) { $i = $hn.IndexOf(']'); if ($i -ge 0) { $hn = $hn.Substring(0, $i + 1) } }
    else { $c = $hn.IndexOf(':'); if ($c -ge 0) { $hn = $hn.Substring(0, $c) } }
    $hn = $hn.ToLowerInvariant()
    if (@('127.0.0.1','localhost','::1','[::1]') -notcontains $hn) { Write-Json 403 @{ ok=$false; error='forbidden host' }; continue }
    if ($m -eq 'POST' -or $m -eq 'PUT' -or $m -eq 'DELETE') {
      $origin = [string]$ctx.Request.Headers['Origin']
      if ($origin) {
        $oh = $(try { ([Uri]$origin).Host.ToLowerInvariant() } catch { '?' })
        if (@('127.0.0.1','localhost','::1') -notcontains $oh) { Write-Json 403 @{ ok=$false; error='forbidden origin' }; continue }
      }
    }
    $to = $ctx.Request.QueryString['to']
    if ($to) { Write-Proxy $m $to; continue }
    if ($m -eq 'OPTIONS') {
      $r = $ctx.Response; $r.StatusCode = 204
      $r.Headers.Add('Access-Control-Allow-Methods','GET, POST, OPTIONS')
      $r.Headers.Add('Access-Control-Allow-Headers','Content-Type, Authorization, api-key, X-Proxy-Target')
      $r.Headers.Add('Access-Control-Max-Age','600'); $r.Close(); continue
    }
    if ($p -eq '/api/boot') { Write-Json 200 @{ ok=$true; version=1; dataDir=$DATA_DIR; source=$DATA_SOURCE; mode='dir'; keys=@(Get-Keys); cap=268435456; snapshotEtag=(Get-ETag (Join-Path $DATA_DIR 'snapshot.json')) }; continue }
    if ($p -eq '/api/data' -or $p -eq '/api/data/') { Write-Json 200 @{ ok=$true; keys=@(Get-Keys) }; continue }
    # 键白名单（P1-4）：文档口径为首字符字母数字、长度≤64。旧正则 [A-Za-z0-9_-]+ 缺这两条，
    # 与 listKeys 的 KEY_RE 不一致 → 「写进去却列不出来」的数据黑洞。这里先拦非法键返 400，
    # 再收紧路由正则，与 Python / Node 引擎同口径。
    if ($p -like '/api/data/*' -and $p -notmatch '^/api/data/[A-Za-z0-9][A-Za-z0-9_-]{0,63}$') { Write-Json 400 @{ ok=$false; error='bad key' }; continue }
    $mm = [regex]::Match($p, '^/api/data/([A-Za-z0-9][A-Za-z0-9_-]{0,63})$')
    if ($mm.Success) {
      $key = $mm.Groups[1].Value
      $fp = Join-Path $DATA_DIR ($key + '.json')
      if ($m -eq 'GET') {
        if (Test-Path -LiteralPath $fp) {
          $b = [IO.File]::ReadAllBytes($fp)
          $r = $ctx.Response; $r.StatusCode=200; $r.ContentType='application/json; charset=utf-8'
          $r.Headers.Add('Cache-Control','no-store')
          $et = Get-ETag $fp; if ($et) { $r.Headers.Add('ETag', $et) }
          $r.ContentLength64=$b.Length
          $r.OutputStream.Write($b,0,$b.Length); $r.OutputStream.Close()
        } else { Write-Json 404 @{ ok=$false; error='not found' } }
        continue
      }
      if ($m -eq 'PUT') {
        $ifMatch = $ctx.Request.Headers['If-Match']
        if ($ifMatch) {
          $cur = Get-ETag $fp
          if (($cur -and $cur -ne $ifMatch) -or (-not $cur -and $ifMatch -ne '*')) { Write-Json 409 @{ ok=$false; error='conflict'; etag=$cur }; continue }
        }
        $len = $ctx.Request.ContentLength64
        if ($len -le 0 -or $len -gt 268435456) { Write-Json 413 @{ ok=$false; error='too large' }; continue }
        $buf = New-Object byte[] $len; $read = 0
        while ($read -lt $len) { $n = $ctx.Request.InputStream.Read($buf, $read, $len - $read); if ($n -le 0) { break }; $read += $n }
        $text = [Text.Encoding]::UTF8.GetString($buf, 0, $read)
        try { $null = $text | ConvertFrom-Json } catch { Write-Json 400 @{ ok=$false; error='invalid json' }; continue }
        if (Atomic-Write $fp $text) { Write-Json 200 @{ ok=$true; key=$key; etag=(Get-ETag $fp) } } else { Write-Json 500 @{ ok=$false; error='write failed' } }
        continue
      }
      if ($m -eq 'DELETE') {
        try { [IO.File]::Delete($fp) } catch {}
        Write-Json 200 @{ ok=$true; key=$key }; continue
      }
      # 键路径已匹配但方法不认识：与 Node 引擎同口径返 405。
      # 旧版这里直接掉到末尾的 404，页面分不清「键不存在」和「方法不对」。
      Write-Json 405 @{ ok=$false; error='method not allowed' }; continue
    }
    if ($p -eq '/' -or $p -eq '/index.html' -or $p -match '\.(html?|txt)$') {
      $r = $ctx.Response; $r.StatusCode=200; $r.ContentType='text/html; charset=utf-8'
      $r.Headers.Add('Cache-Control','no-store')
      # HEAD 只回头部、不写正文：旧版对 HEAD 也设 ContentLength64=3.25MB 却不写 body，
      # 客户端一直等 body → 连接挂死（P1-3）。HEAD 的 Content-Length 置 0。
      if ($m -eq 'HEAD') { $r.ContentLength64 = 0; $r.OutputStream.Close(); continue }
      $r.ContentLength64=$bytes.Length
      $r.OutputStream.Write($bytes,0,$bytes.Length); $r.OutputStream.Close()
      continue
    }
    $ctx.Response.StatusCode = 404; $ctx.Response.Close()
  } catch {
    try { Write-Json 500 @{ ok=$false; error=$_.Exception.Message } } catch {}
  }
}