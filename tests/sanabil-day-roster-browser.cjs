'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const live=fs.readFileSync('sanabil-live-v12.js','utf8');
const helper=live.slice(live.indexOf('function mountDailyRoster('),live.indexOf('const dayKindLabels='));
const styles=fs.readFileSync('sanabil-identity.css','utf8');
assert(live.includes("'sanabil_daily_roster_view_v1:'+activeUserId"));
assert(live.includes("const found=box._sanabilDayRoster?.open(i)||box._sanabilQuick?.showDetailed?.(i)"));
const names=['أحمد سالم','إبراهيم عبد الرحمن سعد','يزن خالد','عبد الرحمن محمد عبدالله القحطاني'];
let count=0;
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const context=await browser.newContext();
  await context.route('**/*',route=>route.request().url()==='http://fixture.test/'?route.fulfill({contentType:'text/html',body:'<!doctype html><html dir="rtl"><main class="sl-live"></main></html>'}):route.abort());
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://fixture.test/');await page.addStyleTag({content:styles});
  await page.addScriptTag({content:helper});
  function mount(names,policy='both',key='teacher-a') {
   const root=document.querySelector('main');root.dataset.teacherView=policy;
   root.innerHTML='<div class="sl-data"><form class="sl-outcome-session"><div class="sl-student-grid"></div><button type="submit">حفظ المجموعة</button></form></div>';
   const box=root.querySelector('.sl-data'),grid=box.querySelector('.sl-student-grid');
   window.writes=0;window.saved=[];
   box.querySelector('form').onsubmit=e=>{e.preventDefault();writes++};
   for(const [i,name] of names.entries()){
    const card=document.createElement('article');card.className='sl-student-card';card.dataset.studentCard=i;card.dataset.attendance='present';
    card.innerHTML='<h4></h4><input name="note'+i+'"><button type="button" class="save">حفظ الحصيلة</button><small data-save-status></small>';
    card.querySelector('h4').textContent=name;
    card.querySelector('.save').onclick=()=>{saved.push(i);card.querySelector('small').dataset.saved='saved'};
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
   assert.equal(await page.locator('.sl-day-roster-open:visible').count(),4);
   assert.equal(await grid.isVisible(),false);
   // Reproduce the live mobile app's body + panel gutters. The former
   // 10rem minimum silently made the phone's Cards mode a single column.
   await page.locator('main').evaluate(el=>{el.style.marginInline='12px';el.style.paddingInline='9px'});
   const deck=page.locator('.sl-day-roster-deck');
   await page.getByRole("button",{name:"بطاقات",exact:true}).click();
   const positions=()=>deck.locator('.sl-day-roster-row').evaluateAll(rows=>rows.map(el=>({x:el.offsetLeft,y:el.offsetTop})));
   const firstRow=spots=>spots.filter(x=>x.y===spots[0].y).length;
   assert.equal(firstRow(await positions()),width<360?2:width<=600?3:4,'actual rendered card columns at '+width);
   await page.getByRole('button',{name:'قائمة',exact:true}).click();
   assert.equal(await page.locator('.sl-day-roster-deck').getAttribute('data-view'),'list');
   assert.equal(firstRow(await positions()),1,'list must stay one column at '+width);
   const search=page.getByRole('searchbox');
   await search.fill('ابراهيم');
   assert.equal(await page.locator('.sl-day-roster-open:visible').count(),1);
   await search.press('Enter');assert.equal(await page.evaluate(()=>writes),0);
   await page.locator('.sl-day-roster-open:visible').click();
   assert.equal(await cards.nth(1).isVisible(),true);
   assert.equal(await page.locator('[data-student-card]:visible').count(),1);
   await cards.nth(1).locator('input').fill('مسودة محلية لمعلم تجريبي');
   await back.click();
   assert.equal(await page.locator('.sl-day-roster-open:visible').count(),1);
   await page.locator('.sl-day-roster-open:visible').click();
   assert.equal(await cards.nth(1).locator('input').inputValue(),'مسودة محلية لمعلم تجريبي');
   assert(await cards.nth(1).evaluate(el=>el===original[1]&&el.closest('form')!==null));
   await cards.nth(1).getByRole('button',{name:'حفظ الحصيلة'}).click();
   assert.deepEqual(await page.evaluate(()=>saved),[1]);
   await back.click();
   assert.match(await page.locator('.sl-day-roster-open:visible .sl-day-roster-status').innerText(),/محفوظة/);
   await search.fill('غير موجود');
   assert.equal(await page.locator('.sl-day-roster-open:visible').count(),0);
   assert(await page.getByText('لا يوجد طالب مطابق للبحث.').isVisible());
   await page.evaluate(()=>document.querySelector('.sl-data')._sanabilDayRoster.open(3));
   assert.equal(await cards.nth(3).isVisible(),true);
   await back.click();assert.equal(await search.inputValue(),'');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
   assert.equal(await page.evaluate(()=>writes),0);
   count++;
  }
  await page.evaluate(mount,names);
  assert.equal(await page.locator('.sl-day-roster-deck').getAttribute('data-view'),'list');
  await page.evaluate(mount,names.map(n=>n+' ثان'));
  assert.equal(await page.locator('.sl-day-roster-open:visible').count(),4);
  await page.evaluate(n=>{document.querySelector('main').dataset.teacherView='fast';const w=document.querySelector('.sl-data');return !!w},names);
  await page.evaluate(({source,names})=>{eval(source);const root=document.querySelector('main');root.innerHTML='<div class="sl-data"><form class="sl-outcome-session"><div class="sl-student-grid"><article class="sl-student-card"></article></div></form></div>';installOutcomeStudentSearch(root.firstChild,names.slice(0,1),'',null,['default'],'teacher-b')},{source:helper,names});
  assert.equal(await page.locator('.sl-day-roster').count(),0,'the centrally enforced fast-only mode is unchanged');
  assert.deepEqual(errors,[]);
  console.log('PASS: daily roster, mobile/desktop ('+count+' widths), same detail node and draft, save targets one student, search, preferred view, fast-only policy');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
