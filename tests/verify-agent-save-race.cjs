'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('sanabil-live-v12.js','utf8');
function section(a,b){const start=source.indexOf(a),end=source.indexOf(b,start);assert(start>=0&&end>start,'source markers missing: '+a);return source.slice(start,end)}
const realDraft=section('  const rowData=(s,i)=>','  // Exam reviews are saved outside ordinary plan progress.');
const realSave=section('  const studentSaves=new Map();','  students.forEach((s,i)=>action(box,box.querySelector(\'[data-action="save-student-\'+i+\'"]\')');
const clone=x=>JSON.parse(JSON.stringify(x));
const gate=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}};
const wait=()=>new Promise(r=>setImmediate(r));
function fixture({queued=false,accessDelay=false,writeDelay=false,fail=false}={}){
 const access=gate(),write=gate(),listeners=new Map(),students=[{studentId:'s1',fullName:'طالب تجريبي',memorization:{},recentReview:{},reviews:[{planId:'major'}]}];
 const states=[{attendance:'present',ratings:{memorization:'ممتاز',recentReview:'ممتاز'},reviewPlans:{major:'جيد'}}],drafts={},status={dataset:{}},metrics=new Map([['s1',{recentReview:{errors:0,doubts:0,tajweed:0}}]]);
 let notes='أول',stored=null,lastPayload=null,persisted={},calls=0,attempts=0;
 const form={isConnected:true};
 const ctx={students,states,drafts,metrics,form,window:{addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)},box:{querySelector:()=>status},performance:{now:()=>0},
  assignmentText:()=>'',val:()=>notes,metricBlank:()=>({}),normalizedMetrics:clone,
  saveDrafts:()=>{persisted=clone(drafts)},autoTimers:new Map(),autoPending:new Set(),saveErrors:new Map(),clearTimeout,
  validateRow:()=>{},activeKind:()=> 'study',circle:'c1',date:'2026-12-13',msg:()=>{},console,
  ensureCircleSession:async()=>{if(accessDelay)await access.promise},
  rpcOffline:async(name,{p_rows})=>{assert.equal(name,'save_daily_outcomes_guarded');lastPayload=clone(p_rows[0]);attempts++;if(writeDelay)await write.promise;if(fail)throw Error('mock write failure');if(!queued){stored=clone(lastPayload);calls++;return {queued:false}}return {queued:true,operationId:'op1'}},
  confirmSaved:async(s,x)=>{assert(stored);assert.deepEqual(stored.ratings,clone(x.ratings));assert.equal(stored.notes,x.note);assert.deepEqual(stored.recitationMetrics,clone(x.metrics))}
 };
 vm.createContext(ctx);vm.runInContext(realDraft+'\n'+realSave+'\nthis.api={saveOneStudent,persistDraft};',ctx);
 const api=ctx.api;
 function edit(){states[0].ratings.recentReview='لم يحفظ';notes='تعديل أحدث';metrics.set('s1',{recentReview:{errors:1,doubts:0,tajweed:0}});api.persistDraft(0)}
 async function confirm(){stored=clone(lastPayload);calls++;await listeners.get('sanabil-offline-confirmed')?.({detail:{id:'op1'}})}
 function preserved(){const latest=stored?.ratings.recentReview==='لم يحفظ'&&stored.notes==='تعديل أحدث'&&stored.recitationMetrics.recentReview.errors===1;const d=persisted.s1;const draft=d?.ratings.recentReview==='لم يحفظ'&&d.note==='تعديل أحدث'&&d.metrics.recentReview.errors===1;assert(latest||draft,'latest grade, note and counter lost: '+JSON.stringify({server:stored,draft:persisted,status:status.dataset.saved}));if(!latest)assert.notEqual(status.dataset.saved,'saved','false confirmed status')}
 return {api,access,write,edit,confirm,preserved,status,get stored(){return stored},get draft(){return persisted.s1},get attempts(){return attempts},get calls(){return calls}};
}
const cases=[
 ['T01 normal online save',async()=>{const x=fixture();await x.api.saveOneStudent(0);assert.equal(x.stored.ratings.recentReview,'ممتاز');assert.equal(x.draft,undefined);assert.equal(x.status.dataset.saved,'saved')}],
 ['T02 edit while permission check is pending (online)',async()=>{const x=fixture({accessDelay:true});const p=x.api.saveOneStudent(0);await wait();x.edit();x.access.resolve();await p;x.preserved()}],
 ['T03 edit while RPC is pending (online)',async()=>{const x=fixture({writeDelay:true});const p=x.api.saveOneStudent(0);await wait();x.edit();x.write.resolve();await p;x.preserved()}],
 ['T04 rejected write retains draft',async()=>{const x=fixture({fail:true});x.edit();await assert.rejects(x.api.saveOneStudent(0),/mock write failure/);x.preserved();assert.equal(x.status.dataset.saved,'draft')}],
 ['T05 queued write not confirmed until server acknowledgement',async()=>{const x=fixture({queued:true});await x.api.saveOneStudent(0);assert.equal(x.status.dataset.saved,'queued');assert(x.draft);await x.confirm();assert.equal(x.status.dataset.saved,'saved');assert.equal(x.draft,undefined)}],
 ['T06 edit during permission check then queued/confirmed',async()=>{const x=fixture({queued:true,accessDelay:true});const p=x.api.saveOneStudent(0);await wait();x.edit();x.access.resolve();await p;await x.confirm();x.preserved()}],
 ['T07 edit after enqueue, before old acknowledgement',async()=>{const x=fixture({queued:true});await x.api.saveOneStudent(0);x.edit();await x.confirm();x.preserved()}],
 ['T08 duplicate manual save of same unchanged student',async()=>{const x=fixture({writeDelay:true});const p=x.api.saveOneStudent(0);await wait();const q=x.api.saveOneStudent(0);x.write.resolve();await Promise.all([p,q]);assert.equal(x.attempts,1);assert.equal(x.calls,1)}],
 ['T09 latest edit can be saved after earlier write',async()=>{const x=fixture({writeDelay:true});const p=x.api.saveOneStudent(0);await wait();x.edit();x.write.resolve();await p;await x.api.saveOneStudent(0);assert.equal(x.stored.ratings.recentReview,'لم يحفظ');assert.equal(x.stored.notes,'تعديل أحدث');assert.equal(x.draft,undefined)}],
];
(async()=>{let failed=0;for(const [name,fn] of cases){try{await fn();console.log('PASS '+name)}catch(e){failed++;console.log('FAIL '+name+'\n  '+e.message)}}console.log(`TOTAL ${cases.length-failed}/${cases.length} | FAILED ${failed}`);process.exitCode=failed?1:0})().catch(e=>{console.error(e);process.exitCode=1});
