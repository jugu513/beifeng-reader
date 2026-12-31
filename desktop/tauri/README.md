# 北风桌面壳（Tauri 2）

Windows 绿色免安装版用的桌面壳。它负责起内置服务、开 WebView2 窗口、管理数据目录和退出清理，不改变 `北风V0.1.0-Preview.html` 的应用逻辑。

目录布局（与绿色包内一致）：

```text
北风/
  北风.exe                  本壳编译产物
  WebView2Loader.dll        WebView2 加载器
  app/
    index.html              北风单文件本体
    service.py              北风服务.py
    runtime/python/         自带 Python 3.12 运行时
  data/                     书、进度、笔记、设置、WebView2 本地存储
```

启动顺序：解析数据目录（`BEIFENG_DATA_DIR` → `app/data-dir.txt` → `exe/data`）→ 检查 `data/app-data` 可写 → 单实例检查 → 分配回环端口 → 启动 `app/runtime/python/python.exe app/service.py <port> <html> <appdir>` → 轮询 `/api/boot` 直到 `mode: dir` → 打开 `http://127.0.0.1:<port>/index.html`，WebView2 用户目录设为 `data/app-data`。子进程挂在 Windows Job Object 上，父进程退出或崩溃时一起结束；页面调 `/api/ctl/quit` 时窗口随服务退出。

编译（需要 Rust + `x86_64-pc-windows-gnu` + mingw-w64）：

```bash
./build-windows.sh
```

产物在 `target/x86_64-pc-windows-gnu/release/beifeng-desktop.exe`。打包用 `node dev/tool/pack-tauri.mjs`，会把它改名为 `北风.exe` 并组装 `dist/北风V0.1.0-Preview-Desktop-Tauri.zip`。
