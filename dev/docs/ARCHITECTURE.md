# 架构速览

这份文档回答三个问题：程序怎么从源码变成成品、代码怎么分区、怎么确认没改坏。看这一篇就够了。

## 一句话

成品是一个单文件 HTML（`北风V0.0.1-alpha.txt` / `.html`，内容相同，住在 `dev/`）。它由 `src/` 拼出来，由 `tool/` 验证；仓库根的 `北风V0.0.1-alpha.html` 与 `index.html` 是面向使用者的发布成品，与它字节一致。

## 数据流

```
src/index.template.html   ┐
src/styles/01–10.css      ├─ build.mjs ─→ 北风V0.0.1-alpha.txt ─ deploy.mjs ─┬─ dev 根目录 .html
src/script/000–190.js     ┘                                                  ├─ work/ 两份
                                                                             ├─ pre/target/ 两份
                                                                             └─ 仓库根发布两份（北风V0.0.1-alpha.html + index.html）
```

## 数据服务层（P0 目录镜像）

单文件成品本身仍零依赖，但**用启动器打开时**会多出一个本机数据服务（不进成品）：

- 启动 `启动北风.bat` → 真探测选引擎（Python → Node → PowerShell）→ 起一个只绑 `127.0.0.1` 的服务。
- 三引擎共用同一份 API 契约：`GET /api/boot`（数据根握手）、`GET/PUT/DELETE /api/data/<key>`（键白名单 + 原子写 tmp+rename + 413/400 防护）、静态首页。
- 契约的唯一参考实现在 `tool/_dataserver_core.cjs`；Node 引擎把它内联进 bat，Python 引擎在 `tool/_dataserver_engine.py`，PowerShell 引擎内联在 bat 尾部。三份逻辑同源，`disk-api.test.mjs` + `launcher-probe.test.mjs` 各守一份。
- 数据根解析优先级：`BEIFENG_DATA_DIR` > `data-dir.txt` > 安装版系统目录 > `<包目录>/data`。
- 浏览器端 `BF.disk`（在 script/180.js）探测 `/api/boot`：有服务则把浏览器快照（`BF.bk.snapshotObject`，含密钥）防抖镜像到 `data/snapshot.json`；浏览器空库且目录有快照时走 `BF.bk.applySilent` 静默恢复（保留校验和/形状/回滚/渲染，跳过交互确认）。`file://` 与在线版探测不到服务，降级为纯浏览器存储并界面明示。

为什么不改 245 处同步 `lsGet/lsSet`：它们是同步热路径，改成异步会撕裂程序。采用「浏览器运行时真源 + 防抖镜像 + 空库恢复」达成验收点，不动存储契约。这是与参考实现「目录镜像」同源的取舍。

- **`src/` 是唯一编辑源。** 母本 txt 已经是构建产物，不要直接改它。
- `build.mjs` 把模板里的 `{{STYLE_NN}}` 和 `{{SCRIPT_NNN}}` 占位符替换成对应的 CSS/JS 文件，拼成单文件。
- `deploy.mjs` 把产物同步到另外七份，让所有工具审到的是同一份代码，使用者拿到的发布成品也不会漂移。
- `selfcheck.mjs` 把上面两步串起来，再跑全部检查。日常改完直接跑它。

八份副本（dev 契约六份 + 仓库根发布两份）字节级一致是硬契约。任何一份对不上，`selfcheck` 会红。

## 源码分区

`src/` 下三样东西：

| 位置 | 内容 | 说明 |
|---|---|---|
| `index.template.html` | 页面骨架 | 所有页面的固定 HTML 都在这里，占位符之外的内容改这里 |
| `styles/01–10.css` | 十块样式 | 按原 `<style>` 块顺序切的，每块对应模板里一个占位符；第 10 块是 gazette 作用域化样式 |
| `script/000–190.js` | 191 段脚本 | 按分区注释切的，保持原执行顺序；第 190 段是阅读器遥控器 |
| `LAYERS.json` | 分层标注 | 把 191 段标成 core / domain / ui / boot，只是导航用的地图，不改代码 |

分段和分层都不改变字节顺序——重排会破坏线性执行流。它们是给读代码的人看的地图，不是运行时机制。

## 两套检查

`tool/` 里的脚本分两类，区别很重要：

**闸门（失败就卡住，不能交付）**——`selfcheck.mjs` 的白名单有 11 道：

| 闸门 | 查什么 |
|---|---|
| build / deploy | 源码能拼成成品、七份同步 |
| fingerprint | 八份字节一致（dev 6 + 发布 2） |
| gate-v2 | 19 道结构判据（脚本语法、标题、内联样式数量棘轮、确认写点、尺寸令牌等） |
| acceptance | 静态验收与红线 |
| dup-scan | 代码里有没有重复定义的组 |
| build-check | 从 src 重新构建，和母本逐字节比对 |
| src-gate / layer | src 结构干净、分层清单覆盖全部段 |
| parity | 同一事实在多处声明是否一致（G21，四族零漂移） |
| regress | 123 套行为回归，2087 条断言 |

**报告（只出数，不卡交付）**——文案对账、死函数、空 catch、注释质量、对比度等 12 项。红项提示人工复核，不阻断交付。

`polish-audit` 的"循环内 DOM 追加式写入"一项是粗粒度的行扫描：它列出所有 `innerHTML +=` / `insertAdjacentHTML` 的行，并不判断是否真在循环里。当前列出的 8 处里，6 处是事件后单次插入一个节点，另外 2 处是虚拟滚动的逐段追加（刻意为之，改成一次性拼接会破坏分页渲染）。这一项按"候选清单"读，不要按"缺陷清单"读。

新增检查必须先证明"修复前会红、修复后归零、真问题仍会红"，否则那条检查等于没检查。这条纪律是这套体系可信的原因。

## 界面轴的扩展纪律

界面分两根正交轴：**外观**（调色）与**界面**（骨架）。gazette 方案作为第二套骨架，以 `body[data-ui="gazette"]` 作用域化并存于第 10 块样式（`styles/10.css`），默认 classic 不落属性、零影响。

- **不再增加正交轴**。新界面风格优先做成同一轴上的新取值，或并入现有皮肤/材质，避免第三根轴让设置项再次膨胀。
- **若确需第三套骨架，先抽公共令牌层**，不要复制整块样式。当前 `10.css` 复制了 classic 的令牌副本（合法并存，已被 dup-scan 豁免）；再复制一份会让成品从约 3.3 MB 继续增大。令牌抽离需先证明 gate-v2 的样式判据与 dup-scan 仍绿。

## 常用命令

```bash
node dev/tool/selfcheck.mjs           # 交付前完整检查：全部闸门 + 回归 + 报告
node dev/tool/selfcheck.mjs --quick   # 日常自查：闸门 + 回归快组，秒级
node dev/tool/gate-v2.mjs             # 只跑 19 道结构判据，期望 19/19
node dev/tool/serve.mjs 8791          # 本地服务，浏览器走 http://127.0.0.1:8791
```

（以上命令在仓库根运行；`cd dev` 之后写 `node tool/…` 也一样。）

验证一定要走 `http://127.0.0.1`，不要用 `file://` 打开——后者是不透明源，Chrome 会禁掉 IndexedDB，书存不住，在那里测出来的"零报错"是假的。

## 为什么这样设计

单文件的好处是耐久，坏处是难维护。这套 src + build + gate 的取舍就是为了解决这个矛盾：使用者拿到一个文件，维护者拥有可拆分的源码和一张能自证的网。多出来的工具链不进成品，不增加使用者的负担。
