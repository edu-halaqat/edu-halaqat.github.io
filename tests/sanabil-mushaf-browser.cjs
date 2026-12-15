'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),a=require('node:assert/strict');
const fixture=process.env.MUSHAF_FIXTURES||'../sanabil-video-preview-v7/assets';
const pageURL='http://mushaf-fixture.test/';
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  for(const width of [320,390,1280]){
   const c=await b.newContext({viewport:{width,height:820},isMobile:width<600,hasTouch:width<600}),p=await c.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   const requests=[];
   await c.route('**/*',r=>{
    const url=r.request().url();if(url===pageURL)return r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><html dir="rtl"><meta name="viewport" content="width=device-width"><body><dialog id="out"><input value="مسودة"><button id="show">فتح المصحف</button></dialog></body></html>'});
    const f=url.startsWith('https://cdn.quran.ws/')&&url.match(/\/(\d{3})\.(svg|json)$/);
    if(!f)return r.abort();
    requests.push(url);const path=fixture+'/'+f[1]+'.'+f[2];
    if(!fs.existsSync(path))return r.abort();
    return r.fulfill({path,headers:{'access-control-allow-origin':'*'},contentType:f[2]==='svg'?'image/svg+xml':'application/json'});
   });
   await p.goto(pageURL);await p.addStyleTag({path:'sanabil-mushaf.css'});await p.addScriptTag({path:'sanabil-mushaf.js'});
   await p.evaluate(()=>{
    document.querySelector('#out').showModal();
    window.saved=[];window.writes=0;
    window.options=(start,end,track='memorization',readOnly=false)=>({assignment:{from:{surahNo:2,ayahNo:start},to:{surahNo:2,ayahNo:end}},track,anchor:document.querySelector('#show'),marks:saved,onChange:m=>{saved=m;writes++},readOnly});
    document.querySelector('#show').onclick=()=>SanabilMushaf.open(options(2,7))
   });
   await p.locator('#show').click();
   const d=p.locator('.sm-dialog'),sheet=d.locator('.sm-sheet');
   try{await sheet.waitFor({timeout:8000})}catch(e){throw Error(await d.locator('.sm-status').innerText())}
   a.equal(await d.locator('.sm-word').count(),(JSON.parse(fs.readFileSync(fixture+'/002.json','utf8')).words.filter(w=>/^2:[2-5]$/.test(w.ayah_key))).length);
   a(await p.locator('#out').evaluate(e=>e.open));
   const first=d.locator('.sm-word').first();
   const color=async loc=>loc.evaluate(el=>getComputedStyle(el.querySelector('rect')).fill);
   const baseFill=await color(first),second=d.locator('.sm-word').nth(1);
   const noFrame=async()=>first.evaluate(el=>{
    const s=getComputedStyle(el),rect=getComputedStyle(el.querySelector('rect'));
    return s.outlineStyle==='none'&&s.boxShadow==='none'&&rect.stroke==='none'&&
       getComputedStyle(el.querySelector('rect')).webkitTapHighlightColor==='rgba(0, 0, 0, 0)';
   });
   const clicked=async()=>width<600?first.tap():first.click();
   await first.focus();a(await noFrame());
   await clicked();a.equal(await first.getAttribute('data-kind'),'doubt');
   a.equal(await color(first),'rgb(227, 175, 38)');a(await noFrame());
   await clicked();a.equal(await first.getAttribute('data-kind'),'error');
   a.equal(await color(first),'rgb(227, 103, 92)');a(await noFrame());
   await clicked();a.equal(await first.getAttribute('data-kind'),'');a.equal(await color(first),baseFill);
   if(width<600){
    await first.scrollIntoViewIfNeeded();
    const geo=await first.boundingBox(),cx=geo.x+geo.width/2,cy=geo.y+geo.height/2;
    const cdp=await c.newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:cx,y:cy}]});
    await p.waitForTimeout(680);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   }else await first.click({delay:650});
   a.equal(await first.getAttribute('data-kind'),'tajweed');a.equal(await color(first),'rgb(164, 134, 218)');
   a(await noFrame());a.equal(await color(second),baseFill);

   a.match(await d.locator('.sm-count'+'er').innerText(),/خطأ تجويدي ١/);
   await d.getByRole('button',{name:'التالية'}).click();await sheet.waitFor();
   a.match(await d.locator('.sm-nav').innerText(),/صفحة ٣/);
   await d.getByRole('button',{name:'تصغير النافذة'}).click();
   await p.getByRole('button',{name:'استعادة المصحف'}).waitFor();
   a(await p.locator('#out').evaluate(e=>e.open));
   a.equal(await p.locator('#out input').inputValue(),'مسودة');
   await p.getByRole('button',{name:'استعادة المصحف'}).click();
   a.match(await d.locator('.sm-nav').innerText(),/صفحة ٣/);
   await d.getByRole('button',{name:'السابقة'}).click();await sheet.waitFor();
   a.equal(await first.getAttribute('data-kind'),'tajweed');
   await d.getByRole('button',{name:'تصغير صفحة المصحف'}).click();
   a(await sheet.evaluate(el=>Number(el.style.getPropertyValue('--sm-scale'))<1));
   await d.getByRole('button',{name:'إغلاق',exact:true}).click();await d.waitFor({state:'detached'});
   await p.evaluate(()=>SanabilMushaf.open(options(2,2,'recentReview',true)));
   await sheet.waitFor();a.equal(await d.locator('.sm-word[role=button]').count(),0);a.equal(await p.evaluate(()=>writes),4);
   a(requests.every(url=>!url.includes('?')&&/^https:\/\/cdn.quran.ws\/svg\/elements\/v2.0.0\/words\/(pages|index\/by-page)\/\d{3}\.(svg|json)$/.test(url)));
   a.deepEqual(errors,[]);
   if(width===390&&process.env.MUSHAF_SHOT){await d.getByRole('button',{name:'إغلاق',exact:true}).click();await d.waitFor({state:'detached'});await p.locator('#show').click();await sheet.waitFor();await p.screenshot({path:process.env.MUSHAF_SHOT})}
   await c.close();
  }
  console.log('Mushaf browser: 320, 390 and 1280 px; highlights, gestures, changing page, minimized restoration, read-only all passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
