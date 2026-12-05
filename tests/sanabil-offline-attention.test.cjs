'use strict';
// Run from any directory with: node tests/sanabil-offline-attention.test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'sanabil-offline-app.js'), 'utf8');
async function run(source, retryAttention, blockingFirst=false, retryAttentionFor=null) {
const only=source.slice(source.indexOf("function scopeTokens("),source.indexOf("async function acknowledge("));
const operations=new Map();
const make=(id,student,status,enqueueOrder)=>({id,userId:"teacher",name:"save_daily_outcomes_guarded",args:{p_date:"2026-12-05",p_rows:[{studentId:student}]},status,enqueueOrder});
const all = [
make("independent","a","queued",1),make("reject","b","needs_attention",2),make("dependent","b","queued",3),make("other","c","queued",4)
];if(blockingFirst)all.shift();
for(const o of all)operations.set(o.id,o);
const sent=[];
const flush = new Function("ops","sent","navigator", `
const OPS="ops";let active=false,lastFlushError="";
const status=async()=>{};
const list=async()=>[...ops.values()];
const userId=async()=>"teacher";
const acknowledge=async(item)=>ops.delete(item.id);
const put=async(k,item)=>ops.set(item.id,item);
const networkError=()=>false;
`+only+"\nreturn flush;")(operations,sent,{onLine:true});
await flush(async(method,args)=>{
const ids=args.p_operations?.map(x=>x.id)??[args.p_operation_id];sent.push(...ids);
return method==="apply_offline_operations_batch"?{results:ids.map(id=>({id,ok:true,result:{ok:true}}))}:{ok:true};
},{batch:true,retryAttention,retryAttentionFor});
return {sent,pending:[...operations.keys()]};
}

(async () => {
  assert.deepEqual(await run(source, false), {
    sent: ['independent', 'other'], pending: ['reject', 'dependent']
  });
  assert.deepEqual(await run(source, false, true), {
    sent: ['other'], pending: ['reject', 'dependent']
  });
  assert.deepEqual(await run(source, true), {
    sent: ['independent', 'reject', 'dependent', 'other'], pending: []
  });
  assert.deepEqual(await run(source, true, false, 'another-teacher'), {
    sent: ['independent', 'other'], pending: ['reject', 'dependent']
  });
  console.log('Sanabil offline attention: 4 checks passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
