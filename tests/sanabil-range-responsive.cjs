'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright');
const live = fs.readFileSync('sanabil-live-v12.js', 'utf8');
const styles = process.env.RANGE_BASELINE
  ? execFileSync('git', ['show', 'HEAD:sanabil-identity.css'], {encoding:'utf8'})
  : fs.readFileSync('sanabil-identity.css', 'utf8');
const handlers = live.slice(live.indexOf('  const lessonRangeLabel='), live.indexOf('  const renderSummary=', live.indexOf('  const openInlineRangeEditor=')));
const inlineCss = live.match(/simpleDailyRangeStyle\.textContent='([^']+)'/)[1];
const types = ['الحفظ الجديد','المراجعة الصغرى','المراجعة الكبرى'];
(async()=>{
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 let checked=0;
 try {
  const context=await browser.newContext({hasTouch:true});
  await context.route('**/*', r=>r.abort()); // Never use real student data or remote requests.
  const page=await context.newPage(); const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  for (const [width,height,cardWidth,dialog] of [
   [768,1024,210,true],[1024,768,296,true],[1024,768,210,true],[1024,768,350,false],
   [320,740,86,true],[390,844,104,true],[430,932,123,true],[844,390,235,true],
   [1366,900,308,true],[1366,900,570,false]]) {
   await page.setViewportSize({width,height});
   const wrapper=dialog?'sl-day-roster-dialog':'detail';
   await page.setContent('<html lang="ar" dir="rtl"><main class="sl-live"><div class="sl-data"><form class="sl-outcome-session"><div class="'+wrapper+'"><div class="sl-tracks" id="box"></div></div></form><button type="button" data-action="load">إعادة التحميل</button></div></main></html>');
   await page.addStyleTag({content:styles+'\n*{box-sizing:border-box} .sl-live .sl-tracks#box{display:grid;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:5px!important;width:min(100%,'+ (cardWidth*3+10) +'px)}'+(dialog?'':'.sl-live .sl-tracks#box{display:block!important;width:min(100%,'+cardWidth+'px)}')+' .sl-track{border:1px solid #ccc;padding:6px;min-width:0}.sl-range-fixture{font:16px Arial}'});
   await page.addStyleTag({content:inlineCss});
   await page.addScriptTag({content:`
    (() => {
      document.body.classList.add('sl-range-fixture');
      const box=document.querySelector('#box'),root=document.querySelector('main');
      const esc=String, whatsappSurahName=r=>r.surahNo===2?'البقرة':'آل عمران';
      const button=(label)=>'<button type="button">'+label+'</button>';
      const allowRangeEdit=true,readOnly=false,gradeButtons=()=>'',metricControls=()=>'',gradeValue=()=>0,states=[{},{},{}];
      const titles=${JSON.stringify(types)};
      const quranCatalog=async()=>[{surahNo:2,name:'البقرة',ayahCount:286},{surahNo:3,name:'آل عمران',ayahCount:200}];
      const initial=()=>({dayId:'fixture',from:{surahNo:2,ayahNo:12},to:{surahNo:3,ayahNo:14}});
      const records=titles.map(initial); records.forEach((r,i)=>r.dayId='day-'+i);
      window.rpcCalls=[];window.refreshes=0;window.submits=0;
      const saveDrafts=()=>{};
      const rpc=async (name,p)=>{
        rpcCalls.push({name,p});
        const r=records.find(x=>x.dayId===p.p_day_id);
        r.from={surahNo:p.p_from_surah,ayahNo:p.p_from_ayah,ayahIndex:p.p_from_surah*300+p.p_from_ayah};
        r.to={surahNo:p.p_to_surah,ayahNo:p.p_to_ayah,ayahIndex:p.p_to_surah*300+p.p_to_ayah};
        return {from:r.from,to:r.to};
      };
      const sb=()=>({from:()=>({select:()=>({eq:(_,id)=>({single:()=>{const r=records.find(x=>x.dayId===id);return {target_from:r.from,target_to:r.to};}})})})});
      const result=async x=>x;
      ${handlers}
      const paint=()=>{
        box.innerHTML=records.map((r,i)=>track(r,i,'kind',titles[i],r.dayId)).join('');
        records.forEach((r,i)=>openInlineRangeEditor(r,titles[i],r.dayId,'synthetic-student'));
      };
      root.querySelector('[data-action=load]').addEventListener('click',()=>{refreshes++;paint()});
      root.querySelector('form').onsubmit=e=>{e.preventDefault();submits++};
      paint();
    })();`});
   for(let i=0;i<3;i++){
    const card=page.locator('[data-daily-track="day-'+i+'"]');
    await card.getByRole('button',{name:'تعديل المقرر'}).click();
    const editor=card.locator('.sl-inline-lesson-editor');
    const bounds=await editor.evaluate(el=>{
      const panel=el.getBoundingClientRect(), grid=el.querySelector('.sl-inline-range-grid');
      const fields=[...grid.querySelectorAll('input,select')];
      const controls=[...fields,...el.querySelectorAll('.sl-inline-range-actions button')];
      return {width:el.clientWidth, columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length, dir:getComputedStyle(grid).direction,
        visible:controls.every(c=>{const b=c.getBoundingClientRect();return b.width>0&&b.height>=44&&b.left>=Math.max(panel.left,0)-1&&b.right<=Math.min(panel.right,innerWidth)+1}),
        ayahWidth:fields[3].getBoundingClientRect().width,
        rows:fields.map(c=>Math.round(c.getBoundingClientRect().top))};
    });
    assert(bounds.visible,`controls clip at ${width}×${height}, card ${cardWidth}, track ${i}: ${JSON.stringify(bounds)}`);
    assert.equal(bounds.dir,'rtl'); assert(bounds.ayahWidth>=55, `narrow ayah at ${width}x${height}, card ${cardWidth}, track ${i}: ${JSON.stringify(bounds)}`);
    const expected=cardWidth>=500?4:cardWidth>=180?2:1;
    assert.equal(bounds.columns,expected);
    if(expected===2){assert(bounds.rows[0]===bounds.rows[1]&&bounds.rows[2]===bounds.rows[3]&&bounds.rows[2]>bounds.rows[0]);}
    await card.locator('[name=toSurah]').selectOption('2');
    await card.locator('[name=toAyah]').fill('123');
    await card.getByRole('button',{name:'حفظ المقرر'}).click();
    await card.getByText(/إلى الآية 123/).waitFor();
    await card.getByRole('button',{name:'تعديل المقرر'}).click();
    assert.equal(await card.locator('[name=toAyah]').inputValue(),'123');
    await card.locator('[name=toAyah]').fill('130');
    await card.getByRole('button',{name:'إلغاء'}).click();
    assert(!await editor.isVisible());
    const calls=await page.evaluate(()=>({rpc:rpcCalls,refreshes,submits}));
    assert.equal(calls.rpc.length,i+1);
    assert.equal(calls.refreshes,i+1);
    assert.equal(calls.submits,0);
    assert.deepEqual(calls.rpc[i],{name:'update_quran_daily_range_guarded',p:{p_day_id:'day-'+i,p_from_surah:2,p_from_ayah:12,p_to_surah:2,p_to_ayah:123}});
    assert.match(await card.locator('[data-range-display]').textContent(),/إلى الآية 123/);
    checked++;
   }
  }
  assert.deepEqual(errors,[]);
  console.log(`PASS: ${checked} viewport/assignment flows (RTL, bounds, 123, save, reopen, cancel)`);
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
