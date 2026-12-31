# 工具链

`tool/` 里全是只读检查和构建脚本，没有第三方依赖，用 `node` 直接跑。它们不进成品，只服务于开发和验收。

> 路径约定：本文命令假设你在 `dev/` 目录下运行（`cd dev`）；在仓库根运行则写成 `node dev/tool/…`。

## 从哪开始

```bash
node tool/selfcheck.mjs          # 交付前完整检查
node tool/selfcheck.mjs --quick  # 日常自查，秒级
```

`selfcheck` 是唯一入口：它先从 `src/` 构建母本、同步三份派生物并核对四份指纹，再依次跑 13 道闸门和 12 项报告，最后给出能不能交付的结论。日常改完代码直接跑它就行。

## 构建

| 脚本 | 作用 |
|---|---|
| `build.mjs` | 读 `src/`，替换占位符，拼成单文件，写到根目录的母本 txt |
| `deploy.mjs` | 把母本同步到另外三份派生物（dev 根双生 + 仓库根发布两份） |
| `build-check.mjs` | 从 src 构建到临时文件，和母本逐字节比对 |

改代码的正确顺序：编辑 `src/` → `node tool/build.mjs` → `node tool/deploy.mjs`。或者直接跑 `selfcheck`，前两步它会自动做。

## 打包（面向使用者的发布产物）

| 脚本 | 产出 |
|---|---|
| `pack.mjs` | `dist/北风V0.1.0-Preview-win.zip` 绿色免安装包（成品 + 4 个 bat + 图标 + README + LICENSE + 第三方声明） |
| `pack-installer.mjs` + `installer.nsi` | `dist/北风V0.1.0-Preview-Setup.exe` Windows 安装包（每用户安装、快捷方式、卸载项） |
| `pack-unix.mjs` | `dist/北风V0.1.0-Preview-unix.zip` macOS/Linux 绿色版（零依赖，只用系统 python3，~1 MB） |
| `pack-tauri.mjs` | `dist/北风V0.1.0-Preview-Desktop-Tauri.zip` Windows 原生桌面绿色版（Tauri 2 壳 + 自带 Python 运行时） |
| `make-icon.py` | 根目录 `北风.ico`（从模板内联 favicon 同源 SVG 渲染，需 `librsvg2-bin` + Pillow） |
| `release-manifest.mjs` | 发布资产清单：本地产物 ↔ Release 资源名的唯一对照表（`--md5` 附带各产物指纹），本地缺件即退出码 1 |

发布时的资源名**照抄 `release-manifest.mjs` 的 `asset` 字段**，不要另起名：线上名是给人看的，必须自带形态信息（`Desktop` / `Green-Portable` / `Setup` / `Html`）。GitHub 的 Release 资源名不接受非 ASCII，中文名会被剥成空字符串。

依赖：`zip`/`unzip`、`makensis`（apt 装 nsis）、`7z`（apt 装 p7zip-full，仅安装包验尸用）；`dist/` 不入库。四个打包脚本都会**先核对成品指纹再打包**，指纹写死在脚本顶部的 `EXPECT_MD5`——成品一改要同步四处：`pack.mjs`、`pack-installer.mjs`、根目录 `校验文件.bat`、`README.md`（selfcheck 的成品指纹闸门盯成品本身，但不会替你改这四处）。

## 闸门

| 脚本 | 查什么 |
|---|---|
| `gate-v2.mjs` | 18 道结构判据（③ 密钥锚点已停用） |
| `acceptance.mjs` | 静态验收与红线 |
| `dup-scan.mjs` | 重复定义 |
| `src-gate.mjs` / `layer-gate.mjs` | src 结构与分层清单 |
| `parity-gate.mjs --strict` | 同一事实多处声明是否一致 |
| `regress-gate.mjs` | 汇总 11 套行为回归 |
| `ledger.mjs` | 改动记录，支持单项回退预演 |

## 报告

`fact-check` / `dead-fn` / `empty-catch` / `scan-comments` / `comment-facts` / `aa-skins` / `ui-copy-flags` / `ui-strings` / `copy-audit` / `copy-consistency` / `undeclared-assign` / `polish-audit` 这 12 项自身退出码不阻断交付，红项提示人工复核。

能力声明对账（原第 12 道独立闸撤掉后）：判据不放在报告工具里，而是**直接强化进 `acceptance.mjs` 硬闸**——新增一条「能力声明 vs 代码事实」红线，与「文案数字 vs 代码真值」并列，失败即卡签字。判据只读文案字符串与代码结构、不读注释，便于发布前精简注释；以后加能力承诺在 acceptance 的 `CAP_CHECK` 里加一条即可。

## 浏览器验证

```bash
node tool/serve.mjs 8791   # 起本地服务
```

然后用浏览器打开 `http://127.0.0.1:8791`。`verify-full.mjs` 和 `verify-*.mjs` 是一组真机验证脚本，通过 CDP 驱动 Chromium，检查外观、后端、撤销、API 等，要求零 pageerror。没有 Chromium 时会显式跳过。

## 可选提取工具（不进签字链）

这两个是给人工维护用的清单器，只读、不卡签字、不进成品。它们扫 `src/` 真源，输出精确行号，便于逐条改文案、删注释。

| 脚本 | 提取什么 | 典型用法 |
|---|---|---|
| `list-comments.mjs` | 所有注释（行/块）+ 起止行号，保留多行原文 | `node tool/list-comments.mjs 044`（只看 044.js）、`--json`、`--out tmp/cmts.md`、`--kind line` |
| `list-cn-text.mjs` | 所有用户可见中文（字符串/模板串/HTML 文本节点）+ 行号，排除注释 | `node tool/list-cn-text.mjs --min 6`、`--grep 帮你`、`--json`、`--out tmp/cn.md` |

`list-comments` 与 `scan-comments` 互补：前者全量清点供圈选编辑，后者按"空话/助手腔"分类诊断。
`list-cn-text` 便于集中审阅对外文案、辨认 AI 合成痕迹（套话/协作叙事/过度工整句）；它只列位置与原文，不做判定。

真机验证必须走 `http://127.0.0.1`，不能用 `file://`——后者是不透明源，IndexedDB 会被浏览器禁用，测出来的结果是假的。

## 一条纪律

新增检查必须先证明它能红：先在修复前跑出失败，再在修复后归零，最后临时注入一个真问题确认它还会红，验完即撤。只绿不红的检查等于没检查。

> 2026-12-11 起 gate-v2 的 `argv[2]` 指历史快照能力已取消，恒审唯一母本。
> 2026-12-15 副本层收敛后恒审的就是 `dev/` 根的编辑母本本身（`patch.mjs` 的 `TARGET ≡ TXT`），
> `pre/target/` 副本层已移除。需要证红时用临时脏数据/临时改判据的方式验证，验完恢复；不要再依赖"指旧快照"这条路径。
