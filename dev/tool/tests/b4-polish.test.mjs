/* V4-B4 收尾批静态回归：390px 顶栏书名可缩、并发导入忙态、F-19 搜索头封顶口径、
   跨书搜索单本封顶/章号口径、快捷键展示统一走 BF.hotkeys.fmt、repo-boundary 缺 git 文案区分。
   运行态证据见 测试记录/（b4-browser.log、vp-*.png）。 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../patch.mjs';

const SRC = path.join(ROOT, 'src', 'script');
const STY = path.join(ROOT, 'src', 'styles');
const r = (p) => fs.readFileSync(p, 'utf8');
const t = { pass: 0, fail: 0 };
const ok = (name, cond, extra) => {
  if (cond) { t.pass++; console.log('  ✓ ' + name + (extra ? ' — ' + extra : '')); }
  else { t.fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

const css02 = r(path.join(STY, '02.css'));
ok('390px 顶栏：书名允许收缩（flex: 0 1 auto）', /\.topbar #reader-book-title \{ flex: 0 1 auto; \}/.test(css02));
ok('导入忙态样式：body.bf-importing 置灰 + progress 光标', css02.includes('body.bf-importing [data-trigger-import]') && css02.includes('cursor: progress'));

const s047 = r(path.join(SRC, '047.js')), s172 = r(path.join(SRC, '172.js'));
ok('047：_setImporting 唯一写入口（写 __importing + body 类 + aria-disabled）', s047.includes('BF.library._setImporting = function (on)') && s047.includes("document.body.classList.toggle('bf-importing', on)") && s047.includes("setAttribute('aria-disabled', 'true')"));
ok('047：importFiles 重入守卫改走 _setImporting(true) / 取消与 finally 走 _setImporting(false)', s047.includes('if (BF.library.__importing) { BF.noti.warn(\'导入进行中，请稍候\'); return; }\n  BF.library._setImporting(true);') && s047.includes('BF.library._setImporting(false); BF.library._importCtrl = null; return; }') && s047.includes('BF.library._setImporting(false);\n    BF.library._refreshShelves();'));
ok('172：入口点击忙态拦下（不弹选择器）', s172.includes('if (BF.library.__importing) { BF.noti.warn(\'导入进行中，请稍候\'); return; }') && s172.includes("BF.act.run('导入文件'"));

const s075 = r(path.join(SRC, '075.js'));
ok('075：书内搜索封顶头改「已显示 N 处（上限 200，可能更多）」', s075.includes("capped\n              ? ('已显示 ' + _n + ' 处（上限 ' + SEARCH_CAP + '，可能更多）· ' + _order.length + ' 章')") && s075.includes(": ('共 ' + _n + ' 处 · ' + _order.length + ' 章')"));

const s060 = r(path.join(SRC, '060.js'));
ok('060：跨书结果带 capPerBook（与扫描同一上限，不硬编码）', s060.includes('out.capPerBook = capPerBook;') && s060.includes('const _cap = (res && res.capPerBook) || 30;'));
ok('060：单本达上限标注「单本上限 N，可能更多」', s060.includes("' 处' + (_trunc ? '（单本上限 ' + _cap + '，可能更多）' : '')"));
ok('060：总头封顶改「已显示 … 可能更多」', s060.includes("(_anyTrunc ? ('已显示 ' + res.length + ' 处命中（部分书达单本上限 ' + _cap + '，可能更多）') : ('共 ' + res.length + ' 处命中'))"));
ok('060：跨书章号走 chapNo（不再 idx+1）', s060.includes("const _chapLabel = function (bid, idx) { return '第' + BF.library.chapNo(idx, _metaById[bid] || null) + '章'; };") && !/h\.idx \+ 1\) \+ '章/.test(s060));

const s139 = r(path.join(SRC, '139.js')), s146 = r(path.join(SRC, '146.js')), s171 = r(path.join(SRC, '171.js'));
ok('139（快捷键自定义页）显示走 fmt', s139.includes('(BF.hotkeys.fmt && BF.hotkeys.fmt(h.combo)) || (h.combo || \'\').toUpperCase()'));
ok('146（命令/快捷键面板）显示走 fmt', s146.includes('(BF.hotkeys && BF.hotkeys.fmt) ? BF.hotkeys.fmt(k.combo) : k.combo'));
ok('171：fmt 可用（Ctrl/⌘ 口径）', s171.includes("if (p === 'ctrl') return 'Ctrl/⌘';") && s171.includes('fmt: fmtCombo'));

const ssc = r(path.join(ROOT, 'tool', 'selfcheck.mjs'));
ok('selfcheck：boundary 缺 git（exit 2）文案区分「无法核验」且仍计红', ssc.includes("if (rb.code === 2) gateFail('boundary', '无法核验：本机缺 git，无法执行 git ls-files（未判违规，也未判通过）');") && ssc.includes("else if (rb.code !== 0) gateFail('boundary', '存储库与发布资产的边界被破坏');"));
console.log('B4 收尾批（顶栏/导入忙态/搜索头/快捷键/边界文案）：' + t.pass + ' pass / ' + t.fail + ' fail');
process.exit(t.fail ? 1 : 0);
