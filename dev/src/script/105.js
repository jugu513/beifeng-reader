/* ================= A1. Provider 列表 =================
   程序已配备免费模型，开箱即用、无需注册或填写。
   内置通道的接入信息随程序附带、运行时读取，不依赖外部密钥文件；
   这一档只有基础模型，额度由服务商的平台流控决定，
   且只允许 builtinModel 指定的模型，硬锁在 gateway.call（见 A6）。 */
BF.ai._BUILTIN = (function (e, k) { var s = '', i; for (i = 0; i < e.length; i++) s += String.fromCharCode(e[i] ^ k ^ ((i * 13) & 255)); return s; })([50,4,17,55,6,87,91,84,87,93,186,129,175,177,173,195,220,204,225,215,100,5,22,23,14,119,127,115,68,96,187,185,130,135,144,242,230,222,242,219,2], 0x5A);
BF.ai.PROVIDERS = [
  { id: 'xinghuo', name: '北风内置', base: 'https://spark-api-open.xf-yun.com/v1', network: '国内可达', note: '官方内置·免费', rec: 'lite', builtinModel: 'lite', key: BF.ai._BUILTIN },
  { id: 'deepseek', name: 'DeepSeek', base: 'https://api.deepseek.com/v1', network: '国内可达', note: '深度求索，推理强', rec: 'deepseek-chat', key: '' },
  { id: 'qwen', name: '通义千问', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', network: '国内可达', note: '阿里云，中文强', rec: 'qwen-plus', key: '' },
  { id: 'kimi', name: 'Kimi', base: 'https://api.moonshot.cn/v1', network: '国内可达', note: '月之暗面，长文本', rec: 'moonshot-v1-8k', key: '' },
  { id: 'openrouter', name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', network: '需加速', note: '海外模型聚合', rec: 'openrouter/auto', key: '' },
  { id: 'zhipu', name: '智谱', base: 'https://open.bigmodel.cn/api/paas/v4', network: '国内可达', note: '清华系 GLM', rec: 'glm-5.3-flash', key: '' },
  { id: 'volc', name: '火山方舟', base: 'https://ark.cn-beijing.volces.com/api/v3', network: '国内可达', note: '字节跳动豆包', rec: 'doubao-lite-128k-240428', key: '' },
  { id: 'tokenriver', name: 'TokenRiver', base: 'https://api.tokenriver.cn/v1', network: '国内可达', note: '国产模型聚合', rec: 'deepseek-flash', key: '' },
  { id: 'siliconflow', name: '硅基流动', base: 'https://api.siliconflow.cn/v1', network: '国内可达', note: '有免费开源模型', rec: 'Qwen/Qwen2.5-7B-Instruct', key: '' },
  { id: 'diandian', name: '点点 dots3', base: 'https://note3-prev-api.askdiandian.com/v1', network: '待实测', note: '笔记场景模型', rec: 'dots3-note-prev', auth: 'api-key', parts: true, key: '' },
  { id: 'custom', name: '自定义', base: '', network: '', note: '任意 OpenAI 兼容端点', rec: '', key: '' },
];
/* 自定义服务商 CRUD：用户可创建任意多个 OpenAI 兼容服务商（名称/端点/密钥/模型/
   鉴权方式/是否支持工具调用/备注），落 settings.aiCustomProviders。
   注入策略：refresh() 把自定义项转成 PROVIDERS 形状、以 cust_ 前缀写回 BF.ai.PROVIDERS
   本身——这样 currentProvider / 网关 _effectiveProvider / 设置下拉 / 网络探测全都自动
   认得它们，无需在每处各加一条合并逻辑（漏一处就是「建了却选不到」的鬼畜 bug）。
   自定义项的 base/key/rec/model/tools 存在项内，不占用全局 aiEndpoint/aiApiKey/aiModel，
   于是多个自定义服务商各有自己的端点与密钥，切换即生效。 */
BF.ai.customProviders = (function () {
  const KEY = 'aiCustomProviders';
  const PREFIX = 'cust_';
  function all() {
    const a = BF.settings.get(KEY) || [];
    return Array.isArray(a) ? a : [];
  }
  function save(arr) { BF.settings.set(KEY, arr); refresh(); }
  function _norm(x) {
    const name = String((x && x.name) || '').trim();
    const base = String((x && x.base) || '').trim();
    if (!name) return null;
    if (!/^https?:\/\//i.test(base)) return null;
    return {
      id: String((x && x.id) || '').trim() || (PREFIX + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
      name: name,
      base: base,
      key: String((x && x.key) || ''),
      model: String((x && x.model) || ''),
      auth: (x && x.auth === 'api-key') ? 'api-key' : '',
      parts: !!(x && x.parts),
      tools: !!(x && x.tools),
      note: String((x && x.note) || '').slice(0, 80),
      network: String((x && x.network) || '自定义'),
    };
  }
  function add(x) {
    const n = _norm(x);
    if (!n) return null;
    const arr = all();
    arr.push(n);
    save(arr);
    return n;
  }
  function get(id) { return all().find(function (x) { return x && x.id === id; }) || null; }
  function update(id, patch) {
    const arr = all();
    const i = arr.findIndex(function (x) { return x && x.id === id; });
    if (i < 0) return null;
    const n = _norm(Object.assign({}, arr[i], patch || {}));
    if (!n) return null;
    n.id = id;
    arr[i] = n;
    save(arr);
    return n;
  }
  function remove(id) {
    const arr = all();
    const i = arr.findIndex(function (x) { return x && x.id === id; });
    if (i < 0) return false;
    arr.splice(i, 1);
    save(arr);
    return true;
  }
  function injected() {
    return all().map(function (x) {
      return { id: x.id, name: x.name, base: x.base, key: x.key,
        rec: x.model, model: x.model, tools: x.tools, auth: x.auth, parts: x.parts,
        note: x.note, network: x.network, custom: true };
    });
  }
  function refresh() {
    const base = BF.ai.PROVIDERS.filter(function (p) { return !(p && /^cust_/.test(p.id)); });
    const merged = base.concat(injected());
    BF.ai.PROVIDERS.length = 0;
    merged.forEach(function (p) { BF.ai.PROVIDERS.push(p); });
  }
  refresh();
  return { all, add, get, update, remove, injected, refresh, PREFIX };
})();
BF.ai.currentProvider = function () {
  const id = BF.settings.get('aiProvider') || 'xinghuo';
  return BF.ai.PROVIDERS.find(p => p.id === id) || BF.ai.PROVIDERS[0];
};
BF.ai.providerBase = function () {
  const p = BF.ai.currentProvider();
  if (p.id === 'custom') return BF.settings.get('aiEndpoint') || '';
  return p.base;
};
/* 端点归一（一处实现）。内置 base 到 /v1 为止、由代码补 /chat/completions；
   但用户从服务商文档里粘的是**那条完整地址**，也常带尾斜杠 —— 直接相加会拼成
   /chat/completions/chat/completions 与 //，两类网关都回 404。
   这里只做形态归一，不补协议前缀（协议校验留在 call 里，拒 file:/data: 那一条不能松）。 */
BF.ai.joinEndpoint = function (base, seg) {
  const s0 = String(base == null ? '' : base).trim();
  const p = seg || '/chat/completions';
  if (!s0) return '';
  const s = s0.replace(/\/+$/, '');
  return s.slice(-p.length) === p ? s : s + p;
};
