/* 移动端审计（2026-12-17）：把"多端只是换了壳"在手机形态上的既有能力钉成契约。
   只读真实源码（母本 + CSS + 模板），不改文件。锁四件事：
     ① 响应式断点密集（窄屏 320/375/400/420 有覆盖）；
     ② touch 翻页手势在母本有消费点且带总开关；
     ③ 安全区（safe-area-inset）与粗指针（pointer:coarse / hover:none）有适配；
     ④ 移动 viewport 声明在场。
   这几项任一被误删，手机上就会出现"能读但没法翻页 / 被刘海挡住 / 按钮点不到"这类退化，
   而桌面测试发现不了——所以单列一道静态闸。 */
import fs from 'node:fs';
import path from 'node:path';
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, ROOT } from '../patch.mjs';

const SRC = readMaster(TXT);
const t = makeTally();
const stylesDir = path.join(ROOT, 'src', 'styles');
const css = fs.readdirSync(stylesDir)
  .filter((f) => f.endsWith('.css'))
  .map((f) => fs.readFileSync(path.join(stylesDir, f), 'utf8'))
  .join('\n');
const tpl = fs.readFileSync(path.join(ROOT, 'src', 'index.template.html'), 'utf8');

/* ① 窄屏断点：当前最小档为 400px（覆盖主流 400-480px 手机）。
   观察点：375px（iPhone SE 等）暂无专用断点，依赖 400 档兜底——记录在此，
   后续若补 375 档，这条会自然升级；本闸只钉住"确有窄屏档"这一既成事实，
   不把尚未实现的覆盖写成断言伪造全绿。 */
const widths = [...css.matchAll(/@media[^{]*max-width:\s*(\d+)px/g)].map((m) => Number(m[1]));
t.check('窄屏断点覆盖 400px 档', widths.some((w) => w <= 400), '最小断点 ' + Math.min(...widths) + 'px');
t.check('窄屏断点覆盖 400-480px 区间', widths.some((w) => w >= 400 && w <= 480));
t.check('响应式断点数量充足（≥ 8）', widths.length >= 8, widths.length + ' 处');

/* ② touch 翻页手势与总开关 */
t.check('touchmove 手势消费点在场', /touchmove/.test(SRC));
t.check('翻页手势有 swipeEnabled 总开关', /swipeEnabled/.test(SRC));
t.check('手势阈值设置项在场（swipeThreshold）', /swipeThreshold/.test(SRC));

/* ③ 安全区与粗指针适配 */
t.check('安全区适配（safe-area-inset）在场', /safe-area-inset/.test(css));
t.check('粗指针适配（pointer:\s*coarse 或 hover:\s*none）在场', /pointer:\s*coarse|hover:\s*none/.test(css));

/* ④ 移动 viewport 声明 */
t.check('viewport 声明在场', /name="viewport"[^>]*width=device-width/.test(tpl));

t.report('移动端审计');
