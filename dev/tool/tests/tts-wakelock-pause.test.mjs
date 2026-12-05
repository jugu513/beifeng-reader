/* 听书常亮锁：暂停释放、续播补回、停止释放（回归）。 */
import { makeTally } from '../harness.mjs';
import { ROOT } from '../patch.mjs';
import fs from 'node:fs';
const t = makeTally();
const s098 = fs.readFileSync(ROOT + '/src/script/098.js', 'utf8');
const s100 = fs.readFileSync(ROOT + '/src/script/100.js', 'utf8');
const s094 = fs.readFileSync(ROOT + '/src/script/094.js', 'utf8');

/* 从 pause 函数体切出来，确认暂停释放锁 */
const pauseBody = s098.slice(s098.indexOf('BF.tts.pause = function'), s098.indexOf('BF.tts.resume = function'));
t.check('pause 释放常亮锁', /BF\.tts\.wakeLockRelease\(\)/.test(pauseBody));
t.check('pause 仍置 playing=false', /state\.playing = false/.test(pauseBody));

/* resume 的两个原地恢复分支都要补回锁；走 start 的分支由 start 自己申请 */
const resumeBody = s098.slice(s098.indexOf('BF.tts.resume = function'), s098.indexOf('BF.tts.toggle = function'));
const wakeInResume = (resumeBody.match(/BF\.tts\.wakeLock\(\)/g) || []).length;
t.check('resume 两处原地恢复补回锁', wakeInResume >= 2, 'wakeLock 调用数 ' + wakeInResume);
t.check('resume 走 start 的分支仍在', /BF\.tts\.start\(\{ from:/.test(resumeBody));

/* stop 仍释放（防回归） */
const stopBody = s098.slice(s098.indexOf('BF.tts.stop = function'));
t.check('stop 释放常亮锁', /BF\.tts\.wakeLockRelease\(\)/.test(stopBody.slice(0, 2000)));

/* start 申请锁（原机制在，没被这次改动破坏） */
t.check('start 申请常亮锁', /BF\.tts\.wakeLock\(\)/.test(s094));

/* wakeLock 实现本身的并发防护与释放监听仍在 */
t.check('wakeLock 并发占位防护', /st\._wakePending/.test(s100) && /st\._wakeLock/.test(s100));
t.check('wakeLock release 监听重申请', /addEventListener\('release'/.test(s100));
t.check('wakeLock 私密错误不刷日志', /NotAllowedError/.test(s100));

t.report('听书常亮锁暂停释放');
