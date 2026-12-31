# 北风桌面版

Windows 原生桌面绿色免安装版的壳工程，源码在 [tauri/](tauri/)。

用 Tauri 2 + 系统 WebView2 打开独立窗口，内置服务仍由 `北风服务.py` 提供，页面就是仓库根那份 `北风V0.1.0-Preview.html`，逻辑一字不改。

```text
desktop/
  tauri/
    src/main.rs            壳：单实例、数据目录、起服务、关窗清理
    tauri.conf.json        窗口与标识
    icons/icon.ico         应用图标
    WebView2Loader.dll     WebView2 加载器（随包分发）
    pkg/                   桌面包内 README / 使用说明 / data 说明模板
    build-windows.sh       交叉编译脚本
```

历史：早先的 Electron 桌面版（`main.cjs` / `service.cjs` / `electron-builder.yml` 等）已随 Tauri 版上线移除，不再维护。
打包见 `dev/tool/pack-tauri.mjs`。
