import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../patch.mjs';
import { makeTally } from '../harness.mjs';

const src = fs.readFileSync(path.join(ROOT, '..', '启动北风.bat'), 'utf8');
const t = makeTally();
const guarded = (exe, probe) => new RegExp('where ' + exe + '[^\\r\\n]*\\r?\\nif not errorlevel 1 \\(\\r?\\n\\s*' + probe.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(src);

t.check('py 真探测前先确认命令存在', guarded('py', 'py -3 -c'));
t.check('python 真探测前先确认命令存在', guarded('python', 'python -c'));
t.check('node 真探测前先确认命令存在', guarded('node', 'node -e'));

const psPrefixes = Array.from(src.matchAll(/\$l\.Prefixes\.Add\("http:\/\/([^"]+)"/g), m => m[1]);
t.check('三引擎都只登记 IPv4 回环地址', src.includes('--bind 127.0.0.1') && src.includes("server.listen(port, '127.0.0.1'") && psPrefixes.length === 1 && psPrefixes[0] === '127.0.0.1:$Port/', JSON.stringify(psPrefixes));
process.exit(t.report('启动器引擎探测') ? 0 : 1);
