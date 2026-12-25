/* 北风 AI 转发器 · Cloudflare Worker 版
   部署：Cloudflare Dashboard → Workers & Pages → 新建 Worker → 粘贴本文件 → 部署。
   用法：把 Worker 地址（如 https://beifeng-ai.你的子域.workers.dev）填到
   北风「设置 → AI 服务 → 本机转发地址」，并打开「允许非本机 https 转发」。
   安全：仅转发白名单内的 https AI 服务商；如需限制他人使用，把 TOKEN 改成
   一串随机字符，并把转发地址写成 https://xxx.workers.dev/?token=那串字符。
   注意：密钥与正文会经过你自己的 Worker，不再受本机回环保护。 */
const ALLOW = [
  'https://spark-api-open.xf-yun.com',
  'https://api.deepseek.com',
  'https://dashscope.aliyuncs.com',
  'https://api.moonshot.cn',
  'https://openrouter.ai',
  'https://open.bigmodel.cn',
  'https://ark.cn-beijing.volces.com',
  'https://api.tokenriver.cn',
  'https://note3-prev-api.askdiandian.com',
  'https://api.siliconflow.cn',
];
const TOKEN = '';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, api-key, x-api-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'Retry-After',
};
export default {
  async fetch(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers: CORS });
    const u = new URL(req.url);
    if (TOKEN && u.searchParams.get('token') !== TOKEN) return new Response('Forbidden', { status: 403, headers: CORS });
    let t;
    try { t = new URL(u.searchParams.get('to') || ''); } catch (e) { return new Response('Bad target', { status: 400, headers: CORS }); }
    if (t.protocol !== 'https:' || !ALLOW.includes(t.origin)) return new Response('Target not allowed', { status: 403, headers: CORS });
    const h = new Headers();
    for (const [k, v] of req.headers) {
      if (/^(authorization|api-key|content-type|x-api-key)$/i.test(k)) h.set(k, v);
    }
    let r;
    try { r = await fetch(t.toString(), { method: 'POST', headers: h, body: await req.arrayBuffer() }); }
    catch (e) { return new Response('Upstream error: ' + ((e && e.message) || e), { status: 502, headers: CORS }); }
    const out = new Headers(r.headers);
    for (const [k, v] of Object.entries(CORS)) out.set(k, v);
    return new Response(r.body, { status: r.status, headers: out });
  },
};
