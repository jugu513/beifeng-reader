@echo off
chcp 65001 >nul
title 北风 · 一键诊断
cd /d "%~dp0"
setlocal enabledelayedexpansion
rem ═══════════════════════════════════════════════════════════════
rem  北风 · 一键诊断（预案工具）
rem  只读检查、不改任何数据：自带运行时 / 端口占用 / 服务是否在线 /
rem  HTML 是否完整 / 令牌与日志。把结果打印出来，照着提示处理即可。
rem ═══════════════════════════════════════════════════════════════
set "APPDIR=%~dp0程序"
rem 兼容：绿色包为「程序\」子目录结构；本查阅包为根目录平铺，找不到时退回根目录。
if not exist "%APPDIR%\北风服务.py" set "APPDIR=%~dp0"
set "PYEXE=%APPDIR%\运行时\python\python.exe"
set "APP=%APPDIR%\北风V0.0.1-rc.html"
set "GUARD=%APPDIR%\北风服务.py"

echo.
echo  ═════════════ 北风诊断报告 ═════════════
echo  时间：%DATE% %TIME%
echo.

echo 【1】文件完整性
if exist "%APP%" (
  echo   [OK] 主程序 HTML 存在
) else (
  echo   [X]  缺主程序：%APP%
  echo        → 重新下载并完整解压 zip
)
if exist "%GUARD%" (echo   [OK] 守护服务脚本存在) else (echo   [X]  缺守护服务脚本 → 重新解压)
if exist "%PYEXE%" (echo   [OK] 自带运行时 python.exe 存在) else (echo   [X]  缺自带运行时 → 重新解压，勿单独删「运行时」目录)

echo.
echo 【2】自带运行时能否运行
if exist "%PYEXE%" (
  "%PYEXE%" -c "import sys;sys.stdout.write('bfok')" >nul 2>&1
  if not errorlevel 1 (echo   [OK] 自带运行时可运行) else (echo   [X]  自带运行时启动失败 → 见下方回退方案)
) else (
  echo   [-] 无自带运行时，将检查系统 Python
  where python >nul 2>&1 && echo   [OK] 系统有 python（可走兼容启动器 启动北风.bat） || echo   [X]  系统也没 python
)

echo.
echo 【3】端口 8791-8811 占用与服务在线情况
set "FOUND="
for /L %%P in (8791,1,8811) do (
  powershell -NoProfile -Command "$c=New-Object Net.Sockets.TcpClient;try{$c.Connect('127.0.0.1',%%P);$c.Close();exit 0}catch{exit 1}" >nul 2>&1
  if not errorlevel 1 (
    set "FOUND=1"
    powershell -NoProfile -Command "try{$r=Invoke-RestMethod -Uri 'http://127.0.0.1:%%P/api/boot' -TimeoutSec 2;if($r.guard.ctlToken){Write-Output ('PORT=%%P ONLINE')}else{Write-Output ('PORT=%%P OCCUPIED_OTHER')}}catch{Write-Output ('PORT=%%P OCCUPIED_OTHER')}"
  )
)
if not defined FOUND echo   [-] 8791-8811 全部空闲（当前没有本机服务在跑）

echo.
echo 【4】控制令牌与服务日志
rem 令牌/日志落在 APP_DIR（启动器传入的数据根），不是 data\ 子目录：一键启动=包根，
rem 兼容启动器=程序\。两处都查，命中哪处用哪处（旧版只查 data\，恒报「尚无」）。
set "TOKENF="
set "LOGF="
if exist "%~dp0.bfctl-token" set "TOKENF=%~dp0.bfctl-token"
if exist "%~dp0程序\.bfctl-token" set "TOKENF=%~dp0程序\.bfctl-token"
if exist "%~dp0北风服务.log" set "LOGF=%~dp0北风服务.log"
if exist "%~dp0程序\北风服务.log" set "LOGF=%~dp0程序\北风服务.log"
if defined TOKENF (echo   [OK] 控制令牌已生成：!TOKENF!) else (echo   [-] 尚无控制令牌（服务没启动过，正常）)
if defined LOGF (
  echo   [OK] 服务日志存在，最近 5 行：
  powershell -NoProfile -Command "Get-Content -LiteralPath '!LOGF!' -Tail 5"
) else (
  echo   [-] 尚无服务日志
)

echo.
echo  ═════════════ 诊断结束 ═════════════
echo  常见处理：
echo   · 端口被占用 → 关掉占用程序，或直接用「一键启动北风.bat」（会自动顺延端口）
echo   · 浏览器没弹 → 双击「打开北风.url」，或复制窗口里打印的地址到浏览器
echo   · 自带运行时坏 → 双击「程序\启动北风.bat」走系统 Python/Node 兼容启动
echo   · 仍不行 → 把上面报告截图，连同「北风·本机服务」窗口内容一起反馈
echo.
pause
exit /b 0
