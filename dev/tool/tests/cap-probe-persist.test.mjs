/* 能力画像跨会话持久化端到端：首轮未探明→观察落定→持久化→重启后直接走原生。
   用观测值驱动（不触网），模拟真实 GLM-4-Flash 回 tool_calls 的场景。 */
/* 母本路径从 patch.mjs 的 PKG 派生，不写死版本串（C 组判定）。
   regress-gate 以 cwd=dev/ 运行本文件，故相对路径基准是 dev/ 目录。
   2026-12-15 副本层收敛后母本唯一（原先默认指向 work/ 副本，该目录已移除）。 */
import vm from 'node:vm'; import fs from 'node:fs';
import { PKG } from '../patch.mjs';
const src=fs.readFileSync(process.argv[2]||(PKG + '.txt'),'utf8');
let pass=0,fail=0; const ck=(n,c)=>{c?pass++:(fail++,console.log('FAIL '+n));};
function boot(store){
  const BF={ CONFIG:{}, settings:{ get:(k)=> (k==='aiModel'?'glm-4-flash':store[k]), set:(k,v)=>{store[k]=v;} },
    ai:{ currentProvider:()=>({id:'zhipu',rec:'glm-4-flash'}), providerBase:()=>'https://open.bigmodel.cn/api/paas/v4' },
    net:{ toolsMode:()=>'auto', capOf:()=>null, setCap:()=>{} } };
  const sb=Object.assign({BF,console,JSON,Math,Object,Array,String,Number,RegExp,Date},{BF}); vm.createContext(sb);
  const a=src.indexOf('BF.ai.capProbe = (function'), b=src.indexOf('\n})();',a);
  vm.runInContext(src.slice(a,b+6),sb);
  const c=src.indexOf('BF.ai.agentNativeTools = function'), d=src.indexOf('\n};',c);
  vm.runInContext(src.slice(c,d+3),sb);
  return sb;
}
const store={}; let sb=boot(store);
ck('首轮未探明 toolsOf=null', sb.BF.ai.capProbe.toolsOf()===null);
ck('首轮未探明 native=false', sb.BF.ai.agentNativeTools()===false);
sb.BF.ai.capProbe.observe(null,{tools:true});   // 真实观测：模型回了 tool_calls
ck('观察后画像 tools=true', sb.BF.ai.capProbe.toolsOf()===true);
ck('画像持久化到 settings', !!(store.aiModelCaps && store.aiModelCaps['zhipu:glm-4-flash']));
ck('后续选轨走原生（无需再探）', sb.BF.ai.agentNativeTools()===true);
const store2=JSON.parse(JSON.stringify(store)); const sb2=boot(store2);   // 模拟重启
ck('重启后画像仍在', sb2.BF.ai.capProbe.toolsOf()===true);
ck('重启后直接走原生（跨会话）', sb2.BF.ai.agentNativeTools()===true);
console.log(`=== 画像跨会话持久化: ${pass} pass / ${fail} fail ===`);
process.exit(fail?1:0);
