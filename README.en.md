# Beifeng

> Offline Chinese reader, shipped as one ~3.6 MB HTML file.

Single HTML / lightweight launcher / native Windows desktop app · no sign-up · works offline

Beifeng (北风, "north wind") puts a bookshelf, reader, notes, read-aloud, reading cards, yearly reading reports and AI study tools into one ~3.6 MB HTML file (about 60k lines, zero runtime dependencies). Copy it to a USB stick, send it to a friend, double-click to read. No CDN, no external service. Two Windows desktop builds wrap the same file in a standalone Electron window: an installer and a portable zip. Books, progress, highlights and notes stay on your device by default; there is no built-in server address and no outbound path for your book text.

[中文说明](README.md) · [One-page intro](docs/landing/index.html) · [Live demo](https://jugu513.github.io/beifeng-reader/)

![Reader](docs/screenshots/01-reader.webp)

## Reading cards, reports and sharing

Select a sentence to render a cinnabar-sealed reading card locally; at year's end, turn your on-device reading log into a yearly reading report. Images are generated on your machine — never uploaded.

| Reading cards · three layouts | Yearly / monthly reading report |
|---|---|
| ![Reading card](docs/screenshots/12-card.webp) | ![Reading report](docs/screenshots/13-report.webp) |

![Beifeng feature tour](docs/screenshots/demo.gif)

## Quick start

| Way to open | Link |
|---|---|
| Web app | [Open it online](https://jugu513.github.io/beifeng-reader/); on an empty shelf, click "先读示例书" (read the sample book) |
| Windows native desktop | [Portable zip](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Desktop-Portable.zip), unzip and double-click `北风.exe` (~110 MB); or [installer](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Desktop-Setup.exe) (~81 MB), standalone Electron window, no browser needed |
| Windows lightweight portable | [`V0.1.0-Preview-Windows-Green-Portable.zip`](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-Windows-Green-Portable.zip), unzip and double-click `一键启动北风.bat` (bundled Python runtime, 12 MB) |
| Single file | [`北风V0.1.0-Preview.html`](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview.html) (also published as `V0.1.0-Preview.html`), open it in any modern browser |
| macOS / Linux | [`V0.1.0-Preview-macOS-Linux-Green-Portable.zip`](https://github.com/jugu513/beifeng-reader/releases/latest/download/V0.1.0-Preview-macOS-Linux-Green-Portable.zip), unzip, then `chmod +x 启动北风.sh && ./启动北风.sh` |

Drag a book onto the window to start reading. Select a sentence to highlight it, ask about it, or click "卡片" to render a reading card with the book title and a cinnabar seal.

## Quick check

| Check | Steps | Result |
|---|---|---|
| Open & keep books | On the web app's empty shelf click "先读示例书", then drag in a local txt / epub | Reads fine, progress saved locally |
| Reading card | Select a sentence, click "卡片" | Three layouts, save as PNG, no network |
| Reading report | Footprints page → "生成阅读报告", switch to yearly / monthly | Local numbers rendered to an image; "生成 AI 寄语" is optional, skip it to stay offline |
| Read-aloud | Select a sentence, start reading | Local voice first; online voices need a forwarder and your own credentials |
| QR handoff | Open via a launcher or desktop build, click "扫码传书" in a book | Same Wi-Fi, phone scans to continue; link expires in 15 min. On the web app use "生成轻读包" instead |

For regular use, prefer a launcher or the desktop build: data is mirrored to `data/` beside the app and survives clearing browser storage.

## What's new in V0.1.0-Preview

- **Reading cards, three layouts** — portrait 3:4, square 1:1, wide 16:9. Add a note, copy the image or save a PNG; render straight from a highlight entry. Rendered locally with Canvas.
- **Light pack** — export a book with its highlights, notes and reading progress as one HTML file. The recipient double-clicks it, reads it in the same app, and annotations merge when the book id matches.
- **Reading reports & shelf list** — yearly and monthly 1080×1920 posters (time read, active days, streaks, highlights and excerpts), plus a shelf-list poster. Every number comes from local reading records. Optionally click "生成 AI 寄语" (Generate AI note) to append a short note written by the built-in free model from **only aggregate numbers** (reading time, days, streaks, highlights and book count). No book titles, text or excerpts are sent; skip the button and the report stays fully local.
- **QR handoff to your phone** — on the same Wi-Fi, generate a 15-minute temporary link and QR code so your phone opens the book and notes in its browser.
- **Clip bookmarklet & Android share target** — send any web page to Beifeng with `?clip=<url>`; the web app also registers `share_target` so the Android share sheet can hand links to it.
- **PWA offline** — embedded 192/512 icons in the manifest, a service worker caching the shell; reload after going offline still opens the app.
- **Recipe library** — three built-in recipes (reading notes, classical Chinese, exam prep) that apply prompt presets and reading preferences; export/import as a recipe file. Credentials, endpoints and backup paths are not included.
- **Rate-limit handling** — clear 429 guidance to switch to your own key, a new SiliconFlow provider with free open models, and an exportable Cloudflare Worker template for a self-hosted forwarder.
- **First-run polish** — four-step onboarding, sample book on the empty shelf, and the new sharing tools reachable from Settings.

## How it compares

These tools cover different needs. Beifeng focuses on one thing: one file you can hand to a friend, with data kept locally.

| | Beifeng | WeRead | Calibre | Koodo Reader |
|---|---|---|---|---|
| Install | Single HTML, double-click | App / mini-program | Desktop install | Desktop / web |
| Offline reading | Yes, offline-first | Needs network | Yes | Yes |
| Data ownership | Local files / `data/`, copy away | Cloud account | Local library | Local + optional cloud |
| Send to a friend | One file or light pack | Friend needs the app | Friend installs Calibre | Friend installs Koodo |
| Built-in free AI | Yes, works out of the box | Paid / membership | None | Bring your own key |
| Reading cards / reports | Built in, local | Partial sharing | None | None |
| Price / license | Free · MIT | Free + paid · closed | Free · open source | Free · open source |

## Features

- **Bookshelf** — import TXT, EPUB, PDF, MOBI, AZW3, PDB, PRC, DOCX, ODT, HTML, FB2, Markdown, RTF, CBZ. EPUB keeps its table of contents; DOCX/ODT/HTML/FB2/Markdown split by headings; PDF/MOBI extract text; CBZ becomes page images.
- **Reader** — paginated or scrolling, font size, line height, margins, light / dark / paper / eye-care themes, accent colours, vertical text, grayscale mode.
- **Notes** — highlights, margin notes, bookmarks, vocabulary, statistics and review.
- **Sharing** — reading cards, yearly/monthly reports, shelf-list posters, light packs, QR handoff, clip bookmarklet.
- **Read aloud** — local browser voices plus optional online voices; speed, voice, sleep timer, word-by-word highlight.
- **Study tools** — built-in free tier out of the box; select text to ask, summarise or synthesise. Bring any OpenAI-compatible endpoint with multiple saved providers, or your own provider key. Also includes an AI assistant with local tools (search, jump chapters, take notes, change settings).
- **Workbench** — overview, storage usage, backup records, environment and advanced tools.
- **Recipe library & DSL terminal** — reusable prompt + preference recipes; an in-app terminal for advanced operations.
- **Two interface styles** — classic and a print-editorial "GAZETTE" layout, switchable at runtime.
- **Offline & local data** — the launcher starts a loopback-only service with a same-origin AI proxy, mirrors data into `data/`, and can restore the browser store after a cache clear.

## Privacy and data

- Books, progress, highlights, notes and settings live locally. With the launcher, the whole store is snapshotted to `data/snapshot.json`; it can be moved with `BEIFENG_DATA_DIR` or `data-dir.txt`.
- No analytics, no crash reporting, no hidden requests. Without question-answering, the text of a book never leaves the machine.
- Question-answering sends only the excerpt you choose to the provider you configure. Free-tier availability is rate-limited by the provider; when unavailable, reading, notes and read-aloud keep working.
- Opening the HTML directly via `file://` works, but all local file pages share one storage origin. Use a launcher for a private data folder and a loopback service.

## Downloads

| Platform | Asset | Notes |
|---|---|---|
| Windows, native desktop portable | `V0.1.0-Preview-Windows-Desktop-Portable.zip` | Unzip and double-click `北风.exe`; bundles Chromium (~110 MB), no registry writes, data in `data/` beside the exe |
| Windows, native desktop installer | `V0.1.0-Preview-Windows-Desktop-Setup.exe` | Standalone Electron window; bundles Chromium (~81 MB), no browser or Python needed; data in `%LOCALAPPDATA%\北风` |
| Windows, lightweight portable (recommended) | `V0.1.0-Preview-Windows-Green-Portable.zip` | Portable, bundled Python runtime, no registry writes (12 MB) |
| Windows | `V0.1.0-Preview-Windows-Setup.exe` | Lightweight launcher installer to `%LOCALAPPDATA%\北风\` (1 MB) |
| macOS / Linux | `V0.1.0-Preview-macOS-Linux-Green-Portable.zip` | Portable, zero dependencies beyond system `python3` |
| Any OS | `V0.1.0-Preview.html` | The single-file app; data stays in the browser |

All packages embed the same `北风V0.1.0-Preview.html`. The native desktop build ships for Windows only for now.

## Verify your download

```bash
md5sum 北风V0.1.0-Preview.html
# expected: 7fb565478a2fb95c5bdac3f2210b4953
wc -lc 北风V0.1.0-Preview.html
# expected: 60157 lines / 3691667 bytes
```

On Windows, double-click `校验文件.bat`; it compares the file against the official MD5. The repository-root `北风V0.1.0-Preview.html` and `index.html` are byte-identical.

## Build from source

To continue developing offline without cloning, download [`beifeng-full-project-0.1.0-preview.zip`](https://github.com/jugu513/beifeng-reader/releases/latest/download/beifeng-full-project-0.1.0-preview.zip) from Releases (full project with `.git` history, source, tools and tests), or [`beifeng-source-delivery-0.1.0-preview.zip`](https://github.com/jugu513/beifeng-reader/releases/latest/download/beifeng-source-delivery-0.1.0-preview.zip) for source without `.git`.

The editable source is `dev/src/` (template, ten CSS blocks, 192 JS segments, plus `LAYERS.json`). Tools are read-only checks and builders.

```bash
node dev/tool/build.mjs      # dev/src -> dev/北风V0.1.0-Preview.txt (master)
node dev/tool/deploy.mjs     # master -> dev twin + root HTML + index.html
node dev/tool/gate-v2.mjs    # 18 structural gates
node dev/tool/selfcheck.mjs  # rebuild + gates + full regression suite
```

`sw.js` sits next to `index.html` on GitHub Pages for PWA install/offline support. The launchers only serve the single HTML file; PWA features degrade harmlessly there.

## Limitations

- Data is local by default; there is no cloud sync. Move devices by copying `data/` or exporting/importing a backup.
- Clearing browser storage loses data when opened directly or via the web app (no directory mirror). Launchers restore from `data/` if the browser store is empty.
- The first paint parses a ~3.6 MB file and can take a moment on slow devices.
- Online TTS voices need a configured forwarder/credentials; otherwise local voices are used.
- QR handoff requires both devices on the same Wi-Fi and inbound connections allowed by the OS firewall; links expire after 15 minutes.
- The shelf list is export-only as a poster; to hand a book to someone, use a light pack or a share link.
- The free tier is provided by a third party and can be rate-limited; question-answering sends the selected excerpt to the chosen provider.

## Feedback and known issues

Common questions:

- Double-clicking the HTML or using the web app: data lives only in that browser's storage, so clearing it loses books and notes. Use a launcher to mirror data into `data/` beside the app.
- QR handoff: needs a launcher running the local service, both devices on the same Wi-Fi, and inbound connections allowed by the OS firewall. The web app has no QR handoff entry — use "生成轻读包" to send a book instead.
- Online voices / online AI: need a forwarder and your own credentials; otherwise local voices are used. The free AI tier is rate-limited by its provider and can be disabled in settings.
- Shelf list: export-only as a poster, no import. To hand a book to someone, use a light pack or a share link.

Bugs and ideas: open a [GitHub Issue](https://github.com/jugu513/beifeng-reader/issues/new) with (1) which package, OS and browser version, (2) steps to reproduce or a screenshot, and (3) whether you launched via a launcher (affects data directory and local service). Or email **bytelate@163.com**; the app's "我的 → 关于 → 联系作者" opens the same address.

## License

MIT. Use it, fork it, ship it — just keep the attribution. Embedded third-party notices are in `THIRD-PARTY-NOTICES.md`.
