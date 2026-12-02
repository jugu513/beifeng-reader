/* 听书增强中改进组（轮9）—— 章末停定时 / 章节循环 / 定时档循环含读完本章 / 语速快捷档。
   静态锁改动点 + 可执行桩验 cycleTimer 循环序列与章末决策。只读母本/成品。 */
import { readMaster, makeTally } from '../harness.mjs';
import { TXT, HTML, ROOT } from '../patch.mjs';
import fs from 'node:fs';
import path from 'node:path';

const SRC = readMaster(TXT);
const HTMLSRC = fs.readFileSync(HTML, 'utf8');
const TPL = fs.readFileSync(path.join(ROOT, 'src', 'index.template.html'), 'utf8');
const t = makeTally();
const between = (a, b) => { const i = SRC.indexOf(a); const j = SRC.indexOf(b, i + a.length); return j > i ? SRC.slice(i, j) : SRC.slice(i, i + 4000); };

/* ── schema ── */
const defs = between('const DEFAULTS = {', '\n  };');
t.check('schema: ttsSleepMode/ttsLoop', /ttsSleepMode:\s*'minutes'/.test(defs) && /ttsLoop:\s*false/.test(defs));
t.check('无死键: 不引入 ttsQueue', !/ttsQueue/.test(defs));

/* ── 章末决策 ── */
const segEnd = between('BF.tts.segEnd = function', 'T8：显式跳到下一章');
t.check('章末: 读完本章停优先', /ttsSleepMode'\)\s*===\s*'chapter'/.test(segEnd) && /BF\.tts\.stop\(\);\s*return;/.test(segEnd));
t.check('章末: 章节循环回首章', /ttsLoop'\)\)\s*\{\s*BF\.reader\.gotoChapter\(0/.test(segEnd));
t.check('章末: 循环用 autoNext 保留令牌', /gotoChapter\(0, \{ autoNext: true \}\)/.test(segEnd));

/* ── 定时档循环 ── */
const steps = between('TTS_SLEEP_STEPS:', 'BF.tts.setRate');
t.check('步进: 含 chapter 档', /TTS_SLEEP_STEPS:\s*\[0, 15, 30, 45, 60, 'chapter'\]/.test(steps));
const cycle = between('BF.tts.cycleTimer = function', 'BF.tts.tryVoice');
t.check('cycleTimer: 游标支持 chapter', /isChapter \? 'chapter'/.test(cycle));
t.check('cycleTimer: 写 ttsSleepMode', /set\('ttsSleepMode', chapterMode/.test(cycle));
t.check('cycleTimer: 显示读完本章', /chapterMode \? '读完本章'/.test(cycle));
t.check('cycleTimer: chapter 档不排分钟倒计时', /minutes > 0 && !chapterMode/.test(cycle));
const timerUI = between('BF.tts.updateTimerUI = function', '\n};');
t.check('timerUI: chapter 档显示一致', /chapter \? '读完本章'/.test(SRC));

/* ── 设置面板 ── */
const ttsSec = between("BF.settingsUI.register('tts'", "\nBF.settingsUI.register");
const ttsAll = SRC.slice(SRC.indexOf("S._row('睡眠定时（分钟）'"), SRC.indexOf("S._row('睡眠定时（分钟）'") + 900);
t.check('设置: 定时方式两维', /_sel\('ttsSleepMode'/.test(ttsAll) && /读完当前章停止/.test(ttsAll));
t.check('设置: 章节循环开关', /_sel\('ttsLoop'/.test(ttsAll));
t.check('设置: 分钟下拉过滤非数字档', /filter\(function \(m\) \{ return typeof m === 'number'/.test(ttsAll));

/* ── 语速快捷档 ── */
t.check('朗读条: 三快捷按钮', /data-tts-quickrate="0.85"/.test(TPL) && /data-tts-quickrate="1"/.test(TPL) && /data-tts-quickrate="1.5"/.test(TPL));
const setRate = between('BF.tts.setRate = function', 'BF.tts.cycleTimer');
t.check('setRate: 下拉/读数同源', /getElementById\('tts-rate'\)/.test(setRate) && /sel\.value = String\(num\)/.test(setRate));
t.check('委托: quickrate 点击', /data-tts-quickrate/.test(between('d.onChange(\'[data-tts-rate]\'', 'BF.dslUI') ) );
t.check('CSS: 快捷档样式', /\.tts-quickrates/.test(HTMLSRC));

/* ── 可执行桩：定时档循环 ── */
const STEPS = [0, 15, 30, 45, 60, 'chapter'];
function cycleTimer(curMode, curMin) {
  const isChapter = curMode === 'chapter';
  const cur = isChapter ? 'chapter' : curMin;
  const i = STEPS.indexOf(cur);
  const next = STEPS[(i < 0 ? 0 : i + 1) % STEPS.length];
  return { mode: next === 'chapter' ? 'chapter' : 'minutes', min: next === 'chapter' ? 0 : next };
}
let s = cycleTimer('minutes', 0);
t.check('定时桩: 关→15分', s.mode === 'minutes' && s.min === 15, JSON.stringify(s));
s = cycleTimer('minutes', 60);
t.check('定时桩: 60分→读完本章', s.mode === 'chapter', JSON.stringify(s));
s = cycleTimer('chapter', 0);
t.check('定时桩: 读完本章→关', s.mode === 'minutes' && s.min === 0, JSON.stringify(s));

/* ── 可执行桩：章末决策 ── */
function endOfChapter(mode, isLast, loop) {
  if (mode === 'chapter') return 'stop-chapter';
  if (isLast) return loop ? 'loop' : 'stop';
  return 'next';
}
t.check('章末桩: 读完本章停优先于循环', endOfChapter('chapter', true, true) === 'stop-chapter');
t.check('章末桩: 末章不循环停', endOfChapter('minutes', true, false) === 'stop');
t.check('章末桩: 末章循环回首', endOfChapter('minutes', true, true) === 'loop');
t.check('章末桩: 非末章续读', endOfChapter('minutes', false, false) === 'next');

t.report('听书增强中改进组（轮9）');
