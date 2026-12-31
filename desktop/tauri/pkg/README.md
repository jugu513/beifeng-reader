# 北风 · V0.1.0-Preview

一个离线优先的中文阅读器。书架、阅读、划线笔记、听书、读书卡片、年度报告和 AI 研读都在这一个本地程序里；书和笔记放在程序目录的 `data/`，整个文件夹拷走就能带走。

> 这是 Windows 绿色免安装桌面版：双击 `北风.exe` 打开独立窗口，不需要系统 Python、Node 或浏览器。
> 桌面壳使用 Tauri 2 + WebView2；本地数据服务暂时复用内置的 Python 运行时（`app/runtime/python/`），后续可再迁移到 Rust。

## 启动

双击 `北风.exe`。

- 需要 Windows 10 1809+ / Windows 11。
- 需要 Microsoft Edge WebView2 Runtime（Win11 和多数 Win10 已预装；如果启动时提示缺少，安装一次即可）。
- 不需要安装 Python、Node 或浏览器；`app/runtime/python/` 已随包携带运行时。
- 同时只能运行一个实例；关闭窗口后，内置本地服务会一起退出（异常退出时子进程也会随父进程结束）。

更细的说明见 [使用说明.md](使用说明.md)。

## 功能

- **书架**：导入 TXT、EPUB、PDF、MOBI、AZW3、PDB、PRC、DOCX、ODT、HTML、FB2、Markdown、RTF、CBZ；分章、进度、最近阅读、分类浏览。
- **阅读器**：分页或滚动、字号、行距、页边距、白天 / 夜晚 / 纸质 / 护眼外观、强调色、竖排、黑白模式。
- **笔记**：划线、批注、书签、生词本，统计与回顾。
- **读书卡片**：竖版 3:4、方版 1:1、横版 16:9，本地生成图片；可加批注、复制或保存 PNG。
- **轻读包与分享**：把一本书连同划线、便签和进度导出成单个 HTML；同一 Wi-Fi 下扫码传给手机。
- **阅读报告与书单**：年度 / 月度报告、书架书单长图，数据来自本机阅读记录。
- **听书**：浏览器本地语音，可选在线语音；语速、音色、定时、逐词跟随。
- **AI 研读**：内置免费档；也可添加任意 OpenAI 兼容端点，支持多个 Provider、各自保存端点/密钥/模型；429 限流有提示；可导出 Cloudflare Worker 转发模板。
- **配方库**：内置读书笔记教练、文言逐句精读、备考划重点三套配方，可导入/导出，只认白名单设置键。
- **工作台与设置**：存储用量、备份记录、环境与高级工具、外观、阅读、存储分配、快捷键、导入导出。
- **DSL 终端**：程序内置的命令入口，高级操作从这里走。
- **单文件版**：`app/index.html` 本身就是完整的单文件版，可单独复制到浏览器打开；但只有用 `北风.exe` 启动时才会把数据镜像到 `data/`。

## 目录结构

```text
北风/
  北风.exe                桌面壳（Tauri 2 + WebView2）
  WebView2Loader.dll      WebView2 加载器
  app/
    index.html            北风应用本体（官方单文件版 + 界面/文案精修）
    service.py            本机数据 / 转发服务（Python 标准库）
    runtime/python/       随包携带的 Python 3.12 运行时
  data/                   数据目录（书、进度、划线、笔记、设置）
    app-data/             WebView2 本地存储（含缓存、localStorage/IndexedDB）
    service-output.log    内置服务的标准输出 / 错误输出
    startup-error.log     启动失败时的错误日志
    北风服务.log           本机服务运行日志
    .bfctl-token          本机控制令牌（自动生成）
  使用说明.md
  README.md
  LICENSE
  THIRD-PARTY-NOTICES.md
```

## 数据与隐私

- 数据默认都在 `data/`：整份快照、阅读记录、笔记和设置；备份或迁移时，退出北风后复制整个 `data/` 即可。数据目录固定为程序目录下的 `data/`（不再读取原版的 `data-dir.txt`）。
- 主服务只监听 `127.0.0.1`，不对外网开放；页面通过同源接口读写数据。只有在页面里使用“扫码传书”时，才会临时在局域网开放一个只读链接（随机 token，15 分钟过期，空闲后自动关闭）。
- 不使用 AI 功能时，正文不出本机；使用 AI 研读时，只把选中的片段发给对应的服务商。
- 程序不写注册表，不开机自启；关闭窗口即停止内置服务。
- 内置免费模型受平台流控限制，高峰期可能限流；程序会自动退避重试并提示，离线阅读和听书不受影响。

## 与仓库版的关系

本包基于 `jugu513/beifeng-reader` 的 `V0.1.0-Preview` 成品打包：

- `app/index.html` 基于仓库根 `北风V0.1.0-Preview.html`：把启动方式相关文案（`一键启动北风.bat` / `启动北风.bat`）改为 `北风.exe`，并做了两轮界面与文案精修（统一字号令牌/字体/行高/字重、选项说明与搜索索引、设置说明拆行、帮助手册与导出脚本文案统一）；应用逻辑未改（MD5 `6d34e6ca92efb5b372a5f195f6e21dea`）。
- 桌面壳是新写的 Tauri 2 小壳，负责启动内置服务、创建 WebView2 窗口、管理数据目录和退出清理；没有改北风的应用逻辑。
- 本地服务复用仓库的 `北风服务.py`（更名为 `service.py`），并做了安全与稳定性加固（同源代理校验、流式转发、重定向与端口处理等），未迁移到 Rust。

## English

**Beifeng V0.1.0-Preview** is an offline-first Chinese reader: library, reader, highlights/notes, read-aloud, reading cards, yearly/monthly reports, light-pack sharing, and AI study — all in one local Windows app.

This is the green portable desktop build. Double-click `北风.exe`; it opens a native window (Tauri 2 + WebView2) and starts a local service bound to `127.0.0.1` from the bundled Python runtime. No system Python, Node, or browser is required. All data stays in `data/` next to the executable; copy the whole folder to back up or move it. The optional LAN transfer feature temporarily exposes a read-only, random-token link on your local network for 15 minutes. Requires Windows 10 1809+ / Windows 11 and Microsoft Edge WebView2 Runtime (preinstalled on Windows 11 and most Windows 10).

MIT licensed. See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
