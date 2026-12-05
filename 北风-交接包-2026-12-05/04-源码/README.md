# 北风

单文件离线小说阅读器：书架、阅读器、笔记、听书，都在一个 HTML 文件里。

不用安装，也不用注册。书、进度、笔记和设置默认只存在本机浏览器；用启动器打开时，会额外整份镜像到本机 `data/` 目录。

[![阅读器](screenshots/01-reader.png)](screenshots/01-reader.png)

## 快速开始

完整程序只有一个文件：[`北风V0.0.1-alpha.html`](北风V0.0.1-alpha.html)（约 3.1 MB）。

绿色版解压后的目录长这样——**启动器在最外层，双击它就行**，其余文件都收在 `程序/` 里：

```
北风V0.0.1-alpha/
├── 一键启动北风.bat      ← 双击这个（自带运行时，真免安装）
├── 诊断北风.bat          ← 出问题双击它，一键自查（只读不改数据）
├── 打开北风.url          ← 启动后自动生成；浏览器没弹时双击它也能开
└── 程序/
    ├── 北风V0.0.1-alpha.html
    ├── 北风服务.py
    ├── 启动北风.bat / 启动北风.sh
    ├── 运行时/python/     ← 自带运行时
    └── README.md / LICENSE / 图标…
```

| 你想做什么 | 怎么做 |
|---|---|
| **最省事、真免安装（推荐）** | 双击 `一键启动北风.bat`。包内自带运行时，不依赖电脑是否装 Python/Node——一键完成：解除下载印记 → 起本机守护服务 → 打开网页 → 开启转发器。之后在「设置 → 本机服务」里就能开关转发器、看状态、打开数据目录 |
| 最快读起来 | 双击 `北风V0.0.1-alpha.html`，浏览器直接打开（数据存在浏览器里，界面会如实提示） |
| 电脑已有 Python/Node，用兼容启动器 | 双击 `启动北风.bat`。自动选系统 Python / Node / Windows 自带方式，功能与强化版一致 |
| 想要安装版（开始菜单 + 桌面图标） | 到 [Releases](https://github.com/jugu513/beifeng-reader/releases) 下载 `V0.0.1-alpha-Setup.exe` |
| 绿色版想要桌面图标 | 双击 `创建桌面快捷方式.bat`（图标用旁边的 `北风.ico`） |
| 想让数据落到自己指定的文件夹 | 用强化版启动器打开后，到「设置 → 数据 → 存储位置」选一个根目录；数据写进真实文件夹、可备份可迁移 |
| 启动出问题（打不开/没弹浏览器） | 双击最外层的 `诊断北风.bat`，一键自查端口、运行时、服务与日志，报告会直接给处理指引 |
| 确认文件没下载坏 | 双击 `校验文件.bat`，自动比对官方指纹 |
| 在线直接用 | 打开 [GitHub Pages](https://jugu513.github.io/beifeng-reader/)，无需下载 |

出问题时的完整兜底顺序与场景预案见 `故障自愈与预案-2026-12-03.md`。

为什么要用 `一键启动北风.bat`：直接双击 HTML 是 `file://` 方式，IndexedDB 与 Web Crypto 实测可用、书和笔记能存住，但所有本地网页共用同一个存储域，本机任何网页文件都能读到这些数据。在线朗读能否用取决于所选引擎、并非被 `file://` 一刀切禁用：Edge 档要在 Edge 浏览器里用（`file://` 下也能用），谷歌翻译 / MiMo 档走网络请求，`file://` 直连可能被浏览器跨域策略拦截、配好本机转发器即可用；不可用时自动退回浏览器本地语音。强化版启动器带一个**自带运行时**（`运行时/python/`，Windows embeddable Python，仅标准库），不挑电脑环境，一键起一个只绑本机的守护服务再打开浏览器。这个服务扛四件事：静态网页、数据 API（把书/进度/笔记镜像到包目录 `data/`）、同源 AI 代理（`/?to=`，AI 免费档开箱即用）、控制接口（`/api/ctl/*`）。浏览器里的网页受沙箱限制不能直接启停外部进程，所以它经控制接口指挥守护服务——这就是「程序内控制转发器」的实现方式。数据 API 与本机代理本身只走回环；AI 研读会把所选片段转发给你配置的服务商（见下文 AI 说明），除此之外正文、笔记和设置没有外发路径。

三个 `.bat` 只在 Windows 上双击运行；macOS / Linux 用户在目录里运行 `./启动北风.sh` 即可（零依赖，只用系统自带 python3），同样带数据 API 和同源 AI 代理，数据镜像到 `data/`。没有 python3 时也可用 `node dev/tool/serve.mjs`；用 `python3 -m http.server` 也能打开，但没有数据 API，数据只存浏览器。

### 从网上下载后弹「Windows 已保护你的电脑」/ 文件打不开怎么办

从浏览器下载的 zip 会被 Windows 打上一个「来自互联网」的标记（专业叫法 `Zone.Identifier`，右键文件→属性→底部能看到「解除锁定」）。这个标记会传给解压出来的 `.bat`，导致 SmartScreen 蓝窗拦截、双击不让运行——**不是文件坏了，也不是有毒**。三重处理，任选其一：

1. **源头解锁（最干净）**：右键下载的 zip → 属性 → 勾选「解除锁定」→ 确定，再解压。这样印记根本不会传进包里，以后双击都不弹。
2. **首次放行**：如果双击 `一键启动北风.bat`（或 `启动北风.bat`）弹了蓝色警告，点「更多信息」→「仍要运行」即可。程序内置了自动解锁，跑过一次后会清掉本目录（含 `运行时/`）所有文件的印记，以后再双击就不弹了。
3. **手动批量解锁**：在本目录地址栏输入 `powershell` 回车，执行 `Get-ChildItem -File | Unblock-File`，一次性解除全部文件。

补充说明：绿色版本身**不写注册表、不开机自启、不留后台进程**——关掉「北风·本地服务」窗口服务就停了，不会常驻占用系统。数据只在 `data/` 目录，随时可删可搬。

## 数据存储

**用启动器打开时**：数据根目录是包目录旁的 `data/`，整份快照写在 `data/snapshot.json`，可以整体拷走备份。升级时把旧包的 `data/` 拷到新版同位置即可迁移。浏览器里改了书或笔记，会自动防抖镜像到目录；如果清了浏览器缓存，下次启动检测到浏览器空库、目录有快照，会自动恢复并提示恢复了几本书。

**数据根可以改位置**（按优先级）：

1. 环境变量 `BEIFENG_DATA_DIR`（放网盘目录、移动硬盘都行）；
2. 包目录旁的 `data-dir.txt`，写一行路径；
3. 安装版默认落系统数据目录（Windows `%LOCALAPPDATA%\北风\`、macOS `~/Library/Application Support/北风/`、Linux `~/.local/share/beifeng/`），卸载默认保留；
4. 绿色版默认 `<包目录>/data/`。

**直接双击 HTML 或用 GitHub Pages 打开时**：探测不到数据服务，数据仍只存在浏览器里。实测 `file://` 下 IndexedDB 可用、进度与书籍存得住，但所有本地网页共用同一存储域，本机任何网页文件都能读到这些数据，界面会如实提示这条隐私边界；用强化版启动器打开即可把数据落到你自己选的目录。程序内没有内置服务器地址，数据 API 只走本机回环；除 AI 研读按你的配置外发所选片段外，正文、笔记和设置没有外发路径。

## 它是什么

北风是一个离线优先的长文 / 小说阅读器。所有代码、样式和逻辑都在 `北风V0.0.1-alpha.html` 这一个文件里，大约 5.4 万行、3.25 MB，没有运行时依赖。

你的书、进度、划线、笔记、生词本和设置保存在这台设备：浏览器是运行时存储，用启动器打开时还会整份镜像到本机目录。程序里没有内置服务器地址；除 AI 研读会把所选片段发给你配置的服务商外，没有其它把正文发出去的代码路径。听书用的是浏览器自带的语音合成；如果你配置了在线语音，连接只走本机回环地址的转发器，密钥不会经过第三方。

## 为什么是单个文件

单个文件最省事：拷进 U 盘、放进网盘、发给别人，双击就能打开；不需要安装依赖，也不会因为某个 CDN 或服务下线就打不开。

代价是文件会变大。为了还能维护，源码拆成 `dev/src/` 下的页面骨架、9 块 CSS 和 190 段 JS，再由工具逐字节拼回单文件。改代码的人编辑 `dev/src/`，使用者只拿成品。

## 现在能做什么

- **书架**：导入 TXT / EPUB / PDF / MOBI / AZW3 / PDB / PRC / DOCX / ODT / HTML / FB2 / Markdown / RTF / CBZ（EPUB 提目录；DOCX、ODT、HTML、FB2、Markdown 按各自的标题结构分章；PDF、MOBI 抽正文；CBZ 逐图成页），分章，记录进度，按最近阅读和分类浏览
- **阅读器**：分页或滚动、字号 / 行距 / 页边距、白天 / 夜晚 / 纸质 / 护眼多档外观、可换强调色、竖排、黑白模式
- **笔记**：划线、批注、书签、生词本，统计与回顾
- **听书**：浏览器本地语音，可选在线语音；语速、音色、定时、逐词跟随
- **工作台**：总览、存储用量、备份记录、环境与高级工具
- **设置**：外观、阅读、存储分配、快捷键、导入导出
- **研读**：选中文本问 AI、AI 摘要、AI 聚合（需要自己配置端点；不配置就完全离线）
- **DSL 终端**：程序内置的命令入口，高级操作从这里走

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
启动北风.bat             一键本地服务 + 同源代理 + 打开浏览器（AI 免费档开箱即用，Windows）
启动北风.sh             一键本地服务 + 同源代理 + 打开浏览器（macOS / Linux，零依赖）
安装环境.bat             安装 Python（只需一次）
校验文件.bat             校验下载的文件是否完整
创建桌面快捷方式.bat      给绿色版补一个带图标的桌面快捷方式
北风.ico                 程序图标（快捷方式与安装包都用它）
screenshots/            界面截图
assets/收款码.png        微信收款码
dev/                    开发者区（源码与工具，使用者不用管）
```

## 怎么确认你拿到的是完整的程序

最简单：双击 `校验文件.bat`，它会自动比对官方指纹并给出结论。

手动核对也可以：

```bash
md5sum 北风V0.0.1-alpha.html
# 期望：2e5f285c0de8decbb4488dd3e949cc3f
wc -lc 北风V0.0.1-alpha.html
# 期望：53968 行 / 3248834 字节
```

程序完整时，仓库根的 `北风V0.0.1-alpha.html` 与 `index.html` 字节完全相同；`dev/` 里的契约副本由 `selfcheck` 自动验证。

## 改代码（开发者）

唯一编辑源是 `dev/src/`：

```
dev/src/index.template.html   页面骨架
dev/src/styles/01–09.css      9 块样式
dev/src/script/000–189.js     190 段脚本，按功能分区
dev/src/LAYERS.json           分层标注，方便定位
```

改完重新构建并同步：

```bash
node dev/tool/build.mjs      # src/ → 母本
node dev/tool/deploy.mjs     # 母本 → 其余七份（含仓库根发布两份）
```

`dev/tool/` 里是一套只读检查和验收脚本。常用的是 `node dev/tool/selfcheck.mjs`：它会从 `dev/src/` 重新构建母本，检查八份文件字节一致，跑 19 道结构闸门和 1900 余条行为回归（119 套），最后给出能不能交付的结论。日常快速自查用 `node dev/tool/selfcheck.mjs --quick`。细节见 [dev/tool/README.md](dev/tool/README.md)，架构见 [dev/docs/ARCHITECTURE.md](dev/docs/ARCHITECTURE.md)。

本地预览服务（开发者用）：`node dev/tool/serve.mjs 8791`。

## 友情链接

- [微信读书个人版](https://github.com/jugu513/weread-personal)：同一作者的另一款单文件阅读工具，把微信读书的界面搬到本地。
- [GitHub Pages 在线版](https://jugu513.github.io/beifeng-reader/)：不下载，直接在浏览器里用。
- [作者主页](https://github.com/jugu513)

## 赞赏

北风是免费的开源项目。如果它帮到了你，可以扫码请作者喝杯咖啡。完全自愿，不影响任何功能。

![微信收款码](assets/收款码.png)

## 已知边界

- 数据默认只在这台设备，没有云同步。换设备要自己拷 `data/` 目录或导出再导入。
- 用启动器打开时数据镜像到目录，清浏览器缓存后能自动恢复；直接双击 HTML 或在线版没有这层保护，清缓存会丢。
- 文件 3.1 MB，首屏会有极短的解析时间。
- 在线语音需要本机转发器和你自己配置的凭据；不配置就只有本地语音。
- AI 默认走**官方内置的讯飞 lite（免费档）**，无需填密钥；lite 之外的模型与其它服务商需自己填对应密钥。用 `启动北风.bat` 打开时，内置服务带同源代理，转发地址会自动填好、AI 直接可用；直接双击 HTML（`file://`）或在线版没有这层代理，需按「设置 → AI 服务 → 导出转发脚本」自行启动转发器——这是浏览器同源策略的限制，与密钥无关。若你手动清空了转发地址，下次启动不会再自动回填（尊重你的选择）。内置凭据以切片形式存放、运行时还原，并非加密——拿到文件的人可以拼出它，所以它被刻意限制在免费 lite 一档，且额度上限由服务商的平台流控兜底；请勿把它当作私密凭据。正文会发送给你所选的服务商，介意者可在设置里停用 AI。
- 目录镜像以浏览器为运行时真源、防抖写盘；异常退出可能漏掉最后一两秒的改动，重要节点可用程序自带的备份。

## 联系

有问题、建议或想聊聊，写信到 **bytelate@163.com**。程序里「我的 → 关于 → 联系作者」也能直接打开邮件。

## 许可

MIT。做点什么都行，留个出处就好。

## English

**Beifeng** is an offline-first novel reader shipped as one self-contained HTML file (about 52k lines, 3.1 MB, no runtime dependencies). Download `北风V0.0.1-alpha.html` and open it; that is the whole program. On Windows, `启动北风.bat` starts a loopback-only local server and mirrors books, notes and settings into a `data/` folder next to the package, so they survive a browser cache clear. `校验文件.bat` checks the download against the official MD5. The data folder can be moved with `BEIFENG_DATA_DIR` or a `data-dir.txt`. Nothing is uploaded. Source lives in `dev/src/`; `node dev/tool/selfcheck.mjs` verifies a checkout. MIT licensed.
