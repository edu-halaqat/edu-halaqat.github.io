'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const live=fs.readFileSync('sanabil-live-v12.js','utf8'),w={};
for(const f of ['sanabil-quick-outcomes.js','sanabil-mushaf.js'])vm.runInNewContext(fs.readFileSync(f,'utf8'),{window:w,Intl});
const M=w.SanabilMushaf,Q=w.SanabilQuickOutcomes,normalize=x=>JSON.parse(JSON.stringify(x));
for(const kind of ['memorization','recentReview']){
 a.equal(Q.gradeFor(kind,0,0),'ممتاز');
 for(const [e,d] of [[0,1],[1,0],[1,1],[0,4]])a.equal(Q.gradeFor(kind,e,d),'لم يحفظ');
}
const major='review:planned-id';
for(const [e,d,g] of [[0,0,'ممتاز'],[0,1,'ممتاز'],[1,0,'جيد جدًا'],[0,2,'جيد جدًا'],[0,3,'جيد'],[0,4,'جيد'],[0,5,'جيد'],[1,3,'جيد'],[2,1,'جيد'],[0,6,'لم يحفظ'],[1,4,'لم يحفظ'],[2,2,'لم يحفظ'],[3,0,'لم يحفظ']]){
 a.equal(Q.gradeFor(major,e,d),g);
}
a.equal(Q.gradeFor(major,1,0,{major:{error_weight:1,perfect_max:1,very_good_max:2,good_max:5}}),'ممتاز');
const assignment={from:{surahNo:48,ayahNo:16},to:{surahNo:48,ayahNo:18}},m={track:major,s:48,a:16,w:1,kind:'doubt',word:'قُل'};
const marks=[m,{...m,kind:'error',w:2},{...m,kind:'tajweed',w:3},{...m,a:19},{...m,track:'review:other'}];
const counts=M.countMarks(assignment,marks,major);
a.deepEqual(normalize(counts),{errors:1,doubts:1,tajweed:1});
a.equal(Q.gradeFor(major,counts.errors,counts.doubts),'جيد');
a.deepEqual(normalize(M.split(M.pack('ملاحظة',[m],[major]))),{text:'ملاحظة',marks:[m],manual:[major]});
a(!M.display(M.pack('ملاحظة',[m],[major])).includes('manual'));
const integration=live.slice(live.indexOf('        const data=mushafNotes[i],manual='),live.indexOf('\n      });\n      const edit=box',live.indexOf('        const data=mushafNotes[i],manual=')));
function mounted({value='',manual=[],enabled=true}={}){
 let grade=value, saved=0, blocked=false, opts;
 const data={marks:[],manual:[...manual]},state={};
 const t={i:0,track:major,a:assignment,states:[state],mushafNotes:[data],s:{},btn:{},form:{},policyOk:enabled,blocked:()=>blocked,
    quick:{gradeFromMushaf:(k,n)=>Q.gradeFor(k,n.errors,n.doubts),refresh:()=>{}},mushaf:{...M,open:x=>{opts=x}},
    gradeValue:()=>grade,setGrade:(_s,_k,g)=>{grade=g},recordGradeSource:(_i,k,src)=>{data.manual=src==='manual'?[k]:[]},syncCard:()=>{},
    persistDraft:(_i,flags)=>{a.equal(flags.schedule,false);saved++},outcomeNote:()=>'',val:()=>''};
 vm.runInNewContext(integration,t);
 return {data,opts,grade:()=>grade,count:()=>saved,disable:()=>{blocked=true}};
}
let x=mounted();a.equal(x.grade(),'');a.equal(x.count(),0);
x.opts.onChange([m]);a.equal(x.grade(),'ممتاز');
x.opts.onChange([{...m,kind:'error'}]);a.equal(x.grade(),'جيد جدًا');
x.opts.onChange([]);a.equal(x.grade(),'ممتاز');
x=mounted({value:'جيد',manual:[major]});x.opts.onChange([m]);a.equal(x.grade(),'جيد');x.opts.applyAutoGrade([m]);a.equal(x.grade(),'ممتاز');a.equal(x.data.manual.length,0);
x=mounted({value:'لم يسمع'});x.opts.onChange([m]);a.equal(x.grade(),'لم يسمع');
x=mounted({value:'جيد',enabled:false});x.opts.onChange([m]);a.equal(x.grade(),'جيد');a.equal(x.opts.applyAutoGrade,undefined);
x=mounted();x.opts.onChange([{...m,kind:'tajweed'}]);a.equal(x.grade(),'');x.opts.applyAutoGrade(x.data.marks);a.equal(x.grade(),'ممتاز');x.disable();a.throws(()=>x.opts.onChange([]),/التحرير/);
console.log('Mushaf grading: strict memorization, major review thresholds, custom rubric, scoped marks, manual override and deferred save passed');
