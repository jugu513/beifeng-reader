# 北风桌面版

原生 Electron 桌面窗口，内置就是仓库根那份 `北风V0.1.0-Preview.html`，一字不改。与单文件版功能一致，但脱离浏览器与启动器运行：独立窗口、系统菜单、原生文件对话框、本机数据服务。

## 结构

| 文件 | 职责 |
|---|---|
| `main.cjs` | 主进程：单实例窗口、原生菜单、导入书籍、打开数据目录、安全导航边界 |
| `service.cjs` | 内置服务：包装 `dev/tool/_dataserver_core.cjs` 补齐 `/api/ctl/*` 与 `/api/boot.guard.ctlToken`，实现扫码传书的局域网只读临时服务 |
| `preload.cjs` | 最小安全桥，只暴露只读平台信息；渲染层 `contextIsolation: true`、`nodeIntegration: false` |
| `build.mjs` | 一键构建：校验成品 MD5 → 准备 `app/` → `electron-builder --win` → `makensis` 打安装版 + `zip` 打绿色免安装版 → 产出仓库根 `dist/北风V0.1.0-Preview-Desktop-Setup.exe` 与 `dist/北风V0.1.0-Preview-Desktop-Portable.zip` |
| `installer.nsi` | Windows NSIS 每用户安装脚本（UTF-8 带 BOM） |
| `electron-builder.yml` | 各平台打包配置 |
| `tests/` | 内置服务契约测试与 Electron 实跑烟测 |

## 数据与边界

- 主服务只绑 `127.0.0.1` 随机端口，Host/Origin 白名单沿用 `_dataserver_core.cjs`；控制面需同源 `/api/boot` 下发的 `X-BF-Token`。
- 扫码传书另起只读局域网服务，只认 `/t/<随机token>`，15 分钟过期。
- 数据目录优先级：`BEIFENG_DATA_DIR` > 包目录旁 `data-dir.txt` > 安装版系统目录（`%LOCALAPPDATA%\北风` / `~/Library/Application Support/北风` / `~/.local/share/beifeng`）> 绿色版包旁 `data/`。
- 安装版通过安装目录里的 `installed.flag` 识别，数据落系统目录，卸载时只删程序；绿色免安装版没有这个标记，数据落 exe 旁的 `data/`。

## 本地开发

```bash
cd desktop
npm install
node build.mjs            # 生成 app/、Windows 桌面安装版与绿色免安装版到仓库根 dist/
node tests/service.test.mjs
xvfb-run -a ./node_modules/.bin/electron --no-sandbox --disable-gpu tests/smoke.cjs
```

Windows 交叉打包跳过 `signAndEditExecutable`（Linux 下无 wine），安装程序与快捷方式图标由 `installer.nsi` 写入。原生桌面版目前只发布 Windows 安装版与绿色免安装版，与轻量启动器版共存于 `latest`；`electron-builder.yml` 中的 macOS/Linux 配置保留备查，不产出、不发布。
