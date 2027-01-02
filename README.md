# 北风

离线中文阅读器，一个约 3.6 MB 的 HTML 文件，双击就能读，断网也能用。书架、划线笔记、听书、读书卡片、阅读报告、问答和配方库都在里面。

[English](README.en.md) · [一页式介绍](docs/landing/index.html) · [在线试读](https://jugu513.github.io/beifeng-reader/)

![阅读器](docs/screenshots/01-reader.webp)

## 下载

| 形态 | 文件 | 怎么用 |
|---|---|---|
| 单文件 | [北风V0.1.0-Preview.html](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview.html) | 浏览器打开，约 3.6 MB，不用装东西 |
| Windows 桌面版 | [V0.1.0-Preview-Windows-Green-Portable-Tauri.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Green-Portable-Tauri.zip) | 解压双击 `北风.exe`，独立窗口，约 14 MB，需 WebView2 |
| Windows 轻量绿色版 | [V0.1.0-Preview-Windows-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Green-Portable.zip) | 解压双击 `一键启动北风.bat`，约 12 MB，自带 Python 运行时 |
| Windows 安装版 | [V0.1.0-Preview-Windows-Setup.exe](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Setup.exe) | 装到 `%LOCALAPPDATA%\北风\`，有开始菜单图标，可卸载 |
| macOS / Linux | [V0.1.0-Preview-macOS-Linux-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-macOS-Linux-Green-Portable.zip) | 解压后 `chmod +x 启动北风.sh && ./启动北风.sh`，用系统 python3 |
| 源码交付包 | [beifeng-source-delivery-0.1.0-preview.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/beifeng-source-delivery-0.1.0-preview.zip) | 无 `.git` 的源码，接着开发用 |

三种 Windows 包里是同一份 `北风V0.1.0-Preview.html`。桌面版用 Tauri + 系统 WebView2，独立窗口、不写注册表，数据在程序旁的 `data/`；轻量版用系统浏览器，体积小一些。

## 日常怎么用

把 TXT、EPUB、PDF、MOBI、AZW3、PDB、PRC、DOCX、ODT、HTML、FB2、Markdown、RTF、CBZ 拖进书架。EPUB 保留目录，Word / HTML / FB2 / Markdown 按标题分章。阅读器有分页和滚动两种模式，字号、行距、页边距、白天 / 夜晚 / 纸质 / 护眼主题、强调色、竖排、黑白都能调。空书架点「先读示例书」看五篇公版古文。

选中正文能划线、批注、加书签、进生词本，也能点「卡片」出读书卡片（竖 3:4 / 方 1:1 / 横 16:9，带书名、篇名、朱砂印章和批注，图片在本机生成）。书架菜单能打轻读包：一本书连划线、便签和进度导成单个 HTML，发给别人双击就能读，同 id 自动合并批注。同一 Wi-Fi 下也能扫码传书到手机，链接 15 分钟过期、只读。

| 读书卡片 | 年度报告 |
|---|---|
| ![读书卡片](docs/screenshots/12-card.webp) | ![阅读报告](docs/screenshots/13-report.webp) |

| 扫码传书 | 配方库 |
|---|---|
| ![扫码传书](docs/screenshots/14-transfer.webp) | ![配方库](docs/screenshots/15-recipes.webp) |

「我的」页能导出年度 / 月度阅读报告和书单长图，数字来自本机记录。点「生成 AI 寄语」会把时长、天数、连读、划线和藏书数交给自带模型补一句话，不点不联网。听书默认用本地语音，在线音色要自己配转发器和凭据。设置 → 阅读里能加正文替换规则，按段替换显示与朗读送词，支持正则和预览，不动书中原文。菜单里的 AI 助手和 AI 研读能找书、摘要、提问，写入类操作先确认。

![功能演示](docs/screenshots/demo.gif)

## 数据和隐私

直接双击 HTML 时，书和笔记存在浏览器里；`file://` 下所有本地网页共用一个存储域，能读到彼此的数据。用启动器和桌面版打开会起一个只绑 `127.0.0.1` 的本机服务，把整份数据镜像到包旁的 `data/snapshot.json`，清了浏览器缓存也能恢复；迁移时退出程序、拷走 `data/` 就行。

`data/` 之外的目录优先顺序是环境变量 `BEIFENG_DATA_DIR`、包旁的 `data-dir.txt`、安装版的系统数据目录。扫码传书会临时在局域网开一个只读链接，随机 token、15 分钟过期、空闲自动关闭，除此之外本机服务不对局域网开放。

没有统计埋点，正文也没有默认外发路径。问答只把你选中的那段发给配置的服务商；程序配备免费模型，内置免费档不用注册也不填密钥，但随时可能被限流或失效，程序会退避重试。要稳定可在「设置 → AI 服务」加任意 OpenAI 兼容端点，或导出 Cloudflare Worker 转发器模板自己部署。

![工作台](docs/screenshots/02-workbench.webp)

## 界面

外观和界面是两组设置：调色（明暗档、色板、强调色）在「外观」，骨架（界面方案、材质、黑白简约）在「界面」，都在「设置 → 外观」下切换。界面方案有「经典」和「刊 · GAZETTE」两套，后者是印刷排版风，切换不用重启。设置面板顶部的下拉是场景预设，选一个会套一组排版配色。阅读器里点「更多 → 快捷设置」能打开遥控器改常用排版项。

| 书架 | 设置 |
|---|---|
| ![书架](docs/screenshots/06-shelf.webp) | ![设置](docs/screenshots/03-settings.webp) |

| 夜间模式 | 笔记统计 |
|---|---|
| ![夜间模式](docs/screenshots/04-dark-mode.webp) | ![笔记统计](docs/screenshots/05-notes.webp) |

在线版（`sw.js` 和 `index.html` 同目录）可装成 PWA，断网刷新还能打开；启动器只托管单文件，不依赖 Service Worker。

## 桌面版和启动器

Windows 桌面版解压后：

```text
北风/
  北风.exe                Tauri 2 + WebView2 窗口
  WebView2Loader.dll
  app/
    index.html           北风单文件本体
    service.py           本机服务（自带 Python 运行时在 app/runtime/python/）
  data/                  书、进度、笔记、设置、WebView2 本地存储
  使用说明.md / README.md / LICENSE / THIRD-PARTY-NOTICES.md
```

双击 `北风.exe` 启动，需要 Windows 10 1809+ / 11 和 Edge WebView2 Runtime（Win11 和多数 Win10 已预装）。不写注册表、不开机自启，关窗时内置服务一起退。

轻量绿色版解压后是 `一键启动北风.bat`、`诊断北风.bat` 和 `程序/`。双击启动器会解除下载标记、起本机服务并打开浏览器；启动出问题双击 `诊断北风.bat` 查端口、运行时和日志。浏览器下载的 zip 带 `Zone.Identifier`，会触发 SmartScreen：右键 zip → 属性 → 解除锁定后再解压，或首次运行点「更多信息 → 仍要运行」。

想加桌面图标双击 `创建桌面快捷方式.bat`；校验文件双击 `校验文件.bat`。

## 校验

```bash
md5sum 北风V0.1.0-Preview.html
# 期望：822c3431fb6bb9cd26557efceb4c527a
wc -lc 北风V0.1.0-Preview.html
# 期望：61105 行 / 3740685 字节
```

仓库根的 `北风V0.1.0-Preview.html` 和 `index.html` 字节一致。

## 改代码

源码在 `dev/src/`：页面骨架 `index.template.html`、10 块 CSS、192 段 JS 和 `LAYERS.json`。构建时拼回单文件，使用者只拿成品。

```bash
node dev/tool/build.mjs      # src → 母本
node dev/tool/deploy.mjs     # 母本 → 其余三份
node dev/tool/selfcheck.mjs  # 重建 + 闸门 + 行为回归
node dev/tool/serve.mjs 8791 # 本地预览
```

`selfcheck` 跑 13 道签字闸、gate-v2 18 道结构判据和 149 套行为回归；快速自查用 `node dev/tool/selfcheck.mjs --quick`。更多见 [dev/tool/README.md](dev/tool/README.md) 和 [dev/docs/ARCHITECTURE.md](dev/docs/ARCHITECTURE.md)。

仓库里是源码、判据和文档，成品在 [Releases](https://github.com/jugu513/beifeng-reader/releases) 和 [Pages](https://jugu513.github.io/beifeng-reader/)。界线见 `dev/docs/资产边界.md`。

## 已知限制

没有云同步，换设备要拷 `data/` 或导出再导入。直接开 HTML 或用在线版，清浏览器缓存会丢数据，长期用走启动器或桌面版。3.6 MB 首屏在慢机器上要等一下。在线语音要自己配转发器和凭据，不配就用本地语音。书单只能导长图，不能导入；把书给别人用轻读包。扫码传书要同一 Wi-Fi 且防火墙放行入站。免费问答档有服务商流控，介意正文外发可在设置里停用问答。目录镜像由浏览器防抖写盘，异常退出可能漏掉最后一两秒改动。

## 联系

问题开 [GitHub Issue](https://github.com/jugu513/beifeng-reader/issues/new)，或写信到 **bytelate@163.com**（程序里「我的 → 关于 → 联系作者」可直接打开邮件）。说清楚用的哪个包、系统与浏览器版本、怎么复现，带张截图。

友情链接：[微信读书个人版](https://github.com/jugu513/weread-personal) · [作者主页](https://github.com/jugu513)

## 求打赏

如果它帮到你，可以请我喝杯奶茶。

<img src="docs/assets/收款码.png" alt="微信收款码" width="200"> <img src="docs/assets/收款码-支付宝.jpg" alt="支付宝收款码" width="200">

## 许可

MIT，留个出处就行。

## English

See [README.en.md](README.en.md).
