# 北风阅读器 · 性能基线（PERF-BASELINE）

- 建立日期：2026-12-22（V4 第 1 批 D5）
- 成品：`index.html` md5 见交付包 `交回文档.md` 文首（V0.1.0-Preview）
- 采样环境：Linux 容器 · Node v20.19.2 · Python 3.14.9 · Chromium 156.0.8030.76 `--headless=new` · 1280×900 DPR1 · 单机无噪声控制，**绝对值仅供同机对比，看量级与回归趋势**
- 数据目录：临时目录（`BEIFENG_DATA_DIR`），每次样本前清空/重载；服务走 `http://127.0.0.1`（不用 `file://`）
- 样本：合成 1MB 级 TXT（2,160,080 B）；真书《霍格沃茨刷词条，我真不是黑魔王》3,828,737 B / 537 章 / 1,351,673 字；小书《年下弟弟太会撩》81 章

## 一、基线数值（第 1 次采样，2026-12-22）

| 指标 | 测量方式 | 数值 | 备注 |
|---|---|---|---|
| 冷启动 → 导航完成（DCL） | `performance.getEntriesByType('navigation')` | 198 ms | 本机回环，无缓存、headless |
| 冷启动 → load | 同上 | 203 ms | |
| 首次内容绘制（FCP） | `performance.getEntriesByName('first-contentful-paint')` | 176 ms | |
| 冷启动 → 应用就绪（BF.appState / BF.library / BF.reader 可用） | 轮询 `Runtime.evaluate` 150ms 粒度 | 244 ms（同会话重载）／ `smoke-cdp` 全新 profile 484–637 ms | 两种口径都记，后者更接近首次启动 |
| 导入（2.16 MB 合成 TXT，内存 File 路径） | `await BF.library.importFiles([file])` | 257 ms（≈ 8.0 MB/s） | 单文件，含分章 + 落库 |
| 导入（3.83 MB 真书，`#file-input` UI 路径） | 设文件 → 书架多出 1 本 | 1,789 ms（≈ 2.1 MB/s） | 537 章 / 135 万字 |
| 打开大书（已导入，热） | `await BF.app.openBook(id)` | 22 ms | |
| 翻章（537 章书，跨全书 12 次，含一帧 rAF 等待） | `gotoChapter` + rAF | 平均 19.8 ms · P90 24 ms · 最大 27 ms | 帧内完成（<16.7ms 渲染预算附近） |
| 书内搜索「的」（封顶 200 条） | `BF.reader.searchAll('的')` Promise | 415–454 ms | 小书 415 / 大书 454；200 条封顶即停 |
| 跨书搜索「的」（4 本，120 命中） | `await BF.library.searchAcrossBooks('的')` | 113 ms | 单本上限 30 |

## 二、怎么复测

```
# 1) 无语音冒烟（顺带给出启动耗时 bootMs）
node tool/smoke-cdp.mjs --json

# 2) 起服务 + Chromium --remote-debugging-port，按 D3 的三档视口量溢出
python3 北风服务.py 18903 index.html .        # BEIFENG_DATA_DIR 指向临时目录
chromium --headless=new --remote-debugging-port=9303 --user-data-dir=/tmp/bf-prof about:blank

# 3) 性能采样口径（浏览器 console / CDP Runtime.evaluate）
#    - 导入：performance.now() 包 await BF.library.importFiles([file])
#    - 翻章：await BF.reader.gotoChapter(i) + requestAnimationFrame 后再取差值
#    - 搜索：performance.now() 包 await BF.reader.searchAll(q) / BF.library.searchAcrossBooks(q)
#    - 启动：performance.getEntriesByType('navigation')[0] 与 FCP 条目
```

## 三、回归判定建议（下一批起沿用）

- 导入吞吐：不低于本轮 50%（2.1 MB/s 真书 / 8 MB/s 合成）；
- 翻章 P90：不高于 40 ms（本轮 24 ms）；
- 书内搜索封顶 200 条：不高于 900 ms（本轮 ≈455 ms）；
- 冷启动应用就绪：不高于 1,500 ms（本轮 244–637 ms）；
- 指标突然劣化 >2× 时先查是否新增了同步全量扫描 / 无索引的关键词检索 / 每次渲染重建 DOM 列表。

## 四、已知局限

- 本基线未覆盖：100 MB 单书（C2，本批只做到 3.83 MB）、>1h 长时挂机泄漏（C4）、Safari/Firefox（C5）、真实机械盘/移动端设备。（500+ 本书架已在「五」补齐）
- 未测 GC 抖动与内存峰值（需 CDP `Performance.getMetrics` / HeapProfiler 采样，列为后续批次）。
- headless 无 GPU 合成开销折算，真机渲染耗时会与绝对数值不同；本表用于同机同法对比。

## 五、第 2 批补充采样（2026-12-22 · 同环境同法，C2 / N2 / N4 / D4）

| 场景 | 样本 | 指标 | 数值 |
|---|---|---|---|
| 分章剖析（4.1 MB 合成 / 20001 章） | `decodeBuffer` 24 ms + `_splitBounds` 67 ms + `_buildChapters` 21 ms | 纯解析总计 | **112 ms**（→ 真实书导入耗时的大头在压缩+落库，不在分章） |
| 500 本书架（每本 2 章，共 1000 章） | 10 批 × 50 本 `importFiles` | 总耗时 ≈ 36.8 s（每本 73 ms）· JS 堆 14 → 26 MB | 50 批单批 2.5–4.2 s |
| 500 本书架渲染 | `BF.app.go('bookshelf')` + 一帧 | 214 ms · DOM 卡片 120（虚拟化生效） | |
| 跨书搜索（500 本）「正文」 | `searchAcrossBooks` | **2,750 ms** · 4,000 命中 / 500 本 | 命中多时偏慢（见「已知弱点」） |
| 10000 章书（737,788 B） | `importFiles` → open → 跳 9998 章 → 书内搜索 | 导入 **22.1 s** · 打开 584 ms · 跳章 48 ms · 搜索 695 ms | 堆 26 → 37 MB |
| 编码/格式六样本（GBK/UTF-16LE 无 BOM/UTF-16BE/Big5/HTML/EPUB） | 导入 + 首章读回 | 各 12–20 ms，解码正确 | 见 `测试记录/import-h1-batch2.log` |

### 已知弱点（记入基线，供后续批次优化）
- ~~**万章书导入 22 s**（约 2.2 ms/章）：瓶颈在每章一条压缩记录 + 落库~~ → **已在「六」优化落地**（短章明文直存，压缩累计 22.3 s → 0.1 s）。剩余落库开销见「六」。
- **500 本书跨书搜索 2.75 s**：逐本串行扫描 + 每本上限 30。优化方向：分片并行（H4「搜索并行」）与按命中数早停。
- 500 本法导入平均 73 ms/本（含 2 次事务 + 书架广播），可接受；单次批量多选同一批文件时可按单事务合并。

## 六、短章明文直存优化（2026-12-23 · 我方接手开发）

**改动**：`002.js` 新增可配 `PLAIN_MAX_BYTES: 200`；`050.js` `BF.lz.compress` 对正文 ≤200 UTF-8 字节直存无前缀明文 base64，跳过 `CompressionStream` 管道。阈值 200 字节取自真实感中文文本的 gzip/明文体积交叉点（≤200 明文更省或持平，>200 gzip 更省）。解码侧 `decompressSafe` 本就识别无前缀 base64，读路零改动、旧数据完全兼容。

**分解基准**（`__putChapters` 单函数，10000 章 × ~74 字节，同机同法 CDP，6 路压缩并发）：

| 指标 | 优化前 | 优化后 | 收益 |
|---|---|---|---|
| `__putChapters` 墙钟 | 4,326 ms | **597 ms** | **7.2×** |
| 压缩累计 CPU（`BF.lz.compress` 10001 次） | 22,260 ms | **103 ms** | **216×** |
| IDB 落库累计（`idbPutAll` 51 次） | 467 ms | 559 ms | 基本不变（现为剩余主瓶颈） |

> 口径说明：本表是 `__putChapters` 单函数对照，与「五」的 `importFiles` 全程 22.1 s 口径不同（后者含编码嗅探、分章、元数据、书架广播等）；但压缩从 22 s 级降到 0.1 s 级，是万章/短章书导入提速的主因。

**正确性**：`tests/short-chapter-plain.test.mjs` 14 断言全过（短章明文 / 长章 gzip / 198 vs 201 字节边界 / 中文 / 特殊字符 / 表情往返全对）。

## 七、压缩存储格式 2：标记 Latin-1 串（2026-12-23 · 我方接手开发·第二轮）

**改动**：新数据改「标记字符 + Latin-1 二进制串」直存——`\u0001`+原始 UTF-8 字节（≤200B 短章）、
`\u0002`+deflate-raw 字节（长章）。去掉 base64 的 33% 膨胀与 gzip 的 18 字节头尾（含时间戳，
同正文压缩字节稳定）。读路 `decompressSafe` 四格式全兼容（标记 1/2、`gz1:`、无前缀 base64 旧数据），
全字符串形态——快照/备份 JSON、OPFS 分批文件序列化路径零改动。整书正文副本（body）落库前
同步压缩：`013.js` saveBody 落库前 `BF.lz.compress`、loadBody 出口 `_bodyDecode` 归一（旧明文正文原样返回，懒迁移兼容）。

**真机基准**（同机同法 CDP，短章 10000 章 × ~74B / 长章 500 章 × ~600B / body ~305k 字符中文）：

| 指标 | 格式 1（base64 + gzip） | 格式 2（标记 Latin-1 串） | 变化 |
|---|---|---|---|
| 短章存储（字符数 = 磁盘代理） | 839,604 | **628,894** | **-25.1%** |
| 长章存储 | 138,196 | **93,240** | **-32.5%** |
| body 明文副本 | 304,999（明文） | **4,960**（重复语料极限样本） | **-98.4%**（真实正文估 -60~70%） |
| 万章导入墙钟 | 458~570 ms | 458~493 ms | 持平（IDB 落库 425~460ms 为固有引擎开销，0.4ms/章） |
| body save→load | — | 14 ms / 6 ms，往返无损 | — |

**正确性**：`tests/short-chapter-plain.test.mjs` 扩至 20 断言（标记 1/2 往返、边界、旧 gz1/base64 兼容、
Latin-1 全字节往返、JSON 序列化往返）全过；body 往返真机无损。

## 八、选中工具条视口定位（2026-12-23 · 交互强化 E 项之一）

**改动**：`080.js positionSel` 纵向三段式（选区上方 → 放不下退下方 → 贴底钳制，首行选中不再被工具条压住）、
横向按工具条实测宽钳制左缘（窄屏不再溢出）；`01.css/10.css` 移除 `translateX(-50%)`
（根因：入场动画期间 animation 接管 transform，-50% 消失，动画结束工具条跳半宽）；窄屏 `max-width + flex-wrap` 换行。

**验证**：`tests/selbar-position.test.mjs` 10 断言；真 Chromium CDP 运行时验证 6 场景
（1280×800 与 360×800 × 顶部/中部/底部选中）——工具条均不遮选区、不出视口、居中精准（1280 下左缘 369/右缘 911）。

## 九、第五轮第 2 批（2026-12-24）· 导出扩展 S1/S2 + 压力采样 T4/U2/U1

**采样环境**：同第一节（Linux 容器 · Chromium 156 headless · 1280×857 DPR1 · 2 核 · 堆上限 1141 MB），
服务 `http://127.0.0.1:8791`；**不注入 `--virtual-time-budget`**（真计时）。脚本 `测试记录/cdp-eval.py` + `测试记录/probe-stress.js`，
原始数据 `测试记录/probe-stress-result.json`，结构化表见 `dev/docs/STRESS-DATA.md`。

| 指标 | 本批数值 | 测量方式 | 与第一节/前批关系 |
|---|---|---|---|
| 书架首屏渲染（500 本，同步段） | **11 ms** | `BF.app.renderBookshelf()` | 首屏 DOM 常驻 48 卡（分片 40+8），非 500 卡 |
| 勾选 3 本 Mutation 数 | **3**（0.4 ms） | `MutationObserver` + `toggleSelect` × 3 | 衔接第 1 批 81→1 / 243→3：500 本下未退化 |
| 跨书搜索（24 本 × 10 章 ≈ 28.8 万字） | **255 ms**，480 命中 | `BF.library.searchAcrossBooks` | 0.9 ms/章 → 瓶颈在取章 IO+解压，**不在匹配**；样本未触 Worker 阈值（>80 章才走 Worker） |
| EPUB 导出（10 章 × 1,200 字） | **30 ms**，**22,221 B** | `downloadBookEpub`（截住 `BF.zip.save`） | 含回读校验（`BF.epub.parse` 读回 10 章一致） |
| Anki 导出（12 条划线） | **2 ms**，12 行 × 3 列 | `exportAnkiCards`（截住 `BF.download`） | 字段转义复用 `tsvField` / `csvField` |
| JS 堆（500 本 + 24 本正文） | 9 MB（Δ +1 MB） | `performance.memory` | 章节按需读，无整本驻留 |

**前后对比说明（T4 口径）**：本批**没有**改动 T1–T3 的性能实现（见 `STRESS-DATA.md` §三 的剖析结论：无 Worker 池，改一半会留下半迁移与竞态风险），
因此本节数值与第一节/前批是「同口径复测」，不是「优化前后」。可量化的变化只有 S1/S2 新增功能本身的开销（上表 30 ms / 2 ms）。
**回归阈值建议**：
- 500 本书架首屏同步段 ≤ 30 ms（含 macOS / 移动端放宽 3×）；勾选 Mutation ≤ 6（3 次累加）；
- `searchAcrossBooks` 24 本 × 10 章 ≤ 600 ms（同机）；
- EPUB 导出 ≤ 1 s / 10 章，回读校验必须通过（失败即不许落盘，见 `epub-export-roundtrip.test.mjs`）。

**未验证项（如实）**：100 MB 单书导入/阅读（环境受限，构造脚本见 `STRESS-DATA.md` §二）；本机服务并发读写与真实双 tab 写冲突（§U3 已给步骤，未执行）。
