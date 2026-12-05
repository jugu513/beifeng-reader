@echo off
chcp 65001 >nul
title 北风 · 一键启动（自带运行时）
cd /d "%~dp0"
rem ═══════════════════════════════════════════════════════════════
rem  北风 · 强化版绿色免安装启动器
rem  本启动器放在解压包最外层，程序文件都在下一层「程序」文件夹里。
rem  双击完成：解除下载印记 → 起本机守护服务 → 打开网页 → 开启转发器。
rem  自带运行时：优先用 程序\运行时\python\python.exe，不依赖系统是否装 Python/Node。
rem  守护服务（北风服务.py）扛四件事：静态网页 + 数据 API + 同源转发代理 + 控制接口。
rem  程序内（网页）可经设置 → 本机服务 控制转发器 / 查看服务 / 打开数据目录。
rem  自带运行时不可用时不硬失败：回退到兼容启动器（系统 Python/Node/Windows PowerShell）。
rem  只绑 127.0.0.1；端口 8791 顺延到 8811；数据存本层 data\（可用 data-dir.txt 改位置）。
rem ═══════════════════════════════════════════════════════════════
setlocal enabledelayedexpansion

rem ---- ⓪ 解除下载印记（Zone.Identifier）：递归覆盖本层与「程序」子目录 ----
powershell -NoProfile -Command "try{Get-ChildItem -LiteralPath '%~dp0' -Recurse -File -ErrorAction Stop|ForEach-Object{try{if(Get-Item -LiteralPath $_.FullName -Stream Zone.Identifier -ErrorAction Stop){Remove-Item -LiteralPath $_.FullName -Stream Zone.Identifier -Force -ErrorAction Stop}}}catch{}}}catch{}" >nul 2>&1

set "APPDIR=%~dp0程序"
set "APP=%APPDIR%\北风V0.0.1-alpha.html"
set "GUARD=%APPDIR%\北风服务.py"
set "PYEXE=%APPDIR%\运行时\python\python.exe"

rem ---- ① 自带运行时在不在、能不能跑 ----
set "HASPY="
if exist "%PYEXE%" (
  "%PYEXE%" -c "import sys;sys.stdout.write('bfok')" >nul 2>&1
  if not errorlevel 1 set "HASPY=1"
)

rem ---- ② 选空闲端口 ----
set "PORT="
for /L %%P in (8791,1,8811) do (
  if not defined PORT (
    powershell -NoProfile -Command "$c=New-Object Net.Sockets.TcpClient;try{$c.Connect('127.0.0.1',%%P);$c.Close();exit 1}catch{exit 0}" >nul 2>&1
    if not errorlevel 1 set "PORT=%%P"
  )
)
if not defined PORT (
  echo [X] 8791-8811 都被占用了，关掉占端口的程序再试。
  pause
  exit /b 1
)

rem ---- ③ 启动守护服务（第三个参数传本层，数据落本层 data\）----
if defined HASPY (
  echo [*] 使用自带运行时启动本机服务，端口 !PORT! ...
  start "北风·本机服务" cmd /k ""%PYEXE%" -u "%GUARD%" !PORT! "%APP%" "%~dp0""
) else (
  echo [*] 自带运行时不可用，回退到兼容启动器（系统 Python / Node / Windows 自带）...
  call "%APPDIR%\启动北风.bat"
  exit /b !errorlevel!
)

rem ---- ④ 等服务真起来再开浏览器（每轮稍微等一下，服务 cold start 慢）----
set "OK="
for /L %%i in (1,1,30) do (
  if not defined OK (
    powershell -NoProfile -Command "$c=New-Object Net.Sockets.TcpClient;try{$c.Connect('127.0.0.1',!PORT!);$c.Close();exit 0}catch{exit 1}" >nul 2>&1
    if not errorlevel 1 set "OK=1"
    if not defined OK ping -n 2 127.0.0.1 >nul
  )
)
if not defined OK (
  echo [X] 本机服务没起来——看「北风·本机服务」窗口里的报错。
  echo     急用可直接双击 %APP%（file:// 方式，数据不持久）。
  pause
  exit /b 1
)

rem ---- ⑤ 打开浏览器：三重保障 ----
set "URL=http://127.0.0.1:!PORT!/"
echo.
echo   ============================================================
echo    北风地址：!URL!
echo   ============================================================
echo [*] 正在打开浏览器...
rem 主：PowerShell Start-Process 走系统 ShellExecute，交给默认浏览器，比 start 稳
powershell -NoProfile -Command "Start-Process -FilePath '!URL!'" >nul 2>&1
if errorlevel 1 start "" "!URL!"
rem 兜底：无论自动打开成败，都在最外层生成一个快捷方式，双击即可开（端口变了也会重建）
> "%~dp0打开北风.url" echo [InternetShortcut]
>>"%~dp0打开北风.url" echo URL=!URL!
>>"%~dp0打开北风.url" echo IconIndex=0

echo [OK] 北风已启动并打开网页：!URL!
echo      数据存到本层的 data\ 文件夹；转发器已自动开启。
echo      在程序里「设置 → 本机服务」可开关转发器、看状态、打开数据目录。
echo      如果浏览器没弹出来：双击本层的「打开北风.url」，或把上面地址复制到浏览器。
echo      关闭「北风·本机服务」窗口即停止服务。
ping -n 5 127.0.0.1 >nul
exit /b 0
