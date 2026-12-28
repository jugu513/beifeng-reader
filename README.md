# 北风

> 离线中文阅读器，成品是一个约 3.6 MB 的 HTML 文件。

单文件 HTML / 轻量启动器 / Windows 原生桌面版 · 不注册 · 断网能读

[English](README.en.md) · [一页式介绍](docs/landing/index.html) · [在线试读](https://jugu513.github.io/beifeng-reader/)

书架、阅读、笔记、听书、读书卡片、年度阅读报告和 AI 研读都在一个约 3.6 MB 的 HTML 文件里。拷进 U 盘、发到微信、双击打开就能读，不依赖外部服务。想要独立桌面窗口，可以用 Windows 原生桌面版（安装版或免安装版）。书、进度、划线和笔记默认只在本机；程序里没有内置服务器地址，正文没有外发路径。

[![阅读器](docs/screenshots/01-reader.webp)](docs/screenshots/01-reader.webp)

## 读书卡片、年度报告与分享

选中一句正文，生成带朱砂印章的读书卡片；年度阅读报告从本机日账汇总。图片只在本机生成，不上传。

| 读书卡片 · 三种版式 | 年度 / 月度阅读报告 |
|---|---|
| ![读书卡片](docs/screenshots/12-card.webp) | ![阅读报告](docs/screenshots/13-report.webp) |

一本书连同划线、便签和进度，可以导出成单个「轻读包」发给朋友；同一 Wi-Fi 下扫码，手机接着读。

| 扫码传书 | 配方库 |
|---|---|
| ![扫码传书](docs/screenshots/14-transfer.webp) | ![配方库](docs/screenshots/15-recipes.webp) |

![功能演示](docs/screenshots/demo.gif)

## 开始使用

| 打开方式 | 下载 |
|---|---|
| 在线试用 | [打开在线版](https://jugu513.github.io/beifeng-reader/)，书架空时点「先读示例书」 |
| Windows 原生桌面版 | [桌面安装版](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Desktop-Setup.exe)，独立窗口，不靠浏览器，约 81 MB；[桌面绿色免安装版](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Desktop-Portable.zip)，解压双击 `北风.exe`，约 110 MB |
| Windows 轻量版 | [绿色免安装版](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Green-Portable.zip)，解压双击 `一键启动北风.bat`，12 MB |
| 单文件 | [`北风V0.1.0-Preview.html`](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview.html)，浏览器打开即用 |

把书拖进去就能读；在正文里选中一句话，可以划线、问书，也可以点「卡片」生成读书卡片（竖版 3:4 / 方版 1:1 / 横版 16:9）。其他系统与安装方式见[下载哪个包](#下载哪个包)。

## 快速试一遍

| 试什么 | 操作 | 结果 |
|---|---|---|
| 打开与存书 | 在线版点「先读示例书」，再拖一本本地 txt / epub 进书架 | 能读，进度写入本机 |
| 读书卡片 | 正文里选中一句，点「卡片」 | 出三种版式，可存 PNG，不联网 |
| 年度报告 | 足迹页点「生成阅读报告」，切「年度报告」/「本月报告」 | 本机统计出图；「生成 AI 寄语」可选，不点就不联网 |
| 听书 | 选中正文点朗读 | 先试本机语音；在线音色要另配转发器和凭据 |
| 扫码传书 | 用启动器或桌面版打开，在书里点「扫码传书」 | 同 Wi-Fi 手机扫码接着读，链接 15 分钟过期；在线版改用「生成轻读包」 |

长期用建议用启动器或桌面版，数据写到本机 `data/`，清浏览器缓存不会丢。

## 特点

- 单文件，离线可用：拷进 U 盘、放进网盘、发给别人，双击就能打开，不依赖 CDN 或外部服务
- 数据留在本机：默认存在浏览器里，用启动器打开时整份镜像到 `data/`，可备份、可迁移；没有统计埋点，正文没有外发路径
- 北风内置免费模型：不用注册、不用填密钥，选中文本就能提问、摘要、聚合
- 可接自己的模型：支持任意 OpenAI 兼容端点，可添加多个，各自保存端点、密钥和模型；也可导出 Cloudflare Worker 转发器模板
- 功能：多格式导入、书架与进度、划线批注、读书卡片、生词本、听书、工作台；空书架可先读内置的五篇公版古文示例书
- 能分享与带走：三种版式读书卡片、年度 / 月度阅读报告、书架书单、轻读包、扫码传书、剪藏书签、配方库
- Windows 绿色版自带运行时；macOS 和 Linux 用零依赖的 `启动北风.sh`；在线版支持 PWA 安装与离线打开，还能接住 Android 分享菜单

## 和别的阅读器比

这几个工具定位不同。北风只做一件事：一个文件直接发给别人，数据留在本机。差别列在下面：

| | 北风 | 微信读书 | Calibre | Koodo Reader |
|---|---|---|---|---|
| 安装 | 单个 HTML，双击即用 | 装 App / 小程序 | 装桌面端（较大） | 装桌面端或网页版 |
| 断网能读 | 能，离线优先 | 需联网，书架云端 | 能 | 能 |
| 数据归属 | 本机文件 / `data/`，可整份拷走 | 云端账号，导出受限 | 本机书库 | 本机 + 可选云同步 |
| 发给别人 | 一个文件或轻读包，双击即读 | 需对方也装 App | 需对方装 Calibre | 需对方装 Koodo |
| 内置免费 AI | 有，开箱即用不填密钥 | 会员/付费 | 无内置 | 需自配密钥 |
| 读书卡片 / 年报 | 内置，本地出图 | 部分分享功能 | 无 | 无 |
| 价格 / 开源 | 免费 · MIT 开源 | 免费+会员 · 闭源 | 免费 · 开源 | 免费 · 开源 |

## 功能

- **书架**：导入 TXT、EPUB、PDF、MOBI、AZW3、PDB、PRC、DOCX、ODT、HTML、FB2、Markdown、RTF、CBZ。EPUB 提目录；DOCX、ODT、HTML、FB2、Markdown 按各自的标题结构分章；PDF、MOBI 抽正文；CBZ 逐图成页。支持分章、记录进度、按最近阅读和分类浏览
- **阅读器**：分页或滚动、字号、行距、页边距、白天 / 夜晚 / 纸质 / 护眼多档外观、可换强调色、竖排、黑白模式
- **笔记**：划线、批注、书签、生词本，统计与回顾
- **读书卡片**：选中一段正文，生成 1080×1440 竖版 / 1080×1080 方版 / 1200×675 横版图片（书名、篇名、朱砂印章、批注、出处），可加批注、复制图片或保存 PNG；划线条目可直接出卡片
- **轻读包**：把一本书连同划线、便签与阅读进度导出成单个 HTML，对方双击即可用同一套北风打开，批注自动合并
- **阅读报告与书单**：年度 / 月度报告（1080×1920）与书架书单长图，阅读时长、连续天数、划线便签与摘录来自本机阅读记录
- **扫码传书与剪藏**：同一 Wi-Fi 下生成 15 分钟临时链接，手机扫码直接打开轻读包；`?clip=` 书签与 Android 分享菜单把网页交给北风导入
- **听书**：浏览器本地语音，可选在线语音；语速、音色、定时、逐词跟随
- **AI 助手**：菜单里的独立入口，直接进入多轮对话，可调用本地工具（检索、跳章、记笔记、改设置等），写入前确认
- **AI 研读**：北风内置免费模型，选中文本提问、摘要、聚合；支持自定义 API 端点（OpenAI 兼容，可添加多个，各自保存端点、密钥和模型），也可以用各服务商自己的密钥（含硅基流动等免费模型）；429 限流时给出提示与换密钥入口；可导出 Cloudflare Worker 转发器模板（`docs/launch/beifeng-worker.js` 也可直接复制部署）
- **配方库**：三套内置配方（读书笔记教练 / 文言逐句精读 / 备考划重点）套用提示词与阅读偏好，可导出 / 导入，只认白名单设置键，不碰密钥、端点与备份路径
- **工作台**：总览、存储用量、备份记录、环境与高级工具
- **设置**：外观、阅读、存储分配、快捷键、导入导出、读书卡片 / 配方库 / 剪藏书签 / AI 转发器入口
- **DSL 终端**：程序内置的命令入口，高级操作从这里走
- **PWA 离线**：在线版可添加到主屏幕，manifest 内嵌 192 / 512 图标，Service Worker 缓存应用壳，断网刷新仍可打开

## 北风内置

默认引擎是北风内置免费档，不用注册，也不用填密钥。用 `启动北风.bat` 或 `启动北风.sh` 打开时，本地服务自带同源代理，问答可以直接用。

直接双击 HTML 或用在线版时，浏览器的同源策略会拦住请求，需要在「设置 → AI 服务」里导出转发脚本并运行一次。

程序已配备免费模型。免费档受平台流控限制，高峰期可能触发限流；程序会自动退避重试并提示。免费档暂时不可用时，离线阅读、听书等功能不受影响。

要用更稳定的能力，可以添加任意 OpenAI 兼容端点，或换成内置列表里的服务商并填自己的密钥；切换后内置免费档不再使用。

AI 研读会把选中的正文片段发给对应的服务商；不使用 AI 功能时，正文不出本机。

![设置](docs/screenshots/03-settings.webp)

AI 服务、自定义端点和密钥都在「设置 → AI 服务」里。

## 下载哪个包

Windows 有两条线：原生桌面版（自带浏览器引擎，独立窗口）和轻量启动器版（体积小，用系统浏览器）。

| 系统 | 下载 | 体积 | 说明 |
|---|---|---|---|
| Windows，原生桌面免安装 | [V0.1.0-Preview-Windows-Desktop-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Desktop-Portable.zip) | 约 110 MB | 解压双击 `北风.exe`，独立窗口、不写注册表，数据落在 exe 旁的 `data/` |
| Windows，原生桌面安装版 | [V0.1.0-Preview-Windows-Desktop-Setup.exe](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Desktop-Setup.exe) | 81 MB | 装到 `%LOCALAPPDATA%\Programs\北风`，带卸载项，数据在 `%LOCALAPPDATA%\北风` |
| Windows，轻量绿色版（推荐） | [V0.1.0-Preview-Windows-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Green-Portable.zip) | 12 MB | 免安装，解压双击 `一键启动北风.bat`，包内自带 Python 运行时 |
| Windows，轻量安装版 | [V0.1.0-Preview-Windows-Setup.exe](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Setup.exe) | 1 MB | 装到 `%LOCALAPPDATA%\北风\`，带开始菜单与桌面图标，可卸载 |
| macOS / Linux | [V0.1.0-Preview-macOS-Linux-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-macOS-Linux-Green-Portable.zip) | 1.2 MB | 免安装，解压后 `chmod +x 启动北风.sh && ./启动北风.sh`，零依赖 |
| 任意系统 | [V0.1.0-Preview.html](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview.html) | 3.6 MB | 不装，浏览器打开即用，数据存在浏览器里 |

名字里带 `Desktop` 的是原生桌面版，自带浏览器引擎，所以体积大，换来独立窗口与系统菜单；`Green-Portable` 是绿色免安装版，`Setup` 是安装版。几种 Windows 包内置的是同一份 `北风V0.1.0-Preview.html`，功能一致。原生桌面版目前只出 Windows。

## 快速开始

完整程序只有一个文件：[`北风V0.1.0-Preview.html`](北风V0.1.0-Preview.html)（约 3.6 MB）。

建议直接下载绿色免安装版：到 [Releases](https://github.com/jugu513/beifeng-reader/releases) 下载 [`V0.1.0-Preview-Windows-Green-Portable.zip`](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Green-Portable.zip)（绿色免安装版），解压后双击 `一键启动北风.bat`。它自带运行时，不依赖本机 Python 或 Node，也不写注册表。安装版适合需要开始菜单和桌面图标的场景。

绿色版解压后的目录如下。启动器在最外层，双击即可；其余文件在 `程序/` 里：

```
北风V0.1.0-Preview/
├── 一键启动北风.bat      双击启动（自带运行时，免安装）
├── 诊断北风.bat          出问题时双击，自查端口、运行时、服务和日志
├── 打开北风.url          启动后自动生成；浏览器没弹出时双击它
└── 程序/
    ├── 北风V0.1.0-Preview.html
    ├── 北风服务.py
    ├── 启动北风.bat / 启动北风.sh
    ├── 运行时/python/
    └── README.md / LICENSE / THIRD-PARTY-NOTICES.md / 图标…
```

| 用途 | 操作 |
|---|---|
| Windows 绿版（推荐） | 双击 `一键启动北风.bat`。包内自带运行时，不依赖电脑是否装过 Python 或 Node；它会解除下载标记、启动本机服务、打开网页并开启转发器。之后在「设置 → 本机服务」里开关转发器、查看状态、打开数据目录 |
| 只要单文件 | 双击 `北风V0.1.0-Preview.html`，浏览器直接打开。数据存在浏览器里，界面会提示存储边界 |
| 电脑已有 Python 或 Node | 双击 `启动北风.bat`，自动选择系统 Python、Node 或 Windows 自带方式，功能与绿色版一致 |
| Windows 原生桌面版 | [桌面绿色免安装版](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Desktop-Portable.zip)解压后双击 `北风.exe`；或下载[桌面安装版](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Desktop-Setup.exe)（装到 `%LOCALAPPDATA%\Programs\北风`，带卸载项） |
| Windows 轻量安装版 | 下载 [V0.1.0-Preview-Windows-Setup.exe](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Setup.exe)（装到 `%LOCALAPPDATA%\北风\`，带开始菜单与桌面图标，可卸载） |
| macOS / Linux | 下载 [V0.1.0-Preview-macOS-Linux-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-macOS-Linux-Green-Portable.zip)，解压后 `chmod +x 启动北风.sh && ./启动北风.sh`。零依赖，只用系统自带 python3 |
| 直接下载成品 | [V0.1.0-Preview.html](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview.html)（浏览器直接打开）或 [V0.1.0-Preview-Windows-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Green-Portable.zip)（Windows 绿色免安装包，含自带运行时） |
| 绿色版想要桌面图标 | 双击 `创建桌面快捷方式.bat`，图标用旁边的 `北风.ico` |
| 指定数据目录 | 用启动器打开后，到「设置 → 数据 → 存储位置」选一个根目录。数据会写进真实文件夹，可备份、可迁移 |
| 启动出问题 | 双击最外层的 `诊断北风.bat`，检查端口、运行时、服务和日志 |
| 校验下载文件 | 双击 `校验文件.bat`，比对官方指纹 |
| 在线直接用 | 打开 [GitHub Pages](https://jugu513.github.io/beifeng-reader/)，无需下载 |

排查细节见 `docs/故障自愈与预案.md`。

直接双击 HTML 也能读，但 `file://` 下所有本地网页共用同一个存储域，本机其它网页文件可能读到这些数据。用启动器打开可以把数据落到自己的目录，同时起一个只绑 `127.0.0.1` 的本地服务。

这个服务负责四件事：静态页面、数据 API、同源模型代理（`/?to=`，内置免费档开箱即用）和控制接口。浏览器不能直接启停外部进程，所以页面通过控制接口让服务开关转发器。

在线语音能不能用取决于引擎。Edge 档要在 Edge 浏览器里用，`file://` 下也能用；谷歌翻译和 MiMo 走网络请求，`file://` 直连可能被浏览器跨域策略拦截，配好本机转发器即可；不可用时自动退回浏览器本地语音。

这些 `.bat` 只在 Windows 上双击运行。macOS 和 Linux 用户运行 `./启动北风.sh` 即可，零依赖，只用系统自带 python3，同样带数据 API 和同源模型代理，数据镜像到 `data/`。没有 python3 时也可以用 `node dev/tool/serve.mjs`；用 `python3 -m http.server` 能打开页面，但没有数据 API，数据只存在浏览器里。

### 下载后提示「Windows 已保护你的电脑」

从浏览器下载的 zip 会被 Windows 打上「来自互联网」的标记（`Zone.Identifier`，右键文件 → 属性 → 底部能看到「解除锁定」）。这个标记会传给解压出来的 `.bat`，触发 SmartScreen 拦截。文件没坏，也没有毒。三种处理方式：

1. 源头解锁：右键下载的 zip → 属性 → 勾选「解除锁定」→ 确定，再解压。这样标记不会传进包里，以后双击都不弹。
2. 首次放行：双击启动器弹出蓝色警告时，点「更多信息」→「仍要运行」。程序内置了自动解锁，跑过一次后会清掉本目录（含 `运行时/`）所有文件的标记。
3. 手动批量解锁：在本目录地址栏输入 `powershell` 回车，执行 `Get-ChildItem -File | Unblock-File`。

绿色版不写注册表、不开机自启、不留后台进程。关掉「北风·本地服务」窗口，服务就停了。数据只在 `data/` 目录，随时可删可搬。

## 数据存储

用启动器打开时，数据根目录是包目录旁的 `data/`，整份快照写在 `data/snapshot.json`，可以整体拷走备份。升级时把旧包的 `data/` 拷到新版同位置即可迁移。浏览器里改了书或笔记，会自动防抖镜像到目录；如果清了浏览器缓存，下次启动检测到浏览器空库、目录有快照，会自动恢复并提示恢复了几本书。

数据根可以改位置，优先级如下：

1. 环境变量 `BEIFENG_DATA_DIR`，放网盘目录、移动硬盘都行；
2. 包目录旁的 `data-dir.txt`，写一行路径；
3. 安装版默认落系统数据目录（Windows `%LOCALAPPDATA%\北风\`、macOS `~/Library/Application Support/北风/`、Linux `~/.local/share/beifeng/`），卸载默认保留；
4. 绿色版默认 `<包目录>/data/`。

直接双击 HTML 或用 GitHub Pages 打开时，探测不到数据服务，数据仍只存在浏览器里。实测 `file://` 下 IndexedDB 可用、进度和书籍存得住，但所有本地网页共用同一存储域，本机任何网页文件都能读到这些数据，界面会如实提示这条隐私边界。用强化版启动器打开即可把数据落到自己选的目录。程序内没有内置服务器地址，数据 API 只走本机回环；除 研读按你的配置外发所选片段外，正文、笔记和设置没有外发路径。

![工作台](docs/screenshots/02-workbench.webp)

工作台里能看到存储用量、备份记录和运行日志。

## 单文件的取舍

单文件省事，拷进 U 盘、放进网盘、发给别人都能直接双击打开，不依赖 CDN。代价是文件约 3.6 MB。

<details>
<summary>6 万行怎么维护（开发者向）</summary>

源码拆成 `dev/src/` 下的页面骨架、10 块 CSS 和 192 段 JS，再由工具逐字节拼回单文件；改代码的人编辑 `dev/src/`，使用者只拿成品。每次构建跑 13 道签字闸、gate-v2 18 道结构判据和 149 套行为回归，四份成品逐字节比对，MD5 公开可校验。构建步骤见下方「改代码」。

</details>

## 界面

界面分两根相互独立的轴：**外观**管调色（明暗档、色板、强调色），**界面**管骨架（界面方案、材质、黑白简约）。在「设置 → 外观」下用分段片切换这三页（外观 / 界面口味 / 界面）；每页只露高频项，长尾收在「更多」里。

![设置外观](docs/screenshots/07-settings-appearance.webp)

界面方案有两套：默认「经典」，另一套「刊 · GAZETTE」是印刷编辑风（顶部刊头、右缘停靠面板、衬线正文）。在「设置 → 外观 → 界面 → 界面方案」切换，功能和配色不变，无需重启。

**阅读器遥控器**：在阅读器点「更多 → 快捷设置」打开浮层，集中放排版、字号、配色和朗读常用项。它和设置面板读写同一份数据，改哪边都同步；只在阅读器里出现。

**场景预设**：设置面板顶部的四个场景按钮已收成一个下拉（沉浸阅读 / 深夜护眼 / 纸感浅色 / 紧凑速读），选一个即套用一组排版配色。

| 阅读器 | 书架 |
|---|---|
| ![阅读器](docs/screenshots/01-reader.webp) | ![书架](docs/screenshots/06-shelf.webp) |

| 笔记统计 | 工作台 |
|---|---|
| ![笔记统计](docs/screenshots/05-notes.webp) | ![工作台](docs/screenshots/02-workbench.webp) |

| 设置 | 夜间模式 |
|---|---|
| ![设置](docs/screenshots/03-settings.webp) | ![夜间模式](docs/screenshots/04-dark-mode.webp) |

| gazette 首页 | gazette 阅读器 |
|---|---|
| ![gazette 首页](docs/screenshots/08-gazette-home.webp) | ![gazette 阅读器](docs/screenshots/09-gazette-reader.webp) |

| gazette 设置 | 统计 |
|---|---|
| ![gazette 设置](docs/screenshots/10-gazette-settings.webp) | ![统计](docs/screenshots/11-stats.webp) |

## 分享与带走

| 读书卡片 | 阅读报告 |
|---|---|
| ![读书卡片](docs/screenshots/12-card.webp) | ![阅读报告](docs/screenshots/13-report.webp) |

| 扫码传书 | 配方库 |
|---|---|
| ![扫码传书](docs/screenshots/14-transfer.webp) | ![配方库](docs/screenshots/15-recipes.webp) |

- **读书卡片**：选中正文 → 工具栏「卡片」，或用划线条目上的「卡片」。竖版适合小红书，方版适合朋友圈，横版适合公众号与 PPT；页脚标注出处，图片只在本机生成。
- **阅读报告 / 书单**：我的页统计面板底部入口，或命令面板搜「阅读报告」「书单」。报告从本机日账与标注汇总，没有记录时显示为空。点「生成 AI 寄语」可由内置免费模型补一句话，只发送阅读时长、天数、连读、划线与藏书数这几项统计，不含书名、正文与摘录；不点就不联网。
- **轻读包**：书架菜单 →「生成轻读包」，得到单个 HTML；对方双击打开时自动导入并合并同 id 书的划线与便签。`?clip=` 书签、Android 分享菜单也走同一条导入通道。
- **扫码传书**：书架菜单 →「扫码传书到手机」。需要电脑用启动器打开（Node / Python 引擎），手机与电脑同一 Wi-Fi；链接 15 分钟过期，只读，不改变主服务的回环边界。系统防火墙拦截时可按面板提示改用轻读包。
- **配方库**：设置 → 配方库，或命令面板搜「配方」。套用只改提示词与阅读偏好；导出的 `.bfrecipe.json` 可发给朋友导入。
- **PWA 离线**：在线版（GitHub Pages，`sw.js` 与 `index.html` 同目录）支持添加到主屏幕与断网刷新；本地启动器只托管单文件，不依赖 Service Worker。

## 目录结构

```
北风V0.1.0-Preview.html   完整程序（下载这个，双击即用）
index.html                网页版入口（GitHub Pages 用，内容与上面一致）
一键启动北风.bat          绿色版启动器（自带运行时，Windows）
诊断北风.bat              自查
启动北风.bat              本地服务 + 同源代理 + 打开浏览器（Windows）
启动北风.sh               本地服务 + 同源代理 + 打开浏览器（macOS / Linux）
北风服务.py               本地服务
安装环境.bat              安装 Python（只需一次）
校验文件.bat              校验下载的文件是否完整
创建桌面快捷方式.bat       给绿色版补一个带图标的桌面快捷方式
北风.ico                  程序图标（快捷方式与安装包都用它）
sw.js                     在线版 Service Worker（PWA 离线 / 分享入口；与 index.html 同目录）
THIRD-PARTY-NOTICES.md    第三方声明（内嵌二维码生成器的许可）
README.en.md              英文说明
docs/                     文档与素材：
  screenshots/            README 配图与功能演示 GIF
  assets/收款码.png        微信收款码
  landing/index.html      一页式介绍页（单文件，图片已内嵌）
  launch/                 发布清单、渠道稿、度量口径与 Worker 转发模板
  包说明.md               包内文件与构建说明
  故障自愈与预案.md       本地服务排查说明
dev/                      开发者区（源码与工具，使用者不用管）
```

> 这是**存储库**的内容：源码、判据基准与文档。
> 给你下载的**发布资产**（成品单文件、绿色免安装包）在
> [Releases](https://github.com/jugu513/beifeng-reader/releases) 与
> [Pages](https://jugu513.github.io/beifeng-reader/)，两者不互相混装。
> 界线说明见 `dev/docs/资产边界.md`，由 `dev/tool/repo-boundary.mjs` 判红守护。

## 怎么确认拿到的是完整程序

双击 `校验文件.bat` 会自动比对官方指纹。

手动核对：

```bash
md5sum 北风V0.1.0-Preview.html
# 期望：7fb565478a2fb95c5bdac3f2210b4953
wc -lc 北风V0.1.0-Preview.html
# 期望：60157 行 / 3691667 字节
```

程序完整时，仓库根的 `北风V0.1.0-Preview.html` 与 `index.html` 字节完全相同；`dev/` 里的契约副本由 `selfcheck` 自动验证。

## 改代码

想直接接着开发、不必先 clone：到 Releases 下载 [`beifeng-full-project-0.1.0-preview.zip`](https://github.com/jugu513/beifeng-reader/releases/latest/download/beifeng-full-project-0.1.0-preview.zip)（完整开发包，含 `.git` 历史、源码、工具链与测试，解压后可离线继续开发），或 [`beifeng-source-delivery-0.1.0-preview.zip`](https://github.com/jugu513/beifeng-reader/releases/latest/download/beifeng-source-delivery-0.1.0-preview.zip)（源码交付包，无 `.git`）。包内 [docs/包说明.md](docs/包说明.md) 写了目录结构、验证与构建流程，[docs/launch/发布清单.md](docs/launch/发布清单.md) 是发布步骤。

唯一编辑源是 `dev/src/`：

```
dev/src/index.template.html   页面骨架
dev/src/styles/01–10.css      10 块样式
dev/src/script/000–191.js     192 段脚本，按功能分区
dev/src/LAYERS.json           分层标注，方便定位
```

改完重新构建并同步：

```bash
node dev/tool/build.mjs      # src/ → 母本
node dev/tool/deploy.mjs     # 母本 → 其余三份（dev 根双生 + 仓库根发布两份）
```

`dev/tool/` 里是一套只读检查和验收脚本。常用的是 `node dev/tool/selfcheck.mjs`：它会从 `dev/src/` 重新构建母本，检查四份成品字节一致，跑 13 道闸门（gate-v2 内含 18 道结构判据）和 2500 余条行为回归（149 套），最后给出能不能交付的结论。`guard-launcher` 里 8 项检查自带运行时文件，仓库未附 `运行时/python/` 时会明确跳过而不是报错。日常快速自查用 `node dev/tool/selfcheck.mjs --quick`。细节见 [dev/tool/README.md](dev/tool/README.md)，架构见 [dev/docs/ARCHITECTURE.md](dev/docs/ARCHITECTURE.md)。

本地预览服务（开发者用）：`node dev/tool/serve.mjs 8791`。

## 友情链接

- [微信读书个人版](https://github.com/jugu513/weread-personal)：同一作者的另一款单文件阅读工具，把微信读书的界面搬到本地。
- [GitHub Pages 在线版](https://jugu513.github.io/beifeng-reader/)：不下载，直接在浏览器里用。
- [作者主页](https://github.com/jugu513)

## 赞赏

北风免费、MIT 开源。想请作者喝杯咖啡可以扫码，不扫码不影响任何功能。

![微信收款码](docs/assets/收款码.png)

## 限制

- 数据默认只在这台设备，没有云同步。换设备要自己拷 `data/` 目录或导出再导入。
- 用启动器打开时数据镜像到目录，清浏览器缓存后能自动恢复；直接双击 HTML 或在线版没有这层保护，清缓存会丢。
- 文件约 3.6 MB，首屏会有很短的解析时间。
- 在线语音需要本机转发器和你自己配置的凭据；不配置就只有本地语音。
- 书单目前只导出长图，不能导入；把书交给别人请用轻读包或分享链接。
- 扫码传书需要同一 Wi-Fi、系统防火墙放行入站；链接 15 分钟过期。启动器用 PowerShell 兜底引擎时不支持控制台接口，改用 Python 或 Node 引擎。
- 在线版的 PWA 离线需要 `sw.js` 与 `index.html` 同目录并在 https / localhost 下访问；启动器只托管单文件，不依赖 Service Worker。
- 问答默认走已配备的免费模型，无需注册或填写；免费档之外的模型需要自己配。免费档仅提供基础能力，额度由服务商流控限制。正文会发给所选的服务商，介意者可以在设置里停用问答。
- 目录镜像以浏览器为运行时真源，防抖写盘；异常退出可能漏掉最后一两秒的改动，重要节点可以用程序自带的备份。

## 反馈与已知问题

几个常被问到的点：

- 双击 HTML 或在线版：数据只在这台设备的浏览器里，清缓存会丢；要稳就用启动器打开，数据会落到包旁的 `data/`。
- 扫码传书：需要启动器起本机服务，且电脑手机在同一 Wi-Fi、防火墙放行入站；在线版没有这个入口，改用「生成轻读包」发给对方。
- 在线语音 / 在线音色：需要自己配转发器和凭据，不配就走本机语音；免费问答档有服务商流控，介意可停用。
- 书架书单：目前只导出长图，不能导入；把书交给别人请用轻读包或分享链接。

有问题开 [GitHub Issue](https://github.com/jugu513/beifeng-reader/issues/new)，或写信到 **bytelate@163.com**（程序里「我的 → 关于 → 联系作者」可直接打开邮件）。

附上这三项：

1. 用的哪个包（单文件 / Windows 绿色版 / 安装版 / 在线版），系统与浏览器版本
2. 复现步骤，或出问题的截图
3. 是否用启动器打开（关系到数据目录和本机服务）

## 许可

MIT。做点什么都行，留个出处就好。

## English

See [README.en.md](README.en.md) for the English overview, download table and build notes.

**Beifeng** is an offline-first Chinese reader shipped as one self-contained HTML file (~60k lines, 3.6 MB, no runtime dependencies). Download `北风V0.1.0-Preview.html` and open it; that is the whole program. Two Windows desktop builds wrap the same file in a standalone Electron window: an installer (`V0.1.0-Preview-Windows-Desktop-Setup.exe`) and a portable zip (`V0.1.0-Preview-Windows-Desktop-Portable.zip`). The lightweight launchers add a loopback-only local server, mirror data into `data/`, and provide a same-origin proxy for the built-in free model. No telemetry; question-answering sends only the excerpt you choose to the provider you configure. MIT licensed.
