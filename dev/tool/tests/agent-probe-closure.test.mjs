/* 用 GLM-4-Flash 实测响应格式喂给真实 agentRun，验证探测闭环。纯逻辑、不触网。 */
import vm from 'node:vm';
import fs from 'node:fs';
import { PKG } from '../patch.mjs';

/* 母本路径从 patch.mjs 的 PKG 派生，不写死版本串（C 组判定）。
   regress-gate 以 cwd=dev/ 运行本文件，故相对路径基准是 dev/ 目录。
   2026-12-15 副本层收敛后母本唯一（原先默认指向 work/ 副本，该目录已移除）。 */
const src = fs.readFileSync(process.argv[2]||(PKG + '.txt'),'utf8');
const a = src.indexOf('BF.ai.agentRun = async function');
const b = src.indexOf('\n};', a);
const code = src.slice(a, b+3);
let pass=0, fail=0;
const ck=(n,c)=>{ if(c){pass++;}else{fail++;console.log('FAIL '+n);} };

async function scenario(label, {toolsMode, capInit, toolCallsFirst}) {
  const calls=[];
  const caps={};
  let setCapArgs=null;
  const BF={
    CONFIG:{AGENT_TOKEN_BUDGET:20000,AGENT_REPEAT_LIMIT:3},
    ai:{
      AGENT_MAX_LOOP:3, AGENT_TOOLS:['getProgress'],
      agentProfile:()=>({tier:'small',maxLoop:2,tokenBudget:8000,repeatLimit:2,strongFinal:true,promptLevel:'brief'}),
      agentNativeTools:()=> (toolsMode==='tools'?true:(toolsMode==='plain'?false:(capInit===true))),
      agentToolSchemas:()=>[{type:'function',function:{name:'getProgress',parameters:{}}}],
      parseToolCall:()=>null,
      providerBase:()=> 'https://open.bigmodel.cn/api/paas/v4',
      tools:{ getProgress: async()=> '已读 60%' },
      gateway:{ call: async(msgs,opt)=>{
        calls.push({body:opt.body});
        if(calls.length===1 && toolCallsFirst){
          return {content:'',tool_calls:[{id:'c1',function:{name:'getProgress',arguments:'{}'}}],usage:{total_tokens:100}};
        }
        return {content:'最终答复：已读 60%',tool_calls:[],usage:{total_tokens:50}};
      }},
    },
    net:{
      toolsMode:()=> toolsMode,
      capOf:()=> capInit,
      setCap:(ep,v)=>{ setCapArgs=[ep,v]; caps[ep]=v; },
    },
    log:{warn(){},info(){}},
  };
  const sb=Object.assign({BF,console,JSON,Math,Object,Array,String,Number,RegExp,Promise,Date},{BF});
  vm.createContext(sb); vm.runInContext(code,sb);
  const ans=await sb.BF.ai.agentRun([{role:'user',content:'进度'}],{});
  return {ans,calls,setCapArgs};
}

(async()=>{
  // 场景A：GLM-4-Flash 情形——auto、未探明(cap=null)、首轮回 tool_calls
  const A=await scenario('GLM', {toolsMode:'auto',capInit:null,toolCallsFirst:true});
  ck('A 探测轮首轮带 tools schema', !!(A.calls[0] && A.calls[0].body && A.calls[0].body.tools));
  ck('A 回 tool_calls 后 setCap(ep,true)', !!(A.setCapArgs && A.setCapArgs[1]===true));
  ck('A 工具被执行并给出最终答复', /已读 60%/.test(A.ans));
  // 场景B：lite 情形——auto、未探明、首轮不回 tool_calls（忽略 schema 走文本）
  const B=await scenario('lite', {toolsMode:'auto',capInit:null,toolCallsFirst:false});
  ck('B 探测轮同样带 schema（无害）', !!(B.calls[0] && B.calls[0].body && B.calls[0].body.tools));
  ck('B 未回 tool_calls 不写 setCap', B.setCapArgs===null);
  ck('B 文本答复正常', /最终答复/.test(B.ans));
  // 场景C：手动 plain 档——不探测、不带 schema
  const C=await scenario('plain', {toolsMode:'plain',capInit:null,toolCallsFirst:false});
  ck('C 手动 plain 首轮不带 schema', !(C.calls[0] && C.calls[0].body && C.calls[0].body.tools));
  ck('C 手动 plain 不写 setCap', C.setCapArgs===null);
  console.log(`=== 探测闭环端到端模拟: ${pass} pass / ${fail} fail ===`);
  process.exit(fail?1:0);
})();
