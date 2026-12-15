'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const live=fs.readFileSync('sanabil-live-v12.js','utf8');
const helper=live.slice(live.indexOf('function mountDailyRoster('),live.indexOf('const dayKindLabels='));
const styles=fs.readFileSync('sanabil-identity.css','utf8');
assert(live.includes("'sanabil_daily_roster_view_v1:'+activeUserId"));
assert(live.includes("const found=box._sanabilDayRoster?.open(i)||box._sanabilQuick?.showDetailed?.(i)"));
const names=['أحمد سالم','إبراهيم عبد الرحمن سعد','يزن خالد','عبد الرحمن محمد عبدالله القحطاني','محمود جمال حسن','عمر بدر حسين','أنس محمد زيد','راشد جابر أحمد'];
let count=0;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const context=await browser.newContext({hasTouch:true});
  await context.route('**/*',route=>route.request().url()==='http://fixture.test/'?route.fulfill({contentType:'text/html',body:'<!doctype html><html dir="rtl"><meta name="viewport" content="width=device-width,initial-scale=1"><main class="sl-live"></main></html>'}):route.abort());
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://fixture.test/');await page.addStyleTag({content:styles});
  await page.addScriptTag({content:helper});
  function mount(names,policy='both',key='teacher-a') {
   const root=document.querySelector('main');root.dataset.teacherView=policy;
   root.innerHTML='<div class="sl-data"><form class="sl-outcome-session"><div class="sl-student-grid"></div><button type="submit">حفظ المجموعة</button></form></div>';
   const box=root.querySelector('.sl-data'),grid=box.querySelector('.sl-student-grid');
   window.writes=0;window.saved=[];window.mockResult='saved';
   box.querySelector('form').onsubmit=e=>{e.preventDefault();writes++};
   for(const [i,name] of names.entries()){
    const card=document.createElement('article');card.className='sl-student-card';card.dataset.studentCard=i;card.dataset.attendance='present';
    const tracks=['الحفظ الجديد','المراجعة الصغرى','المراجعة الكبرى'].map(heading=>'<section class="sl-track"><div class="sl-track-head"><div class="sl-lesson-summary"><b>'+heading+'</b><p class="sl-lesson-range">'+({'الحفظ الجديد':'سورة الفتح، من الآية ١٦ إلى الآية ١٨','المراجعة الصغرى':'من سورة الفتح، الآية ١ إلى سورة الحجرات، الآية ١٨','المراجعة الكبرى':'من سورة الذاريات، الآية ٣١ إلى سورة القمر، الآية ٥٥، مع مراجعة إضافية من سورة الرحمن'}[heading])+'</p></div><div class="sl-lesson-tools"><button type="button" data-action="mushaf-fixture">فتح المصحف</button><button type="button" data-action="adjust-fixture">تعديل المقرر</button></div></div><div class="sl-grade-grid"><button type="button">ممتاز</button><button type="button">جيد جدًا</button><button type="button">جيد</button><button type="button">لم يسمع</button><button type="button">لم يحفظ</button></div><div class="sl-metric-counter"><span class="sl-metric-title">الشكوك</span><div class="sl-metric-buttons"><button type="button">−</button><input type="number" data-metric-count value="0"><button type="button">+</button></div></div></section>').join('');
    card.innerHTML='<header><h4></h4></header><div class="sl-tracks">'+tracks+'</div><input name="note'+i+'"><button type="button" class="save" data-action="save-student-'+i+'">حفظ الحصيلة</button><small data-save-status></small>';
    card.querySelector('h4').textContent=name;
    const att=document.createElement('div');att.className='sl-att-grid';
    att.innerHTML=['حاضر','متأخر','مستأذن','غائب'].map(x=>'<button type="button" class="button button-soft">'+x+'</button>').join('');
    card.querySelector('header').after(att);
    const actions=document.createElement('details');actions.className='sl-student-tools';actions.innerHTML='<summary>أدوات الطالب</summary>';
    const day=document.createElement('div');day.className='sl-student-day-kind';
    day.innerHTML='<label>تصنيف اليوم<select aria-label="تصنيف اليوم"><option>دراسي</option><option>اختبار</option></select></label><button type="button">تأجيل حفظ اليوم</button>';
    card.append(actions);card.querySelector('header').after(day);
    day.querySelector('button').onclick=()=>{window.skipFixture=(window.skipFixture||0)+1};

    card.querySelector('.save').onclick=()=>{
     saved.push(i);
     const api=box._sanabilDayRoster,ticket=api.approvalTicket(i),status=card.querySelector('small');
     status.textContent=mockResult==='draft'?'تعذر حفظ الحصيلة':mockResult==='queued'?'بانتظار المزامنة':'تم الحفظ والتحقق من الخادم';
     status.dataset.saved=mockResult;
     if(mockResult!=='draft')api.approved(i,ticket);
    };
    grid.append(card);
   }
   window.original=[...grid.children];
   installOutcomeStudentSearch(box,names,'',null,names.map((_,i)=>'synthetic-'+i),key);
  }
  for(const width of [320,344,360,390,412,1280]){
   await page.setViewportSize({width,height:820});
   await page.evaluate(mount,names);const cards=page.locator('[data-student-card]');
   const back=page.getByRole('button',{name:'العودة إلى سجل اليوم',exact:false});
   const grid=page.locator('.sl-student-grid');
   const dialog=page.getByRole('dialog'),approve=page.getByRole('button',{name:'اعتماد الحصيلة',exact:true});
   const smaller=page.getByRole('button',{name:'تصغير البطاقات'}),larger=page.getByRole('button',{name:'تكبير البطاقات'});
   assert.equal(await page.locator('.sl-day-roster-open:visible').count(),names.length);
   assert.equal(await grid.isVisible(),false);
   // Reproduce the live mobile app's body + panel gutters. The former
   // 10rem minimum silently made the phone's Cards mode a single column.
   await page.locator('main').evaluate(el=>{el.style.marginInline='12px';el.style.paddingInline='9px'});
   const deck=page.locator('.sl-day-roster-deck');
   await page.getByRole("button",{name:"بطاقات",exact:true}).click();
   await larger.click();
   assert.equal(await deck.getAttribute('data-card-size'),'medium');
   await larger.click();
   assert.equal(await deck.getAttribute('data-card-size'),'large');
   assert(await larger.isDisabled());
   await smaller.click();
   await smaller.click();
   await smaller.click();
   assert.equal(await deck.getAttribute('data-card-size'),'compact');
   assert(!await smaller.isDisabled());
   const positions=()=>deck.locator('.sl-day-roster-row').evaluateAll(rows=>rows.map(el=>({x:el.offsetLeft,y:el.offsetTop})));
   const firstRow=spots=>spots.filter(x=>x.y===spots[0].y).length;
   const compactCount=firstRow(await positions());
   if(width<=600) assert.equal(compactCount,width<360?3:4,'compact columns at '+width); else assert(compactCount>=4);
   await smaller.click();
   assert.equal(await deck.getAttribute('data-card-size'),'dense');
   const denseCount=firstRow(await positions());
   if (width<=600) assert.equal(denseCount,width<380?4:5,'dense columns at '+width);
   await smaller.click();
   assert.equal(await deck.getAttribute('data-card-size'),'micro');
   if (width<=600) assert.equal(firstRow(await positions()),width<380?5:6,'micro columns at '+width);
   assert(await smaller.isDisabled());
   assert.equal(await deck.locator('.sl-day-roster-open').nth(3).getAttribute('aria-label'),names[3]+' · فتح الحصيلة');
   assert(await deck.locator('.sl-day-roster-open').evaluateAll(bs=>bs.every(b=>b.getBoundingClientRect().width>=44)));
   await larger.click();await larger.click();await larger.click();
   assert.equal(await deck.getAttribute('data-card-size'),'small');
   if(width<=600) assert.equal(firstRow(await positions()),width<360?2:3,'normal card columns at '+width); else assert(firstRow(await positions())>=4);
   await page.getByRole('button',{name:'قائمة',exact:true}).click();
   assert.equal(await page.locator('.sl-day-roster-deck').getAttribute('data-view'),'list');
   assert.equal(firstRow(await positions()),1,'list must stay one column at '+width);
   const search=page.getByRole('searchbox');
   await search.fill('ابراهيم');
   assert.equal(await page.locator('.sl-day-roster-open:visible').count(),1);
   await search.press('Enter');assert.equal(await page.evaluate(()=>writes),0);
   await page.locator('.sl-day-roster-open:visible').click();
   assert.equal(await cards.nth(1).isVisible(),true);
   assert(await dialog.isVisible());
   const attendance=await dialog.locator('.sl-att-grid button:visible').evaluateAll(bs=>bs.map(b=>[b.offsetTop,b.offsetLeft]));
   assert.equal(attendance.length,4);assert.equal(new Set(attendance.map(x=>x[0])).size,1);assert.equal(new Set(attendance.map(x=>x[1])).size,4);
   const kind=cards.nth(1).getByLabel('تصنيف اليوم');
   assert.equal(await kind.isVisible(),false);
   await cards.nth(1).getByText('أدوات الطالب',{exact:true}).click();
   assert(await kind.isVisible());
   const before=await page.evaluate(()=>window.skipFixture||0);
   await dialog.getByRole('button',{name:'تأجيل حفظ اليوم'}).click();
   assert.equal(await page.evaluate(()=>window.skipFixture),before+1,'existing control listener stays attached');
   await cards.nth(1).getByText('أدوات الطالب',{exact:true}).click();

   assert.match(await dialog.getAttribute('aria-labelledby'),/sl-day-outcome-title/);
   const trackLayout=await cards.nth(1).locator('.sl-track').evaluateAll(tracks=>tracks.map(t=>({top:Math.round(t.getBoundingClientRect().top),bottom:Math.round(t.getBoundingClientRect().bottom),left:Math.round(t.getBoundingClientRect().left),fits:t.scrollWidth<=t.clientWidth+1})));
   assert.equal(new Set(trackLayout.map(t=>t.top)).size,1,'three assignments share one row at '+width);
   assert.equal(new Set(trackLayout.map(t=>t.bottom)).size,1,'track frames have a shared bottom at '+width);
   for(const selector of ['.sl-lesson-range','[data-action=mushaf-fixture]','[data-action=adjust-fixture]','.sl-grade-grid','.sl-grade-grid button:nth-child(3)']){
    const tops=await cards.nth(1).locator(selector).evaluateAll(nodes=>nodes.map(n=>Math.round(n.getBoundingClientRect().top)));
    assert.equal(tops.length,3,'three rows '+selector);
    assert.equal(new Set(tops).size,1,selector+' aligns at '+width+': '+tops.join(','));
   }

   assert.equal(new Set(trackLayout.map(t=>t.left)).size,3);
   assert(trackLayout.every(t=>t.fits),'no card horizontal overflow at '+width);
   const metricsFit=await cards.nth(1).locator('.sl-metric-buttons').evaluateAll(groups=>groups.every(g=>{
    const box=g.getBoundingClientRect();return [...g.children].every(c=>{const b=c.getBoundingClientRect();return b.left>=box.left-1&&b.right<=box.right+1});
   }));
   assert(metricsFit,'all counter controls fit within their own track at '+width);
   await cards.nth(1).locator('[name="note1"]').press('Enter');
   assert.equal(await page.evaluate(()=>writes),0,'Enter in dialog cannot submit the circle');
   assert.equal(await page.locator('[data-student-card]:visible').count(),1);
   await cards.nth(1).locator('[name="note1"]').fill('مسودة محلية لمعلم تجريبي');
   await back.click();
   assert.equal(await page.locator('.sl-day-roster-open:visible').count(),1);
   await page.locator('.sl-day-roster-open:visible').click();
   assert.equal(await cards.nth(1).locator('[name="note1"]').inputValue(),'مسودة محلية لمعلم تجريبي');
   assert(await cards.nth(1).evaluate(el=>el===original[1]&&el.closest('form')!==null));
   await page.evaluate(()=>{window.mockResult='draft'});
   await approve.click();
   assert(await dialog.isVisible(),'a failed save must not close the dialog');
   assert(await page.getByText('تعذر حفظ الحصيلة',{exact:true}).filter({visible:true}).isVisible());
   await page.evaluate(()=>{window.mockResult='queued'});
   await approve.click();
   assert(await dialog.isVisible(),'queued is not approval');
   await cards.nth(1).locator('[data-save-status]').evaluate(el=>{el.dataset.saved='saved';el.textContent='تمت المزامنة'});
   await dialog.waitFor({state:'hidden'});
   await page.locator('.sl-day-roster-open:visible').click();
   await page.evaluate(()=>{window.mockResult='saved'});
   await approve.click();
   assert(!await dialog.isVisible(),'explicit verified approval closes the dialog');
   assert.deepEqual(await page.evaluate(()=>saved),[1,1,1]);
   assert.match(await page.locator('.sl-day-roster-open:visible .sl-day-roster-status').innerText(),/محفوظة/);
   await search.fill('غير موجود');
   assert.equal(await page.locator('.sl-day-roster-open:visible').count(),0);
   assert(await page.getByText('لا يوجد طالب مطابق للبحث.').isVisible());
   await page.evaluate(()=>document.querySelector('.sl-data')._sanabilDayRoster.open(3));
   assert.equal(await cards.nth(3).isVisible(),true);
   await page.keyboard.press('Escape');assert(!await dialog.isVisible());assert.equal(await search.inputValue(),'');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
   assert.equal(await page.evaluate(()=>writes),0);
   count++;
  }
  await page.evaluate(mount,names);
  assert.equal(await page.locator('.sl-day-roster-deck').getAttribute('data-view'),'list');
  await page.evaluate(mount,names.map(n=>n+' ثان'));
  assert.equal(await page.locator('.sl-day-roster-open:visible').count(),names.length);
  await page.evaluate(n=>{document.querySelector('main').dataset.teacherView='fast';const w=document.querySelector('.sl-data');return !!w},names);
  await page.evaluate(({source,names})=>{eval(source);const root=document.querySelector('main');root.innerHTML='<div class="sl-data"><form class="sl-outcome-session"><div class="sl-student-grid"><article class="sl-student-card"></article></div></form></div>';installOutcomeStudentSearch(root.firstChild,names.slice(0,1),'',null,['default'],'teacher-b')},{source:helper,names});
  assert.equal(await page.locator('.sl-day-roster').count(),0,'the centrally enforced fast-only mode is unchanged');
  assert.deepEqual(errors,[]);
  console.log('PASS: daily roster, mobile/desktop ('+count+' widths), same detail node and draft, save targets one student, search, preferred view, fast-only policy');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
