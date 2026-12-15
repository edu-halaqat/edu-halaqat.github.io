/* Madinah (KFGQPC 1441 / Hafs). The viewer sends only public page numbers to the image CDN. */
(()=>{
'use strict';
const [surahs,pageStarts]=[[["الفاتحة",7],["البقرة",286],["آل عمران",200],["النساء",176],["المائدة",120],["الأنعام",165],["الأعراف",206],["الأنفال",75],["التوبة",129],["يونس",109],["هود",123],["يوسف",111],["الرعد",43],["إبراهيم",52],["الحجر",99],["النحل",128],["الإسراء",111],["الكهف",110],["مريم",98],["طه",135],["الأنبياء",112],["الحج",78],["المؤمنون",118],["النور",64],["الفرقان",77],["الشعراء",227],["النمل",93],["القصص",88],["العنكبوت",69],["الروم",60],["لقمان",34],["السجدة",30],["الأحزاب",73],["سبإ",54],["فاطر",45],["يسٓ",83],["الصافات",182],["صٓ",88],["الزمر",75],["غافر",85],["فصلت",54],["الشوري",53],["الزخرف",89],["الدخان",59],["الجاثية",37],["الأحقاف",35],["محمد",38],["الفتح",29],["الحجرات",18],["قٓ",45],["الذاريات",60],["الطور",49],["النجم",62],["القمر",55],["الرحمٰن",78],["الواقعة",96],["الحديد",29],["المجادلة",22],["الحشر",24],["الممتحنة",13],["الصف",14],["الجمعة",11],["المنافقون",11],["التغابن",18],["الطلاق",12],["التحريم",12],["الملك",30],["القلم",52],["الحاقة",52],["المعارج",44],["نوح",28],["الجن",28],["المزمل",20],["المدثر",56],["القيامة",40],["الإنسان",31],["المرسلات",50],["النبإ",40],["النازعات",46],["عبس",42],["التكوير",29],["الانفطار",19],["المطففين",36],["الانشقاق",25],["البروج",22],["الطارق",17],["الأعلى",19],["الغاشية",26],["الفجر",30],["البلد",20],["الشمس",15],["الليل",21],["الضحى",11],["الشرح",8],["التين",8],["العلق",19],["القدر",5],["البينة",8],["الزلزلة",8],["العاديات",11],["القارعة",11],["التكاثر",8],["العصر",3],["الهمزة",9],["الفيل",5],["قريش",4],["الماعون",7],["الكوثر",3],["الكافرون",6],["النصر",3],["المسد",5],["الإخلاص",4],["الفلق",5],["الناس",6]],[0,7,12,23,31,36,44,55,64,68,76,83,90,95,100,108,112,119,126,133,141,148,152,160,170,176,183,188,193,197,203,209,217,222,226,231,237,240,244,252,255,259,263,266,271,276,281,288,289,293,302,308,315,322,330,338,345,354,363,370,376,384,393,401,408,414,425,433,441,446,450,458,466,473,479,487,493,499,504,507,512,516,519,526,530,537,544,552,558,567,572,579,584,587,594,598,606,614,620,627,633,640,647,655,663,668,671,674,678,682,686,692,700,705,710,714,719,726,733,739,746,752,759,764,772,777,782,789,797,807,816,824,833,841,848,857,862,870,879,883,890,899,907,913,919,926,931,935,940,946,954,965,976,984,991,997,1005,1011,1021,1027,1035,1041,1049,1058,1074,1084,1091,1097,1103,1109,1113,1117,1124,1132,1141,1149,1160,1168,1176,1185,1193,1200,1205,1212,1221,1229,1235,1241,1248,1255,1261,1266,1271,1275,1282,1289,1296,1303,1307,1314,1321,1328,1334,1341,1346,1352,1357,1364,1370,1378,1384,1389,1397,1406,1417,1425,1434,1442,1452,1461,1470,1478,1485,1492,1501,1510,1518,1526,1535,1544,1554,1561,1570,1581,1590,1600,1610,1618,1626,1633,1639,1648,1659,1665,1674,1682,1691,1699,1707,1712,1720,1725,1735,1741,1749,1755,1760,1768,1774,1783,1792,1802,1817,1833,1853,1872,1892,1907,1915,1927,1935,1943,1955,1965,1973,1980,1988,1994,2003,2011,2019,2029,2036,2046,2056,2067,2078,2087,2095,2104,2115,2125,2133,2144,2155,2160,2167,2174,2185,2193,2201,2214,2223,2237,2250,2261,2275,2288,2301,2314,2326,2345,2360,2385,2399,2412,2424,2435,2446,2461,2473,2483,2493,2507,2518,2527,2540,2555,2564,2573,2584,2595,2600,2610,2618,2625,2633,2641,2650,2659,2667,2673,2690,2700,2715,2732,2747,2762,2777,2791,2801,2811,2818,2822,2827,2834,2844,2849,2852,2857,2866,2875,2887,2898,2910,2922,2932,2951,2971,2992,3015,3043,3068,3091,3115,3138,3159,3172,3181,3194,3203,3214,3222,3235,3247,3257,3265,3273,3280,3287,3295,3302,3311,3322,3329,3336,3346,3354,3363,3370,3378,3385,3392,3403,3414,3424,3433,3441,3450,3459,3469,3480,3488,3497,3503,3514,3523,3533,3539,3548,3555,3563,3568,3576,3583,3587,3595,3606,3613,3620,3628,3637,3645,3654,3663,3671,3678,3690,3698,3704,3717,3732,3745,3759,3775,3788,3812,3839,3864,3890,3914,3941,3970,3986,3996,4012,4031,4053,4063,4068,4079,4089,4098,4105,4114,4125,4132,4140,4149,4158,4166,4173,4182,4191,4199,4210,4218,4229,4238,4247,4256,4264,4272,4282,4287,4294,4303,4316,4323,4335,4347,4358,4372,4385,4398,4414,4432,4453,4473,4486,4495,4505,4515,4524,4530,4538,4545,4556,4564,4574,4583,4592,4598,4606,4611,4616,4623,4630,4645,4665,4681,4705,4726,4749,4766,4784,4810,4828,4852,4873,4895,4919,4942,4970,4995,5029,5055,5078,5086,5093,5099,5104,5110,5115,5125,5129,5135,5142,5150,5155,5161,5168,5177,5185,5192,5199,5208,5217,5222,5229,5236,5241,5253,5267,5287,5313,5331,5358,5385,5415,5429,5447,5460,5475,5494,5513,5542,5570,5596,5616,5641,5672,5702,5728,5758,5798,5829,5852,5881,5908,5931,5958,5989,6015,6041,6067,6092,6118,6135,6151,6176,6193,6207,6221]];
const count=6236, starts=[], kinds={doubt:'شك',error:'خطأ',tajweed:'خطأ تجويدي'};
let k=0;for(const [,n] of surahs){starts.push(k);k+=n;}
const number=new Intl.NumberFormat('ar-SA',{useGrouping:false});
const ar=n=>number.format(n);
const ordinal=ref=>{const s=Number(ref?.surahNo??ref?.surah),a=Number(ref?.ayahNo??ref?.ayah);return Number.isInteger(s)&&Number.isInteger(a)&&s>0&&a>0&&a<=surahs[s-1]?.[1]?starts[s-1]+a-1:null};
function ranges(a){
 const plot=seg=>{const from=ordinal(seg?.from),to=ordinal(seg?.to);return from==null||to==null?null:[from,to]};
 if(Array.isArray(a?.segments)&&a.segments.length){const rs=a.segments.map(plot);if(rs.every(Boolean))return rs}
 const r=plot({from:a?.from||a?.plannedFrom,to:a?.to||a?.plannedTo});return r?[r]:[];
}
function pages(rs){
 const seen=new Set(),out=[];
 for(const [from,to] of rs){
  const lo=Math.min(from,to),hi=Math.max(from,to),list=[];
  for(let j=0;j<pageStarts.length;j++)if(pageStarts[j]<=hi&&(pageStarts[j+1]??count)>lo)list.push(j+1);
  if(from>to)list.reverse();
  for(const p of list)if(!seen.has(p)){seen.add(p);out.push(p)}
 }
 return out;
}
const inRange=(i,rs)=>i!=null&&rs.some(([lo,hi])=>i>=Math.min(lo,hi)&&i<=Math.max(lo,hi));
function label(i){let s=starts.length-1;while(s>0&&starts[s]>i)s--;return surahs[s][0]+'، '+ar(i-starts[s]+1)}
const key=(m)=>[m.track,m.s,m.a,m.w].join(':');
const validTrack=t=>typeof t==='string'&&/^(?:memorization|recentReview|review:[A-Za-z0-9_-]{1,100})$/u.test(t);
const manualKeys=keys=>Array.isArray(keys)?[...new Set(keys.filter(validTrack))].sort().slice(0,40):[];
const valid=m=>m&&validTrack(m.track)
 &&ordinal({surahNo:m.s,ayahNo:m.a})!=null&&Number.isInteger(m.s)&&Number.isInteger(m.a)&&Number.isInteger(m.w)&&m.w>=1&&m.w<=150
 &&Object.hasOwn(kinds,m.kind)&&typeof m.word==='string'&&m.word.length<=100&&/^[\p{L}\p{M}\p{Cf}]+$/u.test(m.word);
const marker='\n\n[علامات المصحف v1]\n';
const normalize=items=>Array.isArray(items)?[...new Map(items.slice(0,180).filter(valid).map(x=>[key(x),{track:x.track,s:x.s,a:x.a,w:x.w,word:x.word,kind:x.kind}])).values()]:[];
function split(note){
 note=String(note||''); const i=note.lastIndexOf(marker);
 if(i<0&&note.startsWith(marker.trimStart())){return extract('',note.slice(marker.trimStart().length),note)}
 return i<0?{text:note,marks:[]} : extract(note.slice(0,i),note.slice(i+marker.length),note);
}
function extract(text,body,original){
 try{
  const rows=JSON.parse(body);
  if(Array.isArray(rows)&&rows.every(valid)){
   const manual=manualKeys(rows.filter(x=>x.manual===true).map(x=>x.track));
   return {text,marks:normalize(rows),...(manual.length?{manual}:{})};
  }
 }catch{}
 return {text:original,marks:[]};
}
const pack=(text,marks,manual=[])=>{
 const list=normalize(marks),keys=manualKeys(manual).filter(k=>list.some(m=>m.track===k));
 return String(text||'').trim()+(list.length?marker+JSON.stringify(keys.length?list.map(x=>keys.includes(x.track)?{...x,manual:true}:x):list):'');
};
function countMarks(assignment,marks,track){
 const rs=ranges(assignment),out={errors:0,doubts:0,tajweed:0};
 for(const m of normalize(marks))if(m.track===track&&inRange(ordinal({surahNo:m.s,ayahNo:m.a}),rs))
  out[{error:'errors',doubt:'doubts',tajweed:'tajweed'}[m.kind]]++;
 return out;
}
const trackName=t=>t==='memorization'?'الحفظ الجديد':t==='recentReview'?'جنب الدرس · المراجعة الصغرى':'المراجعة الكبرى';
const summary=m=>trackName(m.track)+' · '+surahs[m.s-1][0]+'، الآية '+ar(m.a)+' · '+kinds[m.kind]+' عند «'+m.word+'»';
const display=note=>{const x=split(note);return [x.text,...x.marks.map(summary)].filter(Boolean).join('\n')};
const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const controls=(title,action)=>{const b=make('button',title,'sm-control');b.type='button';b.addEventListener('click',action);return b};
const ns='http://www.w3.org/2000/svg';
const cdn='https://cdn.quran.ws/svg/elements/v2.0.0/words/';
const memo=new Map();
const vec=(x)=>typeof x==='string'?x.trim().split(/\s+/u).map(Number):[];
async function load(page,signal){
 if(memo.has(page))return memo.get(page);
 const f=String(page).padStart(3,'0'),opt={signal,cache:'force-cache',credentials:'omit',referrerPolicy:'no-referrer'};
 const [art,meta]=await Promise.all([fetch(cdn+'pages/'+f+'.svg',opt),fetch(cdn+'index/by-page/'+f+'.json',opt)]);
 if(!art.ok||!meta.ok)throw Error('تعذر تحميل صفحة المصحف.');
 const [source,index]=await Promise.all([art.text(),meta.json()]);
 const root=new DOMParser().parseFromString(source,'image/svg+xml').documentElement,b=vec(root.getAttribute('viewBox')), ib=vec(index?.view_box);
 if(root.localName!=='svg'||root.getAttribute('data-page')!==String(page)||root.getAttribute('data-edition')!=='kfgqpc-1441'||index?.page!==page||index.edition!=='hafs-kfgqpc'||index.schema!=='quran-svg-elements/page-words'||b.length!==4||!b.every((x,i)=>Number.isFinite(x)&&x===ib[i])||b[2]<=0||b[3]<=0||!Array.isArray(index.words)||index.words.length!==index.count||index.count>400)throw Error('تعذر مطابقة الصفحة مع فهرس الكلمات.');
 const owner=new Set(),words=[];
 for(const x of index.words){
  const [s,a,w]=String(x.word_key).split(':').map(Number),i=ordinal({surahNo:s,ayahNo:a}),[x0,y0,x1,y1]=Array.isArray(x.box)?x.box:[];
  const id=s+':'+a+':'+w;
  if(i==null||x.word_key!==id||x.ayah_key!==s+':'+a||owner.has(id)||!valid({track:'memorization',s,a,w,kind:'doubt',word:x.qpc})||![x0,y0,x1,y1].every(Number.isFinite)||x1<=x0||y1<=y0||x0<b[0]||y0<b[1]||x1>b[0]+b[2]||y1>b[1]+b[3])throw Error('تعذر مطابقة إحداثيات كلمات الصفحة.');
  owner.add(id);words.push({i,s,a,w,word:x.qpc,x0,y0,x1,y1});
 }
 const result={source,b,words};memo.set(page,result);
 if(memo.size>6)memo.delete(memo.keys().next().value);
 return result;
}
let current=null;
const zoomValues=[75,90,100,125,150];
function open({assignment,track,anchor,marks=[],onChange,gradeText,applyAutoGrade,readOnly=false}){
 const rs=ranges(assignment);
 if(!rs.length)throw Error('لم تثبت بداية المقرر ونهايته. تحقّق من المقرر قبل فتح المصحف.');
 current?.close();
 const pg=pages(rs);
 const d=make('dialog',null,'sm-dialog');d.dir='rtl';d.setAttribute('aria-label','مصحف المدينة · '+trackName(track));
 const head=make('header'),body=make('div',null,'sm-body'),foot=make('footer'),h=make('h2','مصحف المدينة · '+trackName(track)),actions=make('div',null,'sm-actions');
 const shadow=make('span',rs.length===1?'من '+label(ordinal(assignment?.from)??rs[0][0])+' إلى '+label(ordinal(assignment?.to)??rs[0][1]):rs.map(([l,r])=>label(l)+' ← '+label(r)).join(' · '),'sm-range');
 const frame=make('div',null,'sm-frame');
 const sheet=make('div',null,'sm-sheet'),art=make('img');art.alt='';art.draggable=false;
 const overlay=document.createElementNS(ns,'svg');overlay.setAttribute('aria-label','كلمات المقرر المظلّل');
 sheet.append(art,overlay);frame.append(sheet);
 const status=make('span',null,'sm-status');status.setAttribute('role','status');
 const counter=make('span',null,'sm-counter'),rating=make('strong',null,'sm-rated-grade');rating.setAttribute('aria-live','polite');const nav=make('div',null,'sm-nav');const pageLabel=make('span');pageLabel.setAttribute('aria-live','polite');
 const mode=make('select');mode.setAttribute('aria-label','نوع علامة المصحف');
 for(const [value,title] of [['','باللمس'],...Object.entries(kinds),['clear','إزالة العلامة']])mode.add(new Option(title,value));
 const guide=make('p',readOnly?'هذه الجلسة للقراءة فقط.':'لمسة: شك · لمستان: خطأ · الثالثة: إلغاء · ضغط مطوّل: خطأ تجويدي.','sm-guide');
 if(!readOnly)guide.append(' ',mode);
 let ix=0,zoom=2,loadId=0,request=null,arturl='',phase=null,long=null,suppress=null,started=false,minimized=false,resume=null;
 const marked=new Map(normalize(marks).map(m=>[key(m),m]));
 const close=()=>{if(d.open)d.close();else destroy()};
 const destroy=()=>{request?.abort();clearDown();if(arturl)URL.revokeObjectURL(arturl);resume?.remove();d.remove();if(current?.dialog===d)current=null};
 function minimize(){minimized=true;clearDown();phase=null;d.close()}
 function reopen(){if(!anchor?.isConnected){destroy();return} minimized=false;resume?.remove();resume=null;d.showModal(); if(!started)draw()}
 const mini=controls('تصغير النافذة',minimize), quit=controls('إغلاق',close);
 actions.append(mini,quit);
 head.append(h,actions);head.append(shadow);
 const prev=controls('السابقة',()=>{if(ix>0){ix--;draw()}}),next=controls('التالية',()=>{if(ix<pg.length-1){ix++;draw()}});
 function setZoom(z){zoom=Math.min(zoomValues.length-1,Math.max(0,z));sheet.style.setProperty('--sm-scale',zoomValues[zoom]/100);zm.disabled=zoom===0;zp.disabled=zoom===zoomValues.length-1;}
 const zm=controls('−',()=>setZoom(zoom-1)),zp=controls('+',()=>setZoom(zoom+1));zm.setAttribute('aria-label','تصغير صفحة المصحف');zp.setAttribute('aria-label','تكبير صفحة المصحف');
 nav.append(prev,pageLabel,next,zm,zp);
 if(gradeText)foot.append(rating);
 if(applyAutoGrade&&!readOnly)foot.append(controls('احتساب تقدير التسميع',()=>{
  if(sheet.hidden){status.textContent='افتح صفحة المصحف قبل احتساب التقدير.';return}
  try{applyAutoGrade([...marked.values()]);counts();status.textContent='التقدير في مسودة الحصيلة. يمكنك تعديله من بطاقة الطالب.'}
  catch(e){status.textContent=e?.message||'تعذر احتساب التقدير.'}
 }));
 foot.append(counter,status);
 body.append(nav,guide,frame);d.append(head,body,foot);
 document.body.append(d);current={dialog:d,close};
 d.addEventListener('close',()=>{
   if(!minimized){destroy();return}
   if(!anchor?.isConnected){destroy();return}
   resume=controls('استعادة المصحف',reopen);resume.classList.add('sm-resume');anchor.after(resume);resume.focus();
 });
 function counts(){
  const list=[...marked.values()].filter(m=>m.track===track&&inRange(ordinal({surahNo:m.s,ayahNo:m.a}),rs));
  if(gradeText)rating.textContent=gradeText();
  counter.textContent=Object.entries(kinds).map(([id,title])=>title+' '+ar(list.filter(x=>x.kind===id).length)).join(' · ');
 }
 function paint(group,m,v){
  group.dataset.kind=v||'';
  group.setAttribute('aria-label',m.word+'، '+label(m.i)+(v?'، '+kinds[v]:''));
 }
 function set(group,m,kind){
  if(readOnly||!d.open||!group.isConnected)return;
  const slot={track,s:m.s,a:m.a,w:m.w,word:m.word,kind};
  const id=key(slot),old=marked.get(id);
  if(kind==='clear')marked.delete(id);
  else if(!valid(slot))return;
  else if(!old&&marked.size>=180){status.textContent='بلغت الحصيلة الحد الأقصى للعلامات. احذف علامة قبل إضافة أخرى.';return}
  else marked.set(id,slot);
  try{onChange?.([...marked.values()])}catch(e){if(old)marked.set(id,old);else marked.delete(id);status.textContent=e?.message||'تعذّر تسجيل العلامة.';return}
  paint(group,m,kind==='clear'?'':kind);
  counts();status.textContent=kind==='clear'?'أُلغيت العلامة.':kinds[kind]+' · '+m.word;
 }
 function clearDown(){if(long){clearTimeout(long.timer);long=null}}
 function bind(group,m){
  function click(){
   if(suppress===group){suppress=null;return}
   if(mode.value){phase=null;set(group,m,mode.value);return}
   const now=performance.now(),n=phase?.group===group&&now-phase.time<520?phase.count+1:1;
   set(group,m,['','doubt','error','clear'][n]);phase=n===3?null:{group,time:now,count:n};
  }
  group.addEventListener('click',click);
  group.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();click()}});
  group.addEventListener('pointerdown',e=>{
   if(e.button!==0)return;
   clearDown();suppress=null;
   long={group,id:e.pointerId,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{if(long?.group===group){set(group,m,'tajweed');phase=null;suppress=group}},550)};
  });
  group.addEventListener('pointermove',e=>{if(long?.id===e.pointerId&&Math.hypot(e.clientX-long.x,e.clientY-long.y)>8)clearDown()});
  for(const evt of ['pointerup','pointercancel','pointerleave'])group.addEventListener(evt,clearDown);
  group.addEventListener('contextmenu',e=>e.preventDefault());
 }
 async function draw(){
  started=true;const seq=++loadId;request?.abort();request=new AbortController();
  const ac=request,timer=setTimeout(()=>ac.abort(),18000);
  clearDown();phase=null;suppress=null;
  prev.disabled=ix===0;next.disabled=ix===pg.length-1;
  pageLabel.textContent='صفحة '+ar(pg[ix])+' · '+ar(ix+1)+' من '+ar(pg.length);
  overlay.replaceChildren();sheet.hidden=true;
  frame.querySelector('.sm-retry')?.remove();
  status.textContent='جارٍ تحميل صفحة المصحف…';frame.scrollTop=0;counts();
  let nextUrl='';
  try{
   const {source,b,words}=await load(pg[ix],ac.signal);
   if(seq!==loadId||!d.isConnected)return;
   nextUrl=URL.createObjectURL(new Blob([source],{type:'image/svg+xml'}));art.src=nextUrl;await art.decode();
   if(seq!==loadId||!d.isConnected)return;
   if(arturl)URL.revokeObjectURL(arturl);arturl=nextUrl;nextUrl='';
   sheet.style.aspectRatio=b[2]+'/'+b[3];overlay.setAttribute('viewBox',b.join(' '));
   let found=0;
   for(const m of words)if(inRange(m.i,rs)){
    found++;
    const g=document.createElementNS(ns,'g'),rect=document.createElementNS(ns,'rect'),line=document.createElementNS(ns,'line');
    const width=m.x1-m.x0,height=m.y1-m.y0;
    for(const [a,v] of Object.entries({x:m.x0,y:m.y0,width,height,rx:1.5}))rect.setAttribute(a,v);
    const underlineY=Math.min(m.y1+0.5,b[1]+b[3]-1);
    for(const [a,v] of Object.entries({x1:m.x0,x2:m.x1,y1:underlineY,y2:underlineY}))line.setAttribute(a,v);
    g.append(rect,line);g.classList.add('sm-word');
    paint(g,m,marked.get(key({...m,track}))?.kind);
    if(m.i===rs[0][0])g.dataset.boundary='start';
    if(m.i===rs[rs.length-1][1]&&!g.dataset.boundary)g.dataset.boundary='end';
    if(!readOnly){g.setAttribute('role','button');g.setAttribute('tabindex','0');bind(g,m);}
    overlay.append(g);
   }
   if(!found)throw Error('لم تتطابق مواضع هذا المقرر مع الصفحة. لم يتغيّر سجل الطالب.');
   sheet.hidden=false;status.textContent='اللون الذهبي يحدد الآيات المطلوبة.';
   if(ix===0){
    const start=overlay.querySelector('[data-boundary="start"]');
    if(start){const t=start.getBoundingClientRect().top-frame.getBoundingClientRect().top;
     if(t>frame.clientHeight*.8)frame.scrollTop=Math.max(0,t-frame.clientHeight*.35);
    }
   }
  }catch(e){
   if(seq!==loadId||!d.isConnected)return;
   status.textContent=e.name==='AbortError'?'تعذر جلب الصفحة في الوقت المحدد.':(e.message||'تعذر فتح صفحة المصحف.');
   const retry=controls('إعادة تحميل الصفحة',draw);retry.classList.add('sm-retry');frame.append(retry);
  }finally{clearTimeout(timer);if(nextUrl)URL.revokeObjectURL(nextUrl)}
 }
 setZoom(zoom);d.showModal();draw();
}
window.SanabilMushaf={ranges,pages,ordinal,open,split,pack,display,normalize,summary,manualKeys,countMarks};
})();
