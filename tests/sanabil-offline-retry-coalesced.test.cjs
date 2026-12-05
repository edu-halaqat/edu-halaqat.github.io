'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const full=fs.readFileSync(path.join(__dirname,'..','sanabil-live-v12.js'),'utf8');
const body=full.slice(full.indexOf('let offlineFlushTimer='),full.indexOf("window.addEventListener('sanabil-offline-queue'"));
const harness=(fn)=>{
 let user='teacher-a';
 const calls=[], nav={onLine:true};
 const offline={userId:async()=>user,flush:async(_rpc,o)=>{calls.push({account:user,manual:o.retryAttention,size:o.maxBatchSize,scope:o.retryAttentionFor});return fn?.(calls.length);}};
 const flush=new Function('window','navigator','rpcDirect',body+'\nreturn flushOfflineQueue;')({SanabilOffline:offline},nav,()=>{throw Error('unexpected network call');});
 return {flush,calls,nav,actAs:newUser=>{user=newUser}};
};
function deferred(){let resolve,reject;const promise=new Promise((r,j)=>{resolve=r;reject=j});return {promise,resolve,reject};}
const tick=()=>new Promise(r=>setImmediate(r));
test('explicit Retry during an automatic sync is run next and double taps coalesce',async()=>{
 const auto=deferred(), explicit=deferred();
 const h=harness(n=>n===1?auto.promise:explicit.promise);
 const first=h.flush(), second=h.flush({retryAttention:true}), third=h.flush({retryAttention:true});
 await tick();
 assert.deepEqual(h.calls.map(o=>o.manual),[false]);
 auto.resolve();await tick();
 assert.deepEqual(h.calls.map(o=>o.manual),[false,true]);
 const fourth=h.flush({retryAttention:true});
 await tick();explicit.resolve();await Promise.all([first,second,third,fourth]);
 assert.deepEqual(h.calls.map(o=>o.manual),[false,true]);
 assert.ok(h.calls.every(o=>o.size===1));
 assert.equal(h.calls[1].scope,'teacher-a');
});
test('a queued deliberate retry is not carried across a teacher-account switch',async()=>{
 const auto=deferred();const h=harness(n=>n===1?auto.promise:undefined);
 const first=h.flush(), request=h.flush({retryAttention:true});
 await tick();h.actAs('teacher-b');auto.resolve();await Promise.all([first,request]);
 assert.deepEqual(h.calls.map(o=>[o.account,o.manual]),[['teacher-a',false],['teacher-b',false]]);
});
test('a retry requested during auto sync survives a failed automatic pass',async()=>{
 const auto=deferred();const h=harness(n=>n===1?auto.promise:undefined);
 const first=h.flush(), request=h.flush({retryAttention:true});
 await tick();auto.reject(new Error('temporary error'));await Promise.all([first,request]);
 assert.deepEqual(h.calls.map(o=>o.manual),[false,true]);
});
test('disconnect drops an unexecuted manual request; reconnect remains automatic',async()=>{
 const auto=deferred();const h=harness(n=>n===1?auto.promise:undefined);
 const first=h.flush(), request=h.flush({retryAttention:true});
 await tick();h.nav.onLine=false;auto.resolve();await Promise.all([first,request]);
 h.nav.onLine=true;await h.flush();
 assert.deepEqual(h.calls.map(o=>o.manual),[false,false]);
});
