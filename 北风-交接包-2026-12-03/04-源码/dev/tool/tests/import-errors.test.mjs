/* 导入静默吞错可见化回归 —— FSA getFile 失败不再静默、失败汇总对症建议。
   静态核对文本 + 行为桩验证「部分/全部取文件失败」有可见提示。 */
import { readMaster } from '../harness.mjs';
import { TXT } from '../patch.mjs';
import vm from 'node:vm';

const SRC = readMaster(TXT);
let pass = 0, fail = 0;
const T = (n, c, d) => { if (c) { pass++; } else { fail++; console.log('  FAIL ' + n + (d ? ' :: ' + d : '')); } };

/* 静态：getFile catch 不再空吞 */
const pick = SRC.slice(SRC.indexOf('BF.library.pickAndImport'), SRC.indexOf('BF.library.importFiles ='));
T('getFile 失败被计数并留痕', /dropped\+\+; BF\.err\.report\('fsa\.getFile'/.test(pick));
T('全部取文件失败有可见提示', /个文件都读取失败/.test(pick));
T('部分取文件失败有可见提示', /个文件读取失败（可能被移动/.test(pick));
T('getFile catch 不再是空吞', !/catch \(e\) \{\} \}/.test(pick));

/* 静态：导入整体抛错补提示（轮7 单本/批量统一走 importFiles，文案由「批量导入中断」
   改为通用的「导入中断」，覆盖两条通道，不是回退） */
T('导入整体抛错补可见提示', /导入中断：/.test(pick));

/* 静态：失败汇总对症建议（按原因分类，而非一律兜编码） */
const impFiles = SRC.slice(SRC.indexOf('BF.library.importFiles ='), SRC.indexOf('/* 书 id 的唯一生成入口'));
T('收集首条失败原因', /fails\._why = _msg/.test(impFiles));
T('DRM 对症建议', /drm\|加密\|授权/.test(impFiles));
T('损坏文件对症建议', /zip\|epub\|docx\|损坏/.test(impFiles));
T('编码对症建议保留但非唯一', /编码\|乱码\|utf\|decode/.test(impFiles));
T('大小对症建议', /大小\|上限\|too large/.test(impFiles));

/* 行为桩：模拟 pickAndImport 的取文件循环，验证 dropped 分支出声 */
function runPick(handles, noti, err) {
  const files = [];
  let dropped = 0;
  for (const h of handles) {
    try { files.push(h.getFile()); }
    catch (e) { dropped++; err.report('fsa.getFile', e); }
  }
  if (!files.length) {
    if (dropped) noti.warn('选中的 ' + dropped + ' 个文件都读取失败，没有可导入的文件');
    return { files, dropped };
  }
  if (dropped) noti.warn('有 ' + dropped + ' 个文件读取失败，已跳过');
  return { files, dropped };
}
const warns = [], errs = [];
const noti = { warn: (m) => warns.push(m) }, err = { report: (w, e) => errs.push(w) };
let r = runPick([{ getFile: () => ({ name: 'a.txt' }) }, { getFile: () => { throw new Error('gone'); } }], noti, err);
T('部分失败：1 本书仍导入', r.files.length === 1 && r.dropped === 1);
T('部分失败：有可见提示', warns.length === 1 && warns[0].includes('1 个文件读取失败'));
T('部分失败：留痕', errs.length === 1);

warns.length = 0; errs.length = 0;
r = runPick([{ getFile: () => { throw new Error('gone'); } }], noti, err);
T('全部失败：0 本导入', r.files.length === 0 && r.dropped === 1);
T('全部失败：有可见提示', warns.length === 1 && warns[0].includes('都读取失败'));

console.log('=== 导入错误可见化（轮4）: ' + pass + ' pass / ' + fail + ' fail ===');
process.exit(fail ? 1 : 0);
