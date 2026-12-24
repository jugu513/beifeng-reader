# 北风阅读器 · 压力数据（STRESS-DATA）

- 建立日期：2026-12-24（第五轮第 2 批 U2 / U1 / T1 剖析）
- 采集脚本：`测试记录/probe-stress.js` + `测试记录/cdp-eval.py`（最小 CDP 客户端，`websockets` 直连 `--remote-debugging-port`，**不注入 `--virtual-time-budget`**，所以 `performance.now()` 是真时间）
- 原始数据：`测试记录/probe-stress-result.json`
- 环境：Linux 容器 · 2 核 · Chromium 156.0.8030.76 `--headless=new` · 视口 1280×857 DPR1 · JS 堆上限 1141 MB · 服务 `http://127.0.0.1:8791`
- 样本：500 本书（元数据 only，20–50 章/本）＋ 24 本 × 10 章（每章约 1,200 字，经 `BF.lz.compress` 落入 IDB）
- 口径声明：**绝对值只用于同机对比**；全部为确定性指标（耗时 / 计数 / 字节），不产出帧耗时曲线（无 CDP tracing 客户端，按 §U2 允许的替代口径）

## 一、U2 书架压力（500 本）

| 指标 | 数值 | 测量方式 | 备注 |
|---|---|---|---|
| 书架首屏渲染（同步段） | **11 ms** | `BF.app.renderBookshelf()` 同步调用耗时 | 500 本元数据已入 `books_meta`，非增量 |
| 首屏后 800 ms 的 DOM 卡片数 | **48** | `document.querySelectorAll('.book-card').length` | 分片渲染（每片 40），48 = 首片 40 + 尾片 8；不是 500 张全进 DOM |
| 渲染前后 JS 堆 | 8 → 9 MB（Δ **+1 MB**） | `performance.memory.usedJSHeapSize` | 500 本元数据 + 首页卡片 |
| 连勾 3 本的 Mutation 数 | **3** | `MutationObserver(childList+subtree+attributes+characterData)` | 与第 1 批 `shelf-select-local` 的 CDP 口径一致（81→1 / 243→3） |
| 连勾 3 本耗时 | **0.4 ms** | `performance.now()` 包 `BF.app.toggleSelect` × 3 | |
| 批量条文案 | `已选 3 本` | `#batch-count` textContent | 局部刷新后计数与选中态一致 |

**结论**：500 本下首屏同步段 11 ms（一帧内），DOM 常驻 48 卡而不是 500 卡；勾选仍走局部刷新（3 次 = 3 条 Mutation），第 1 批的收益在 500 本规模下没有退化。
**未覆盖**：500 本下的滚动帧耗时曲线（需 CDP tracing；本批按 §U2 明确不做）。

## 二、U2-2 · 100MB 单书

**环境受限（未实测）**。理由与复现路径：

- headless 容器内构造 100 MB 字符串 + 落 IDB 会撞 1 GB JS 堆上限的不可控 GC 行为，测出来的数不可比；
- 复现脚本（本机有真实大书时直接可用）：

```bash
# 生成 100MB 单章流 txt（约 5,000 章 × 2 万字）
python3 - <<'PY'
ch = 5000
with open('/tmp/bigbook-100mb.txt', 'w', encoding='utf-8') as f:
    for c in range(ch):
        f.write('第%d章 大书压测\n\n' % (c + 1))
        f.write(('这一段用于填充体积，保证每章两万字左右，便于观察分章与落库耗时。' * 500) + '\n')
PY
ls -lh /tmp/bigbook-100mb.txt
```

然后用 `dev/tool/smoke-cdp.mjs` 的导入路径喂 `BF.library.importFiles([file])`，量「导入 / 开书 / 切章 / 目录 / 搜索」五项。
**已实测的替代证据**：章节缓存 LRU 上限（`BF.CONFIG.CHAPTER_CACHE_MAX`）与 `getChapterText` 按需读（不整本驻留）在第 1 批已由 `reader-cache.test.mjs` 锁住；本批 24 本 × 10 章混合样本下堆增量未超 1 MB。

## 三、T1 跨书搜索现状剖析（未改代码，仅取样）

| 指标 | 数值 | 说明 |
|---|---|---|
| 样本 | 24 本 × 10 章 = 240 章（约 1,200 字/章） | IDB 落库 9 ms（`idbPutAll` 批量） |
| `searchAcrossBooks('千山暮雪')` | **255 ms** | 命中 480（每本 20 条，均未触 30 上限） |
| Worker 路径 | **未走到** | `total > 80` 章才走 Worker，本样本 10 章/本 → 全程主线程兜底 |
| 单章 1,200 字 × 240 章 ≈ 28.8 万字扫描 | 255 ms ≈ 0.9 ms/章 | 取章（IDB 读 + `decompressSafe`）占绝对多数，扫描本身是 `indexOf` |

**剖析结论（不改代码的依据，留给 T1 正式实施）**：

1. 主线程兜底的 0.9 ms/章里，纯 `indexOf` 扫描（1,200 字）不足 0.02 ms/章 —— 瓶颈在**取章 IO + 解压**，不在匹配；
2. 因此「调高并发数」不会改善（§0.2 明确禁止），真正可动的是**把取章并发上限提到 IDB 读写层**并让**已命中 30 条的书提前退出**（现在早停是书内层）；
3. 500 本基线 2.75 s 的量级与本次 0.9 ms/章 × 500 本 × 平均章数一致 —— 需要「书级任务队列 + 流式归并」才谈得上量级下降，且必须先有 `performance` 采样证明长任务在取章处；
4. 本批**不提交** T1/T2 的结构改造：当前没有 Worker 池、没有背压脚手架，改一半会留下「半迁移」与竞态写库风险（§0.3 的同构铁律）。T1/T2 的正式实施需要先落「带并发上限与取消令牌的任务队列」，这超出本批 S/U 的工作量，建议单独立包。

## 四、U1 存储配额耗尽（mock 注入）

脚本内把 `Storage.prototype.setItem` 改成抛 `QuotaExceededError(code=22)`，再调 `BF.store.setCritical('highlights', …, '划线')`（改动 12 条划线时）：

| 检查项 | 预期行为 | 实际行为 | 是否崩溃 | 数据是否完好 | 恢复路径 |
|---|---|---|---|---|---|
| 写失败被识别为「配额」而非「后端故障」 | `lsSet` 设 `__lastSetQuota=true`，返回 `LS_QUOTA(null)`，不 `BF.err.report` | 返回 `null`（`LS_QUOTA`），未走异常上报 | 否 | 是（12 → 12 条） | 清缓存/导出备份后重试 |
| 上层拿到失败不谎报成功 | `setCritical` 返回 `null`(falsy) → 调用方不弹「已添加」 | 返回 `null`，无异常抛出 | 否 | 是 | 同上 |
| 不产生半成品 | 写入失败前旧值仍在，回读一致 | `localStorage.getItem` 仍为原 12 条 | 否 | 是 | — |
| 腾退阶梯不误删数据 | 仅「确认是配额」才进腾退；`QuotaExceededError` name 匹配才走 | 走配额分支（`quotaHits=2` 次写入尝试） | 否 | 是 | — |
| IDB 侧配额 | 需 mock `IDBTransaction`，headless 下无稳定注入点 | **环境受限（未实测）** | — | — | 见下 |

**IDB 配额复现路径**（本机）：用 `--enable-features=StorageQuotaAPI` 或 Playwright `context.setOffline`+自造 `IDBObjectStore.prototype.put = () => { throw new DOMException('QuotaExceededError','QuotaExceededError') }` 后调 `BF.store.idbPutAll(BF.store.K.CHAPTERS, …)`，观察 `BF.err.report('idbPutAll:chapters')` 与导入是否回滚。
**结论**：LS 配额耗尽的降级链路（`lsSet` → `LS_QUOTA` → `setCritical` 返回 falsy → 上层提示）实测不崩、不半写、原数据完好；本条与第 1 批「空 catch 只减不增」的棘轮一致（新增代码无空 catch）。

## 五、U3 多标签（ETag / 覆盖语义）

- **模型事实（静态核对，`dev/src/script/004.js`）**：跨标签同步走 `BroadcastChannel('beifeng-sync')`，**消息只带 kind 不带数据**，对端收到后从自己的 IDB 重新拉取并重渲染；`SYNC_REMOTE` 不进广播集合（不回环）；分发器只读不写 —— 所以目前**不存在**「两个标签互相覆盖写」的硬冲突，也**没有**每本书的 ETag/版本号（对应验收项 C3 的结论是「当前不适用，非缺陷」）。
- **本地服务（`180.js`）** 有 `etag` 字段用于目录/清单请求的条件刷新（`dirEtag`），与「多标签写同一本书」无关。
- **真实并行能力**：本机可用同 profile 双 tab 复现（`/json/new?url=…` 同源共享 storage）。本批**未做真实双 tab 并发写压测**（脚本脚手架需要双目标 CDP 会话，超出本批工时），如实标注「环境受限」，并给复现步骤：

```bash
# 同 profile 起两个 tab（同一 devtools 端口）
curl -s "http://127.0.0.1:9333/json/new?url=http://127.0.0.1:8791/index.html" >/dev/null
# 两个 tab 各自 Runtime.evaluate 写同一本书的进度，观察最后一个写入者胜出（last-write-wins）
```

**建议（下一批）**：若要引入 ETag 冲突检测，最小落点是 `books_meta` 每书加 `rev`（单调递增），`BF.store.setCritical` 写前比对 `rev`，不等则提示「另一标签已更新」；这与 T4 的缓存失效链（书版本 → 章节缓存 key）可以同一处挂。

## 六、S1 / S2 端到端（同一探针，真导出函数，截住 download）

| 项 | 数值 | 说明 |
|---|---|---|
| `downloadBookEpub('cb0')`（10 章 × 1,200 字） | **30 ms**，**22,221 B** | 生成 + 回读校验 + `BF.zip.save`（截住不落盘） |
| 回读 | 10 章 / 书名「检索书0」一致 | `BF.epub.parse` 读回，`parseOk=true` |
| `exportAnkiCards('cb0')`（12 条划线） | **2 ms**，12 行 × 3 列 | 样本行：`划线的第11句\t批注11 带tab\t检索书0 · 第 2 章<br/>…前文 ｜ 后文…` |
| 字段转义 | 批注里的 tab → 空格；出处换行 → `<br/>` | 复用 `BF.exportBlob.tsvField` / `csvField` |
