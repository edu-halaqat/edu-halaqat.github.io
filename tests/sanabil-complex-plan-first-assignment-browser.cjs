'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const live=fs.readFileSync('sanabil-live-v12.js','utf8');
const styles=fs.readFileSync('sanabil-identity.css','utf8');
function portion(a,b){const i=live.indexOf(a),j=live.indexOf(b,i);assert(i>=0&&j>i,a);return live.slice(i,j)}
const actual=portion('const msg=','const qref=')+portion('function modal(title)','async function lookups')+
  portion('const sanabilPlanCatalogHtml=','// Preserve a teacher');
const fixture=`
 const isTalaqqinPlanCircle=c=>c?.circle_type==="حلقات التلقين"||/النوراني[ةه]/u.test(c?.name||"");
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const today=()=> '2026-12-24',measure=(_,fn)=>fn();
 const clone=x=>JSON.parse(JSON.stringify(x));
 const manager='supervisor',complexes=[{id:'a',name:'مجمع أ'},{id:'b',name:'مجمع ب'}];
 const circles=[{id:'aa',complex_id:'a',name:'حلقة أ',circle_type:'حلقات القرآن'},{id:'bb',complex_id:'b',name:'حلقة ب',circle_type:'حلقات القرآن'}];
 const people=[
   {id:'s-new',teacher_id:'t-a',circle_id:'aa',full_name:'طالب جديد',current_surah:'النساء',current_ayah:3,stage:'ثانوي'},
   {id:'s-old',teacher_id:'t-a',circle_id:'aa',full_name:'طالب قائم',current_surah:'النساء',current_ayah:10,stage:'ابتدائي'},
   {id:'s-b',teacher_id:'t-b',circle_id:'bb',full_name:'طالب المجمع الآخر',current_surah:'الناس',current_ayah:1,stage:'متوسط'}
 ];
 window.old=['memorization','recent_review','review'].map((type,i)=>({id:'old-'+i,student_id:'s-old',circle_id:'aa',status:'active',type,name:type,start_date:'2026-12-10',unit:'pages',daily_amount:1}));
 const teachers=[{id:'t-a',circle_id:'aa',complex_id:'a',user_id:'teacher-a'},{id:'t-b',circle_id:'bb',complex_id:'b',user_id:'teacher-b'}];
 const bounds=Object.fromEntries(['secondary','middle','primary_upper','foundations'].map(k=>[k,Object.fromEntries(['excellent','very_good','good'].map((g,i)=>[g,{unit:i===0?'pages':'lines',amount:i===0?1:i===1?10:7}]))]));
 window.identity=manager;window.calls=[];window.plans=clone(old);
 let saved={complexId:'a',canManage:true,revision:1,requireReviews:true,approved:null,approvedRevision:null,draft:{
   name:'خطة اختبار',memorization:null,recent:null,major:null,boundaries:bounds,memorizationPolicy:'مرجع تجريبي',reviewPolicy:'جدول واحد للتوزيع'
 }};
 const lookups=async()=>({complexes:identity===manager?complexes:complexes.slice(0,1),
    circles:identity===manager?circles:circles.slice(0,1),teachers,circleTeachers:[]});
 const access=async()=>({profile:{id:identity},roles:[identity===manager?'supervisor':'teacher']});
 const rows=async()=>people;
 const quranRows=[{name:'النساء',surahNo:4,ayahCount:176},{name:'الناس',surahNo:114,ayahCount:6}];
 const result=async x=>x.get();
 const sb=()=>({from(name){const filters=[]; return {
   select(){return this},eq(k,v){filters.push([k,v]);return this},order(){return this},limit(){return this},
   get(){return (name==='students'?people:name==='plans'?plans:[]).filter(x=>filters.every(([k,v])=>x[k]===v))}
 };}});
 let circlePreset={revision:0,approved:null,approvedRevision:null,draft:null};
 const rpcDirect=async(name,args)=>rpc(name,args);
 const rpc=async(name,args)=>{
   calls.push({name,args});
   if(name==='get_complex_plan_default'){
     if(args.p_complex_id!=='a')return {canManage:true,revision:0,approved:null,approvedRevision:null,draft:null};
     const x=clone(saved); if(!args.p_manage)delete x.draft;
     return x;
   }
   if(name==='set_complex_plan_default'){
     assertBrowser(identity===manager&&args.p_complex_id==='a','scope');
     if(args.p_action==='approve'&&(!args.p_draft.recent||!args.p_draft.major))throw Error('استكمل مقادير الأركان المطلوبة قبل الاعتماد.');
     saved.revision++;saved.draft=args.p_draft;
     if(args.p_action==='approve'){saved.approved=clone(args.p_draft);saved.approvedRevision=saved.revision}
     return clone(saved);
   }
   if(name==='get_circle_plan_default'){
     assertBrowser(['aa','bb'].includes(args.p_circle_id),'circle id required');
     const allowed=identity===manager, inherited=args.p_circle_id==='aa'?saved.approved:null;
     return args.p_manage?{...clone(circlePreset),canManage:allowed,inherits:inherited?.name}:
       {canManage:allowed,approved:circlePreset.approved||inherited,
        approvedRevision:circlePreset.approvedRevision||saved.approvedRevision,
        scopeToken:circlePreset.approved?'circle:aa':'complex:a'};
   }
   if(name==='set_circle_plan_default'){
     assertBrowser(identity===manager&&args.p_circle_id==='aa'&&args.p_expected_revision===circlePreset.revision,'circle edit scope and revision');
     circlePreset.revision++;
     if(args.p_action!=='disable')circlePreset.draft=clone(args.p_draft);
     circlePreset.approved=args.p_action==='approve'?clone(args.p_draft):null;
     circlePreset.approvedRevision=circlePreset.approved?circlePreset.revision:null;
     return {...clone(circlePreset),canManage:true,inherits:saved.approved?.name};
   }
   if(name==='apply_circle_plan_default'){
     assertBrowser(args.p_scope_token==='complex:a','activation checks the actual scope and revision');
     assertBrowser(identity==='teacher-a'&&args.p_student_id==='s-new'&&args.p_teacher_id==='t-a'&&((args.p_stage==='secondary'&&args.p_grade==='excellent')||(!saved.approved.boundaries&&args.p_stage===null&&args.p_grade===null)),'student scope');
     plans.push({id:'new',student_id:'s-new',circle_id:'aa',type:'memorization',status:'active',unit:'pages',daily_amount:1,name:'الحفظ',methodology_code:'custom',methodology_meta:{source:'complex_default',name:saved.approved.name}});
     return {ok:true};
   }
   if(name==='quran_surah_catalog')return quranRows;
   if(name==='list_plan_methodologies'||name==='list_juz_exam_alerts')return [];
   if(name==='preview_memorization_plan')return {projectedEndDate:'2027-01-15',teachingDays:17};
   return [];
 };
 const assertBrowser=(x,m)=>{if(!x)throw Error(m)};
 const directionAr={toward_nas:'نحو الناس',toward_fatiha:'نحو الفاتحة'};
 const unitAr={pages:'صفحات',lines:'أسطر'};
 const qref=x=>x?.surahName||'';
 window.mountPlan=()=>plansPage(document.querySelector('main'));
 window.testFirstOpen=async (student,withBoundaries)=>{
   identity='teacher-a';
   plans=clone(old);
   if(!withBoundaries) delete saved.approved.boundaries;
   const el=document.querySelector('main');
   el.dataset.focusStudent=student;
   el.dataset.firstAssignmentDate=today();
   await mountPlan();
 };
`;
(async()=>{
 new (require("node:vm").Script)(actual+fixture);
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
   const page=await browser.newPage({viewport:{width:360,height:820},hasTouch:true});
   page.setDefaultTimeout(5000);
   await page.route('http://fixture.test/',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html dir="rtl"><meta name="viewport" content="width=device-width,initial-scale=1"><main class="sl-live"></main></html>'}));
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   page.on('dialog',d=>d.accept());
   await page.goto('http://fixture.test/');await page.addStyleTag({content:styles});
   await page.addScriptTag({content:actual+fixture});
   await page.evaluate(()=>mountPlan());
   const picker=page.locator('select[name="planCircle"]');
   await picker.selectOption('complex:b');
   await page.getByRole('heading',{name:'مجمع ب',exact:true}).waitFor();
   await page.getByRole('button',{name:'الخطة العامة للمجمع',exact:true}).click();
   await page.locator('dialog[open]').getByText('لا توجد افتراضية مفعّلة',{exact:false}).waitFor();
   assert.equal(await page.evaluate(()=>calls.filter(x=>x.name==='get_complex_plan_default').at(-1).args.p_complex_id),'b');
   await page.locator('dialog[open]').getByRole('button',{name:'إغلاق'}).click();
   await picker.selectOption('complex:a');
   await page.getByRole('heading',{name:'مجمع أ',exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'إعداد خطة الطالب',exact:true}).count(),0);
   assert.equal(await page.evaluate(()=>localStorage.getItem('sanabil_outcome_selected_circle_v1:supervisor')),null);
   await page.getByRole('button',{name:'الخطة العامة للمجمع',exact:true}).click();
   const d=page.locator('dialog[open]');
   await d.getByText('لا توجد افتراضية مفعّلة',{exact:false}).waitFor();
   await d.getByText('مرجع المراجعة',{exact:true}).click();
   await d.getByText('جدول واحد للتوزيع',{exact:true}).waitFor();
   assert.equal(await d.locator('[name="secondary_excellentUnit"]').inputValue(),'pages');
   await d.locator('[name="memorizationDirection"]').selectOption('toward_fatiha');
   await d.getByRole('button',{name:'اعتمادها خطة افتراضية'}).click();
   await d.getByText('استكمل مقادير الأركان المطلوبة قبل الاعتماد.').waitFor();
   await d.getByRole('button',{name:'حفظ مسودة'}).click();
   await d.getByText('حُفظت المسودة دون تغيير الخطة المفعلة.').waitFor();
   for(const [name,amount] of [['recent','10'],['major','20']]){
     await d.locator('[name="'+name+'Enabled"]').check();
     await d.locator('[name="'+name+'Unit"]').selectOption('pages');
     await d.locator('[name="'+name+'Amount"]').fill(amount);
   }
   await d.locator('[name="majorDirection"]').selectOption('toward_nas');
   await d.getByRole('button',{name:'اعتمادها خطة افتراضية'}).click();
   await d.getByText('اعتُمدت الخطة الافتراضية للمجمع.').waitFor();
   assert.equal(await page.evaluate(()=>plans.length),3);
   assert.ok(await d.evaluate(x=>x.scrollWidth<=x.clientWidth+1),'no mobile horizontal scroll');
   await d.getByRole('button',{name:'إغلاق'}).click();
   await picker.selectOption('aa');
   await page.getByRole('button',{name:'إعداد خطة الطالب',exact:true}).waitFor();
   assert.equal(await page.evaluate(()=>localStorage.getItem('sanabil_outcome_selected_circle_v1:supervisor')),'aa');
   await page.evaluate(async()=>{identity='teacher-a';await mountPlan()});
   assert.equal(await page.locator('[name="planCircle"] option[value^="complex:"]').count(),0);
   assert.equal(await page.getByRole('button',{name:'الخطة العامة للمجمع',exact:true}).count(),0);
   await page.getByRole('button',{name:'إعداد خطة الطالب',exact:true}).click();
   await d.getByText('الافتراضية: خطة اختبار',{exact:false}).waitFor();
   assert.equal(await d.locator('[name="stage"]').inputValue(),'secondary');
   assert.equal(await d.locator('[name="surah"]').inputValue(),'4');
   assert.equal(await d.locator('[name="ayah"]').inputValue(),'3');
   assert.equal(await d.getByRole('button',{name:'إنشاء بالخطة العامة'}).isDisabled(),true);
   await d.locator('[name="student"]').selectOption('s-old');
   await d.getByText('للطالب خطة قائمة.',{exact:false}).waitFor();
   assert.equal(await d.getByRole('button',{name:'إنشاء بالخطة العامة'}).isDisabled(),true);
   await d.locator('[name="student"]').selectOption('s-new');
   await d.locator('[name="grade"]').selectOption('excellent');
   await d.getByRole('button',{name:'إنشاء بالخطة العامة'}).click();
   await page.getByText('أُنشئت خطة الطالب وفق الافتراضية المعتمدة.').waitFor();
   assert.equal(await page.evaluate(()=>plans.length),4);
   assert.deepEqual(await page.evaluate(()=>plans.slice(0,3)),await page.evaluate(()=>old));
   assert.equal(await page.evaluate(()=>calls.filter(c=>c.name==='apply_circle_plan_default').length),1);
   await page.getByRole('button',{name:'إعداد خطة الطالب',exact:true}).click();
   await page.locator('dialog[open]').getByText('خطة طالب متكاملة',{exact:true}).waitFor();
   assert.equal(await page.locator('dialog[open] select[name="methodology"] option[value="custom"]').count(),1);
   assert.equal(await page.locator('dialog[open] select[name="methodology"] option[value="remedial"]').count(),1);
   await page.locator('dialog[open]').evaluate(d=>d.close());
   await page.evaluate(()=>testFirstOpen('s-new',false));
   await page.getByText('فُعّلت الخطة الافتراضية المعتمدة لهذا الطالب.',{exact:false}).waitFor();
   assert.equal(await page.getByText('خطة اختبار',{exact:true}).count(),1);
   assert.equal(await page.evaluate(()=>calls.filter(c=>c.name==='apply_circle_plan_default').length),2);
   await page.evaluate(()=>testFirstOpen('s-old',false));
   assert.equal(await page.evaluate(()=>calls.filter(c=>c.name==='apply_circle_plan_default').length),2);
   assert.deepEqual(await page.evaluate(()=>plans),await page.evaluate(()=>old));
   assert.deepEqual(errors,[]);
   console.log('Plan page Chromium: editable draft, staged approval, responsive controls, student activation, existing plan preservation and individual/remedial options passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
