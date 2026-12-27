const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const src=fs.readFileSync('sanabil-live-v12.js','utf8');
const part=src.slice(src.indexOf(' const isNooraniPlanCircle='),src.indexOf('   const bundleExcluded=()=>week.filter',src.indexOf(' const isNooraniPlanCircle=')));
async function open(circle,selection,initial={}){
 const set={}; let notes=0;
 const form={elements:{student:{},methodology:{},memUnit:{},recentUnit:{}},insertAdjacentHTML(){notes++},querySelector(){return {}}};
 const b={querySelector(){return form}};
 const ctx={scope:{circles:[circle]},selectedPlanCircle:selection,
   focusStudent:'record',students:[{id:'record',full_name:'تجريبي'}],memUnits:[],dirs:[],recentUnits:[],methodItems:[],startBasisItems:[],
   modal:(title)=>{set.title=title;return b},select:(_,k,opts,v)=>{set[k]=v;return ''},
   today:()=> '2026-12-27',field:()=>'',commonDays:()=>'',button:()=>'',initial};
 await vm.runInNewContext(part+' }; createBundle(initial);',ctx);
 return {set,form,notes};
}
(async()=>{
 let r=await open({id:'n',name:'النورانية الأولى'},'n');
 assert.match(r.set.title,/النورانية/);
 assert.equal(r.form.elements.memUnit.value,'lines');
 assert.equal(r.form.elements.recentUnit.value,'lessons');
 assert.equal(r.form.elements.methodology.value,'custom');
 assert.equal(r.notes,1);
 r=await open({id:'n',name:'حفظ تقليدي'},'n');
 assert.equal(r.set.recentUnit,'pages');
 r=await open({id:'n',name:'النورانية الأولى'},'other');
 assert.equal(r.set.recentUnit,'pages');
 r=await open({id:'n',circle_type:'حلقات النورانية'},'n',{replaceFromPlanId:'one'});
 assert.equal(r.form.elements.recentUnit.value,undefined);
 assert.equal(r.set.recentUnit,'pages');
 console.log('PASS: actual plan-dialog initialization scopes defaults and does not override explicit replacement inputs.');
})().catch(e=>{console.error(e);process.exitCode=1});
