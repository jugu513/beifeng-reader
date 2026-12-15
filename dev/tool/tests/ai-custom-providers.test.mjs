/* 自定义服务商 CRUD 回归：创建/编辑/删除多个自定义 OpenAI 兼容服务商，
   并能注入 PROVIDERS 供 currentProvider/网关使用。先红后绿，纯逻辑不触网。
   从母本抽 BF.ai.customProviders 模块，在 vm 里配假 settings 跑。 */
/* 母本路径从 patch.mjs 的 PKG 派生，不写死版本串（C 组判定）。
   regress-gate 以 cwd=dev/ 运行本文件，故相对路径基准是 dev/ 目录。
   2026-12-15 副本层收敛后母本唯一（原先默认指向 work/ 副本，该目录已移除）。 */
import vm from 'node:vm';
import { PKG } from '../patch.mjs';
import { readMaster, makeTally } from '../harness.mjs';

const MASTER = process.argv[2] || (PKG + '.txt');
const src = readMaster(MASTER);
const { check, report } = makeTally();

/* 假 settings：内存 Map，模拟 get/set/patch */
function makeSettings(initial) {
  const m = Object.assign({}, initial || {});
  return {
    get: (k) => m[k],
    set: (k, v) => { m[k] = v; },
    patch: (p) => { Object.assign(m, p); },
    num: (k, d) => (typeof m[k] === 'number' ? m[k] : d),
    _map: m,
  };
}

function load() {
  const a = src.indexOf('BF.ai.customProviders = (function');
  if (a < 0) return null;
  /* 找模块结束：以 ";})();" 之后最近的换行为界 */
  const b = src.indexOf('\n})();', a);
  if (b < 0) return null;
  const code = src.slice(a, b + 6);
  const settings = makeSettings({ aiCustomProviders: [] });
  const BF = { ai: { PROVIDERS: [] }, settings, store: { K: { SETTINGS: 'settings' } } };
  const sb = Object.assign({ BF, console, JSON, Math, Object, Array, String, Number, Date }, { BF });
  vm.createContext(sb);
  vm.runInContext(code, sb, { filename: 'customProviders' });
  return { M: sb.BF.ai.customProviders, BF, settings };
}

const L = load();
check('存在 BF.ai.customProviders 模块', !!L && !!L.M && typeof L.M.add === 'function');

if (L && L.M) {
  const M = L.M;
  /* 1. 空列表 */
  check('初始为空', M.all().length === 0);

  /* 2. 创建一个自定义服务商 */
  const p1 = M.add({ name: '我的中转', base: 'https://api.my.com/v1', key: 'sk-test', model: 'deepseek-chat', tools: true, note: '测试' });
  check('add 返回带 id 的项', !!p1 && !!p1.id);
  check('add 后列表 1 项', M.all().length === 1);
  check('add 落进 settings.aiCustomProviders', L.settings.get('aiCustomProviders').length === 1);

  /* 3. 再建一个 */
  const p2 = M.add({ name: '本地 Ollama', base: 'http://127.0.0.1:11434/v1', key: '', model: 'qwen2.5', tools: false });
  check('add 第二项后列表 2 项', M.all().length === 2);
  check('id 不重复', p1.id !== p2.id);

  /* 4. 注入 PROVIDERS：每条转成 OpenAI 兼容形状 */
  const injected = M.injected();
  check('injected 输出 2 条', injected.length === 2);
  check('注入项 id 带前缀 cust_', injected.every((x) => /^cust_/.test(x.id)));
  check('注入项 base/key/model 来自项内', injected[0].base === 'https://api.my.com/v1' && injected[0].key === 'sk-test' && injected[0].model === 'deepseek-chat');
  check('注入项带 tools 能力标记', injected[0].tools === true && injected[1].tools === false);

  /* 5. 编辑 */
  const upd = M.update(p1.id, { model: 'deepseek-v3', note: '改过' });
  check('update 返回更新后的项', !!upd && upd.model === 'deepseek-v3');
  check('update 不改 id', upd.id === p1.id);
  check('update 后注入同步', M.injected()[0].model === 'deepseek-v3');

  /* 6. 按 id 取 */
  check('get 按 id 命中', (M.get(p1.id) || {}).name === '我的中转');
  check('get 不存在返回 null', M.get('nope') === null || M.get('nope') === undefined);

  /* 7. 删除 */
  const del = M.remove(p2.id);
  check('remove 返回成功', del !== false);
  check('remove 后列表 1 项', M.all().length === 1);
  check('remove 后注入同步', M.injected().length === 1);

  /* 8. 删除不存在的 id 不报错 */
  check('remove 不存在 id 安全', M.remove('nope') === false || M.remove('nope') === undefined);

  /* 9. 校验：base 必须是 http(s) */
  const bad = M.add({ name: '坏地址', base: 'javascript:alert(1)', key: '', model: 'x' });
  check('拒绝非 http(s) base', bad === null || bad === false || !M.all().some((x) => x.name === '坏地址'));
  const bad2 = M.add({ name: '', base: 'https://ok.com/v1', key: '', model: 'x' });
  check('拒绝空名称', bad2 === null || bad2 === false);
}

process.exit(report('自定义服务商 CRUD') ? 0 : 1);
