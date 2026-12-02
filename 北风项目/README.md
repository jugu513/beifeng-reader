# 北风

单文件离线小说阅读器：书架、阅读器、笔记、听书，都在一个 HTML 文件里。

不用安装，也不用注册；书、进度、笔记和设置都存在本机浏览器里，不会上传。

[![阅读器](screenshots/01-reader.png)](screenshots/01-reader.png)

## 快速开始

**完整程序只有一个文件：[`北风V0.0.1-alpha.html`](北风V0.0.1-alpha.html)（约 2.9 MB）。**

| 你想做什么 | 怎么做 |
|---|---|
| 最快读起来 | 双击 `北风V0.0.1-alpha.html`，浏览器直接打开 |
| 书和笔记要能存住，且不怕清缓存 | 双击 `启动北风.bat`（推荐，见下面的原因）——自动选 Python / Node / Windows 自带方式，数据镜像到包目录 `data/` |
| 想要安装版（开始菜单 + 桌面图标） | 下载 `北风V0.0.1-alpha-Setup.exe`，一路下一步即可 |
| 绿色版想要桌面图标 | 双击 `创建桌面快捷方式.bat`（图标用旁边的 `北风.ico`） |
| 第一次用，缺运行环境 | 启动时会问「要不要现在装 Python？(Y/N)」，答 Y 自动装好并验证；也可先双击 `安装环境.bat`（Python/Node 都能装） |
| 确认文件没下载坏 | 双击 `校验文件.bat`，自动比对官方指纹 |
| 在线直接用 | 打开仓库的 GitHub Pages，无需下载 |

为什么要 `启动北风.bat`：直接双击 HTML 属于 `file://` 方式，Chrome 会禁用本地数据库，书和笔记存不住。启动器会自动挑本机可用的方式（优先 Python，其次 Node，都没有就用 Windows 自带的 PowerShell，无需安装任何东西）开一个只绑本机的服务再打开浏览器。这个服务不只发页面，还带一个数据 API，把书、进度、笔记和设置整份镜像到**包目录旁的 `data/`**，清浏览器缓存后数据仍在。这不是程序的缺陷，是浏览器的安全规则。

三个 `.bat` 只在 Windows 上双击运行；macOS / Linux 用户用任意本地服务打开仓库根目录即可（`cd` 到目录后 `node dev/tool/serve.mjs`，同样带数据 API）。用 `python3 -m http.server` 也能打开，但没有数据 API，数据只存浏览器。

## 数据存储

**用启动器打开时**：数据根目录是包目录旁的 `data/`（绿色版），整份快照写在 `data/snapshot.json`，可整体拷走、备份，升级时把旧包的 `data/` 拷到新版同位置即完成迁移，数据不丢。浏览器里改了书或笔记，会自动防抖镜像到目录；万一清了浏览器缓存，下次启动检测到浏览器空库、目录有快照，会自动恢复，并提示恢复了几本书。

**数据根可以改位置**（按优先级）：
1. 环境变量 `BEIFENG_DATA_DIR`（放网盘目录、移动硬盘都行）；
2. 包目录旁的 `data-dir.txt`，写一行路径；
3. 安装版默认落系统数据目录（Windows `%LOCALAPPDATA%\北风\` / macOS `~/Library/Application Support/北风/` / Linux `~/.local/share/beifeng/`），卸载默认保留；
4. 绿色版默认 `<包目录>/data/`。

**直接双击 HTML 或用 GitHub Pages 打开时**：探测不到数据服务，数据仍只存在浏览器里，界面会明示「清缓存会丢；用启动器打开可存入数据目录」。程序内没有服务器地址（数据 API 只走本机回环），正文、笔记、设置没有任何外发路径。

## 它是什么

北风是一个离线优先的长文/小说阅读器。所有代码、样式、逻辑都在 `北风V0.0.1-alpha.html` 这一个文件里，大约 5 万行，2.9 MB，没有任何运行时依赖。

你的书、进度、划线、笔记、生词本和设置，保存在这台设备——浏览器是运行时存储，用启动器打开时还会整份镜像到本机目录（见「数据存储」）。程序里没有服务器地址，也没有把正文发出去的代码路径。听书用的是浏览器自带的语音合成；如果你配置了在线语音，连接只走本机回环地址的转发器，密钥不会经过第三方。

按长期使用来做的，不是一次性演示项目。

## 为什么是单个文件

选单个文件，是因为它最耐久。

一个 HTML 文件可以拷进 U 盘、丢进网盘、发给自己、在十年后双击打开。它不需要 npm install，不需要构建，不会遇到依赖失效。公司会倒闭，CDN 会下线，但一个本地文件只要浏览器还在就能跑。

代价是这个文件会变大、会不好读。为了让它在变大之后还能维护，源码被拆成了 `dev/src/` 下的模板、9 块 CSS 和 190 段 JS，再由工具逐字节拼回单文件。改代码的人编辑 `dev/src/`，使用者只拿成品。

## 现在能做什么

- **书架**：导入 TXT / EPUB / PDF / MOBI / DOCX / HTML / FB2 / Markdown / CBZ（EPUB 提目录，DOCX、HTML、FB2、Markdown 按各自的标题结构分章，PDF、MOBI 抽正文，CBZ 逐图成页），分章，记录进度，按最近阅读和分类浏览
- **阅读器**：分页或滚动、字号/行距/页边距、白天/夜晚/纸质/护眼多档外观、可换强调色、竖排、黑白模式
- **笔记**：划线、批注、书签、生词本，统计与回顾
- **听书**：浏览器本地语音，可选在线语音；语速、音色、定时、逐词跟随
- **工作台**：总览、存储用量、备份记录、环境与高级工具
- **设置**：外观、阅读、存储分配、快捷键、导入导出，几乎每一项都能自己调
- **研读**：选中文本问 AI、AI 摘要、AI 聚会（需要你自己配置端点；不配置就完全离线）
- **DSL 终端**：程序内置的命令入口，高级操作从这里走

主题、信息密度、交互反馈都改过多轮，按用起来顺手为准。

## 界面

| 阅读器 | 书架 |
|---|---|
| ![阅读器](screenshots/01-reader.png) | ![书架](screenshots/06-shelf.png) |

| 笔记统计 | 工作台 |
|---|---|
| ![笔记统计](screenshots/05-notes.png) | ![工作台](screenshots/02-workbench.png) |

| 设置 | 夜间模式 |
|---|---|
| ![设置](screenshots/03-settings.png) | ![夜间模式](screenshots/04-dark-mode.png) |

## 目录结构

```
北风V0.0.1-alpha.html   完整程序（下载这个，双击即用）
index.html              网页版入口（GitHub Pages 用，内容与上面一致）
启动北风.bat             一键本地服务 + 打开浏览器
安装环境.bat             安装 Python（只需一次）
校验文件.bat             校验下载的文件是否完整
创建桌面快捷方式.bat      给绿色版补一个带图标的桌面快捷方式
北风.ico                 程序图标（快捷方式与安装包都用它）
screenshots/            界面截图
dev/                    开发者区（源码与工具，使用者不用管）
```

## 怎么确认你拿到的是完整的程序

最简单：双击 `校验文件.bat`，它会自动比对官方指纹并给出结论。

手动核对也可以：

```bash
md5sum 北风V0.0.1-alpha.html
# 期望：0bd1fedab2db64f322a07ee6eedaef95
wc -lc 北风V0.0.1-alpha.html
# 期望：51711 行 / 3107916 字节
```

程序完整时，仓库根的 `北风V0.0.1-alpha.html` 与 `index.html` 字节完全相同；`dev/` 里的契约副本由 `selfcheck` 自动验证。

## 改代码（开发者）

唯一编辑源是 `dev/src/`：

```
dev/src/index.template.html   页面骨架，190 个占位符
dev/src/styles/01–09.css      9 块样式
dev/src/script/000–189.js     190 段脚本，按功能分区
dev/src/LAYERS.json           分层标注，方便定位
```

改完重新构建并同步：

```bash
node dev/tool/build.mjs      # src/ → 母本
node dev/tool/deploy.mjs     # 母本 → 其余七份（含仓库根发布两份）
```

`dev/tool/` 里是一套只读检查和验收脚本。常用的是 `node dev/tool/selfcheck.mjs`：它会从 `dev/src/` 重新构建母本，检查八份文件字节一致，跑 19 道结构闸门和 392 条行为回归，最后给出能不能交付的结论。日常快速自查用 `node dev/tool/selfcheck.mjs --quick`。细节见 [dev/tool/README.md](dev/tool/README.md)，架构见 [dev/docs/ARCHITECTURE.md](dev/docs/ARCHITECTURE.md)。

本地预览服务（开发者用）：`node dev/tool/serve.mjs 8791`。

## 已知边界

- 数据只在这台设备，没有云同步。换设备要自己拷 `data/` 目录或导出再导入。
- 用启动器打开时数据镜像到目录，清浏览器缓存后能自动恢复；直接双击 HTML / 在线版没有这层保护，清缓存会丢。
- 文件 2.9 MB，首屏会有极短的解析时间。
- 在线语音需要本机转发器和你自己配置的凭据；不配置就只有本地语音。
- AI 相关功能需要自己填端点，程序本身不内置任何密钥。
- 目录镜像以浏览器为运行时真源、防抖写盘；异常退出可能漏掉最后一两秒的改动，重要节点可用程序自带的备份。

## 联系

有问题、建议或想聊聊，写信到 **bytelate@163.com**。程序里「我的 → 关于 → 联系作者」也能直接打开邮件。

## 许可

MIT。做点什么都行，留个出处就好。

## English

**Beifeng** is an offline-first novel reader shipped as a single self-contained HTML file (~50k lines, 2.9 MB, zero runtime dependencies). Download `北风V0.0.1-alpha.html` and open it — that is the whole program. On Windows, `启动北风.bat` starts a local server (Python/Node/built-in PowerShell, install Python once via `安装环境.bat`) that also mirrors books, notes and settings into a `data/` directory next to the package, so they survive a browser cache clear; `校验文件.bat` verifies the download against the official checksum. The data root is overridable via `BEIFENG_DATA_DIR` or a `data-dir.txt` beside the package. Nothing is uploaded — the data API binds only the loopback interface. Source lives in `dev/src/`, built with `dev/tool/build.mjs`; maintainers verify a checkout with `node dev/tool/selfcheck.mjs`. MIT licensed.
