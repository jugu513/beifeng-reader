# Beifeng

An offline Chinese reader: one ~3.6 MB HTML file, double-click to read, no network needed. Bookshelf, highlights and notes, read-aloud, reading cards, reading reports, Q&A and recipes are all inside.

[中文说明](README.md) · [One-page intro](docs/landing/index.html) · [Live demo](https://jugu513.github.io/beifeng-reader/)

![Reader](docs/screenshots/01-reader.webp)

## Downloads

| Build | File | How to use |
|---|---|---|
| Single HTML | [北风V0.1.0-Preview.html](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview.html) | Open in a browser, ~3.6 MB, nothing to install |
| Windows desktop | [V0.1.0-Preview-Windows-Green-Portable-Tauri.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Green-Portable-Tauri.zip) | Unzip, run `北风.exe`; standalone window, ~14 MB, needs WebView2 |
| Windows portable | [V0.1.0-Preview-Windows-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Green-Portable.zip) | Unzip, run `一键启动北风.bat`, ~12 MB with bundled Python runtime |
| Windows installer | [V0.1.0-Preview-Windows-Setup.exe](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Setup.exe) | Installs to `%LOCALAPPDATA%\北风\`, with Start menu shortcuts, uninstallable |
| macOS / Linux | [V0.1.0-Preview-macOS-Linux-Green-Portable.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-macOS-Linux-Green-Portable.zip) | Unzip, then `chmod +x 启动北风.sh && ./启动北风.sh`, uses system python3 |
| Source delivery | [beifeng-source-delivery-0.1.0-preview.zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/beifeng-source-delivery-0.1.0-preview.zip) | Source without `.git`, for continuing development |

All three Windows builds embed the same `北风V0.1.0-Preview.html`. The desktop build uses Tauri 2 with system WebView2: a separate window, no registry writes, data in `data/` beside the exe. The portable build uses your browser and stays smaller.

## Using it

Drag TXT, EPUB, PDF, MOBI, AZW3, PDB, PRC, DOCX, ODT, HTML, FB2, Markdown, RTF or CBZ onto the shelf. EPUB keeps its table of contents; DOCX, ODT, HTML, FB2 and Markdown split on headings. The reader has paginated and scrolling modes, font, line height and margin controls, light / dark / paper / eye-care themes, accent colours, vertical text and grayscale. On an empty shelf, "先读示例书" loads five public-domain Chinese classics.

Select text to highlight, annotate, bookmark or save to the vocabulary list, or click "卡片" to render a reading card (3:4 portrait, 1:1 square, 16:9 wide; title, chapter, cinnabar seal and your note, drawn locally). The shelf menu exports a "light pack": one book with highlights, notes and progress as a single HTML file you can send to a friend; annotations merge when the book id matches. Over the same Wi-Fi, "扫码传书" gives your phone a read-only link that expires after 15 minutes.

| Reading card | Yearly report |
|---|---|
| ![Reading card](docs/screenshots/12-card.webp) | ![Reading report](docs/screenshots/13-report.webp) |

| QR handoff | Recipe library |
|---|---|
| ![QR handoff](docs/screenshots/14-transfer.webp) | ![Recipe library](docs/screenshots/15-recipes.webp) |

The "我的" page exports yearly / monthly reading reports and shelf-list posters from local records. "生成 AI 寄语" asks the built-in model to add one sentence based on aggregate numbers only (time, days, streaks, highlights, book count); skip it and nothing goes online. Read-aloud uses browser voices by default; online voices need a forwarder and your own credentials. Settings → Reading has text replacement rules applied per paragraph to display and read-aloud text, with regex and preview; the stored book is untouched. The AI assistant and study panel can find books, summarise and answer questions; write operations ask first.

![Feature tour](docs/screenshots/demo.gif)

## Data and privacy

Opened directly as HTML, data lives in the browser. Under `file://`, all local pages share one storage origin, so other local HTML files on the same machine can read it. The launchers and desktop build run a loopback-only service on `127.0.0.1` and mirror the full store to `data/snapshot.json` beside the program, so clearing browser storage does not lose books. To move to another machine, exit the app and copy `data/`.

Besides `data/`, the data root can be set with `BEIFENG_DATA_DIR`, a `data-dir.txt` next to the program, or the installer's system data directory. QR handoff temporarily opens a read-only LAN link with a random token that expires after 15 minutes; otherwise the local service is loopback-only.

There is no telemetry and no default outbound path for book text. Q&A sends only the excerpt you select to the provider you configure. A built-in free model works without registration or a key, though the provider rate-limits it at peak times and the app backs off and retries. For steadier results, add any OpenAI-compatible endpoint in Settings → AI 服务, or export the Cloudflare Worker forwarder template and host it yourself.

![Workbench](docs/screenshots/02-workbench.webp)

## Interface

Colour and layout are separate: themes and accent colours under "外观", structural options under "界面", both in Settings → 外观. Two layout styles, "经典" and a print-editorial "刊 · GAZETTE", switch without restarting. A dropdown at the top of Settings applies scene presets. In the reader, "更多 → 快捷设置" opens a small panel for common formatting options.

| Shelf | Settings |
|---|---|
| ![Shelf](docs/screenshots/06-shelf.webp) | ![Settings](docs/screenshots/03-settings.webp) |

| Dark mode | Notes |
|---|---|
| ![Dark mode](docs/screenshots/04-dark-mode.webp) | ![Notes](docs/screenshots/05-notes.webp) |

The web build (`sw.js` next to `index.html`) can be installed as a PWA and reloads offline; the launchers only serve the single HTML file and do not need a Service Worker.

## Desktop build and launchers

The Windows desktop zip unpacks to:

```text
北风/
  北风.exe                Tauri 2 + WebView2 window
  WebView2Loader.dll
  app/
   index.html             the single-file app
   service.py             local service (bundled Python runtime in app/runtime/python/)
  data/                   books, progress, notes, settings, WebView2 storage
  使用说明.md / README.md / LICENSE / THIRD-PARTY-NOTICES.md
```

Requires Windows 10 1809+ / 11 and Microsoft Edge WebView2 Runtime. Nothing is written to the registry, no startup entry is added, and the bundled service exits with the window.

The lightweight zip has `一键启动北风.bat` and `诊断北风.bat` next to a `程序/` folder. Double-clicking the launcher clears download marks, starts the local service and opens the browser; the diagnostic script checks ports, runtime and logs. Downloads from a browser carry `Zone.Identifier` and trigger SmartScreen: clear "Unblock" on the zip's Properties before extracting, or click "More info → Run anyway" on first run.

## Verify

```bash
md5sum 北风V0.1.0-Preview.html
# expected: 822c3431fb6bb9cd26557efceb4c527a
wc -lc 北风V0.1.0-Preview.html
# expected: 61105 lines / 3740685 bytes
```

The repository-root `北风V0.1.0-Preview.html` and `index.html` are byte-identical.

## Build from source

Editable source is in `dev/src/` (template, ten CSS blocks, 192 JS segments, `LAYERS.json`); the build assembles it back into the single file.

```bash
node dev/tool/build.mjs      # src -> master
node dev/tool/deploy.mjs     # master -> the other three copies
node dev/tool/selfcheck.mjs  # rebuild + gates + regression suite
node dev/tool/serve.mjs 8791 # local preview
```

`selfcheck` runs 13 sign-off gates, 18 structural checks in gate-v2 and 149 regression suites. For a faster check, use `node dev/tool/selfcheck.mjs --quick`. See [dev/tool/README.md](dev/tool/README.md) and [dev/docs/ARCHITECTURE.md](dev/docs/ARCHITECTURE.md).

This repository holds source, checks and docs. Downloads live on [Releases](https://github.com/jugu513/beifeng-reader/releases) and [Pages](https://jugu513.github.io/beifeng-reader/); the boundary is documented in `dev/docs/资产边界.md`.

## Limitations

No cloud sync; copy `data/` or export a backup when switching devices. Opening the HTML directly or via the web app loses data when browser storage is cleared; use a launcher or desktop build for regular reading. A ~3.6 MB file takes a moment to parse on slow machines. Online voices need a configured forwarder and credentials, otherwise local voices are used. Shelf lists export as posters only; send books with a light pack. QR handoff needs the same Wi-Fi and an allowed inbound connection. The free Q&A tier is rate-limited, and Q&A can be disabled in settings if you do not want text sent out. Directory mirroring is debounced from the browser, so an abrupt exit can lose the last second or two of changes.

## Feedback

Open a [GitHub Issue](https://github.com/jugu513/beifeng-reader/issues/new) or email **bytelate@163.com** (also reachable from "我的 → 关于 → 联系作者" in the app). Include which build you used, OS and browser version, steps to reproduce and a screenshot if possible.

## Tip jar

If it helps, you can buy me a milk tea.

<img src="docs/assets/收款码.png" alt="WeChat QR" width="200"> <img src="docs/assets/收款码-支付宝.jpg" alt="Alipay QR" width="200">

## License

MIT.
