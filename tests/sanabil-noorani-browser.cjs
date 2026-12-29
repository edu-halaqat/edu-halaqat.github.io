'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{JSDOM}=require('jsdom');
const source=fs.readFileSync('sanabil-live-v12.js','utf8');
const take=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const dom=new JSDOM('<body></body>',{runScripts:'outside-only'});
const ctx=dom.getInternalVMContext(),doc=dom.window.document;
dom.window.HTMLDialogElement.prototype.showModal=function(){this.open=true};
dom.window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new dom.window.Event('close'))};
const n={id:'n',name:'حلقة النورانية الأولى',circle_type:'حلقة حفظ'},q={id:'q',name:'نور البيان',circle_type:'حلقات التلقين'};
const current={plan:{good:1,very_good:2,excellent:4,middle:5,final:7,revision:0},students:[{id:'s',name:'طالب تجريبي',lesson:1,level:'good',revision:1}],allowed:true};
const calls=[];
ctx.makeRpc=async(name,p)=>{
 calls.push([name,p]);
 if(name==='get_noorani_workspace')return JSON.parse(JSON.stringify(current));
 if(name==='save_noorani_circle_plan'){current.plan={good:p.p_good,very_good:p.p_very_good,excellent:p.p_excellent,middle:p.p_middle,final:p.p_final,revision:1};return current.plan}
 if(name==='save_noorani_student_settings'){current.students[0]={...current.students[0],lesson:p.p_lesson,level:p.p_level,revision:2};return 2}
 if(name==='save_noorani_recitation'){current.students[0].daily={lesson:p.p_lesson,target:current.plan[current.students[0].level],lines:p.p_lines,unit:p.p_unit,count:p.p_count,rating:p.p_rating,revision:1};return 1}
 throw Error(name);
};
vm.runInContext(take('const esc=','const today=')+take('const msg=','const qref=')+
 take('function modal(title)','async function lookups')+take('const isNooraniCircle=','async function outcomesPage')+
 'globalThis.noor={isNooraniCircle,nooraniReview,openNooraniWorkspace}; function measure(_,fn){return fn()} function rpcDirect(...a){return makeRpc(...a)}',ctx);
const s=(k,v)=>{const el=doc.querySelector('dialog [name="'+k+'"]');assert(el,k);if(v!==undefined){el.value=v;el.dispatchEvent(new dom.window.Event('change',{bubbles:true}));}return el.value};
const click=async k=>{doc.querySelector('dialog [data-action="'+k+'"]').click();await new Promise(r=>setTimeout(r,0))};
(async()=>{
 assert(ctx.noor.isNooraniCircle(n));assert(!ctx.noor.isNooraniCircle(q));
 const plan=current.plan;
 for(const [l,unit,amount] of [[1,'lessons',0],[2,'lessons',1],[4,'lessons',3],[5,'pages',5],[9,'pages',5],[10,'pages',7],[16,'pages',7]]){
  const x=ctx.noor.nooraniReview(l,plan);assert.equal(x.unit,unit);assert.equal(x.count,amount);
 }
 await ctx.noor.openNooraniWorkspace([n,q],n.id);
 assert.match(doc.querySelector('dialog').textContent,/١٦ درسًا/);assert.equal(s('good'),'1');assert.equal(s('very_good'),'2');assert.equal(s('excellent'),'4');
 assert.equal(doc.querySelectorAll('[name="nooraniLesson"] option').length,17);
 s('excellent','5');await click('noorani-save-plan');assert.equal(current.plan.excellent,5);
 s('nooraniLevel','excellent');s('nooraniLesson','10');await click('noorani-save-position');assert.equal(current.students[0].lesson,10);
 doc.querySelector('dialog').close();
 await ctx.noor.openNooraniWorkspace([n,q],n.id,'2026-12-29');
 assert.equal(s('lines'),'5');assert.equal(s('unit'),'pages');assert.equal(s('count'),'7');
 s('unit','lessons');s('count','3');s('rating','very_good');await click('noorani-save-recitation');
 assert.equal(current.students[0].daily.count,3);assert.equal(current.students[0].daily.unit,'lessons');assert.equal(current.students[0].daily.target,5);
 assert.match(doc.querySelector('[data-noorani-status]').textContent,/حُفظت/);
 doc.querySelector('dialog').close();await ctx.noor.openNooraniWorkspace([n],n.id,'2026-12-29');assert.equal(s('count'),'3');
 doc.querySelector('dialog').close();current.allowed=false;await ctx.noor.openNooraniWorkspace([n],n.id,'2026-12-29');
 assert(!doc.querySelector('[data-action="noorani-save-recitation"]'));assert.match(doc.querySelector('dialog').textContent,/مقفلة/);
 await assert.rejects(ctx.noor.openNooraniWorkspace([q],q.id),/لا توجد حلقة/);
 console.log('PASS: Noorani teacher template and recitation UI, 16 lessons, boundary 10, page/lesson switch, save/readback, and locked date.');
})().catch(e=>{console.error(e);process.exitCode=1});
