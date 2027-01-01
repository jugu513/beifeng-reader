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
set "APP=北风V0.1.0-Preview.html"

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
const os = require('os');
const port = Number(process.argv[2]);
const file = process.argv[3];
const appDir = path.resolve(process.argv[4] || (file ? path.dirname(file) : process.cwd()));
if (!port || !file) { console.error('usage: node bf_serve.js <port> <html-file> [app-dir]'); process.exit(1); }
try { fs.readFileSync(file); } catch (e) { console.error('[X] cannot read ' + file + ': ' + e.message); process.exit(1); }
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
/* —— 入站闸门（与 北风服务.py _guard / PS 引擎同口径）——
   Host 必须是本机；带 Origin 的写请求其 Origin 必须是本机。 */
const HOST_OK = { '127.0.0.1': 1, 'localhost': 1, '[::1]': 1, '::1': 1 };
const SEC_HEADERS = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' };
function hostnameOf(h) {
  h = String(h || '').toLowerCase().trim();
  if (h.charAt(0) === '[') { const i = h.indexOf(']'); return i > 0 ? h.slice(0, i + 1) : h; }
  return h.split(':')[0];
}
function guard(req) {
  if (!HOST_OK[hostnameOf(req.headers.host)]) return 'forbidden host';
  const m = String(req.method || 'GET').toUpperCase();
  if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') {
    const o = req.headers.origin;
    if (o) { let oh = '?'; try { oh = hostnameOf(new URL(o).host); } catch (e) {} if (!HOST_OK[oh]) return 'forbidden origin'; }
  }
  return '';
}
/* —— 本地控制令牌 + /api/ctl/*（与 Python 参考实现同契约）—— */
const CTL_TOKEN = (function () {
  const tf = path.join(appDir, '.bfctl-token');
  try { const t = fs.readFileSync(tf, 'utf8').trim(); if (t) return t; } catch (e) {}
  const t = crypto.randomBytes(16).toString('hex');
  try { fs.writeFileSync(tf, t, 'utf8'); } catch (e) {}
  return t;
})();
const ST = { proxyEnabled: true, calls: 0, denied: 0, startedAt: Math.floor(Date.now() / 1000) };
function safeEq(a, b) {
  const A = Buffer.from(String(a || '')); const B = Buffer.from(String(b || ''));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}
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
  if (!ST.proxyEnabled) { ST.denied++; return json(res, 503, { ok: false, error: '转发器已关闭' }); }
  let u;
  try { u = new URL(target); } catch (e) { ST.denied++; return json(res, 403, { ok: false, error: '目标地址格式错误' }); }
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
    ST.calls++;
    res.writeHead(up.status, Object.assign({}, SEC_HEADERS, { 'content-type': up.headers['content-type'] || 'application/octet-stream', 'content-length': up.body.length }));
    res.end(up.body);
  })).catch(e => {
    ST.denied++;
    const msg = String((e && e.message) || '转发失败').slice(0, 200);
    console.error('代理被拒：' + (u.hostname || '?') + ' · ' + msg);
    const ssrf = /只允许 https|目标主机名被拒|目标是内网|目标解析不到地址|目标解析到内网地址|目标地址格式错误/.test(msg);
    json(res, ssrf ? 403 : 502, { ok: false, error: msg });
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
try {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, '.bf-data'), JSON.stringify({ app: 'beifeng', kind: 'data', version: '0.1.0-Preview' }, null, 2) + '\n');
  const _p = path.join(DATA_DIR, '.probe-' + process.pid);
  fs.writeFileSync(_p, 'ok'); fs.unlinkSync(_p);
} catch (e) { console.error('[X] 数据目录不可写：' + e.message + '。把整个文件夹移到 D 盘后重试。'); process.exit(3); }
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
  res.writeHead(code, Object.assign({}, SEC_HEADERS, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': b.length }));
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
/* —— 隔空传书：显式触发才起的临时只读局域网服务（主服务仍只绑 127.0.0.1）—— */
const XFER = { srv: null, port: 0, items: new Map() };
function lanIpOf() {
  try {
    const ifs = os.networkInterfaces();
    for (const k of Object.keys(ifs)) for (const ni of (ifs[k] || [])) if (ni && ni.family === 'IPv4' && !ni.internal) return ni.address;
  } catch (e) {}
  return '127.0.0.1';
}
function xferStart() {
  if (XFER.srv) return Promise.resolve(XFER.port);
  return new Promise((resolve) => {
    try {
      const s = http.createServer((rq, rs) => {
        const m = String(rq.method || 'GET').toUpperCase();
        const u = new URL(rq.url || '/', 'http://x');
        const head = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
        if (m !== 'GET' && m !== 'HEAD') { rs.writeHead(405, Object.assign(head, { 'content-type': 'text/plain; charset=utf-8' })); return rs.end('Method Not Allowed'); }
        if (!u.pathname.startsWith('/t/')) { rs.writeHead(200, Object.assign(head, { 'content-type': 'text/plain; charset=utf-8' })); return rs.end('北风 · 隔空传书（请扫页面上的二维码）'); }
        const tid = u.pathname.slice(3).replace(/\/+$/, '');
        const it = XFER.items.get(tid);
        if (!it) { rs.writeHead(404, Object.assign(head, { 'content-type': 'text/plain; charset=utf-8' })); return rs.end('链接不存在或已过期，请回到电脑上重新扫码'); }
        if (Date.now() - it.at > 900000) { XFER.items.delete(tid); rs.writeHead(410, Object.assign(head, { 'content-type': 'text/plain; charset=utf-8' })); return rs.end('链接已过期（15 分钟），请回到电脑上重新扫码'); }
        const raw = u.searchParams.get('raw') === '1';
        if (it.kind === 'html' && !raw) {
          rs.writeHead(200, Object.assign(head, { 'content-type': 'text/html; charset=utf-8', 'content-length': it.body.length }));
          return rs.end(m === 'HEAD' ? undefined : it.body);
        }
        if (raw) {
          rs.writeHead(200, Object.assign(head, { 'content-type': it.kind === 'json' ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8', 'content-disposition': 'attachment; filename="beifeng-transfer.txt"', 'content-length': it.body.length }));
          return rs.end(m === 'HEAD' ? undefined : it.body);
        }
        let pretty = it.body.toString('utf8');
        try { pretty = JSON.stringify(JSON.parse(pretty), null, 2); } catch (e) {}
        const text = pretty.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const nm = String(it.name || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const page = '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>北风 · 传笔记</title><body style="font-family:system-ui;padding:18px;background:#f8f2e8;color:#24211c"><h2 style="font-size:18px">' + nm + '</h2><p style="font-size:13px;color:#7a6f5f">来自另一台设备的北风笔记 · 15 分钟内有效</p><textarea id="t" style="width:100%;height:52vh;font-size:13px;padding:10px;border:1px solid #ccc;border-radius:8px">' + text + '</textarea><div style="display:flex;gap:8px;margin-top:10px"><button onclick="navigator.clipboard.writeText(document.getElementById(\'t\').value)" style="flex:1;padding:10px;border:0;border-radius:8px;background:#b23a2e;color:#fff">复制笔记</button><a href="?raw=1" style="flex:1;text-align:center;padding:10px;border-radius:8px;background:#eee;color:#333;text-decoration:none">下载 JSON</a></div></body></html>';
        rs.writeHead(200, Object.assign(head, { 'content-type': 'text/html; charset=utf-8' }));
        return rs.end(m === 'HEAD' ? undefined : page);
      });
      s.on('error', () => resolve(0));
      s.listen(0, '0.0.0.0', () => { XFER.srv = s; XFER.port = s.address().port; resolve(XFER.port); });
    } catch (e) { resolve(0); }
  });
}
function ctlApi(req, res, url, method) {
  if (!safeEq(req.headers['x-bf-token'], CTL_TOKEN)) return json(res, 401, { ok: false, error: 'unauthorized' });
  if (url === '/api/ctl/status') return json(res, 200, { ok: true, version: 1, engine: 'node', protocol: 'http', platform: process.platform, pid: process.pid, origin: 'http://127.0.0.1:' + port, dataDir: DATA_DIR, dataSource: resolved.source, mode: 'dir', uptime: Math.floor(Date.now() / 1000) - ST.startedAt, proxy: { enabled: ST.proxyEnabled, calls: ST.calls, denied: ST.denied } });
  if (url === '/api/ctl/proxy') {
    if (method !== 'POST') return json(res, 405, { ok: false, error: 'method not allowed' });
    return readBody(req).then(b => { let o = {}; try { o = JSON.parse(b || '{}'); } catch (e) {} ST.proxyEnabled = !!o.enabled; json(res, 200, { ok: true, enabled: ST.proxyEnabled }); }).catch(() => json(res, 400, { ok: false, error: 'bad body' }));
  }
  if (url === '/api/ctl/transfer') {
    if (method !== 'POST') return json(res, 405, { ok: false, error: 'method not allowed' });
    return readBody(req).then(async b => {
      let o = {};
      try { o = JSON.parse(b || '{}'); } catch (e) {}
      const content = (o && typeof o.content === 'string') ? o.content : '';
      const kind = (o && o.kind === 'json') ? 'json' : 'html';
      const name = String((o && o.name) || '北风轻读包').slice(0, 120);
      if (!content) return json(res, 400, { ok: false, error: 'empty content' });
      const now = Date.now();
      for (const [k, v] of XFER.items) if (now - v.at > 900000) XFER.items.delete(k);
      const tid = crypto.randomBytes(6).toString('hex');
      XFER.items.set(tid, { name: name, kind: kind, body: Buffer.from(content, 'utf8'), at: now });
      const p = await xferStart();
      if (!p) return json(res, 500, { ok: false, error: '局域网传书服务启动失败（端口被占用或被防火墙拦截）' });
      const ip = lanIpOf();
      return json(res, 200, { ok: true, url: 'http://' + ip + ':' + p + '/t/' + tid, token: tid, port: p, lan: ip !== '127.0.0.1', expires: 900 });
    }).catch(() => json(res, 400, { ok: false, error: 'bad body' }));
  }
  if (url === '/api/ctl/open-folder') return json(res, 200, { ok: true, msg: '数据目录：' + DATA_DIR });
  if (url === '/api/ctl/plans') return json(res, 200, { ok: true, engine: 'node', history: [] });
  if (url === '/api/ctl/quit') {
    if (method !== 'POST') return json(res, 405, { ok: false, error: 'method not allowed' });
    json(res, 200, { ok: true }); setTimeout(() => process.exit(0), 120); return;
  }
  return json(res, 404, { ok: false, error: 'not found' });
}
const server = http.createServer(async (req, res) => {
  const bad = guard(req);
  if (bad) return json(res, 403, { ok: false, error: bad });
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
    if (url === '/api/boot') return json(res, 200, { ok: true, version: 1, dataDir: DATA_DIR, source: resolved.source, mode: 'dir', keys: listKeys(), cap: MAX_BODY, snapshotEtag: etagOf(path.join(DATA_DIR, 'snapshot.json')), guard: { ctlToken: CTL_TOKEN, version: 2, origin: 'http://127.0.0.1:' + port } });
    if (url.indexOf('/api/ctl/') === 0) return ctlApi(req, res, url, method);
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
      res.writeHead(200, Object.assign({}, SEC_HEADERS, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-length': b.length }));
      return res.end(b);
    }
    res.writeHead(404); res.end('404');
  } catch (e) { console.error('请求异常：' + String(e && e.message || e)); try { json(res, 500, { ok: false, error: 'internal error' }); } catch (_) {} }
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
try {
  [IO.Directory]::CreateDirectory($DATA_DIR) | Out-Null
  [IO.File]::WriteAllText((Join-Path $DATA_DIR '.bf-data'), '{"app":"beifeng","kind":"data","version":"0.1.0-Preview"}' + [Environment]::NewLine)
  $probe = Join-Path $DATA_DIR ('.probe-' + $PID)
  [IO.File]::WriteAllText($probe, 'ok'); [IO.File]::Delete($probe)
} catch { Write-Host ('[X] 数据目录不可写：' + $_.Exception.Message + '。把整个文件夹移到 D 盘后重试。'); exit 3 }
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
  $r.Headers.Add('X-Content-Type-Options', 'nosniff')
  $r.Headers.Add('X-Frame-Options', 'DENY')
  $r.Headers.Add('Referrer-Policy', 'no-referrer')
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
    $r.Headers.Add('Cache-Control','no-store'); $r.Headers.Add('X-Content-Type-Options','nosniff'); $r.Headers.Add('X-Frame-Options','DENY'); $r.Headers.Add('Referrer-Policy','no-referrer'); $r.ContentLength64 = $respBody.Length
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
      $r.Headers.Add('Cache-Control','no-store'); $r.Headers.Add('X-Content-Type-Options','nosniff'); $r.Headers.Add('X-Frame-Options','DENY'); $r.Headers.Add('Referrer-Policy','no-referrer')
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