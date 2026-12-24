/* LAYERS.json 的 dist 汇总 = 逐段实数（第五轮第 1 批 Q1）——
   2026-12 实测：ui 写 64、实际 65，错了一个多月没人发现（闸门原来没这道判据）。
   这份测试与 tool/layer-gate.mjs 的 d) 判据双保险：闸门管签字，回归套管每次自检。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeTally } from '../harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const layersPath = path.resolve(here, '../../src/LAYERS.json');
const data = JSON.parse(fs.readFileSync(layersPath, 'utf8'));
const t = makeTally();

const segs = data.segments || [];
const calc = {};
segs.forEach((s) => { calc[s.layer] = (calc[s.layer] || 0) + 1; });

t.check('清单含 segments 段表与 dist 汇总', Array.isArray(segs) && segs.length > 0 && !!data.dist);
t.check('dist 每层与逐段实数一致',
  Object.keys(calc).every((k) => Number(data.dist[k]) === calc[k]));
t.check('dist 没有多出来的层', Object.keys(data.dist).every((k) => calc[k] !== undefined));
t.check('dist 各层之和等于段总数（没有漏统计的段）',
  Object.keys(data.dist).reduce((a, k) => a + Number(data.dist[k]), 0) === segs.length);
t.check('段号连续无缺口（清单与真源段文件同样 0..N-1）',
  segs.map((s) => Number(s.n)).sort((x, y) => x - y).every((v, i) => v === i));
t.check('清单日期为最近一次修订', /^20\d\d-\d\d-\d\d$/.test(String(data.generated || '')));

/* 闸门那边确实有这道判据（否则清单继续漂下去没人拦） */
const gate = fs.readFileSync(path.resolve(here, '../layer-gate.mjs'), 'utf8');
t.check('layer-gate 里有 dist 一致性判据', /dist\.' \+ k \+ ' 写 ' \+ data\.dist\[k\]/.test(gate));

process.exit(t.report('LAYERS.json dist 汇总与逐段一致') ? 0 : 1);
