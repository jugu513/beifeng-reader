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

APP="北风V0.0.1-rc.html"
GUARD="北风服务.py"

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

if [ ! -f "$GUARD" ]; then
  echo "[X] 找不到 $GUARD —— 本机服务脚本缺失，请把 北风服务.py 和本脚本放在一起。" >&2
  echo "    没有它浏览器只能用 file:// 打开，书和笔记存不住。" >&2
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


echo "[*] 引擎：Python ($PYBIN) · 服务：$GUARD · 端口：$PORT"
# ---- ④ 起服务（前台运行，Ctrl+C 停；直接用唯一的守护服务脚本）----
"$PYBIN" -u "$GUARD" "$PORT" "$APP" "$(pwd)" &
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
