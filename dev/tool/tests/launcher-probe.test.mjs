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
/* P0：三引擎都升级为带数据 API 的服务，各自独立的回环绑定：
   Python ThreadingHTTPServer(('127.0.0.1',PORT)) / Node listen(port,'127.0.0.1') / PS Prefixes.Add。 */
const pyBind = /ThreadingHTTPServer\(\('127\.0\.0\.1',\s*PORT\)/.test(src);
const nodeBind = src.includes("server.listen(port, '127.0.0.1'");
t.check('三引擎都只登记 IPv4 回环地址', pyBind && nodeBind && psPrefixes.length === 1 && psPrefixes[0] === '127.0.0.1:$Port/',
  'py=' + pyBind + ' node=' + nodeBind + ' ps=' + JSON.stringify(psPrefixes));
/* P0 数据 API 契约在三引擎里都在场 */
t.check('三引擎都实现了 /api/boot 数据握手', (src.match(/\/api\/boot/g) || []).length >= 3);
t.check('三引擎都实现了 /api/data 读写删', (src.match(/\/api\/data\//g) || []).length >= 6);
process.exit(t.report('启动器引擎探测') ? 0 : 1);
