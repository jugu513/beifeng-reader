/* 读书卡片 + 内置示例书（2026-12-25）
   卡片：折行/避头尾纯逻辑（从母本抽 BF.shareCard 真跑）+ 入口接线静态核对；
   示例书：内容/幂等导入/空书架入口接线静态核对。
   真机 Canvas 出图与保存走浏览器验证，这里不假装能替代。 */
import fs from 'node:fs';
import vm from 'node:vm';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT } from '../patch.mjs';

const SRC = readMaster(TXT);
const FULL = fs.readFileSync(TXT, 'utf8');
const t = makeTally();
const T = (n, c, d) => t.check(n, !!c, d);

/* ── 1. BF.shareCard 纯逻辑：折行 + 避头尾 + 截断 + 归一 ── */
const a = SRC.indexOf('BF.shareCard = {');
const b = SRC.indexOf('\n};\n\n/* 选中文字 →', a);
if (a < 0 || b < 0) throw new Error('找不到 BF.shareCard 块');
const box = { BF: {}, console, String, Math, JSON, Date, Array, Object, Number };
vm.createContext(box);
vm.runInContext(SRC.slice(a, b + 3), box, { filename: 'shareCard' });
const SC = box.BF.shareCard;

T('卡片模块存在且尺寸为 1080×1440', SC && SC.W === 1080 && SC.H === 1440, SC && (SC.W + 'x' + SC.H));
const text = '山不在高，有仙则名。水不在深，有龙则灵。斯是陋室，惟吾德馨。';
const lines = SC.wrap(text, 10);
T('折行不丢字（拼接等于归一原文）', lines.join('') === text, lines.join('|'));
T('每行不超过上限+1（避头尾只允许多收一个标点）', lines.every((l) => l.length <= 11), lines.map((l) => l.length).join(','));
T('句读不落行首', lines.slice(1).every((l) => '，。、；：？！》」』】）…—'.indexOf(l.charAt(0)) < 0), lines.join('|'));
T('开引号不孤悬行尾', lines.slice(0, -1).every((l) => '「『【（《'.indexOf(l.charAt(l.length - 1)) < 0), lines.join('|'));
const openQ = SC.wrap('他说：「这是一段很长的引文，用来测试开引号不会孤零零留在上一行。」', 8);
T('开引号留在下一行行首（不悬尾）', openQ.slice(0, -1).every((l) => !/[「『【（《]$/.test(l)), openQ.join('|'));
T('原文换行保留为独立段落', SC.wrap('第一段\n第二段', 20).join('|') === '第一段|第二段');
T('clip 超长加省略号且长度不膨胀', SC.clip('一二三四五六七八九十', 5) === '一二三四…');
T('normalize 折叠空白与连续空行', SC.normalize('  甲  乙 \n\n\n 丙 ') === '甲 乙\n丙');
T('卡片 render 要求 Canvas 2D（缺环境明确抛错，不静默出空白图）', (() => {
  try { SC.render({ quote: '测试' }); return false; }
  catch (e) { return /Canvas 2D|document/.test(String(e && e.message)); }
})());

/* ── 2. 卡片入口接线：选中工具条 → 事件委托 → 渲染 → PNG 落盘 ── */
T('选中工具条含「卡片」按钮', /data-sel="card"[^>]*>卡片</.test(FULL));
T('工具条点击委托分发到 shareSelCard', /act === 'card'\)\s*BF\.reader\.shareSelCard\(\)/.test(SRC));
T('BF.reader.shareSelCard 已定义', /BF\.reader\.shareSelCard = async function/.test(SRC));
T('shareSelCard 打开预览面板，面板内渲染并导出', /BF\.shareCard\.open\(/.test(SRC) && /SC\.render\(/.test(SRC) && /SC\.toBlob\(c\.canvas\)/.test(SRC));
T('支持竖版/方版/横版三种版式', /portrait: \{ key: 'portrait'/.test(SRC) && /square: \{ key: 'square'/.test(SRC) && /wide: \{ key: 'wide'/.test(SRC) && /FORMATS\[o\.format\] \|\| SC\.FORMATS\.portrait/.test(SRC));
T('面板支持复制图片与临时批注', /navigator\.clipboard\.write/.test(SRC) && /ClipboardItem/.test(SRC) && /data-sc-copy/.test(SRC) && /sc-note/.test(SRC));
T('划线条目可生成卡片', /data-card-hl=/.test(FULL) && /BF\.shareCard\.fromHighlight\(/.test(SRC) && /d\.onClick\('\[data-card-hl\]'/.test(SRC));
T('卡片以 image/png 导出并走 BF.download', /'image\/png'/.test(SRC) && /_卡片\.png/.test(SRC) && /BF\.download\(safe \+ '_卡片\.png', blob\)/.test(SRC));
T('命令面板登记 read.card', /id: 'read\.card'/.test(SRC));
T('空选区有明确提示，不产空文件', /先选中正文文字/.test(SRC) && /if \(!t\) \{ BF\.noti\.warn\('先选中正文文字'\); BF\.reader\.hideSel\(\); return false; \}/.test(SRC));
T('卡片页脚自带出处', /jugu513\/beifeng-reader/.test(SRC));
T('卡片页脚有落地页二维码（本地 Canvas 绘制，三种版式各有尺寸）', /LANDING: 'https:\/\/jugu513\.github\.io\/beifeng-reader\/'/.test(SRC) && /drawQR: function/.test(SRC) && /BF\.qr\.toCanvas/.test(SRC) && ['portrait', 'square', 'wide'].every((k) => new RegExp(k + ': \\{[^\\n]*qrSize: \\d+').test(SRC)) && (SRC.match(/SC\.drawQR\(g, qrX, F\.footLineY \+ 10, qrSize, SC\.LANDING\)/g) || []).length === 1);

/* ── 3. 内置示例书：五篇公版古文 + 幂等导入 + 空书架入口 ── */
T('SAMPLE_BOOK 存在且为公版古文五篇', /BF\.library\.SAMPLE_BOOK = \{[\s\S]*?title: '古文小品五篇'/.test(SRC) &&
  ['桃花源记', '陋室铭', '爱莲说', '小石潭记', '记承天寺夜游'].every((x) => SRC.indexOf(x) >= 0));
T('sampleText 由章标题+正文拼成', /BF\.library\.sampleText = function/.test(SRC) && /\.title \+ '\\n' \+ c\.text/.test(SRC));
T('importSample 走既有 importFile（不另开写口）', /BF\.library\.importFile\(file, \{ dupPolicy: 'import' \}\)/.test(SRC));
T('importSample 幂等：已有 sample 书直接打开', /const exist = meta\.find\(function \(b\) \{ return b && b\.sample === 1; \}\)/.test(SRC) && /return \{ status: 'exists', book: exist \}/.test(SRC));
T('importSample 写回书名/作者/sample 标记并刷新书架', /b\.title = SB\.title;[\s\S]{0,120}b\.sample = 1;/.test(SRC) && /render\.afterSample/.test(SRC));
T('空书架空态出现「先读示例书」按钮', /data-read-sample[^>]*>先读示例书</.test(FULL));
T('示例书按钮事件委托已接线（带在途锁）', /d\.onClick\('\[data-read-sample\]'/.test(SRC) && /BF\.act\.run\('导入示例书'/.test(SRC));
T('仅「真无书」空态显示，筛选/搜索为空时不显示', /isEmptyShelf = true/.test(SRC) && /\(isEmptyShelf \? '<button class="btn btn-sm empty-state__act" data-read-sample/.test(SRC));

/* ── 4. PWA 元信息（在线版可添加到主屏幕） ── */
T('模板含 theme-color 与移动端 meta', /name="theme-color" content="#b23a2e"/.test(FULL) && /name="apple-mobile-web-app-capable"/.test(FULL));
T('运行时生成同源 manifest（不落额外文件）', /link\.rel = 'manifest'/.test(SRC) && /application\/manifest\+json/.test(SRC) && /const base = location\.href\.split\('#/.test(SRC) && /const scope = base\.replace/.test(SRC));
T('manifest 含 start_url / scope / standalone / 图标', /start_url: base/.test(SRC) && /scope: scope/.test(SRC) && /display: 'standalone'/.test(SRC) && /image\/svg\+xml/.test(SRC));
T('只在 http(s) 下注入（file:// 不装）', /\^https\?:\$/.test(SRC) && /location\.protocol/.test(SRC));

process.exit(t.report('读书卡片 + 示例书') ? 0 : 1);
