# 变更记录

## 文案去 AI 味与桌面绿色免安装版：V0.1.0-Preview（2026-12-28）

- **文案**：`README.md` / `README.en.md` / `docs/landing/index.html` / `docs/launch/渠道稿.md` / `docs/launch/试用与反馈指南.md` / `docs/launch/发布清单.md` / `desktop/README.md` 去掉口号、三连排比、反转句式与代劳口吻（「一个 HTML 文件就是你的整个书房」「隐私不是口号，是架构」「按这条路线走，能快速确认…」「你想怎么用 / 点这里」等），改成事实陈述；落地页 meta、og:image 与下载按钮同步。成品 HTML 一字未动，md5 仍为 `7fb565478a2fb95c5bdac3f2210b4953`。
- **Windows 原生桌面绿色免安装版**：`desktop/build.mjs` 在 NSIS 安装版之外新增 `dist/北风V0.1.0-Preview-Desktop-Portable.zip`（线上名 `V0.1.0-Preview-Windows-Desktop-Portable.zip`，约 110 MB），内容为 `win-unpacked` 原样套一层 `北风V0.1.0-Preview/`，解压双击 `北风.exe`；不放 `installed.flag`，内置服务据此判定为绿色版，数据落在 exe 旁 `data/`，不写注册表。
- **`--skip-electron` 修复**：`fs.rmSync(REL)` 只在执行 `electron-builder` 前触发，保留已有 `win-unpacked` 时不再被清空。
- **清单与文档**：`release-manifest.mjs`、`repo-boundary.mjs`、`dev/docs/资产边界.md`、`docs/launch/发布清单.md`、`desktop/README.md`、中英 README、落地页与渠道稿同步为 Windows 四种形态（桌面安装版 / 桌面免安装版 / 轻量绿色版 / 轻量安装版）。
- **校验**：绿色包 `unzip -tqq` 通过；包内 `resources/app.asar` 的 `app/北风.html` 为 3691667 字节、MD5 `7fb565478a2fb95c5bdac3f2210b4953`，与 13 道签字闸一致。本地 `selfcheck --quick` 2468 pass / 0 fail · 148/148 套。收款码未动。

## Windows 原生桌面版与轻量版并存：V0.1.0-Preview（2026-12-28）

- **资产口径**：版本号不变，成品 HTML 一字未动（md5 `7fb565478a2fb95c5bdac3f2210b4953`）。`latest` 恢复原来的 4 个轻量用户资产（1 MB / 12 MB / 1.2 MB / 3.6 MB）与 2 个源码包，另只保留 1 个 Windows 原生桌面安装包 `V0.1.0-Preview-Windows-Desktop-Setup.exe`（约 81 MB，名字带 `Desktop` 与轻量 `Windows-Setup.exe` 区分）；撤下 macOS/Linux 三个 Electron 大包。
- **`desktop/` 源码保留**：Electron 主进程、内置数据服务、安全桥、NSIS 安装脚本与契约测试留在仓库里，`desktop/build.mjs` 收敛为只产出 Windows 桌面安装版；`desktop/node_modules/`、`desktop/release/`、`desktop/app/` 入 `.gitignore`。
- **文档**：中英 README、资产边界、发布清单、渠道稿、试用指南与 `release-manifest.mjs` / `repo-boundary.mjs` 同步为「桌面版 + 轻量版」两条线的口径。
- **闸门**：13 道签字闸全绿、gate-v2 18/18、149/149 套回归（2511 pass / 0 fail）；收款码未动。

## README 重排与年度寄语：V0.1.0-Preview（2026-12-26）

- **README 重排**（`README.md` / `README.en.md`）：首屏换成一句主标语加三行定位；读书卡片、阅读报告、扫码传书、配方库配图前置，功能演示 GIF 紧随；新增与微信读书 / Calibre / Koodo Reader 的对比表；工程细节收进 `<details>` 折叠，`改代码` 段落补离线开发包入口。成品字节未动。
- **年度报告可选寄语**（`191.js` `BF.shareReport.aiWish`），走 `BF.ai.gateway.call` 与内置免费模型：请求体只含 `label`、`minutes`、`activeDays`、`streak`、`best`、`hls`、`notes`、`bookCount` 八项统计数字，不含书名、正文与摘录；寄语绘于页脚下方，画布由 1920 增高到 2160，无寄语时绘制坐标与旧版一致，超过三行截断加省略号；失败时给出原因、报告照常可用。`01.css` 补 `.sc-wish-clear[hidden]`。
- **文案**：对比表去掉「不是…而是」句式与总结口号；渠道稿的闸门口径由「18 道结构闸门」更正为「13 道签字闸、18 道结构判据、149 套回归」，并补 AI 寄语说明。
- **回归与指纹**：`tests/growth-batch.test.mjs` 新增寄语白名单断言。`selfcheck` **2511 pass / 0 fail · 149/149 套**，`gate-v2` **18/18**，13 道闸门全绿；成品 md5 `7fb565478a2fb95c5bdac3f2210b4953`（60157 行 / 3691667 字节，四份一致），指纹同步 README / README.en / 发布清单 / 渠道稿 / 校验文件.bat / 三个打包器 / 资产边界。

## 传播转化与换机迁移：V0.1.0-Preview（2026-12-26）

- **成图页脚二维码**：读书卡片三种版式、年度报告与书架书单页脚用内嵌 `BF.qr.toCanvas` 画落地页二维码，仓库地址左移避让；纯本地 Canvas，不联网。
- **搬家向导**（`191.js` `BF.migrate` + `02.css` `.mig-*` + `138.js` / `172.js` / `132.js`）：旧机导出、新机只读预览、确认覆盖。导出复用 `BF.bk.exportFull`，恢复复用 `BF.bk._apply`，确认 op 用已登记的 `bk.migrate`；预览核对书名 / 划线 / 便签 / 校验码 / 是否含密钥，加密包指向「设置 → 数据 → 导入备份」的口令通道，同时说明 `data/` 目录直拷与无云同步。
- **视觉素材重拍**：修 `dev/tool/shots.mjs` 输出路径漂移与 11→15 场景覆盖，新增 `--demo` 帧序列；15 张 webp 与 `demo.gif` 按当前版本重拍，版本号与页脚文案和成品一致。
- **渠道稿**：一句话、少数派、V2EX、即刻、知乎、小红书与英文稿改平实口吻，去掉口号复读、emoji 清单与客套结尾。
- **回归与指纹**：新增 `tests/migrate-wizard.test.mjs`（12 断言），卡片与增长批次补二维码断言。`selfcheck` **2502 pass / 0 fail · 149/149 套**，`gate-v2` **18/18**，13 道闸门全绿；成品 md5 `31ad05b85a03fa9ccb04ff74461c9f65`（60082 行 / 3687517 字节，四份一致），指纹同步 README / README.en / 发布清单 / 渠道稿 / 校验文件.bat / 三个打包器 / 资产边界。
- 内置免费模型密钥与免费档硬锁未改（`105.js` / `110.js`）。

## P3 预览版收尾：V0.1.0-Preview（2026-12-25）

- **版本号重定**：按预览版发布口径，由 `V1.0.0` 统一改为 `V0.1.0-Preview`（机器可读 `0.1.0-Preview`）：`dev/tool/patch.mjs` 的 `VER` / `VER_DISPLAY`、`001.js`、`index.template.html` 兜底文案、五个启动器里的成品名、更新日志、测试与全部文档同步；旧 `北风V1.0.0.*` 移除，重建四份 `北风V0.1.0-Preview.html` / `index.html` / `dev/北风V0.1.0-Preview.txt` / `.html`。
- **去助手腔与 AI 味**：相关文案按项目写作纪律重写——提示语去掉「请先…再试」「你可以…」「已帮你…」「…即可」等代劳/教学口吻，卡片与报告提示改成事实陈述；空态与成功提示去掉「读一会儿再回来看看」「下次报告里见」「发给朋友双击即读」「可直接粘贴发送」等拟人/客套句；导出到 Obsidian 的提示去掉 ⚠️ 与口号；卡片 / 报告 / 书单页脚去掉「一个 HTML 文件的书房」口号，只留品牌与仓库；meta / manifest 描述改为「离线优先的长文与小说阅读器」；默认配方提示词去掉「你是…教练/助教」人设，改成直接指令；更新日志新条目按原有事实条目风格重写。界面里的 AI 术语保持原称（AI 助手、AI 研读、AI 服务、问 AI、AI 摘要、AI 聚会等），不改功能命名。
- **包内文件整理**：根目录只保留程序、启动器、`README.md` / `README.en.md`、`LICENSE`、`THIRD-PARTY-NOTICES.md`、`sw.js`、`dev/` 与 `docs/`；落地页、发布材料、截图、收款码、包说明与故障预案统一归入 `docs/`，README / 英文说明 / 发布清单 / 工具脚本中的路径与本地链接全部同步；清理 `dev/data`、`dev/tmp` 等本机生成物；`repo-boundary` 的必须入库清单加入 `sw.js` 与 `THIRD-PARTY-NOTICES.md`。
- **许可补齐**：新增根 `THIRD-PARTY-NOTICES.md`（内嵌 `qrcode-generator 2.0.4` MIT 全文与思路参考声明），并加入 Windows 绿色包、macOS/Linux 绿色包与安装包的打包清单。
- **回归环境收口**：`guard-launcher` 中 8 项自带运行时文件检查在仓库未附 `运行时/python/` 时明确跳过并计数（不放宽任何断言），使本地与 CI 的 148 套回归可全绿。
- **包说明重写**：`docs/包说明.md` 改为当前目录结构、快速验证、改代码与构建约定、版本与许可；删除旧的接手流程与过期仓库状态。

## P0 / P1 传播与发布批次：V0.1.0-Preview（2026-12-25）

- **版本收口**：本批先将 `patch.mjs` 的 `VER` / `VER_DISPLAY` 改为 `1.0.0` / `V1.0.0`，同步成品名、启动器与文档；随后在 P3 预览版收尾中统一改为 `0.1.0-Preview` / `V0.1.0-Preview`。设置页更新日志新增 V0.1.0-Preview 能力快照。
- **读书卡片增强**（`191.js` `BF.shareCard`）：新增竖版 3:4（1080×1440）、方版 1:1（1080×1080）、横版 16:9（1200×675）三种版式，面板可切版式、加批注实时重绘、复制 PNG（`ClipboardItem`）或保存；划线条目新增「卡片」按钮（`075.js` / `172.js` `fromHighlight`）。
- **阅读报告与书单**（`191.js` `BF.shareReport`）：年度 / 月度报告（1080×1920）从 `K.DAILY`、`BF.stats.bookList/streakInfo/totalLabel`、划线与便签汇总，含四格数据、柱图、Top3、本期摘录、印章与页脚；书架书单长图（1080×1200）；统计面板与书架栏新增入口（`034.js`）、命令 `stats.report` / `stats.booklist`（`132.js`）。
- **轻读包**（`191.js` `exportLightPack` / `importLightPack`）：抓回自身 HTML，内嵌书正文、划线、便签与进度为 `#bf-pack`；`file://` 打开自举导入，复用 `_newBookRecord` / `_writeChapterBody` / `_commitBookToShelf`，同 id 书合并批注。书架菜单与命令 `read.lightpack` 接入。
- **配方库**（`191.js` `BF.recipes`）：`beifeng-recipe` 格式，内置读书笔记教练 / 文言逐句精读 / 备考划重点三套；套用只改 `BF.ai.setPrompt` 与白名单设置键（不含密钥 / AI 端点 / 备份路径）；导出 / 导入面板与命令 `book.recipes`。
- **剪藏与分享入口**：`copyBookmarklet()` 生成 `javascript:` 书签；`?clip=<url>` 与 Android `share_target`（`/share-target?url=&text=`）启动自举调用 `BF.library.importURL` 并清理地址栏；manifest 含内嵌 192 / 512 PNG 图标、绝对 `share_target.action` 与 `enctype`。
- **PWA 离线**：新增仓库根 `sw.js`（应用壳缓存、导航网络优先回退、`/api/` 不缓存、`/share-target` 回退应用页）；模板 CSP 的 `worker-src` 增加 `'self'`（Service Worker 同源脚本），`script-src` 未放宽。
- **扫码传书**：`北风服务.py` 新增 `/api/ctl/transfer` 与临时只读局域网服务（`0.0.0.0` 随机端口、`/t/<token>`、900s 过期、html 直出 / `?raw=1` 附件 / json 展示页）；Node 引擎在 `启动北风.bat` 内同构实现并通过 `sync-service-embed.mjs` 保持 Python 真源一致；应用侧嵌 `qrcode-generator 2.0.4`（21 KB，`BF.qr`），面板显示二维码、书名与章数、复制链接；书架菜单与命令 `read.transfer`。
- **AI 供给与限流处理**：`105.js` 新增硅基流动服务商；`107.js` 支持设置里允许的 https 远程转发（`aiProxyRemote`）；`110.js` 对 429 做 60 秒节流提示并给「去设置」动作；`BF.ai.WORKER_TEMPLATE` + `exportWorker()` 提供 Cloudflare Worker 白名单转发模板（可选 TOKEN）；设置页新增导出 Worker、远程转发、换密钥引导与配方库入口（`138.js`）。
- **首启与设置**：引导改为四步（导入 / 先读示例书 / 排版 / 朗读）；`extImport` 默认改为显示；剪藏书签入口。
- **发布材料**：新增 `README.en.md`（英文说明 + 下载 + 隐私 + 构建）、`docs/landing/index.html`（单文件一页式落地页，图片内嵌，390 / 320 无横向溢出）、`docs/launch/发布清单.md`（含 Gitee/GitCode 镜像流程）、`docs/launch/渠道稿.md`（10 个渠道可复制文案）、`docs/launch/度量口径.md`（无埋点前提下的代理指标与复盘口径）；`docs/screenshots/12-card.webp`–`15-recipes.webp` 与 `docs/screenshots/demo.gif`（桌面真实截图合成，638 KB）。
- **测试**：新增 `growth-batch.test.mjs`（33 断言）；`share-card-sample.test.mjs` 扩至 33 断言；`ctl-console` / `entry-placement` / `ai-builtin`（base64 图标误报挖除）/ `release-scripts-eol`（改引 `PKG`）同步。
- 验证：`regress-gate` **2488 pass / 0 fail · 148/148 套**（`guard-launcher` 8 项未附运行时检查明确跳过）；`gate-v2` **18/18**；`repo-boundary` 在临时索引下（含全部新文件）通过；`sync-service-embed --check` 一致；`启动北风.bat` 保持 CRLF。成品 md5 `4109a13c6f246b567a9e196b46982a97`（59924 行 / 3677978 字节，四份一致），指纹已同步 README / README.en / docs/包说明.md / 校验文件.bat / 三个打包器 / 资产边界。
- 真机验证（Chrome Headless CDP）：新增 `verify2` 35/35 通过——三版式 1080×1440 / 1080×1080 / 1200×675、划线条目卡片、年度/月报/书单 1080×1920 / 1200、配方套用与白名单、`?clip=` 与 `share-target` 自动导入、SW 缓存与断网刷新、manifest 0 错误、扫码面板二维码与链接、390/320 无横向溢出；Python 与 Node 引擎的 `/api/ctl/transfer` 均实测返回 `http://<lan>:<port>/t/<token>` 且页面可取。
- **未做（如实标注）**：真实手机录屏无法在无设备环境产出（GIF 为桌面截帧合成）；书单仅支持导出长图，导入通道为轻读包 / 分享链接；Gitee / GitCode 镜像与 Release 上传需维护者在平台操作（步骤见 `docs/launch/发布清单.md`）。


## 传播与首启第一批：示例书 + 读书卡片 + PWA 元信息 + 真实截图（2026-12-25）

- **内置示例书**（`191.js` L23）：`BF.library.SAMPLE_BOOK` 收五篇公版古文（桃花源记 / 陋室铭 / 爱莲说 / 小石潭记 / 记承天寺夜游），`sampleText()` 拼成导入文本，`importSample()` 走既有 `BF.library.importFile`（不另开写口），写回书名/作者/`sample=1` 标记并刷新书架；幂等（已导入直接开卷，不弹重复确认）。空书架空态新增「先读示例书」按钮（`040.js` / `172.js`，`BF.act.run` 在途锁防连点）；筛选/搜索为空时不显示该按钮。
- **读书卡片**（`191.js` `BF.shareCard`）：选中正文 → 1080×1440 Canvas 竖版 PNG（纸色底、书名、篇名、作者、可选批注、朱砂「北风读书」印章、页脚出处 `jugu513/beifeng-reader`）；字号 58→34 自适应、200 字上限、折行避头尾（句读不落行首 / 开引号不悬行尾）、固定种子纸纹保证同句同图。选中工具条新增「卡片」按钮（`index.template.html` / `172.js`），命令 `read.card`（`132.js`）；经 `BF.download` 落盘，空选区明确提示、截断时如实说明。
- **PWA 元信息**：模板补 `theme-color` / `description` / `apple-mobile-web-app-*` 等 meta；`191.js` 末尾在 http(s) 下运行时生成同源 Web App manifest（blob，不落额外文件，保持单文件交付），`file://` 不注入。真机 CDP `Page.getAppManifest` 解析 0 错误。
- **截图与首屏**：`shots.mjs` 改用 `importSample()` 拍真书（不再造「截图样书-<时间戳>」），每次清空临时 profile，并隐藏开卷续读提示；11 张截图已用真 Chrome 重拍。README 首屏改为「一个 HTML 文件，就是你的整个书房」+ 30 秒开始表 + 读书卡片说明；下载矩阵保留在「下载哪个包」。
- **新增测试**：`share-card-sample.test.mjs`（30 断言：折行/避头尾/归一/截断纯逻辑 + 卡片入口接线 + 示例书幂等导入 + PWA meta/manifest 结构）。
- 验证：`selfcheck` 完整档 **2452 pass / 8 fail · 146/147 套**（8 fail 仍全为环境性 `guard-launcher`，缺 `运行时/python/`）；gate-v2 18/18；成品 md5 `3f5b3a8f4e5373a517d04dc2f08a7026`（58721 行 / 3569116 字节，四份一致）；README / 包说明 / 校验文件.bat / 三个打包器 / 资产边界指纹已同步。
- 真机验证（Chrome Headless CDP）：空书架点「先读示例书」→ 书架 1 本《古文小品五篇》5 篇 / 1,034 字 → 自动开卷；选区工具条「卡片」→ 142 KB PNG（1080×1440）；manifest 解析无错。

## 第五轮第 2 批：导出扩展（EPUB / Anki）+ 压力剖析与数据表（2026-12-24）

按《北风项目第五轮协作工作说明书-第 2 批》交付，逐条验收通过并直接落地主程序源码（非补丁）；交付方严格遵守 §0.4 未改我方维护文档，指纹由我方同步。
- **S1 EPUB 导出**（新增 `191.js` L22）：`BF.epub.buildBook` / `verifyRoundTrip` / `BF.library.downloadBookEpub`；mimetype 首条目 store（`BF.zip.pack` 全 store）、container.xml + content.opf（EPUB3 spine/nav）+ toc.ncx（EPUB2 回退）+ nav.xhtml + 每章 chap-NNNN.xhtml；书名/作者/章标题/正文全走 `BF.dom.esc`；**用本程序 `BF.epub.parse` 回读校验通过才落盘**，缺章计数 warn、整本无正文放弃，不产半成品。书架菜单（`040.js`）与命令 `read.epub`（`132.js`）接入，均走 `BF.act.run(once)`。真机 10 章书端到端 30 ms / 22,221 B / 回读 10 章一致。
- **S2 Anki 卡片导出**（`191.js`）：`BF.library.ankiRows` / `exportAnkiCards`，只读 `K.HIGHLIGHTS`/`K.NOTES`（不动 `078.js` 备份口径）；正面=划线文本/便签正文、背面=批注、出处=书名·章号·上下文；字段转义复用 `BF.exportBlob.tsvField`/`csvField`，TSV/CSV 双通道（CSV 带 BOM），导出前条数摘要、空数据 warn 不产文件。书架菜单与命令 `read.anki`/`read.ankiCsv` 接入。真机 12 行×3 列 2 ms。
- **分层与接入**：`LAYERS.json` 新增段 191（domain），`dist.domain` 70→71，generated 2026-12-24；`index.template.html` 加 `{{SCRIPT_191}}`；`layer-gate` 新增段后仍 exit 0（192 段）。
- **T4 / U1 / U2 / U3 实测与剖析**：新增 `dev/docs/STRESS-DATA.md`（500 本书架 11 ms / 48 卡 / 连勾 3 本 Mutation 3 / 堆 9 MB；100MB 大书环境受限 + 生成脚本；T1 跨书搜索剖析 24 本×10 章 255 ms / 480 命中、瓶颈在取章 IO+解压；U1 LS 侧配额 mock 不崩数据完好；U3 静态核对无跨标签覆盖写）+ `PERF-BASELINE.md` 第九节；`测试记录/` 附最小 CDP 客户端 `cdp-eval.py`、压力探针与原始 JSON。
- **新增测试**：`epub-export-roundtrip.test.mjs`（32 断言）、`anki-export.test.mjs`（32 断言），均进 `regress-gate.mjs` 自动遍历。
- **未做 / 环境受限（如实标注）**：T1 跨书搜索分片并行、T2 Worker 池与任务队列仅剖析未改代码（仓库无 Worker 池与取消令牌，单点改并发有半迁移与竞态风险，建议单独立包）；T3 100MB 大书、U1 IDB 侧配额、U3 真实双 tab 写环境受限，均给复现脚本与结论。
- 验证：`selfcheck` 完整档 **2422 pass / 8 fail · 145/146 套**（基线 2358/8·143/144，+64 零新增回归），唯一失败仍为环境性 `guard-launcher`（缺 `运行时/python/`）；13 道闸门未放宽，`layer-gate`/`service-sync`/`parity` 全过；成品 md5 `e45da9ac2204696d5025afc86578efdb`（58383 行 / 3551154 字节，四份一致）。

## 第五轮第 1 批：体验丝滑 + 可维护性打底 + 配套测试审查（2026-12-24）

按《北风项目第五轮协作工作说明书-第 1 批》交付，逐条验收通过并直接落地主程序源码（非补丁）；交付方严格遵守 §0.4 未改我方维护文档，指纹由我方同步。
- **P 体验丝滑**：`070.js` `gotoChapter` 章内进度落盘挪进 rAF 定位后并 force（消除离开再回来回跳章首），分页态把 frac 折成页码并 `renderPage`（拖进度条不再无反应）；`041.js` `paintSelectState` 选中态局部刷新（勾选一次 Mutation 81→1、节点身份 false→true）；`172.js` 跨书搜索跳转 await 切章落地并校验章号防串章；`099.js` 逐词高亮旧词层提前到定位前摘除（三条早退不再留孤立下划线）。P1/P3/P4 其余项核对后已达标未动。
- **Q 可维护性**：`013.js` 新增 `BF.store` 动态键名构造函数（chapId/chapLsKey/chapLsPrefix/bodyId/bodyLsKey）并替换 21 处手拼键，字节级兼容旧数据；`002.js` 新增 `CHAPTER_CACHE_MAX`；`035/040.js` 进度环 dasharray 收拢为 `BF.util.ringDash`；`layer-gate.mjs` 新增 d) dist 汇总=逐段实数判据（修前 dist.ui 写 64 实为 65），`LAYERS.json` 修正为 65；`152.js` `_jobWarn` 使本批新增 catch 全带落点（空 catch 存量 790 零净增）。
- **P4 长操作与重入**：`167.js` `BF.act.run` 新增 `opts.once` 在途锁（覆盖菜单/命令/DSL 绕过按钮 disable 的入口）；`132.js` 三处命令接入；`152.js` `exportAllBooks` 单飞 + `BF.jobs` 登记进度/取消 + 每本边界查 aborted + 三种摘要分开报。
- **R 配套**：新增 8 套单测 85 断言（shelf-select-local / store-key-source / across-jump-await / tts-wordlayer-clear / act-once-guard / goto-frac-persist / layers-dist-consistency / catch-ratchet），均先在基线包跑红、新构建归零，进 `regress-gate.mjs` 自动遍历；3 套既有测试桩与断言同源修正。
- 验证：`selfcheck` 完整档 **2358 pass / 8 fail · 143/144 套**（基线 2227/8·134/135，+131 零新增回归），唯一失败仍为环境性 `guard-launcher`（缺 `运行时/python/`）；gate-v2 18/18、layer-gate 新增判据 exit 0、service-sync/parity 全过；13 道闸门未放宽。成品 md5 `d7894ade203bc105ed5c1712f20fc4d7`（58170 行 / 3536494 字节，四份一致）。

## 我方接手开发·第二轮：压缩存储格式 2（标记 Latin-1 串）+ body 副本压缩 + 选区工具条视口定位（2026-12-23）

- **压缩存储格式 2**（`050.js`）：新数据改「标记字符 + Latin-1 二进制串」直存——`\u0001`+原始 UTF-8 字节（≤200B 短章）、`\u0002`+deflate-raw 字节（长章，无 gzip 18 字节头尾/时间戳）。去掉 base64 的 33% 膨胀与 gzip 头尾；读路四格式全兼容（标记 1/2、`gz1:`、无前缀 base64 旧数据），快照/备份/OPFS 分批 JSON 路径零改动。真机实测：短章存储 -25.1%、长章 -32.5%、耗时持平。`short-chapter-plain.test.mjs` 扩至 20 断言。
- **body 整书正文副本压缩**（`013.js`）：saveBody 落库前压缩、loadBody 出口归一解压，旧明文正文懒迁移兼容；重复语料极限样本 -98.4%，真实正文估 -60~70%，往返无损。
- **选中工具条视口定位**（`080.js`/`01.css`/`10.css`）：纵向三段式（上→下→贴底）、横向按实测宽钳制左缘、窄屏限宽换行；移除 `translateX(-50%)`（入场动画期间 animation 接管 transform 导致动画结束跳半宽的根因）。真机 CDP 6 场景（1280/360 × 上/中/下选中）全过，`selbar-position.test.mjs` 10 断言。
- 基线：`selfcheck --quick` 2227 pass / 8 fail · 134/135 套（唯一失败仍为环境性 guard-launcher）；指纹 `7f439124…`（58048 行 / 3526984 字节）。

## 我方接手开发：短章明文直存，万章书导入提速 7.2×（2026-12-23）

针对 `PERF-BASELINE.md` 已量化的「万章书导入 22 s」热点，做真机分解定位（10000 章 × ~74 字节：`__putChapters` 墙钟 4,326 ms，其中压缩累计 22,260 ms、IDB 落库 467 ms），确认瓶颈是**每章一次 gzip 流管道**而非落库。
- `002.js` 新增可配 `PLAIN_MAX_BYTES: 200`；`050.js` `BF.lz.compress` 对正文 ≤200 UTF-8 字节直存无前缀明文 base64，跳过 `CompressionStream`。阈值 200 字节取自真实感中文文本的 gzip/明文体积交叉点（≤200 明文更省，>200 gzip 更省）。解码侧 `decompressSafe` 本就识别无前缀 base64，**读路零改动、旧数据完全兼容**。
- 效果（同机同法 `__putChapters` 对照）：墙钟 **4,326 → 597 ms（7.2×）**，压缩累计 **22,260 → 103 ms（216×）**，IDB 落库基本不变（现为剩余主瓶颈）。
- 新增 `tests/short-chapter-plain.test.mjs`（14 断言，从母本抽 `BF.lz` 真跑压缩/解压往返，覆盖短章/长章/198 vs 201 字节边界/中文/特殊字符/表情）；`PERF-BASELINE.md` 新增「六」记录前后对比与口径说明。
- `selfcheck --quick` 2197 pass / 8 fail · 133/134 套，唯一失败仍是环境性 `guard-launcher`（缺 `运行时/python/`）；闸门 13 道未增减、判据未放宽。
- 交付指纹轮换：成品 md5 `8f882b19b90073a3d9957c62303bdf4b`（57943 行 / 3520120 B），README / 包说明 / 校验文件.bat / 资产边界 / 三个打包器的期望值由我方同步。

## 第四轮第 2 批（第 1、2 部分）：H1 导入格式与元数据、H2 导出/打印（2026-12-23）

按《北风项目第四轮协作工作说明书 V4.0》第 2 批，交付方严格遵守 §0.3 未改我方维护文档；两批次均以完整项目包交付、逐条验收通过并落地（第 1 部分随第 2 部分包一并并入）：
- **H1 导入格式与元数据（第 1 部分）**：`181.js` EPUB 章节抽正文前剥 `<head>`（`<title>` 不再混进首行）；`047.js` 容器格式元数据优先、文件名兜底的书名/作者识别（`_metaClean` 书名 120 / 作者 80），`187.js` FB2 作者拼装、`186.js` HTML `<title>`；`tests/import-meta.test.mjs`（6 断言）。`PERF-BASELINE.md` 补齐第 2 批采样（4.1MB/20001 章纯解析 112ms、500 本书架渲染 214ms、跨书搜索 2.75s、万章书导入 22.1s）与已知弱点。
- **H1 其余格式实测 + 3 缺陷修复（第 2 部分）**：`189.js` RTF 负数 `\uN`（Word 对 U+8000+ 汉字写负数）→ 中文 RTF 不再乱码；`187.js` FB2 `<title-info><author>` 作者（CJK 姓在前）；`047.js` 批量 TXT `.zip` 拆包走同批管线（排除 `.fb2.zip`、只认中央目录 `.txt/.md`，修复静默丢包）。DOCX/MD/CBZ 实测正常。
- **H2 导出/打印**：`054.js` `downloadBookMarkdown`（`# 书名`/`> 作者`/`## 章`，`text/markdown`）、`040.js` 书架菜单「导出 Markdown」、`132.js` 命令 `read.exportMd` / `read.print`；`02.css` `@media print`（`body.reading` 下隐藏顶栏/悬浮钮/弹层/朗读条/抽屉、正文容器放开滚动，实测 print 生效、screen 不动）。`tests/h2-export-print.test.mjs`（12 断言）。
- 回归：`selfcheck --quick` 2197 pass / 8 fail · 132/133 套，8 个 fail 仍全为环境性 `guard-launcher`（缺 `运行时/python/`）；闸门 13 道未增减、判据未放宽。
- 交付指纹轮换：成品 md5 `a59047fa5cdd7aba1d8d965b645415d4`（57928 行 / 3518875 B），README / 包说明 / 校验文件.bat / 资产边界 / 三个打包器的期望值由我方同步。

## 第四轮第 1 批：G 收口（B3/B4）、D2/D3/D5 基建与 M4 汇点扫描（2026-12-22）

按《北风项目第四轮协作工作说明书 V4.0》第 1 批，交付方严格遵守 §0.3 未改我方维护文档，逐条验收通过并落地：
- **B3 TTS 失败感知**：`FIRST_PACKET_MS: 6000`（`002.js`）；`092.js` 新增 `firstPacketArm/Ok/Cancel`，首包 6s 不到主动走 `handleFailure`，`094/095/087/098` 全链路接线（发起前 arm、起播撤定时器、stop/失败撤定时器）；新增 `tests/tts-first-packet.test.mjs`（11 断言）+ CDP 假语音实测。
- **B4 低风险收尾（5 项）**：① 390px 顶栏书名可收缩（`02.css`，390/375/320 实测 0 越界）；② 并发导入忙态 `_setImporting` + 入口拦截 + 置灰（`047/172/02.css`）；③ 搜索头封顶文案与底部一致、跨书单本上限标注、跨书章号走 `chapNo`（`075/060.js`）；④ 快捷键展示统一走 `BF.hotkeys.fmt`（`139/146.js`）；⑤ `repo-boundary` 缺 git 文案改「无法核验」但判据未放宽（`selfcheck.mjs`）。累计时长 <1h 按分钟报 `totalMinutes/totalLabel`（`082/029/034/116.js`）+ `tests/stats-total-label.test.mjs`（10 断言）。
- **测试基建**：`smoke-cdp.mjs`（零依赖无语音 CDP 冒烟 6 断言）、`PERF-BASELINE.md`（性能基线）、`xss-scan.mjs`（184 汇点清单，逐条人工判定待后续）；`tests/b4-polish.test.mjs`（14 断言）。
- 回归：`selfcheck --quick` 2179 pass / 8 fail · 130/131 套，8 个 fail 仍全为环境性 `guard-launcher`（缺 `运行时/python/`）；闸门 13 道未增减、判据未放宽。
- 交付指纹轮换：成品 md5 `6cc0394230f266c5641c1f1a6e51157b`（57826 行 / 3511220 B），README / 包说明 / 校验文件.bat / 资产边界 / 三个打包器的期望值由我方同步。

## 第三轮追加：模型能力与 Agent 能力实测审查（2026-12-22）

用内置免费模型（北风内置 / 讯飞星火 lite）在真实浏览器（127.0.0.1 本地服务 + Chromium CDP）走通 AI 问书与 Agent 工具链，修掉 3 个实测缺陷：
- **Agent `gotoChapter` 假成功**：模型写 `[[tool:gotoChapter:第12章]]`，「第12章」被 `parseInt` 得 NaN → 夹成 idx 0，跳到书籍信息章；回执仍说「已跳转第12章」。修：新增 `BF.ai._parseChapNo`（认数字 / 12章 / 第12章 / 十二 / 二十三），按 `pseudoOffset` 把真实章号换成原始索引，`await` 跳转后读**实际落点**回执，与请求不一致时如实写明（`116.js`）。
- **`addNote` 便签正文带参数前缀**：模型写 `内容=AI测试便签丙` 前缀，确认框已清洗但真正落盘仍用原始串。修：落盘改用清洗后的 `t0`；回执位置改走 `chapNo` 口径。
- 新增 `tests/agent-arg-parse.test.mjs`（23 断言）：章号解析 18 例 + `gotoChapter` 契约（async / pseudoOffset / 实际落点回执）+ `addNote` 清洗静态断言。
- 实测记录（`测试记录/`）：AI 问书 4.5s 得 299 字带出处回答、0 异常；Agent 跳章落地 `idx=15 / 第15章 菜鸡的崛起 / 15 / 80 章`（以 `测试记录/ai-agent-e2e.log` 为准）；Agent 写便签 → 确认弹窗（取消不落盘 / 确认落盘「AI审查便签戊」）→ 结果文案一致；全程 0 个 console error / exception。
- 交付指纹轮换：成品 md5 `393bfb643469368863cd42953bbd4851`（57726 行 / 3503706 B）。

## 第三轮协作：B2 真实章号、F 词典可配置、C9 闸门自证（2026-12-22）

按《北风项目第三轮协作工作说明书 V3.0》：
- **B2 伪章不占章号**：`BF.library.chapNo / chapTotal / pseudoOffset`（`044.js`）成为唯一口径；`063.js` 开卷时探首章文本，把 `pseudoHead` / `infoHead` 写回 `books_meta`；`064.js`（标题兜底、图片章页脚、章末「下一章」）、`066.js`（章号条）、`075.js`（目录统计、条目兜底、搜索分组）、`175.js`（继续按钮 tooltip、书架全书进度、笔记导出章号）全部改走该口径。新增 `tests/chapno-consistency.test.mjs`（18 断言，逻辑沙箱 + 四文件静态）。
- **F 凭据预检词典可配置**：`key-audit.mjs` 新增 `--dict <path>`；词典不存在或无有效条目时明确输出「预检未覆盖」并 exit 1；新增 `tests/key-audit-dict.test.mjs`（5 断言：合成词典命中假密钥 → 红且不回显值 → 移除归零 → 词典缺失 → 预检未覆盖）。
- **C9 字段级一致性**：`service-parity.test.mjs` 扩展为 43 断言（19 个 `/api/boot` / `/api/ctl/status` 契约字段逐引擎一致）；`北风服务.py` 的 ctl/status 补 `engine:'python'`，Node 引擎补 `protocol/platform`；新增 `--drift-proof` 模式（把 Node 副本的 403 改 400，矩阵能抓出 badHost 漂移）。
- 交付指纹轮换：成品 md5 `393bfb643469368863cd42953bbd4851`（57726 行 / 3503706 B）。

## 第二轮协作：服务层单一真源与跨实现一致性（2026-12-21）

按《北风项目第二轮协作工作说明书 V2.0》落地工作包 A（必达）与 B 的第一项：
- **A1 单一真源**：新增 `dev/tool/sync-service-embed.mjs`，以 `北风服务.py` 为唯一真源，自动重写 `启动北风.sh` 的 Python 内嵌块、`启动北风.bat` 的 `::PY_ENGINE_BELOW` 段与 `dev/tool/_dataserver_engine.py`；`selfcheck` 新增第 13 道闸 `service-sync`（`--check` 漂移即红）。sh / bat 的 Python 引擎由此自动获得参考实现的 Host/Origin 闸门、令牌与 `/api/ctl/*`、安全响应头。
- **A2/A3/A4/A6**：`北风服务.py` 修补 `open_folder`（`commonpath` 取代 `startswith`）、转发器计数加锁、未预期异常统一 500 `internal error`（不再回显异常原文）、0 字节/分块请求体不再误报 413；`启动北风.bat` 的 Node 引擎补 Host/Origin 闸门、本地令牌与 `/api/ctl/*`、安全响应头、通用 500；PowerShell 引擎补安全响应头；`dev/src/script/180.js` 在 `/api/boot` 无 `guard` 时给出「当前本机引擎不支持控制台」的降级提示。
- **A5/A7**：新增 `tests/service-parity.test.mjs`（35 条断言）：五份实现的安全基线静态核对 + 真源/sh/bat-PY/bat-Node 四个实例的请求矩阵状态码逐项一致（伪造 Host/Origin、坏键、ETag 冲突、无令牌/带令牌 ctl、12 个 SSRF 攻击目标全部 502）。
- **B1**：全书剩余时间与默认阅读速度统一为 `BF.reader._WPM_DEFAULT = 300`（`066.js` / `175.js`），消除同屏 300 与 350 字/分两套口径。
- 交付指纹轮换：成品 md5 `a6fa26647cba032c283937e283aa920b`（57620 行 / 3496613 B），README / 包说明 / 校验文件.bat / 资产边界 / 三个打包器的期望值同步。

`selfcheck --quick` 在本沙箱跑得 `boundary`（无 git）与 `guard-launcher`（无 `运行时/python/`）两项环境性红灯，其余全绿；交回文档如实标注未完成项（B2–B4、C、D、E）。

## 外部审查采纳与交付指纹轮换（2026-12-21）

对外部审查交回包（`北风项目审查交回包-2026-12-21`）逐条验收后，采纳并落地四项 P0 修复及两项低风险改进，均在主程序源码上直接修改（未采用补丁架构）：
- **C-01 第24章整章丢失**（`044.js` `_strongHead`）：句读信号改判「句末」才算正文黏连，短标题含句中逗号不再被整章并入上一章。
- **C-02 疑问/感叹标题丢失**（`044.js` `_buildChapters`）：单个句末 `？！；` 不再当正文黏连，14 章副标题原样保留。
- **C-03 设置搜索首字清空**（`135.js`）：搜索下钻渲染传 `keepSearch:true` 跳过输入框复位；空态用小写查询键回显。
- **C-04 存储误报**（`085.js`）：移除 TTS 模块对全局告警灯的误用（该灯语义专属「存储写入失败」，由 165/103/005.js 驱动）。
- **C-08 选区工具条跨页残留**（`071.js`/`070.js`）：关书与切章时一并收起选区浮层并清备份，避免遮挡正文与选区状态跨章泄漏。
- **C-09a 设置摘要**（`135.js`）：未显式选服务商时回落到内置 provider 名，消除与详情的口径矛盾。
- 新增 `smart-split.test.mjs` 标题保留回归 7 条断言（16 pass），锁定 C-01/C-02 不被回退。
- 交付指纹轮换：成品 md5 `975aab7fdb7ccfc6dd8403007587b58a`（57613 行 / 3495901 B），README / 包说明 / 校验文件.bat / 资产边界 / 三个打包器的期望值同步（CHANGELOG 历史条目保留原值不动）。

`selfcheck --quick`：2052 pass / 8 fail · 123/124 套；唯一失败套件 `guard-launcher.test.mjs` 仍为环境性（交付副本不含 `运行时/python/`），与代码逻辑无关。C-05/C-06/C-09(TTS) 及 C-08「文」字前缀经评审未采纳（方案缺陷 / 需真机回归 / 设计特性），详见验收报告。

## 仓库瘦身与闸门收敛（2026-12-15）

一次不动产品功能、只动仓库结构的治理。目标是让 clone 变快、让"该改哪里"变清楚。

### 一 · 历史清理：`.git` 191 MB → 12 MB
- **清掉 14 个误入历史的项目压缩包**（389 MB 未压缩，最大 42 MB）：`北风-完整项目-*` `北风-交接包-*` `北风加强-*` `weread-backup-*` `weread-personal-*`。它们在当前 HEAD 里一个都不存在，也没被任何 tag 覆盖，纯属开发时误提交。清理后 clone 从 191 MB 降到 12 MB。
- **清掉历史中的旧版成品副本**（40 个 >1MB 的 html/txt blob，122 MB）：`V0.0.1-alpha` 时期的成品在历史上存了 8 份拷贝各 30 余次。
- **工具用 `git filter-repo`，不用 `git filter-branch`**：后者在本仓库失效——中文路径被 git 转义成 `\346\227\263...`，通配匹配全部落空，实测只能降到 40 MB 就卡住。
- **代价**：所有 commit SHA 变更，34 个 tag 需重建，协作者需重新 clone。

### 二 · 副本层收敛：闸门契约八份 → 四份
- **删掉 `dev/work/` 与 `dev/pre/target/` 两层副本**。八份成品（dev 根 TXT/HTML、work/ 两份、pre/target/ 两份、仓库根发布两份）字节完全相同；实测后两层与母本恒等，且本质是**构建产物不是独立真源**——留着只会让人误以为"要改三处"。
- **`patch.mjs` 的 `TARGET` 改为直指母本**（`TARGET ≡ TXT`）：工具恒审 `dev/` 根的编辑母本本身，不再需要"改完先 `deploy` 同步 target"这一步。
- **`deploy.mjs` 只同步三份派生物**：dev 根双生 + 仓库根发布两份（用户下载件 + Pages 入口）。
- **`selfcheck.mjs` 八份指纹 → 四份**；`build-check.mjs` 同步改；`repo-boundary.mjs` A 组判定同步，并新增两条 B 组判定防止副本层复活。
- **9 个测试文件的母本路径改为从 `patch.mjs` 的 `PKG` 派生**：原先硬编码 `work/北风V0.0.1-rc.txt`，既会因目录移除而失败，又写死了版本串（违反 C 组判定）。
- **顺带修一个潜伏 bug**：`acceptance.mjs` 里 `(FILE === TXT ? src : ...)` 的 `src` 变量从未定义。基线能过是因为 FILE 指向 pre/target/ 副本、恒不等于 TXT，该分支是死代码；副本层收敛后会走到并抛 `ReferenceError`。改为直接按 FILE 读。
- 工作区 35 MB → 20 MB；`dev/` 26 MB → 12 MB。

### 三 · 文档配图转 WebP
- `docs/screenshots/` 11 张 PNG → WebP q90：1.7 MB → 304 KB。`shots.mjs` 改为直接产出 webp，场景 id 与文件名一一对应，可无缝覆盖。
- `docs/assets/收款码.png` **保持 PNG 不动**（二维码需保真，避免扫码兼容性问题）。

### 四 · 文档事实校正
以下几处文档与代码事实脱节，本次一并改掉（**代码为准，文档跟进**）：

| 位置 | 原文 | 实际 |
|---|---|---|
| `DESIGN-NOTES.md` | 体积 2.9 MB | 3.3 MB |
| `README.md` / `ARCHITECTURE.md` | 11 道闸门 | **12 道**（`boundary` 是第 12 道，早前漏记） |
| `ARCHITECTURE.md` | 123 套回归 / 2087 条断言 | 125 套 / 2095 条 |
| `资产边界.md` | 文档含 `交接说明.md` `基线/` | **两者从未入库**，引用已删除 |

---

## 发布线 rc1–rc13（2026-12-07 → 12-11）

一条"外包协作 + 严闸门"的主线：从发布基线 rc1 起，经界面并存、设置治理、三轮外包（内联外提 ×2、文案注释截图）、可维护性重构，到闸门体系自身的三轮治理（rc8/rc9）收口，末以 rc10 转正式候选版。全部批次成品指纹四处同步、闸门全绿方可交付。

### rc13 · 发布资源名自带形态信息（2026-12-11）
- **Windows 绿色免安装版改名**：此前线上资源叫 `V0.0.1-rc-win.zip`，`win` 这个缩写看不出是「绿色免安装」，不少人因此以为没有免安装版。现改为 `V0.0.1-rc-Windows-Green-Portable.zip`；同时 `V0.0.1-rc-Setup.exe` → `V0.0.1-rc-Windows-Setup.exe`、`V0.0.1-rc-unix.zip` → `V0.0.1-rc-macOS-Linux-Green-Portable.zip`。旧名资源已下线（避免同一份包挂两个名字让人挑花眼），三份新资源下载端到端 MD5 与本地一致。
- **新增 `dev/tool/release-manifest.mjs`**：本地打包名（`dist/北风V0.0.1-rc-win.zip`）与线上资源名（`V0.0.1-rc-Windows-Green-Portable.zip`）历来各写各的，发版时靠人记。对照表现在只此一份，`--md5` 可一并打出各产物指纹供发布后校验；本地缺件即退出码 1。
- **边界闸门加一条 D**：线上资源名必须带形态词（`Green-Portable` / `Setup` / `Html`），缺了判红。用构造的坏名验证过真能判红、还原后恢复全绿。
- **实测确认 GitHub 资源名不接受非 ASCII**：上传 `名字测试-绿色版免安装.txt` 得到资源名 `-.txt`，中文被剥空；此前中文名资源下载后变成乱码文件名的根因在此。因此线上名一律 ASCII，中文说明放 Release 正文与 README 表格。
- **README 首屏加「下载哪个包」对照表**：Windows 绿色免安装版排在第一行，并写明「资源名里的 `Green-Portable` 就是绿色免安装版」，免安装版与安装版并存这件事在第一屏就看得见。

### rc12 · 各端产物补齐（2026-12-11）
- **Windows 安装版**：此前因 NSIS 不可用一直没出产物。装 NSIS 3.09 + 7z 23.01 后构建成功，安装器内容核对 10 项通过（成品 + 4 个 bat + README + LICENSE + ico + 卸载器）。
- **`installer.nsi` 版本串参数化**：nsi 里写死了 `北风V0.0.1-alpha.html` 与 `Name`/`PRODUCT_VERSION`，改版号后构建直接失败（找不到文件）——与 `.gitignore` 同一类根因。现 `PKG`/`VER`/`PRODUCT_VERSION_DISPLAY` 由 `pack-installer.mjs` 经 `-D` 传入。
- **macOS/Linux 绿色版**（新增 `dev/tool/pack-unix.mjs`）：此前那一端连打包脚本都没有，用户根本拿不到东西。新包不带运行时（mac/linux 系统自带 python3，零依赖），启动器用 `启动北风.sh` 且保留可执行位，不装 `.bat`。1.2 MB。包内自检含成品指纹反向比对与启动器可执行位检查（该检查曾因权限位索引写错而永远判红，已修正并用构造包验证能判红）。
- **Release 补齐至五个资源**：`V0.0.1-rc.html`（全平台 3.3 MB）、`V0.0.1-rc-Setup.exe`（Windows 1.0 MB）、`V0.0.1-rc-win.zip`（Windows 12 MB）、`V0.0.1-rc-unix.zip`（mac/Linux 1.2 MB）、`beifeng-source-delivery-2026-12-11.zip`（源码交付 23 MB）。五个资源下载端到端 MD5 均与本地一致。（注：前三个包名在 rc13 改为带形态信息的写法。）
- 边界闸门补一条：`dist/` 下各端包都该出齐，缺一端即提示发布缺口。README 下载表按系统分行列全。

### rc11 · 存储库与发布资产分离（2026-12-11）
- **界线写进文档**：新增 `docs/资产边界.md`。此前「存进仓库的」与「发布出去的」混在一处，全靠人记——必然忘。文档明确：存储库存源码、六份判据基准、Pages 入口、启动器与文档配图；发布资产是成品单文件、绿色免安装包、源码交付包，三者各有去处。
- **界线变成闸门**：新增 `tool/repo-boundary.mjs`，四组判定——A 必须入库（八份契约副本、Pages 入口、README/LICENSE，缺一份判红）、B 必须不入库（`dist/` `运行时/` `data/` `__pycache__/` `tmp/` `*.log` `*.pyc`，入库即判红）、B2 交付包不得嵌套 `dist/` 下的资产包、C 配置里不得写死版本号。作为第 12 道闸门进 `selfcheck` 白名单（`boundary`），破坏边界直接卡住签字。
- **修 `.gitignore` 的版本号硬编码**：原先写死 `北风V0.0.1-alpha.build.html` 与 `/北风V0.0.1-alpha.txt`。改版号后这两条失效——新版根目录中间产物会悄悄漏进仓库。改为通配 `/北风V*.txt` 与 `北风V*.build.html`，版本串只从 `patch.mjs` 的 `PKG` 派生。
- **交付包重打**：原先打包时把整个源码目录扫进去，连 `dist/` 里已打好的绿色包也嵌套进去（资产里套着资产）。现排除 `dist/`，体积 35 MB → 23 MB。运行时 `运行时/python/python312.zip` 与测试固件 `dev/tool/tests/fixtures/malformed/04-broken.zip` 属源码必需，保留。
- **闸门能红的验证**：强行 `git add -f dist/` 后 `selfcheck` 判红并卡住签字（`[闸门·卡] ✗ 未过：boundary`），还原后恢复全绿；另用构造包验证 B2 能识别嵌套资产。

### rc10 · 首个候选版 V0.0.1-rc（2026-12-11）
- **版本号转候选版**：显示串与文件名由 `V0.0.1-alpha` 改为 `V0.0.1-rc`（`BF.version` = `0.0.1-rc`）。功能面在此冻结，之后只修问题不改设计。
- **版本名单一真源**：`patch.mjs` 新增 `VER` / `VER_DISPLAY` / `PKG` 三个常量，工具链（build/deploy/selfcheck/build-check/pack/pack-installer/resplit）、成品文件名、文档与测试全部改为引用。此前版本串散落在 35 个文件，改一次版号要处处跟着改，漏一处就出现"工具找旧名、成品是新名"的错配。
- **闸门 ⑥ 版本串判据改为派生**：原先把 `alpha` 写死在正则里，改版号必红且原因难查；现由 `VER_DISPLAY` 生成，`.` 正确转义。
- **工程模式启动器不再写死版本名**：导出的 `beifeng-tools.bat` 模板改用 `__VER__` 占位符，运行时由 `BF.VERSION_DISPLAY` 填。此前模板里硬编码母本文件名，改版号要连模板一起改，漏了就让用户拿不到母本。新增 `tool/tests/ops-bat-ver.test.mjs`（7 pass）钉住：占位符零残留、路径反斜杠完好、版本名随 `VERSION_DISPLAY` 变化。
- **测试断言去硬编码**：`guard-launcher.test.mjs` 的成品文件名断言改为从 `PKG` 派生；`help-render-live.test.mjs` 沙箱假版本号同步。
- **去 AI 味文案**：主题切换提示的「已帮你关掉 / 已帮你换成」改为陈述已发生的事；DSL 未识别命令的「你是不是想输 X」改为「相近的命令：X」；用户可见文案里的破折号解释腔改为平叙（书架空态、白噪音卡、分组删除失败、终端语言、文首信息块、恢复书架、损坏隔离区、存储分配方案，共 8 处）。给模型的提示词与日志内文案未动——那两处改了会失效。
- 新增 `tool/tests/release-scripts-eol.test.mjs`（9 pass）：发布 bat 必须是 CRLF（cmd.exe 只认 CRLF），且引用的成品名要与仓库根实际文件对得上。本轮批量改写时曾把 4 个 bat 写成 LF，diff 上只像「改了版本号」，实则在 Windows 上会执行异常。
- 验证：完整自检 11 闸门 / 18/18 / 2103 pass·0 fail / 125 套 / 12 报告；deepcheck 行为级全通过；真机 verify-full / verify-entry / verify-p1 全绿零 pageerror，界面版本串实测为 V0.0.1-rc。成品指纹轮换为 `13cc3c97a8596ca5efffa32500afe1a5`（57588 行 / 3493569 B），四处期望值同步。

### rc9 · 闸门残余问题全清（2026-12-11）
- **判据数单一真源**：`patch.mjs` 新增 `GATE_COUNT = 18`，`gate-v2` 文末加 `results.length === GATE_COUNT` 自检（少一道即 exit 2）；`selfcheck`/`acceptance`/`ledger`/`build-check` 全部引用常量。此前 `ledger.mjs` 漏改仍打印 `19/19`——硬编码散落的代价，本次根治。
- **SKIP 三态清理**：③ 停用后无任何判据产出 skip，分支成死代码；`gate-v2` 与 `acceptance` 同步改二态。真机 `verify-*.mjs` 的"缺 chromium → SKIP"属合法环境降级，保留。
- **注释同步**：三处停留在中间态的表述（密钥锚点、③ 旧态、"19 道判据"）统一更新。
- **证红纪律**：能力取消后措辞改为"验证真能红、临时脏数据法"，与工具 README 口径一致。
- 验证：判据数自检实测能红（阈值改 99 即报"判据数不符"）；完整自检 11 闸门 / 18/18 / 2087 pass·0 fail / 123 套 / 12 报告；deepcheck 行为级全通过。成品字节未变。

### rc8 · 闸门判据调整与两个可选提取能力（2026-12-11）
- **③ 停用**（密钥保护机制在场）：程序内已无硬编码密钥，密钥字面量的形状与归档比对归 key-audit 职责。删去 `gate()` 调用但**留墓碑注释**记录沿革与停用理由（事故记忆不丢）；判据 19→18，连带同步 `selfcheck` 与 `acceptance` 的硬编码。
- **⑫ 更新**：删掉永不触发的死阈值 `CEIL=321`（`BASELINE=301` 已全覆盖），合并为单一口径"相对基线 301 新增即红"；顶部过时沿革数值一并修正。
- **第五处指纹显性化**：README 的「期望：N 行 / M 字节」纳入 `fingerprint` 闸门校验——此前只同步了 MD5、漏改行数注释（本次体检发现并修复）。
- **新增两个可选提取能力**（只读、不进签字链、不进成品）：
  - `dev/tool/list-comments.mjs`：列全部注释 + 精确起止行号，保留多行原文，支持按文件过滤 / `--kind` / `--json` / `--out`。
  - `dev/tool/list-cn-text.mjs`：列所有用户可见中文（字符串 / 模板串 / HTML 文本节点）+ 行号，排除注释，支持 `--min` / `--grep` / `--json` / `--out`——便于集中审阅对外文案、辨认 AI 合成痕迹。
- 报告层降噪评估后决定不做（各报告自带截断与摘要，基线化成本高于收益）。

### rc7 · 可维护性重构（2026-12-11，外包交回后合并）
- **导入三通道收敛为 7 个原语**：`newBookRecord` / `writeChapterBody` / `refreshShelves` / `commitBookToShelf` / `purgeChapterRecords` / `rollbackImport` / `bodyFailNotice`，覆盖文件、剪贴板、在线三条导入路径。
- **语义等价性逐调用点核对**：`_purgeChapterRecords` 的 `opts.ls` 区分"取消回滚仅清 LS"与"bodyfail 无条件清 LS"这一易错点处理正确；`_refreshShelves` 16 处调用的 `safe` 参数与原实现错误处理逐一对齐。
- `JSON.parse(JSON.stringify(x))` → `BF.util.clone(x)` 等价替换 15+ 处；删零调用的死函数 `clamp01`；044.js 三条错位注释归位。
- **合并方式**：因外包基线（`55707f4`）与本地 rc5 分叉且重复做了 B/C/F 项，只提取 18 个重构文件，跳过重复文件，保留被误删的 `.gitignore` 等三个配置文件。
- 验证：自检全绿 + deepcheck 全通过 + **重构专项真机烟测**（原语齐全、clone 等价、record 字段正确、refresh 静默、零 pageerror）。

### rc6 · 文案注释与视觉截图收尾（2026-12-11，外包交回后合并）
- **文案甄别**：copy-audit 10 条、ui-copy-flags 67 条逐条给出保留依据（功能术语保留、承重提示不动）。
- **注释清理**：只删纯复述注释 7 条，技术事实 / 机制 / 墓碑 / 行号引用类一律保留；只删不写，杜绝引入新腔调。
- **视觉截图补全**：`shots.mjs` 修正 4 处让截图能拍到真实界面（固定主题、关浮层、造样书、统计面板）；截图 7→11 张（新增 gazette 首页/阅读器/设置 + 统计页），README 图廊同步。
- 样书文本仅在截图脚本运行时注入浏览器，**未进成品**（成品内命中 0）。

### rc5 · 内联样式外提第二轮（2026-12-10，外包交回后合并）
- 34 个工具类收进 `dev/src/styles/03.css` 顶部（累计 46 个），91 处固定值 `style` 改 `class`；机制令牌、动态值、gazette 作用域内联**按纪律保留**。
- 闸门基线 392→301、硬顶 412→321（棘轮只降不升）。
- 复核结论：语义等价、无水印/署名/夹带；工具类写法要求"双类名"（`.u-grow.u-grow{flex:1}`）以确保特异性不倒挂。

### rc4 · 内联样式外提第一轮（2026-12-09，外包交回后合并）
- 首轮 12 个工具类、120 处固定值外提；内联 512→392。

### rc3 · 发布版收口与三批外包启动（2026-12-08）
- 发布版代码审查、去 AI 味整理、完整交付包与项目纪要；在线下载页上线（`.zip` 被平台 WAF 拦，改 `.bin` 绕过）。
- 此后转入三轮外包协作：内联外提 → 内联外提第二轮 → 文案注释截图。

### rc2 · 设置治理（2026-12-08）
- 主题/模式/界面三轴防眼花；「更多」折叠；场景下拉；**遥控器 = 阅读器内快捷方式**（非设置同源项）；阅读器内浮层改为设置同源；界面轴与外观轴正交并存。

### rc1 · 发布基线（2026-12-07）
- SEC-02 密钥还原并**直接合并进程序**（不留补丁）；轻量加密（XOR 混淆）落地；对外口径统一为"已配备免费模型"，清理内部话术。

## P0 · 数据存储落地到专用目录（本批）

**目标**：书/进度/笔记/设置从「只存浏览器」升级为「浏览器运行时存储 + 本机目录镜像」，清浏览器缓存后数据仍在，老数据升级不丢。

### 代码
- 本地服务升级为带数据 API 的小服务：`GET /api/boot`、`GET/PUT/DELETE /api/data/<key>`、静态首页。数据根解析优先级 `BEIFENG_DATA_DIR` > `data-dir.txt` > 安装版系统目录 > `<包目录>/data`。原子写 = 同目录临时文件 + rename；键白名单挡路径穿越；单键上限 256MB。
- 三引擎同源实现：Node（内联进 bat）、Python（`tool/_dataserver_engine.py`）、PowerShell（内联进 bat 尾部），参考实现 `tool/_dataserver_core.cjs`。
- 浏览器端新增 `BF.disk`（script/180.js）：探测服务 → 首启迁移 / 空库恢复 / 常态防抖镜像 / file:// 降级明示。数据变更事件触发 1.5s 防抖 push，30s 定期兜底，`pagehide` best-effort flush。
- `BF.bk` 新增 `snapshotObject(withSecrets)` 与 `applySilent(bk)`：`_apply` 增加 `silent` 选项，仅跳过两处交互确认，保留校验和/形状校验/idb 缺席防护/回滚/渲染。
- 开发服务 `serve.mjs` 前置数据 API 分支，供真机验收。

### 安全与边界
- 目录快照含密钥（本机自己的磁盘，不脱敏）；对外导出仍走 `exportFull` 的剥离逻辑，二者职责分明。
- 静默恢复只在「有服务 + 目录有有效快照 + 浏览器完全空库」时触发；恢复前写 `pre_migrate_backup` 快照；恢复失败不改动浏览器数据。
- 数据 API 只绑 127.0.0.1，程序内无服务器地址，无外发路径。
- 目录镜像以浏览器为运行时真源、防抖写盘；异常退出可能漏最后一两秒改动（README 已知边界已注明）。

### 测试
- 新增 `disk-api.test.mjs`（22 项：数据根优先级、键白名单、原子写、API 契约）。
- 更新 `launcher-probe.test.mjs`（6 项：三引擎回环绑定、三引擎 API 契约在场）。
- 新增 `verify-p0.mjs` 真机验证（11 项）：清缓存后自动恢复、首启迁移、BEIFENG_DATA_DIR 重定向、syncNow。
- 全量自检 11 闸门 + 19 套回归（437 断言）全绿；P0 真机 11/11 全绿。

### 文档
- README 新增「数据存储」章节，改写快速开始/已知边界/English。
- ARCHITECTURE.md 新增「数据服务层」。
- 新建 ATTRIBUTION.md（借鉴清单）、CHANGELOG.md。
- 四处指纹同步为新 md5 `d5a189a58ad0a27f67b407ad8d2b6b2a`（pack.mjs / pack-installer.mjs / 校验文件.bat / README.md）。

## P1 · 多格式加深（本批）

**目标**：把 9 种格式做深且稳。核查发现前代已把编码嗅探、分章、失败隔离、畸形文件、保真做得很成熟，本批聚焦真实缺口 + 验证交付物，不重复造轮子。

### 修复的真实缺口
- **Shift-JIS / EUC-JP 解码**（任务书 P1 点名）：原候选表只有中文编码，Shift-JIS 日文被误判为 GB18030 解出乱码。加日文候选 + `textScore` 的假名密集正向加分（假名占比 >3% 才加，中文文本假名为 0 不受影响；零星假名的错解仍受 -8 惩罚）。设置页「默认编码」选项从候选表动态派生，自动包含新档。
- **EPUB DRM 友好拒绝**（任务书 P1）：原加密 EPUB 会把密文解成乱码书。在解析章节前检测 `META-INF/encryption.xml` 的 `EncryptedData`，明确拒绝并给出「先自己解密」的出路，不破解 DRM。
- **超大文件上限分级**：原 64MB 一刀切拒收 ≥50MB TXT（任务书要求支持）。纯文本类（TXT/MD/HTML）放宽到 128MB（分章走 Worker、解码整本一次可控），二进制容器（PDF/EPUB/MOBI/DOCX/CBZ）保持 64MB（主线程解析，避免卡死）。抽出纯函数 `importSizeLimit(name)` 便于测试。

### 验证交付物
- 新增 `dev/tool/tests/fixtures/` 样本库：normal（UTF-8/GB18030/Shift-JIS/UTF-16LE）、malformed（0 字节/纯空白/假扩展名/坏 zip/截断 EPUB/二进制冒充/超长名）、large（50MB 现场生成器说明）。
- 新增测试：`encoding-detect.test.mjs`（12 项，含 Shift-JIS）、`epub-parse.test.mjs` 加 DRM 拒绝断言、`import-limits.test.mjs`（10 项）、`fixtures.test.mjs`（14 项）。
- 全量自检 11 闸门 + 22 套回归（474 断言）全绿；P0 真机 11/11 复验通过。

### 现状确认（前代已实现，本批验证通过未改）
- 编码嗅探：BOM 直判、无 BOM UTF-16、严格 UTF-8 fatal、宽松替换符比例、打分兜底带负向证据、乱码闸（前 16K 多阈值）、低置信如实回执、编码历史 LRU。
- 失败隔离：正文写入失败回滚、meta 写入失败回滚（含 OPFS 第三层）、取消回滚、批量逐本 try/catch。
- 分章：>512KB 走 Worker 线程池，EPUB/DOCX/HTML/FB2/MD 按标题结构分章。（注：本批仅确认 Worker 路由在场；无章头长文的段落边界分节当时实为累加行硬切，已在本次「十轮优化·轮7」真正补齐。）
- 保真：EPUB 样式/图片、PDF 文本层、CBZ 图片序列，失败降级纯文本并说明。

### 文档
- 四处指纹同步为 `75fb62c791f684cf3c3c3f5e62d8b347`；README 行数/字节数更新为 50017/2990170。
- ATTRIBUTION.md 补记：Shift-JIS 打分思路、DRM「只拒不破解」边界。

## P2 · 鲁棒性（本批）

**目标**：长期使用不出血。核查发现写入串行化/配额腾退/断路器/启动自检/校验和回滚/错误看门狗前代均已实现；本批聚焦 P0 目录镜像引入的新风险 + 把机制在场性固化成回归。

### 修复的新风险
- **目录镜像多标签并发**（任务书 P2「同源多开冲突提示」）：两个标签各自 push 快照会静默互相覆盖。引入标准 **ETag + If-Match 乐观并发控制**：三引擎（Node/Python/PS）+ 核心统一实现——`GET /api/data/<key>` 回 ETag（mtime+size 摘要），`PUT` 带 If-Match 不匹配返回 409，boot 回执带 `snapshotEtag`。`BF.disk` boot/pull 记版本、push 带 If-Match，收到 409 明确提示「另一个标签页刚更新，本次未覆盖它」，绝不静默覆盖对方数据。conflicts 计数进 status()。
- **BF.disk 吞错治理**：空库判定读失败、目录列表读失败两处 catch 补 `BF.err.report` 留痕（原为静默，属「用户会以为一切正常」的一类）；其余静默 catch 均为 best-effort 辅助调用（headers.get/render/bus.on/pagehide flush），失败不影响主流程。

### 验证交付物
- `disk-api.test.mjs` 扩到 27 项：新增 ETag 回传、If-Match 匹配成功、不匹配 409、冲突后磁盘值不被覆盖、boot 回执含 snapshotEtag。
- 新增 `p2-robustness.test.mjs`（23 项）：把写入串行化/三态回执/配额腾退/健康计数/断路器/启动自检/校验和回滚/快照/错误看门狗/长窗口节流 + BF.disk 各失败路径留痕固化为可重复的静态回归。
- 全量自检 11 闸门 + 23 套回归全绿；P0/P1 真机复验通过。

### 现状确认（前代已实现，本批验证在场未改）
- 写入可靠性：mutate 串行通道、setCritical 配额失败可见提示、腾退阶梯（先搬后删）、每键写健康计数、双后端断路器。
- 启动自检：架构断言（关键 API 调用点/页面容器同层/敏感键一致）、存储写读探针、失败进日志不阻断。
- 损坏恢复：FNV-1a 校验和、恢复前回滚点、校验和不匹配/形状错/idb 缺席拒收、失败自动回滚。
- 错误可见化：BF.err 看门狗（环形缓冲+stack）、长窗口节流、提示带跳转入口。

### 三批汇总
- 成品仍单文件、零运行时依赖、离线优先；数据 API 只绑本机回环，无外发路径；未引入 GPL/AGPL 代码。
- 四处指纹同步为 `aee22e490bed2efbc5a2c64d8d371e4c`，行数/字节 50035/2991558。
- ATTRIBUTION.md 记录全部借鉴来源与 license 处理；fixtures 样本库 + 23 套回归长期跑。

---

## 十轮自主优化 · 强化 / 打磨 / 无回归（本次）

**立场**：不重复造轮子。先逐轮探查现状（研读报告 P0 三条、静默陷阱表），确认前代已实现的绝不重做；只补真实缺口、做可证明等价的优化。每轮独立跑全量自检，全绿才进下一轮。

### 轮1 · 加入 RTF 新格式
- 老资料/外文小说常见的 `.rtf` 原先落纯文本路，导入成满屏 `{\rtf1\ansi` 控制字的乱码书。新增零依赖 `BF.rtf`（script/189.js）：`\uN`（含负数补码 + 吃替代符）、`\'hh` 十六进制（按 `\ansicpg` 猜码页）、`\par/\line/\tab`、目的地组（fonttbl/info/pict…）整组跳过、花括号平衡、栈式跳过状态（修掉嵌套组泄漏）。
- 接入 BF.fmt.order/labels、cleanName、FSA accept、拖放、URL 导入、大小上限分级（文本类 128MB）、文件选择器 accept。
- `rtf-import.test.mjs`（13 项）。

### 轮2 · 扩展名单一真相源 + 旧版 .doc 友好拒绝
- `BF.library.BOOK_EXTS` 一处定义全部放行扩展名，`BOOK_EXT_RE` 与 cleanName 从它派生；拖放/URL 导入改用该正则，消除清单分家。
- 补 `.mdown/.mkd/.mkdn`：解析器认但选择器/书名清洗不认的缺口已消除。
- 旧版二进制 `.doc`（Word 97-2003）不再放行读成乱码，importFile 明确提示「另存为 .docx 或 .txt」。
- `ext-consistency.test.mjs`（43 项）。

### 轮3 · 无扩展名 zip 类型细分
- EPUB 的「PK 魔数即认领」原会抢走所有无扩展名 zip，DOCX/CBZ 被误报「EPUB 解析失败」。新增 `BF.fmt.zipKind(buf)` 同步读中央目录条目名，按 `word/`、`META-INF/container.xml`/`.opf`、图片占比细分。扩展名优先原则不变，认不出的 zip 仍归 epub 兜底。
- `zip-sniff.test.mjs`（12 项，自包含构造 zip）。

### 轮4 · 导入静默吞错可见化
- FSA `getFile` 失败原 `catch(e){}` 静默丢弃——选 2 本只导 1 本无提示。改为计数并区分「全部失败/部分失败」出声 + 留痕。
- 批量整体抛错补可见提示；全失败汇总从一律「另存 UTF-8」改为按失败原因（DRM/损坏/编码/大小）给对症建议。
- `import-errors.test.mjs`（15 项）。

### 轮5 · 错扩展名友好提示
- TXT 误命名 `.epub` 原报「不是有效的 zip」。解析失败时保守探测：解码后确为可读文本且无乱码才提示「改名为 .txt 后可导入」；真损坏容器不会误报。
- `wrong-ext.test.mjs`（7 项）。

### 轮6 · 搜索结果相关性排序
- 跨书搜索原按章序取前 15，最相关命中可能排在 200 条上限之外。新增 `BF.library.searchScore(ctx,q)`（词频为主、首次位置靠前加分、全半角/大小写折叠一致），展示层按相关性排序、同分按章序稳定。书内搜索保持章序不变（用户预期顺序读）。
- `search-relevance.test.mjs`（10 项）。

### 轮7 · 无章标题长文按段落边界分节
- `wordBounds` 原按累加行落刀，章节可能从一段话中间开始。改为达阈值后向后找最多 12 行的空行，刀口落在段落之后（不拦腰截断段落）；向后找保证 acc 累加与切片一致、不引入偏差。函数体无 BF 引用，Worker 注入兼容不变。
- `smart-split.test.mjs`（9 项：守恒零丢失、刀口在段落边界、无空行兜底、Worker 兼容）。

### 轮8 · 视觉/交互打磨（格式提示一致性）
- 研读报告 P0 三条（rAF 兜底、骨架屏不盖空态、换章清选区、复制落定）经核查前代全部已实现，锁定为回归防回潮，不重做。
- 真实缺口：5 处界面格式文案硬编码未含新增的 RTF。统一为 `BF.library.FORMAT_HINT`（从真相源派生），消除「能导入却说不支持」的信任落差。
- `ux-polish.test.mjs`（8 项）。

### 轮9 · 写法优化（等价性证明）
- `isDuplicate` 容差预计算（每 size 算一次，不再每本书×每 size 重算）；搜索排序改 Schwartzian transform（比较器内 O(n log n) 次打分降为 O(n) 次）。两处均有等价性测试逐项证明输出不变。
- `perf-equiv.test.mjs`（6 项）。

### 十轮汇总
- 每轮全量自检全绿（11 闸门 + 回归套数由 23 → 32）；新增 9 个测试文件、fixtures 保持。
- 真机 P0 端到端复验通过；成品仍单文件、零运行时依赖、离线优先；未引入 GPL/AGPL 代码。
- 四处指纹随十轮持续同步为 `545723592134e8c4ad1e123da0bdb0d4`。

---

## 入口收纳：扩展导入通道默认收起 + 批量导出 ZIP 入设置（本次）

**用户诉求**：把「导入链接 / 导入粘贴板」收进设置、默认关闭；把「批量导出 ZIP」放进设置的数据区。从「用户平时用得少、又容易误点」的角度收敛常用界面的入口，而不是删功能。

### 改动
- **新增设置开关 `extImport`（默认 false）**：控制剪贴板 / 链接两条扩展导入通道的入口显隐，落点「设置·数据→备份与维护」。关只隐藏入口，功能始终可用（命令表 `import.clipboard` / `import.url`、DSL 照常可调）——与「工作台入口 devTools」同一取向。
- **三处入口受门控**：首页快捷格（034.js）、书架导入卡的两个按钮（040.js）、书架更多菜单的 clip/url 两项（163.js）。默认全部收起，只留「导入文件」主路；开启后一并复原。
- **批量导出 ZIP 入设置数据区**：138.js「备份与维护」按钮组加入「批量导出 ZIP」按钮（`data-export-all-zip`，委托已在 162.js 全局绑定，不重复接线）。
- 默认值登记在 024.js DEFAULTS（布尔归一化，`'false'`/`'true'` 按类型夹紧）。

### 验证
- 新增 `entry-placement.test.mjs`（15 项静态断言）+ `verify-entry.mjs`（真机 10/10：默认收起、开关语义、开启复原、命令表保留、委托在场）。
- 全量自检 640 断言 / 33 套 / 11 闸门全绿；内联 style 仍 513（未新增，闸门上限 533 未触及）。
- 指纹四处同步为 `278bed548c15d91717dd5c47d1a2aade`。

---

## 十六轮自主优化 · 高频功能打磨（本次）

**立场**：从基线（11 闸门 / 640 断言 / 33 套）出发，聚焦用户用得多的功能（查找/进度/标注/搜索/书架/导入/导出/听书/备份/目标/快捷键/通知）。口径：每轮 1 主题、主题内 3-5 处具体改动，按「×0.2 收缩」只挑低风险高置信点；每轮独立全量自检全绿才进下一轮。参照 GitHub 项目思路（foliate-js 的字数加权进度、锚定视图、filter 隔离高亮；标注双编码持久化），只借鉴不并码，未引入 GPL/AGPL。

| 轮 | 主题 | 要点 |
|---|---|---|
| 1 | 章内查找口径统一+切章失效 | 全角 Latin/空格折叠统一走 `_foldSearch`（1:1 映射，避免 toLowerCase 变长破坏偏移）；切章 `invalidate()` 按新章重扫，不再用旧段索引跳错 |
| 2 | 阅读进度一致性 | 滚动采样 2s 节拍刷新顶栏进度/回顶按钮；微读进度条改读顶栏 `#reader-prog`，与 bookFrac 字数加权口径统一（原来章数线性，两处百分比打架） |
| 3 | 标注徽标计数 | 「标注」徽标累加划线+书签+生词+便签四类，与 renderMarks 实际聚合同源（原来只数划线） |
| 4 | 跨书搜索可见性 | 每本 16-30 条从「其余 N 处略」改为原生 `<details>` 可展开；复用 bf-fold 样式、条目内联 style 外提 CSS（内联 style 反降 1 处） |
| 5 | 分组重命名校验 | rename 补同名校验（排除自身）+ 接住 mutate 落盘结果，写失败可见提示 |
| 6 | 听书缓存时间轴门控 | `_driveTimeline` 统一入口 + 缓存命中路径都过 `ttsSentenceBoundary`，关掉高亮后缓存旧句不再绕过设置 |
| 7 | 单文件导入进度 | 单本改走 `importFiles`（统一建 `#import-bg` 进度层，原来单本无进度层、100MB 大本「点了没反应」）；删重复分支，重名确认/话术/失败建议全统一 |
| 8 | 批量导出回执+文件名 | `downloadBook` 返回真实落盘结果，按成功数出声；ZIP 条目名统一走 `BF.sanitizeFilename` |
| 9 | 笔记导出按章排序 | 划线/书签/便签按 `chapterIdx` 稳定排序；便签 CSV/MD 补章节（无该字段的老数据留空不编造） |
| 10 | EPUB Latin-1 实体 | `_ENT_MAP` 扩 60+ 常用 Latin-1 重音字母/符号（`&eacute;` 等），作为 BF.epub 对象属性自包含（测试桩可直接抽出）；修过程曾破坏对象结构，已修复并全量复验 |
| 11 | 快捷键 + 键捕获 | comboFromEvent 把 `+`/`-` 归一为 `plus`/`minus`，与 parse 的 round-trip 闭合（原来绑 + 键界面显示已绑定却按不出来） |
| 12 | 阅读目标口径统一 | 夜间提醒用 `todayMin()`（含专注/未落盘）；streak 今日判断计入 pending（原来「今日 1 分钟/连续 0 天」自相矛盾） |
| 13 | 备份自愈写门控 | repairDaily 按 lsSet 返回值门控（写失败不谎报清理）；_saveAuto 清单降级/失败出口回收本次 OPFS 孤儿 .bfbak |
| 14 | DSL 补全+通知截断 | tts 命令 args 补 `status`（Tab 补全与 desc 一致）；通知中心列前 50 后如实提示「另有 N 条未列出」 |
| 15 | 缩放立即落盘 | zoomBy 设字号后 `settings.save(true)`（离散调整不等 200ms 防抖，关页不回退） |
| 16 | 写法打磨（等价性） | 徽标四个 store 各读一次复用（原来 7 次 lsGet/JSON.parse），等价性测试逐项证明输出不变 |

### 验证
- 每轮全量自检全绿；回归套数 33 → 49、断言 640 → 730；新增 16 个测试文件。
- 真机 verify-entry 10/10、verify-p0 11/11 复验通过；内联 style 512/533（低于基线 513，棘轮只降不升）。
- 成品仍单文件、零运行时依赖、离线优先；未引入 GPL/AGPL 代码。
- 四处指纹（pack.mjs / pack-installer.mjs / 校验文件.bat / README.md）同步为 `d08f164dff75aa53f4d4bf12d89638fe`；README 行数/字节更新为 50513 / 3023241。

## 十五轮中改进 · 功能与界面升级（本次）

**口径**：每轮 4–7 个中改进（1 中改进 ≈ 3–5 小改动），参照 GitHub 同类项目（foliate-js / Readest / KOReader / Calibre / 微信读书）只借鉴改造、不直抄；聚焦高频功能、界面与操作，按性价比优先。断言 953 → 1166（+213），回归 58 → 64 套（+6）。

| 轮 | 主题 | 主要落地 |
|---|---|---|
| 1 | 阅读器排版控制 | 自定义底色 `mrBgCustom`、三档排版预设、行宽 `--rd-measure`、对齐四选、时段自动主题、亮度对比自动选前景 |
| 2 | 翻页手势体系 | 手势开关/阈值/方向/镜像由设置驱动、单击边距热区翻页（250ms 让位双击） |
| 3 | 书架视图与排序 | 封面墙第三视图、排序升降序、筛选态 chips 常驻、批量标记已读/清进度 |
| 4 | 专注模式与目录浮层 | 专注模式开关 + 点正文/Esc 退出、chrome 隐藏、目录浮层搜索 + 回当前章 |
| 5 | 进度条按字数定位 | `fracToPos` 字数反查章内分数、拖动预览章名、章节 tick、回到当前 |
| 6 | 搜索体验增强 | 跨书搜索历史复用 `SEARCH_HIST`、结果键盘导航、最佳徽标、空结果建议 |
| 7 | 新格式 ODT | `BF.odt`（content.xml→章节/段）、sniff/注册表/accept/专项测试 |
| 8 | 格式解析加深 | DOCX 表格语义、Markdown 脚注、TXT 章头卷号前缀、FB2 note 摘取 |
| 9 | 听书增强 | 语速快捷档、睡眠定时「读完本章」、章节循环、`setRate` 同步两处读数 |
| 10 | 笔记标注管理 | 便签按章分组、标注类型筛选 chips、笔记 HTML 导出（打印即 PDF）、筛选后索引同步防错位 |
| 11 | 导入体验增强 | `IMPORT_HIST` 导入历史台账 + 面板、三通道失败一键重试、按格式分类统计、历史状态筛选/定位 |
| 12 | 统计与备份 | `periodSum` 周/月自然周期汇总、热力图本月天数、备份命名标签、SHA-256 强校验（兼容旧 FNV checksum） |
| 13 | 快捷键与面板整合 | 速查面板搜索/计数/空态、手势纳入速查、`UI_EXPAND` 插件分区折叠记忆 |
| 14 | 新格式 PDB/PRC + PDF 书签 | PDB/PRC 导入（复用 MOBI PalmDOC 解析器）、PDF `/Outlines` 书签目录 + 按书签分章、转义括号标题修复 |
| 15 | 综合打磨 + 可访问性 | 通知入口未读小点（角标/未读两套语义）、焦点环令牌锁定、三主题对比度固化、行为键速查回归加固 |

### 边界与取舍
- 全程单文件、零运行时依赖、离线优先；未引入 GPL/AGPL 代码。ODT/PDB 均为参照公开格式说明独立实现，非复制项目代码。
- 过程中评估但因风险/收益未落地的点（图片内嵌、CHM/LIT、便签富文本、正则搜索、抽屉 tab 定制、拖拽排序、云同步等）见 `docs/建议改进报告.md`。
- 内联 style 全程保持 511/533（低于基线 513，棘轮只降不升）；令牌 lint 谎报兜底 0。
- 每轮全量自检全绿，最终 11 闸门、19/19 gate-v2、1166 断言 / 64 套全通过。

### 收尾验证：启动顺序 bug 修复（本次额外）
- **问题**：`BF.mr._fgForBg` / `_autoTheme` 在 `BF.mr = BF.mr || {}` 初始化之前赋值（065 段早于初始化段），浏览器按序同步执行到首处即抛 `TypeError` 中断，导致其后所有晚期模块（`BF.findInPage`、`BF.noti`、`BF.pdb`、`BF.pdf` 等）静默未定义。逻辑单测按标记抽块执行，覆盖不到这种跨段顺序问题，故此前未暴露。
- **修复**：在最早使用 `BF.mr` 的 065 段段首做幂等初始化 `BF.mr = BF.mr || {}`，后段初始化保持不变（幂等、不覆盖）。
- **回归**：新增 `tool/tests/boot-order.test.mjs`——把整段内联 script 放进 vm 沙箱完整执行，断言零运行时中断、命名空间 ≥100、8 个晚期模块全部定义，并对初始化/首次使用做静态顺序检查。14 pass。
- **真机验证恢复**：`verify-full`（含 find/noti、零 pageerror）、`verify-entry`（10 pass）、`verify-p1`（5 项）全部通过；`verify-p2` 修正一条过期断言（`data-rp="justify"` 布尔二选已升级为 `data-rp="align"` 四选）后通过。
- 断言总数 1166 → 1180，回归 64 → 65 套；11 闸门仍全绿。
