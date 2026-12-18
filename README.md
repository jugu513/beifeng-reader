# 北风

北风是离线优先的长文、小说阅读器。书架、阅读、笔记、听书和 AI 研读都在一个 HTML 文件里，不用安装，也不用注册。代码、样式和逻辑都在这一个文件里，约 5.7 万行、3.3 MB，运行时没有依赖。

书、进度、划线、笔记、生词本和设置默认只存在本机浏览器；用启动器打开时，会整份镜像到本机 `data/` 目录。程序里没有内置服务器地址；除 AI 研读会把所选片段发给你配置的服务商外，正文没有外发路径。

项目地址：[github.com/jugu513/beifeng-reader](https://github.com/jugu513/beifeng-reader)。

[![阅读器](screenshots/01-reader.webp)](screenshots/01-reader.webp)

## 为什么用北风

- 单文件，离线可用：拷进 U 盘、放进网盘、发给别人，双击就能打开，不依赖 CDN 或外部服务
- 数据留在本机：默认存在浏览器里，用启动器打开时整份镜像到 `data/`，可备份、可迁移
- 北风内置免费模型：不用注册、不用填密钥，选中文本就能提问、摘要、聚合
- 可接自己的模型：支持任意 OpenAI 兼容端点，可添加多个，各自保存端点、密钥和模型
- 该有的都有：多格式导入、书架与进度、划线批注、生词本、听书、工作台
- Windows 绿色版自带运行时；macOS 和 Linux 用零依赖的 `启动北风.sh`

## 功能

- **书架**：导入 TXT、EPUB、PDF、MOBI、AZW3、PDB、PRC、DOCX、ODT、HTML、FB2、Markdown、RTF、CBZ。EPUB 提目录；DOCX、ODT、HTML、FB2、Markdown 按各自的标题结构分章；PDF、MOBI 抽正文；CBZ 逐图成页。支持分章、记录进度、按最近阅读和分类浏览
- **阅读器**：分页或滚动、字号、行距、页边距、白天 / 夜晚 / 纸质 / 护眼多档外观、可换强调色、竖排、黑白模式
- **笔记**：划线、批注、书签、生词本，统计与回顾
- **听书**：浏览器本地语音，可选在线语音；语速、音色、定时、逐词跟随
- **AI 助手**：菜单里的独立入口，直接进入 Agent 对话，可调用本地工具（检索、跳章、记笔记、改设置等），写入前确认
- **研读**：北风内置免费模型，选中文本提问、摘要、聚合；支持自定义 API 端点（OpenAI 兼容，可添加多个，各自保存端点、密钥和模型），也可以用各服务商自己的密钥
- **工作台**：总览、存储用量、备份记录、环境与高级工具
- **设置**：外观、阅读、存储分配、快捷键、导入导出
- **DSL 终端**：程序内置的命令入口，高级操作从这里走

## 北风内置

默认引擎是北风内置免费档，不用注册，也不用填密钥。用 `启动北风.bat` 或 `启动北风.sh` 打开时，本地服务自带同源代理，AI 可以直接用。

直接双击 HTML 或用在线版时，浏览器的同源策略会拦住请求，需要在「设置 → AI 服务」里导出转发脚本并运行一次。

程序已配备免费模型，开箱即用、无需注册或填写。免费档的额度由服务商的平台流控限制，高峰期可能触发限流，程序会自动退避重试并给出提示；若免费档暂时不可用，不影响离线阅读、听书和其它功能。

要用更稳定的能力，可以添加任意 OpenAI 兼容端点，或换成内置列表里的服务商并填自己的密钥；切换后内置免费档不再使用。

AI 研读会把选中的正文片段发给对应的服务商；不使用 AI 时，正文不出本机。

![设置](screenshots/03-settings.webp)

AI 服务、自定义端点和密钥都在「设置 → AI 服务」里。

## 下载哪个包

Windows 绿色免安装版和安装版都有，按你的习惯挑：

| 你的系统 | 下载 | 装不装 | 怎么用 |
|---|---|---|---|
| Windows（推荐） | [V0.0.1-rc-Windows-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/download/v0.0.1-rc/V0.0.1-rc-Windows-Green-Portable.zip) | 免安装，解压即用 | 双击 `一键启动北风.bat`，包内自带 Python 运行时，不写注册表 |
| Windows | [V0.0.1-rc-Windows-Setup.exe](https://github.com/jugu513/beifeng-reader/releases/download/v0.0.1-rc/V0.0.1-rc-Windows-Setup.exe) | 装到 `%LOCALAPPDATA%\北风\` | 装完有开始菜单和桌面图标，可卸载 |
| macOS / Linux | [V0.0.1-rc-macOS-Linux-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/download/v0.0.1-rc/V0.0.1-rc-macOS-Linux-Green-Portable.zip) | 免安装，解压即用 | 解压后 `chmod +x 启动北风.sh && ./启动北风.sh`，零依赖 |
| 任意系统 | [V0.0.1-rc.html](https://github.com/jugu513/beifeng-reader/releases/download/v0.0.1-rc/V0.0.1-rc.html) | 不装 | 浏览器打开即用，数据存在浏览器里 |

资源名里的 `Green-Portable` 就是「绿色免安装版」：解压就能跑，不用装任何东西。

## 快速开始

完整程序只有一个文件：[`北风V0.0.1-rc.html`](北风V0.0.1-rc.html)（约 3.3 MB）。

建议直接下载绿色免安装版：到 [Releases](https://github.com/jugu513/beifeng-reader/releases) 下载 [`V0.0.1-rc-Windows-Green-Portable.zip`](https://github.com/jugu513/beifeng-reader/releases/download/v0.0.1-rc/V0.0.1-rc-Windows-Green-Portable.zip)（绿色免安装版），解压后双击 `一键启动北风.bat`。它自带运行时，不依赖本机 Python 或 Node，也不写注册表。安装版适合需要开始菜单和桌面图标的场景。

绿色版解压后的目录如下。启动器在最外层，双击即可；其余文件在 `程序/` 里：

```
北风V0.0.1-rc/
├── 一键启动北风.bat      双击启动（自带运行时，免安装）
├── 诊断北风.bat          出问题时双击，自查端口、运行时、服务和日志
├── 打开北风.url          启动后自动生成；浏览器没弹出时双击它
└── 程序/
    ├── 北风V0.0.1-rc.html
    ├── 北风服务.py
    ├── 启动北风.bat / 启动北风.sh
    ├── 运行时/python/
    └── README.md / LICENSE / 图标…
```

| 你想做什么 | 怎么做 |
|---|---|
| 最省事、真免安装（推荐） | 双击 `一键启动北风.bat`。包内自带运行时，不依赖电脑是否安装 Python 或 Node；它会解除下载标记、启动本机服务、打开网页并开启转发器。之后可以在「设置 → 本机服务」里开关转发器、查看状态、打开数据目录 |
| 最快读起来 | 双击 `北风V0.0.1-rc.html`，浏览器直接打开。数据存在浏览器里，界面会提示存储边界 |
| 电脑已有 Python 或 Node | 双击 `启动北风.bat`，自动选择系统 Python、Node 或 Windows 自带方式，功能与强化版一致 |
| Windows，想一步到位 | 下载 [V0.0.1-rc-Windows-Setup.exe](https://github.com/jugu513/beifeng-reader/releases/download/v0.0.1-rc/V0.0.1-rc-Windows-Setup.exe)（安装到 `%LOCALAPPDATA%\北风\`，带开始菜单与桌面图标，可卸载） |
| macOS / Linux | 下载 [V0.0.1-rc-macOS-Linux-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/download/v0.0.1-rc/V0.0.1-rc-macOS-Linux-Green-Portable.zip)（绿色免安装版），解压后 `chmod +x 启动北风.sh && ./启动北风.sh`。零依赖，只用系统自带 python3 |
| 想直接下载成品 | [V0.0.1-rc.html](https://github.com/jugu513/beifeng-reader/releases/download/v0.0.1-rc/V0.0.1-rc.html)（浏览器直接打开）或 [V0.0.1-rc-Windows-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/download/v0.0.1-rc/V0.0.1-rc-Windows-Green-Portable.zip)（Windows 绿色免安装包，含自带运行时） |
| 绿色版想要桌面图标 | 双击 `创建桌面快捷方式.bat`，图标用旁边的 `北风.ico` |
| 想让数据落到自己指定的文件夹 | 用强化版启动器打开后，到「设置 → 数据 → 存储位置」选一个根目录。数据会写进真实文件夹，可备份、可迁移 |
| 启动出问题 | 双击最外层的 `诊断北风.bat`，它会检查端口、运行时、服务和日志，并给出处理指引 |
| 确认文件没下载坏 | 双击 `校验文件.bat`，自动比对官方指纹 |
| 在线直接用 | 打开 [GitHub Pages](https://jugu513.github.io/beifeng-reader/)，无需下载 |

出问题时，绿色版包内还附了 `故障自愈与预案-2026-12-03.md`。

直接双击 HTML 也能读，但 `file://` 下所有本地网页共用同一个存储域，本机其它网页文件可能读到这些数据。用启动器打开可以把数据落到自己的目录，同时起一个只绑 `127.0.0.1` 的本地服务。

这个服务负责四件事：静态页面、数据 API、同源 AI 代理（`/?to=`，内置免费档开箱即用）和控制接口。浏览器不能直接启停外部进程，所以页面通过控制接口让服务开关转发器。

在线语音能不能用取决于引擎。Edge 档要在 Edge 浏览器里用，`file://` 下也能用；谷歌翻译和 MiMo 走网络请求，`file://` 直连可能被浏览器跨域策略拦截，配好本机转发器即可；不可用时自动退回浏览器本地语音。

这些 `.bat` 只在 Windows 上双击运行。macOS 和 Linux 用户运行 `./启动北风.sh` 即可，零依赖，只用系统自带 python3，同样带数据 API 和同源 AI 代理，数据镜像到 `data/`。没有 python3 时也可以用 `node dev/tool/serve.mjs`；用 `python3 -m http.server` 能打开页面，但没有数据 API，数据只存在浏览器里。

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

直接双击 HTML 或用 GitHub Pages 打开时，探测不到数据服务，数据仍只存在浏览器里。实测 `file://` 下 IndexedDB 可用、进度和书籍存得住，但所有本地网页共用同一存储域，本机任何网页文件都能读到这些数据，界面会如实提示这条隐私边界。用强化版启动器打开即可把数据落到自己选的目录。程序内没有内置服务器地址，数据 API 只走本机回环；除 AI 研读按你的配置外发所选片段外，正文、笔记和设置没有外发路径。

![工作台](screenshots/02-workbench.webp)

工作台里能看到存储用量、备份记录和运行日志。

## 单文件的取舍

单文件最省事：拷进 U 盘、放进网盘、发给别人，双击就能打开；不依赖 CDN 或外部服务。

代价是文件会变大。为了还能维护，源码拆成 `dev/src/` 下的页面骨架、10 块 CSS 和 191 段 JS，再由工具逐字节拼回单文件。改代码的人编辑 `dev/src/`，使用者只拿成品。

## 界面

界面分两根相互独立的轴：**外观**管调色（明暗档、色板、强调色），**界面**管骨架（界面方案、材质、黑白简约）。在「设置 → 外观」下用分段片切换这三页（外观 / 界面口味 / 界面）；每页只露高频项，长尾收在「更多」里。

![设置外观](screenshots/07-settings-appearance.webp)

界面方案有两套，默认「经典」保持原样；想换口味可在「设置 → 外观 → 界面 → 界面方案」切到「刊 · GAZETTE」——一套印刷编辑风（顶部刊头、右缘停靠面板、衬线正文），功能与配色完全不变，随时可切回。两套界面并存于同一文件，切换即时生效、无需重启。

**阅读器遥控器**：在阅读器点「更多 → 快捷设置」可召唤一个浮层，把排版、字号、配色和朗读常用项做成快捷入口。它就是设置的快捷方式——在遥控器里改，设置面板里的同一项同步跟着变（同一份数据），反过来也一致；只在阅读器里出现。设置面板的「阅读」区只留完整项备查，长尾收在「更多」里。

**一键场景预设**：设置面板顶部的四个场景按钮已收成一个下拉（沉浸阅读 / 深夜护眼 / 纸感浅色 / 紧凑速读），选一个即套用一组排版配色。

| 阅读器 | 书架 |
|---|---|
| ![阅读器](screenshots/01-reader.webp) | ![书架](screenshots/06-shelf.webp) |

| 笔记统计 | 工作台 |
|---|---|
| ![笔记统计](screenshots/05-notes.webp) | ![工作台](screenshots/02-workbench.webp) |

| 设置 | 夜间模式 |
|---|---|
| ![设置](screenshots/03-settings.webp) | ![夜间模式](screenshots/04-dark-mode.webp) |

| gazette 首页 | gazette 阅读器 |
|---|---|
| ![gazette 首页](screenshots/08-gazette-home.webp) | ![gazette 阅读器](screenshots/09-gazette-reader.webp) |

| gazette 设置 | 统计 |
|---|---|
| ![gazette 设置](screenshots/10-gazette-settings.webp) | ![统计](screenshots/11-stats.webp) |

## 目录结构

```
北风V0.0.1-rc.html   完整程序（下载这个，双击即用）
index.html              网页版入口（GitHub Pages 用，内容与上面一致）
一键启动北风.bat         绿色版启动器（自带运行时，Windows）
诊断北风.bat             一键自查
启动北风.bat             本地服务 + 同源代理 + 打开浏览器（Windows）
启动北风.sh              本地服务 + 同源代理 + 打开浏览器（macOS / Linux）
北风服务.py              本地服务
安装环境.bat             安装 Python（只需一次）
校验文件.bat             校验下载的文件是否完整
创建桌面快捷方式.bat      给绿色版补一个带图标的桌面快捷方式
北风.ico                 程序图标（快捷方式与安装包都用它）
screenshots/            界面截图
assets/收款码.png        微信收款码
dev/                    开发者区（源码与工具，使用者不用管）
```

> 这是**存储库**的内容：源码、判据基准与文档。
> 给你下载的**发布资产**（成品单文件、绿色免安装包）在
> [Releases](https://github.com/jugu513/beifeng-reader/releases) 与
> [Pages](https://jugu513.github.io/beifeng-reader/)，两者不互相混装。
> 界线说明见 `dev/docs/资产边界.md`，由 `dev/tool/repo-boundary.mjs` 判红守护。

## 怎么确认拿到的是完整程序

最简单的方式是双击 `校验文件.bat`，它会自动比对官方指纹并给出结论。

手动核对也可以：

```bash
md5sum 北风V0.0.1-rc.html
# 期望：4ba8ee02b09a4550675c0847b0f63c54
wc -lc 北风V0.0.1-rc.html
# 期望：57650 行 / 3497554 字节
```

程序完整时，仓库根的 `北风V0.0.1-rc.html` 与 `index.html` 字节完全相同；`dev/` 里的契约副本由 `selfcheck` 自动验证。

## 改代码

想直接接着开发、不必先 clone：到 [Releases](https://github.com/jugu513/beifeng-reader/releases) 下载
[`beifeng-full-project-1218.zip`](https://github.com/jugu513/beifeng-reader/releases/download/v0.0.1-rc/beifeng-full-project-1218.zip)
——完整工作副本，含源码、工具链、测试和 git 历史（解压即 `git status` 干净），
包内《接手开发说明.md》写了验证与构建流程。

唯一编辑源是 `dev/src/`：

```
dev/src/index.template.html   页面骨架
dev/src/styles/01–10.css      10 块样式
dev/src/script/000–190.js     191 段脚本，按功能分区
dev/src/LAYERS.json           分层标注，方便定位
```

改完重新构建并同步：

```bash
node dev/tool/build.mjs      # src/ → 母本
node dev/tool/deploy.mjs     # 母本 → 其余三份（dev 根双生 + 仓库根发布两份）
```

`dev/tool/` 里是一套只读检查和验收脚本。常用的是 `node dev/tool/selfcheck.mjs`：它会从 `dev/src/` 重新构建母本，检查四份成品字节一致，跑 12 道闸门（gate-v2 内含 18 道结构判据）和 2000 余条行为回归（126 套），最后给出能不能交付的结论。日常快速自查用 `node dev/tool/selfcheck.mjs --quick`。细节见 [dev/tool/README.md](dev/tool/README.md)，架构见 [dev/docs/ARCHITECTURE.md](dev/docs/ARCHITECTURE.md)。

本地预览服务（开发者用）：`node dev/tool/serve.mjs 8791`。

## 友情链接

- [微信读书个人版](https://github.com/jugu513/weread-personal)：同一作者的另一款单文件阅读工具，把微信读书的界面搬到本地。
- [GitHub Pages 在线版](https://jugu513.github.io/beifeng-reader/)：不下载，直接在浏览器里用。
- [作者主页](https://github.com/jugu513)

## 赞赏

北风是免费的开源项目。如果它帮到了你，可以扫码请作者喝杯咖啡。完全自愿，不影响任何功能。

![微信收款码](assets/收款码.png)

## 限制

- 数据默认只在这台设备，没有云同步。换设备要自己拷 `data/` 目录或导出再导入。
- 用启动器打开时数据镜像到目录，清浏览器缓存后能自动恢复；直接双击 HTML 或在线版没有这层保护，清缓存会丢。
- 文件约 3.3 MB，首屏会有很短的解析时间。
- 在线语音需要本机转发器和你自己配置的凭据；不配置就只有本地语音。
- AI 默认走已配备的免费模型，无需注册或填写；免费档之外的模型需要自己配。免费档仅提供基础能力，额度由服务商流控限制。正文会发给所选的服务商，介意者可以在设置里停用 AI。
- 目录镜像以浏览器为运行时真源，防抖写盘；异常退出可能漏掉最后一两秒的改动，重要节点可以用程序自带的备份。

## 联系

有问题、建议或想聊聊，写信到 **bytelate@163.com**。程序里「我的 → 关于 → 联系作者」也能直接打开邮件。

## 许可

MIT。做点什么都行，留个出处就好。

## English

**Beifeng** is an offline-first novel reader shipped as one self-contained HTML file (about 57k lines, 3.3 MB, no runtime dependencies). Download `北风V0.0.1-rc.html` and open it; that is the whole program. On Windows, `启动北风.bat` starts a loopback-only local server, mirrors books, notes and settings into a `data/` folder next to the package, and provides a same-origin proxy for the built-in free model, presented as **Beifeng Built-in**. It is provisioned out of the box — nothing to enter or configure. An **AI assistant** menu entry opens a full-width Agent panel that can search the book, jump chapters, take notes and adjust settings; writes ask for confirmation. AI study sends the selected excerpt to the provider you choose; without AI, text stays local. You can also point it at any OpenAI-compatible endpoint of your own. The data folder can be moved with `BEIFENG_DATA_DIR` or a `data-dir.txt`. `校验文件.bat` checks the download against the official MD5. Source lives in `dev/src/`; `node dev/tool/selfcheck.mjs` verifies a checkout. MIT licensed.
