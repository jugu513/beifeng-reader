/* P0/P1 传播与抗压批次（2026-12-25）：
   轻读包 / 阅读报告+书单 / 配方库 / 剪藏书签 / 首启与 extImport / AI 抗限流+Worker 模板 /
   扫码传书（Python + Node 引擎 + 离线二维码）。纯结构 + 关键接线断言，真机行为归浏览器验证。 */
import fs from 'node:fs';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const FULL = fs.readFileSync(TXT, 'utf8');
const rd = (p) => fs.readFileSync(new URL('../../../' + p, import.meta.url), 'utf8');
const t = makeTally();
const T = (n, c, d) => t.check(n, !!c, d);

/* ── 1. 轻读包 ── */
T('exportLightPack 可从 http(s) 抓回自身页面并内嵌', /BF\.library\.exportLightPack = async function/.test(SRC) && /fetch\(location\.href\.split\('#/.test(SRC) && /application\/json/.test(SRC) && /bf-pack/.test(SRC) && /BF\.library\.importLightPack/.test(SRC));
T('file:// 下明确提示不可生成（不静默失败）', /当前为 file:\/\/ 打开，无法抓取页面/.test(SRC));
T('轻读包自带批注与进度，自举调 importLightPack 后撤掉遮罩', /highlights: hls/.test(SRC) && /progressChapter/.test(SRC) && /bf-pack-boot/.test(SRC) && /classList\.remove\("bf-pack-boot"\)/.test(SRC));
T('importLightPack 复用既有入库通道且同 id 书合并批注', /BF\.library\._newBookRecord\(/.test(SRC) && /BF\.library\._writeChapterBody\(/.test(SRC) && /BF\.library\._commitBookToShelf\(/.test(SRC) && /return \{ status: existed \? 'merged' : 'ok'/.test(SRC));
T('轻读包入口：书菜单 + 命令 + 跳过下载模式', /id: 'lightpack'/.test(SRC) && /id: 'read\.lightpack'/.test(SRC) && /skipDownload/.test(SRC) && /BF\.library\._lastPack/.test(SRC));

/* ── 2. 阅读报告 + 书单 ── */
T('shareReport 有 collect / render / open', /BF\.shareReport = \{/.test(SRC) && /collect: function \(period\)/.test(SRC) && /render: function \(data\)/.test(SRC) && /open: function \(period, kind\)/.test(SRC));
T('报告读取本机日账/标注并画柱图与金句', /BF\.store\.lsGet\(K\.DAILY, \{\}\)/.test(SRC) && /data\.bars/.test(SRC) && /本 期 摘 录/.test(SRC) && /drawSeal\(g, W - pad - 88, 1600, 88\)/.test(SRC));
T('报告入口：足迹页按钮 + 命令 + 点击委托', /data-report-open="year"/.test(FULL) && /id: 'stats\.report'/.test(SRC) && /d\.onClick\('\[data-report-open\]'/.test(SRC));
T('书单卡片：collectBookList / renderBookList / 书架按钮 / 命令', /collectBookList: function/.test(SRC) && /renderBookList: function/.test(SRC) && /data-booklist-open/.test(FULL) && /id: 'stats\.booklist'/.test(SRC) && /BF\.shareReport\.openBookList\(\)/.test(SRC));
T('报告面板可切年度/本月/书单并可保存复制', /data-sr-period="year"/.test(SRC) && /data-sr-period="month"/.test(SRC) && /data-sr-kind="booklist"/.test(SRC) && /data-sr-save/.test(SRC) && /data-sr-copy/.test(SRC));
T('年度报告与书架书单页脚均带落地页二维码', /SC\.drawQR\(g, qrX, 1828, qrSize, SC\.LANDING\)/.test(SRC) && /SC\.drawQR\(g, qrX, footY - 36, qrSize, SC\.LANDING\)/.test(SRC) && (SRC.match(/SC\.drawQR\(/g) || []).length === 3);
T('AI 年度寄语仅发统计数字、不含书名正文与摘录，可降级',
  /aiWish: async function/.test(SRC) && /const stat = \{/.test(SRC) &&
  /label: d\.label, minutes: d\.minutes, activeDays: d\.activeDays/.test(SRC) &&
  /streak: d\.streak, best: d\.best, hls: d\.hls, notes: d\.notes, bookCount: d\.bookCount/.test(SRC) &&
  !/stat\.\w*(quote|title|book|text)/.test(SRC) &&
  /BF\.ai\.gateway\.call\(msgs, \{ stream: false/.test(SRC) &&
  /data-sr-wish/.test(SRC) && /shareReport\.aiWish/.test(SRC) && /clearWish: function/.test(SRC));

/* ── 3. 配方库 ── */
T('配方库含三套内置配方（笔记教练 / 文言精读 / 备考划重点）', /BF\.recipes = \{/.test(SRC) && /id: 'note-coach'/.test(SRC) && /id: 'classic'/.test(SRC) && /id: 'exam'/.test(SRC));
T('配方白名单不含密钥/端点/备份路径', /SETTING_KEYS: \[[^\]]*'fontSize'/.test(SRC) && !/SETTING_KEYS: \[[^\]]*(apiKey|aiApiKey|aiBase|backupDir)/.test(SRC));
T('配方可导出/导入并校验 format', /exportCurrent: async function/.test(SRC) && /importText: function/.test(SRC) && /beifeng-recipe/.test(SRC) && /BF\.recipes\.FORMAT/.test(SRC));
T('配方库入口：设置行 + 命令 + 点击委托', /data-open-recipes/.test(SRC) && /id: 'book\.recipes'/.test(SRC) && /d\.onClick\('\[data-open-recipes\]'/.test(SRC));
T('配方面板有套用/导出/导入三键', /data-recipe-apply/.test(SRC) && /data-recipe-export/.test(SRC) && /data-recipe-import/.test(SRC));

/* ── 4. 剪藏 / 书签 / 首启 ── */
T('extImport 默认 true（剪藏入口一级可达）', /extImport:\s*true/.test(SRC));
T('剪藏书签：生成 javascript: 书签并复制', /copyBookmarklet = async function/.test(SRC) && /javascript:\(function\(\)\{window\.open/.test(SRC) && /BF\.copyText\(code\)/.test(SRC));
T('?clip= 启动自举调用 importURL 并清理地址栏', /URLSearchParams\(location\.search/.test(SRC) && /get\('clip'\)/.test(SRC) && /BF\.library\.importURL\(clip\)/.test(SRC) && /history\.replaceState/.test(SRC));
T('首启引导新增「先读示例书」步骤并接线', /data-onboard="sample"/.test(FULL) && /先读示例书/.test(FULL) && /k === 'sample'[\s\S]{0,160}importSample/.test(SRC));

/* ── 5. AI 抗限流 + 远程转发 + Worker 模板 ── */
T('新增硅基流动服务商（免费开源模型）', /id: 'siliconflow'/.test(SRC) && /siliconflow\.cn/.test(SRC));
T('远程转发默认关闭，仅显式允许且 https 才放行', /aiProxyRemote: false/.test(SRC) && /function _remoteOk\(base\)/.test(SRC) && /BF\.settings\.get\('aiProxyRemote'\) === true/.test(SRC) && /https:/.test(SRC));
T('带 query 的转发地址用 & 拼 to（保留 token）', /base\.indexOf\('\?'\) >= 0 \? '&' : '\/\?'/.test(SRC));
T('429 最终限流有专用提示（带「去设置」动作，节流 60s）', /_rateLimitNotice\(\)/.test(SRC) && /触发限流（429）/.test(SRC) && /60000/.test(SRC) && /action: \{ label: '去设置'/.test(SRC));
T('Worker 模板只在白名单内转发、支持 TOKEN、限制 POST', /BF\.ai\.WORKER_TEMPLATE = `/.test(SRC) && /const ALLOW = \[/.test(SRC) && /const TOKEN = ''/.test(SRC) && /req\.method !== 'POST'/.test(SRC) && /spark-api-open\.xf-yun\.com/.test(SRC));
T('Worker 模板可导出 + 设置里可导出', /BF\.ai\.exportWorker = async function/.test(SRC) && /data-ai-export-worker/.test(SRC) && /d\.onClick\('\[data-ai-export-worker\]'/.test(SRC));
T('设置页含换密钥引导与远程转发开关', /限流时换用自己的密钥/.test(SRC) && /自建远程转发/.test(SRC) && /platform\.deepseek\.com\/api_keys/.test(SRC) && /aiProxyRemote/.test(SRC));

/* ── 6. 扫码传书 ── */
T('离线二维码：内嵌生成器 + BF.qr', /qrcode-generator 2\.0\.4/.test(SRC) && /var __qrgen=/.test(SRC) && /BF\.qr = \{/.test(SRC) && /toDataURL: function/.test(SRC));
T('BF.ctl 暴露 transfer 并 POST /api/ctl/transfer', /async function transfer\(payload\)/.test(SRC) && /\/api\/ctl\/transfer/.test(SRC) && /transfer: transfer/.test(SRC));
T('openTransfer 走轻读包 + ctl.transfer 并渲染二维码面板', /BF\.library\.openTransfer = async function/.test(SRC) && /exportLightPack\(bookId, \{ skipDownload: true \}\)/.test(SRC) && /BF\.ctl\.transfer\(/.test(SRC) && /BF\.qr\.toDataURL/.test(SRC) && /xfer-qr/.test(SRC));
T('传书入口：书菜单 + 命令', /id: 'transfer'/.test(SRC) && /id: 'read\.transfer'/.test(SRC) && /openTransfer/.test(SRC));
const py = rd('北风服务.py'), bat = rd('启动北风.bat'), sh = rd('启动北风.sh');
T('Python 服务有临时局域网只读传书服务（token + 15 分钟过期）', /\/api\/ctl\/transfer/.test(py) && /class _XferHandler/.test(py) && /ThreadingHTTPServer\(\('0\.0\.0\.0', 0\), _XferHandler\)/.test(py) && /> 900/.test(py) && /os\.urandom\(6\)\.hex\(\)/.test(py));
T('Node 引擎同样支持 /api/ctl/transfer', /url === '\/api\/ctl\/transfer'/.test(bat) && /xferStart\(/.test(bat) && /s\.listen\(0, '0\.0\.0\.0'/.test(bat) && /lanIpOf/.test(bat));
T('启动北风.sh 的 Python 内嵌块同步含 transfer', /\/api\/ctl\/transfer/.test(sh) && /class _XferHandler/.test(sh));

process.exit(t.report('P0/P1 传播批次') ? 0 : 1);
