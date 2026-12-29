/* Sanabil live modules. All reads and writes use the signed-in SDK and database RLS. */
(()=>{'use strict';
window.__SanabilLiveBuild='20261229-talaqqin2';
const talaqqinOrder=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,35,22,23,24,25,26,27,28,29,30,36,37,38,31,32,33,34],talaqqinRank=n=>{const i=talaqqinOrder.indexOf(Number(n));return i<0?(Number(n)||Infinity)+talaqqinOrder.length:i+1};
const THEME_KEY='sanabil-theme-v1';
const applySanabilTheme=dark=>{document.documentElement.dataset.sanabilTheme=dark?'dark':'light';
  try{localStorage.setItem(THEME_KEY,dark?'dark':'light')}catch{}};
try{applySanabilTheme(localStorage.getItem(THEME_KEY)==='dark')}catch{}
const titles={dashboard:'الرئيسية',students:'الطلاب والمعلمون',outcomes:'الحصيلة اليومية',plans:'الخطط التعليمية',attendance:'الحضور والبصمة',tests:'الاختبارات',supervision:'الزيارات الإشرافية',inquiries:'الاستعلامات',reports:'التقارير والإحصاءات',settings:'إعدادات المنصة'};
const roles={admin:'مدير النظام',manager:'مدير المؤسسة',supervisor:'مشرف مجمع',teacher:'معلم',examiner:'مختبر',staff:'إداري مجمع'};
const sb=()=>{if(!window.supabaseClient)throw Error('جارٍ تهيئة الاتصال، أعد المحاولة.');return window.supabaseClient};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const result=async q=>{const r=await q;if(r.error){if(String(r.error.code)==='57014')throw Error('انتهت مهلة الخادم قبل تأكيد إتمام العملية. أُلغيت المعاملة؛ حدّث البيانات ثم أعد المحاولة دون تكرار الحفظ سريعًا.');throw Object.assign(Error(r.error.message),{code:r.error.code})}return r.data};
const measure=(name,fn)=>window.SanabilPerformance?window.SanabilPerformance.track(name,fn):fn();
const rpcDirect=(name,args)=>measure('rpc:'+name,()=>result(sb().rpc(name,args)));
const CACHEABLE_RPCS=new Set(['my_access','circle_session_access','get_daily_assignments',
 'get_day_types_guarded','get_guardian_excuses_for_circle_guarded','get_talaqqin_dashboard']);
const rpc=(name,args)=>{
 if(CACHEABLE_RPCS.has(name)&&window.SanabilOffline)
  return window.SanabilOffline.readThrough('rpc:'+name+':'+JSON.stringify(args||{}),()=>rpcDirect(name,args));
 return rpcDirect(name,args);
};
const OFFLINE_KEY='sanabil_offline_outcomes_v1',SESSION_RULE_KEY='sanabil_session_rules_v1';
const offlineSw=()=>('serviceWorker'in navigator?navigator.serviceWorker.register('/sanabil-offline-sw.js?v=20261022-savefix4',{scope:'/'}).catch(()=>null):Promise.resolve(null));
offlineSw();
const networkFailure=e=>window.SanabilOffline?.networkError(e)??(!navigator.onLine);
const queueOfflineRpc=async(name,args,label)=>{
 if(!window.SanabilOffline)throw Error('ميزة حفظ البيانات المحلي لم تُحمّل؛ أعد فتح التطبيق.');
 return window.SanabilOffline.queue(name,args,label);
};
const rpcOffline=async(name,args,label,{defer=false}={})=>{
 if(defer){const queued=await queueOfflineRpc(name,args,label);scheduleOfflineSync();return queued}
 if(!navigator.onLine)return queueOfflineRpc(name,args,label);
 // Queue behind earlier unconfirmed operations rather than freezing the teacher's save button.
 // IndexedDB assigns a transactional order; server acknowledgements remain the source of truth.
 if(await window.SanabilOffline?.count()){
  const queued=await queueOfflineRpc(name,args,label);
  // An explicit save should accelerate the queued writes without holding the UI.
  if(offlineFlushTimer!==null){clearTimeout(offlineFlushTimer);offlineFlushTimer=null}
  scheduleOfflineSync(1200);
  return queued;
 }
 try{return await rpcDirect(name,args)}
 catch(e){if(networkFailure(e))return queueOfflineRpc(name,args,label);throw e}
};
let offlineFlushTimer=null,offlineFlushPending=null,offlineRetryDelay=45000;
const scheduleOfflineSync=(delay=45000)=>{
 if(offlineFlushTimer!==null||!navigator.onLine)return;
 offlineFlushTimer=setTimeout(()=>{offlineFlushTimer=null;flushOfflineQueue().catch(()=>{})},delay+1000+Math.floor(Math.random()*9001));
};
const flushOfflineQueue=async({retryAttention=false}={})=>{
 if(offlineFlushTimer!==null){clearTimeout(offlineFlushTimer);offlineFlushTimer=null}
 if(!window.SanabilOffline)return;
 if(offlineFlushPending)return offlineFlushPending;
 // Keep server-side user locking and idempotent acknowledgements, but apply only one heavy write per transaction to avoid 8s statement timeouts.
 const pending=window.SanabilOffline.flush((name,args)=>rpcDirect(name,args),{batch:true,maxBatchSize:1,retryAttention});
 offlineFlushPending=pending;
 try{await pending}finally{if(offlineFlushPending===pending)offlineFlushPending=null}
};
window.addEventListener('sanabil-offline-queue',e=>{
 const s=e.detail;
 if(!s?.count){offlineRetryDelay=45000;return}
 if(s.flushing)return;
 if(!s.error){scheduleOfflineSync();return}
 if(networkFailure(Error(s.error))){offlineRetryDelay=Math.min(300000,offlineRetryDelay*2);scheduleOfflineSync(offlineRetryDelay)}
});
window.addEventListener('online',()=>scheduleOfflineSync());
window.addEventListener('online',()=>{if(window.SanabilOffline)access().then(a=>{if(a?.roles?.includes('teacher'))scheduleSanabilOfflineRefresh()}).catch(()=>{})});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&navigator.onLine&&accessCached?.roles?.includes('teacher'))scheduleSanabilOfflineRefresh()});
window.addEventListener('sanabil-offline-retry',()=>flushOfflineQueue({retryAttention:true}).catch(()=>{}));
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&navigator.onLine)scheduleOfflineSync()});
navigator.serviceWorker?.addEventListener?.('message',event=>{
 if(event.data?.type==='sanabil-offline-flush-request')flushOfflineQueue().catch(()=>{});
});
const sessionCache=()=>{try{return JSON.parse(localStorage.getItem(SESSION_RULE_KEY)||'{}')||{}}catch{return{}}};
const cacheSessionRule=(circle,data)=>{const c=sessionCache();c[circle]={...data,cachedAt:new Date().toISOString()};localStorage.setItem(SESSION_RULE_KEY,JSON.stringify(c))};
const localSessionAllowed=(data,date)=>{
 if(!data?.rule)return{allowed:false,reason:'لا توجد ضوابط جلسة محفوظة على الجهاز؛ اتصل بالإنترنت أولًا.'};
 if(data.managerOverride)return{allowed:true};
 const r=data.rule,now=new Date(),parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',weekday:'short'}).formatToParts(now),get=t=>parts.find(x=>x.type===t)?.value||'';
 const todayKey=get('year')+'-'+get('month')+'-'+get('day'),dow={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6}[get('weekday')],days=(r.weekdays||[]).map(Number);
 if(days.length&&!days.includes(dow))return{allowed:false,reason:'هذا اليوم ليس من أيام دوام الحلقة.'};
 if(date>todayKey)return{allowed:false,reason:'لا يمكن فتح حصيلة تاريخ مستقبلي.'};
 if(date<todayKey){const d=Math.round((new Date(todayKey+'T12:00:00+03:00')-new Date(date+'T12:00:00+03:00'))/86400000);if(!r.allow_previous_day_edit)return{allowed:false,reason:'المشرف لم يُتح تعديل حصيلة يوم سابق.'};if(d>Number(r.previous_edit_days||1))return{allowed:false,reason:'انتهت مدة السماح بتعديل الحصيلة السابقة.'}}
 if(!r.allow_outside_hours){const n=Number(get('hour'))*60+Number(get('minute')),tm=x=>{const [h,m]=String(x||'00:00').split(':');return Number(h)*60+Number(m)},a=tm(r.start_time),b=tm(r.end_time),inside=a<=b?(n>=a&&n<=b):(n>=a||n<=b);if(!inside)return{allowed:false,reason:'جلسة الحصيلة متاحة من '+String(r.start_time).slice(0,5)+' إلى '+String(r.end_time).slice(0,5)+' فقط.'}}
 return{allowed:true};
};
const bestGeoPosition=async()=>{
 if(!window.isSecureContext)throw Error('تتطلب البصمة فتح الموقع عبر HTTPS.');
 if(!navigator.geolocation)throw Error('المتصفح لا يوفر خدمة الموقع؛ فعّل الموقع في إعدادات الجهاز أو استخدم متصفحًا يدعمه.');
 const attempts=[{enableHighAccuracy:true,timeout:25000,maximumAge:0},{enableHighAccuracy:false,timeout:18000,maximumAge:0},{enableHighAccuracy:true,timeout:30000,maximumAge:0}];
 const samples=[];let lastErr=null;
 for(const options of attempts){
  try{
   const p=await new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(ok,fail,options));
   if(Number.isFinite(p.coords.latitude)&&Number.isFinite(p.coords.longitude)&&Number.isFinite(p.coords.accuracy))samples.push(p);
   if(Number(p.coords.accuracy)<=45)break;
  }catch(e){lastErr=e;if(e.code===1)break}
 }
 if(!samples.length){if(lastErr?.code===1)throw Error('رفض إذن الموقع. فعّل خدمات الموقع للجهاز واسمح للموقع باستخدام الموقع الدقيق من إعدادات المتصفح.');
   throw Error('تعذر الحصول على موقع التابلت. فعّل Wi-Fi وخدمات الموقع، واسمح بالوصول إلى الموقع الدقيق، ثم أعد المحاولة.');
 }
 samples.sort((a,b)=>Number(a.coords.accuracy)-Number(b.coords.accuracy));
 return samples[0];
};
const ensureCircleSession=async(circle,date,refresh=false)=>{
 let data;
 if(navigator.onLine){try{data=await rpc('circle_session_access',{p_circle_id:circle,p_date:date});cacheSessionRule(circle,data)}catch(e){if(!networkFailure(e))throw e}}
 if(!data)data=sessionCache()[circle];
 const check=navigator.onLine&&data?.allowed!==undefined?data:localSessionAllowed(data,date);
 if(!check?.allowed)throw Error(check?.reason||'جلسة الحصيلة غير متاحة في هذا الوقت.');
 return data;
};
const rows=async(table,select='*',filters={})=>{
 const load=async()=>{let all=[];for(let offset=0;;offset+=500){
  let q=sb().from(table).select(select).order(table==='complex_teacher_views'?'complex_id':'id').range(offset,offset+499);
  for(const [k,v] of Object.entries(filters))q=q.eq(k,v);
  const data=await result(q);all.push(...data);if(data.length<500)return all;
 }};
 if(window.SanabilOffline&&['attendance','student_attendance','students','circles','complexes','teachers','outcomes','plan_days'].includes(table))
  return window.SanabilOffline.readThrough('rows:'+table+':'+select+':'+JSON.stringify(filters),load);
 return load();
};
let accessCached=null,accessAt=0,accessPending=null,accessGeneration=0;
let sanabilAutoOfflineTimer=null;
const scheduleSanabilOfflineRefresh=()=>{
 if(!navigator.onLine||!window.SanabilOffline||sanabilAutoOfflineTimer!==null)return;
 sanabilAutoOfflineTimer=setTimeout(()=>{
  sanabilAutoOfflineTimer=null;
  if(document.hidden||window.SanabilPerformance&&!window.SanabilPerformance.backgroundReady()){scheduleSanabilOfflineRefresh();return}
  autoPrepareSanabilOffline().catch(e=>console.warn('تعذر التحديث المحلي التلقائي:',e?.message||e));
 },15000);
};
const access=async()=>{
 if(accessCached&&Date.now()-accessAt<12000)return accessCached;
 if(accessPending)return accessPending;
 const generation=accessGeneration;
 const pending=rpc('my_access',{}).then(a=>{
   if(generation!==accessGeneration)throw Error('تغيّرت جلسة الدخول؛ أعد فتح الصفحة.');
   if(!a?.active)throw Error('الحساب غير نشط؛ راجع مدير النظام.');
   accessCached=a;accessAt=Date.now();
   window.SanabilAccessSync?.(a);
   scheduleOfflineSync();
   if(a?.roles?.includes('teacher'))scheduleSanabilOfflineRefresh();
   return a;
 }).finally(()=>{if(accessPending===pending)accessPending=null});
 accessPending=pending;
 return pending;
};
const msg=(root,text,bad=false)=>{let el=root.querySelector('.sl-message');if(!el){el=document.createElement('p');el.className='sl-message';el.setAttribute('role','status');root.prepend(el)}el.textContent=text;el.style.color=bad?'#982431':'#006b55';};
const action=(root,button,fn)=>{if(!button)return null;button.addEventListener('click',async()=>{if(button.disabled)return;const started=performance.now();button.disabled=true;button.setAttribute('aria-busy','true');button.classList.add('sl-action-pending');try{await measure('action:'+String(button.dataset.action||'button').replace(/\d+/g,'#'),fn);if(button.dataset.action==='load'&&root.querySelector('.sl-data .sl-student-card'))window.SanabilPerformance?.afterPaintActual('open',started,()=>root.isConnected&&!!root.querySelector('.sl-data .sl-student-card'))}catch(e){msg(root,e?.message||'تعذر تنفيذ العملية',true)}finally{button.disabled=false;button.removeAttribute('aria-busy');button.classList.remove('sl-action-pending')}});return button};
const navigateView=key=>{try{window.SanabilActivity?.record('navigation',key)}catch{};const label=titles[key],short={dashboard:'الرئيسية',attendance:'البصمة',outcomes:'الحصيلة',plans:'الخطط',tests:'الاختبارات',students:'الطلاب',supervision:'الإشراف',inquiries:'استعلام',reports:'التقارير',settings:'الإعدادات'}[key];const buttons=[...document.querySelectorAll('.tabs button,.mobile-nav button,.sheet-grid button')],b=buttons.find(x=>x.textContent.trim()===label)||buttons.find(x=>x.textContent.trim()===short);if(b){b.click();return}location.hash='#'+key;location.reload()};
const button=(label,id='')=>`<button type="button" class="button button-soft" ${id?`data-action="${id}"`:''}>${esc(label)}</button>`;
const field=(label,name,type='text',value='',extra='')=>`<label>${esc(label)}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const select=(label,name,items,value='',empty='اختر')=>`<label>${esc(label)}<select name="${name}"><option value="">${esc(empty)}</option>${items.map(x=>`<option value="${esc(x.id)}" ${String(x.id)===String(value)?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`;
const table=(headers,data)=>`<div class="table-wrap" role="region" aria-label="جدول بيانات قابل للتمرير أفقيًا" tabindex="0"><table><thead><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${data.length?data.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${headers.length}">لا توجد سجلات مطابقة.</td></tr>`}</tbody></table></div>`;
const val=(root,name)=>root.querySelector(`[name="${name}"]`).value;
const dateText=d=>d?new Date(d).toLocaleString('ar-SA',{timeZone:'Asia/Riyadh',dateStyle:'short',timeStyle:'short'}):'—';
const attendanceAr={present:'حاضر',late:'متأخر',excused:'مستأذن',absent:'غائب'};
const weekDays=[['0','الأحد'],['1','الاثنين'],['2','الثلاثاء'],['3','الأربعاء'],['4','الخميس'],['5','الجمعة'],['6','السبت']];
const weekdayChecks=(prefix,selected=['0','1','2','3','4'])=>`<fieldset><legend>أيام الدوام</legend><div class="sl-checks">${weekDays.map(([id,n])=>`<label><input type="checkbox" name="${prefix}${id}" ${selected.map(String).includes(id)?'checked':''}> ${n}</label>`).join('')}</div></fieldset>`;
const selectedWeekdays=(form,prefix)=>weekDays.filter(([id])=>form.querySelector(`[name="${prefix}${id}"]`)?.checked).map(([id])=>id);

let surahsPromise=null;
const quranCatalog=async()=>{if(!surahsPromise)surahsPromise=rpc('quran_surah_catalog',{}).catch(e=>{surahsPromise=null;throw e});return surahsPromise};
async function quranPair(root,surahName='surah',ayahName='ayah',initial={}){
 const surah=root.querySelector(`[name="${surahName}"]`),ayah=root.querySelector(`[name="${ayahName}"]`);if(!surah||!ayah)return;
 const catalog=await quranCatalog();
 const initialSurah=Number(initial.surahNo||initial.surah||surah.value||catalog?.[0]?.surahNo||1),initialAyah=Number(initial.ayahNo||initial.ayah||ayah.value||1);
 surah.innerHTML=(catalog||[]).map(s=>`<option value="${esc(s.surahNo)}">${esc(s.surahNo)}. ${esc(s.name)}</option>`).join('');
 const fillAyahs=(wanted=1)=>{const row=(catalog||[]).find(s=>Number(s.surahNo)===Number(surah.value)),max=Number(row?.ayahCount||1);ayah.innerHTML=Array.from({length:max},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('');ayah.value=String(Math.max(1,Math.min(max,Number(wanted)||1)))};
 surah.value=String((catalog||[]).some(s=>Number(s.surahNo)===initialSurah)?initialSurah:(catalog?.[0]?.surahNo||1));fillAyahs(initialAyah);surah.addEventListener('change',()=>fillAyahs(1));
}
const quranFields=(root,initial={})=>quranPair(root,'surah','ayah',initial);

const qref=r=>r?(`${r.surahName||r.surah||'سورة'}: ${r.ayahNo||r.ayah||''}${r.pageNo?' (ص '+r.pageNo+')':''}`):'—';
const unitAr={lessons:'درس',lines:'سطر',pages:'صفحة',ayahs:'آية',surahs:'سورة',juz:'جزء',hizb:'حزب',half_hizb:'نصف حزب',quarter_hizb:'ربع حزب'};
const directionAr={toward_nas:'نحو الناس',toward_fatiha:'نحو الفاتحة'};
const segmentsOnlyText=segments=>Array.isArray(segments)&&segments.length?segments.map(s=>{const f=s.from||{},t=s.to||{},name=s.surahName||f.surahName||f.surah||'السورة';return `سورة ${name}: ${f.ayahNo||f.ayah||''}–${t.ayahNo||t.ayah||''}`}).join('، ثم '):'';
const assignmentText=a=>{if(!a)return'لا يوجد مقرر';const fallback=segmentsOnlyText(a.segments)||(`${qref(a.from)} ← ${qref(a.to)}`),detail=a.displayLabel||fallback,meta=[];if(a.amount&&!String(a.displayLabel||'').startsWith('مراجعة المقدار المتاح'))meta.push(`${a.amount} ${unitAr[a.unit]||'وحدة'}`);if(a.direction&&a.planName!=='المراجعة الصغرى')meta.push(directionAr[a.direction]||a.direction);if(Number(a.cycleNo||1)>1)meta.push('الدورة '+a.cycleNo);if(Number(a.carryIn||0)>0)meta.push('كمية مرحّلة '+a.carryIn);return detail+(meta.length?' · '+meta.join(' · '):'')};
const inlineSelect=(name,items,value='',aria='')=>`<select name="${name}" aria-label="${esc(aria||name)}"><option value="">اختر</option>${items.map(x=>`<option value="${esc(x.id)}" ${String(x.id)===String(value)?'selected':''}>${esc(x.name)}</option>`).join('')}</select>`;
const waPhone=p=>{let d=String(p||'').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/\D/g,'');if(d.startsWith('00'))d=d.slice(2);if(d.startsWith('0')&&d.length===10)d='966'+d.slice(1);return d};

/* رسائل واتساب: بيانات منظمة بلا تفاصيل تقنية زائدة عن حاجة ولي الأمر */
const whatsappSurahName=ref=>String(ref?.surahName||ref?.surah||'').replace(/^سورة\s+/,'').trim();
const whatsappAyah=ref=>Number(ref?.ayahNo||ref?.ayah)||null;
const whatsappAyahRange=a=>{
 if(!a)return '';
 const segments=Array.isArray(a.segments)?a.segments:[];
 const first=a.from||segments[0]?.from;
 const last=a.to||segments[segments.length-1]?.to;
 if(!first||!last)return String(a.displayLabel||'').trim();
 const fromName=whatsappSurahName(first),toName=whatsappSurahName(last);
 const from=whatsappAyah(first),to=whatsappAyah(last);
 if(fromName&&toName&&from&&to){
  if(fromName===toName)return 'سورة '+fromName+' من الآية '+from+' إلى الآية '+to;
  return 'من سورة '+fromName+'، الآية '+from+' إلى سورة '+toName+'، الآية '+to;
 }
 return String(a.displayLabel||'').trim();
};
const whatsappReviewSummary=a=>{
 if(!a)return '';
 const label=String(a.displayLabel||'').trim();
 // يُعرض اسم الحزب/الجزء/السورة/الصفحة المعتمد فقط، دون رقم الدورة أو الاتجاه أو المقدار المجرد.
 if(label&&/^(حزب|نصف حزب|ربع حزب|جزء|سورة|سور|صفحة|الجزء|الحزب|الصفحات|الآيات)(?:\s|$)/u.test(label))return label;
 return whatsappAyahRange(a)||label;
};
const guardianWhatsappMessage=({studentName,date,status,memorization,recentReview,reviews=[],notes='',portal=''})=>{
 const name=String(studentName||'الطالب').trim();
 const opening='السلام عليكم ورحمة الله وبركاته\n\nولي أمر الطالب '+name+' المحترم، أسعد الله أوقاتكم بكل خير.\n';
 const closing='\n\nنشكر لكم تعاونكم واهتمامكم بمتابعة ابنكم، ونسأل الله له التوفيق والسداد.';
 const portalText=portal?'\n\nيمكنكم متابعة برنامج ابنكم والاطلاع على تفاصيل حصيلته عبر بوابة ولي الأمر:\n'+portal:'';
 if(status==='absent'){
  return opening+'\nنود الاطمئنان على ابنكم؛ فقد افتقدناه في الحلقة بتاريخ '+date+'، وسُجّل غائبًا هذا اليوم. نرجو أن يكون بخير وعافية، ونأمل إفادتنا بسبب الغياب، مع الحرص على انتظامه قدر المستطاع.'+closing+portalText;
 }
 const lines=[];
 const add=(title,assignment,grade,major=false)=>{
  if(!assignment)return;
  const lesson=major?whatsappReviewSummary(assignment):whatsappAyahRange(assignment);
  if(!lesson)return;
  lines.push('• '+title+': '+(major?'تمت مراجعة ':'')+lesson+(grade?'، بتقدير «'+grade+'».':'.'));
 };
 if(status==='excused'){
  lines.push('سُجّل ابنكم مستأذنًا من الحلقة اليوم، ولذلك لم تُرصد له حصيلة تسميع مكتملة.');
 }else{
  add('الحفظ الجديد',memorization?.assignment,memorization?.grade);
  add('المراجعة الصغرى',recentReview?.assignment,recentReview?.grade);
  reviews.forEach((r,i)=>add(r.name||'المراجعة الكبرى '+(i+1),r.assignment,r.grade,true));
  if(!lines.length)lines.push('لم تُدرج لهذا اليوم مقررات تسميع في سجل الطالب.');
 }
 const cautions=[];
 if(status==='late')cautions.push('نرجو حث ابنكم على الحضور المبكر والالتزام بموعد الحلقة؛ ليستفيد من وقت التعليم والمراجعة كاملًا.');
 if(status==='excused')cautions.push('نود إحاطتكم بأنه استأذن من الحلقة اليوم. ونأمل تقليل الاستئذان والخروج المبكر قدر الإمكان؛ فتكرار ذلك قد يؤثر في انتظام برنامجه ومستواه.');
 const note=String(notes||'').trim();
 const notesText=note?'\n\nملاحظة المعلم: '+note:'';
 return opening+'\nيسعدنا اطلاعكم على حصيلة ابنكم في حلقة القرآن الكريم بتاريخ '+date+':\n\n'+lines.join('\n')+
  notesText+(cautions.length?'\n\nتنبيه: '+cautions.join(' '):'')+closing+portalText;
};
const teacherWhatsappMessage=({name,date,kind,circleName,lateMinutes=0})=>{
 const teacher=String(name||'المعلم').trim();
 const greeting='السلام عليكم ورحمة الله وبركاته\n\nالأستاذ الفاضل '+teacher+'، أسعد الله أوقاتكم بكل خير.\n';
 const circumstance=' بحلقة '+String(circleName||'القرآن الكريم')+' بتاريخ '+date;
 let body;
 if(kind==='late')body='رصدنا تأخرًا في الحضور'+circumstance+'، ونرجو الاطمئنان إلى أن أموركم بخير. ونأمل التكرم بإفادتنا بسبب التأخر، والحرص على بدء الحلقة في موعدها لما لذلك من أثر في انتظام تعليم الطلاب.'+(lateMinutes>0?' (مدة التأخر المسجلة: '+lateMinutes+' دقيقة).':'');
 else if(kind==='excused')body='ورد تسجيل استئذانكم'+circumstance+'، ونتفهم ما قد يطرأ من ظروف. ونأمل قدر المستطاع تجنّب الاستئذان أثناء وقت الحلقة إلا عند الحاجة، حفاظًا على استمرارية الدروس وانتظام الطلاب.';
 else if(kind==='absent')body='افتقدنا حضوركم'+circumstance+'، ونرجو أن تكونوا وأن يكون أهلكم بخير وعافية. يسعدنا الاطمئنان على أحوالكم ومعرفة ما حال دون حضوركم، ونسأل الله لكم السلامة والتيسير.';
 else if(kind==='early')body='لوحظ تسجيل انصراف مبكر'+circumstance+'، ونرجو أن يكون كل شيء على ما يرام. ونأمل استكمال وقت الحلقة المعتمد قدر المستطاع، وإبلاغ الإشراف عند الحاجة إلى الانصراف قبل الموعد.';
 else body='لم يظهر لنا تسجيل حضوركم حتى الآن'+circumstance+'، فنرجو الاطمئنان على أحوالكم وإفادتنا إن كانت هناك مشكلة في تسجيل البصمة أو ظرف عارض.';
 return greeting+'\n'+body+'\n\nشاكرين لكم جهودكم المباركة وتعاونكم، ونسأل الله أن يبارك فيكم وفي تعليمكم لكتابه الكريم.\n\nالإشراف التعليمي';
};

const openWhatsApp=(phone,text)=>{const p=waPhone(phone);if(!p||p.length<10)throw Error('لا يوجد رقم جوال صحيح للمستلم. راجع بيانات الجوال أولًا.');const link=document.createElement('a');link.href='https://wa.me/'+p+'?text='+encodeURIComponent(text);link.target='_blank';link.rel='noopener noreferrer';document.body.append(link);link.click();link.remove();return link};
const optionalGuardianLink=async studentId=>{let timer;try{return await Promise.race([guardianLink(studentId),new Promise(resolve=>{timer=setTimeout(()=>resolve(''),4000)})])}catch{return ''}finally{clearTimeout(timer)}};
const readyWhatsApp=(phone,text,popup)=>{
 const panel=modal('حصيلة جاهزة للمشاركة');
 panel.innerHTML='<p>الرسالة جاهزة. افتح واتساب وراجع المستلم ثم اضغط إرسال هناك.</p><textarea rows="10" readonly style="width:100%;box-sizing:border-box"></textarea><div class="sl-card-actions"><a class="button button-primary" target="_blank" rel="noopener noreferrer">فتح واتساب</a></div>';
 panel.querySelector('textarea').value=text;
 const url='https://wa.me/'+waPhone(phone)+'?text='+encodeURIComponent(text);panel.querySelector('a').href=url;
 if(popup){try{popup.opener=null;popup.location.replace(url)}catch{try{popup.close()}catch{}}}
};

const wrapCanvas=(ctx,text,x,y,maxWidth,lineHeight)=>{const words=String(text||'').split(/\s+/);let line='',yy=y;for(const w of words){const test=line?line+' '+w:w;if(ctx.measureText(test).width>maxWidth&&line){ctx.fillText(line,x,yy);yy+=lineHeight;line=w}else line=test}if(line){ctx.fillText(line,x,yy);yy+=lineHeight}return yy};



async function showTalaqqinAssessmentHistory(root,row,refresh,focusDate=''){
  const panel=modal('سجل حصائل نور البيان · '+row.fullName);
  const ratings=[{id:'ممتاز',name:'ممتاز'},{id:'جيد جدًا',name:'جيد جدًا'},{id:'جيد',name:'جيد'},
    {id:'يحتاج إعادة',name:'يحتاج إعادة'},{id:'لم يسمع',name:'لم يسمع / لم يقع الدرس'}];
  const reload=async()=>{
    panel.innerHTML='<p class="sl-help">جارٍ عرض الحصائل السابقة…</p>';
    let query=sb().from('talaqqin_assessments')
      .select('id,lesson_no,custom_lesson_id,rating,notes,assessed_on,created_at,updated_at')
      .eq('student_id',row.studentId).order('created_at',{ascending:false}).limit(35);
    if(focusDate)query=query.eq('assessed_on',focusDate);
    const assessments=await result(query);
    const numbers=[...new Set(assessments.map(a=>a.lesson_no).filter(Boolean))],
      customIds=[...new Set(assessments.map(a=>a.custom_lesson_id).filter(Boolean))];
    const [lessons,customs]=await Promise.all([
      numbers.length?result(sb().from('talaqqin_lessons').select('lesson_no,lesson_title').in('lesson_no',numbers)):Promise.resolve([]),
      customIds.length?result(sb().from('talaqqin_custom_lessons').select('id,title').in('id',customIds)):Promise.resolve([])
    ]);
    const lessonMap=new Map(lessons.map(x=>[x.lesson_no,x.lesson_title]));
    const customMap=new Map(customs.map(x=>[x.id,x.title]));
    const titleFor=a=>a.custom_lesson_id?(customMap.get(a.custom_lesson_id)||'درس خاص'):
      (lessonMap.get(a.lesson_no)||'الدرس رقم '+a.lesson_no);
    panel.innerHTML='<p class="sl-help">يمكن للمعلم والمشرف تصحيح أي تقييم سابق دون إنشاء حصيلة مكررة. يُحفظ تاريخ الدرس الأصلي، ويُوثق التعديل في سجل المراجعة. تظهر الدرجات المصححة في بوابة ولي الأمر.</p>'
      +(assessments.length?assessments.map((a,i)=>
        '<article class="sl-tl-history-row"><div class="sl-tl-history-head"><b>'+esc(titleFor(a))+'</b><small>'+esc(a.assessed_on)+'</small></div>'
        +'<div class="sl-tl-history-summary"><span>التقدير: <b>'+esc(a.rating)+'</b></span>'
        +(a.notes?'<small>ملاحظة المعلم: '+esc(a.notes)+'</small>':'')+'</div>'
        +'<div class="sl-card-actions">'+button('تعديل الحصيلة','tl-h-edit-'+i)+button('مشاركة مع ولي الأمر','tl-h-share-'+i)+'</div>'
        +'<section data-tl-h-editor="'+i+'" class="sl-tl-history-editor" hidden>'
        +'<div class="sl-tl-grade-grid" role="group" aria-label="تعديل التقدير">'+ratings.map(g=>
          '<button type="button" class="sl-choice sl-tl-grade '+(a.rating===g.id?'active':'')+'" data-tl-h-grade="'+i+'" data-tl-h-value="'+esc(g.id)+'">'+esc(g.name)+'</button>'
        ).join('')+'</div>'
        +'<label>ملاحظة المعلم<textarea rows="2" data-tl-h-notes="'+i+'" placeholder="ملاحظة تربوية مختصرة">'+esc(a.notes||'')+'</textarea></label>'
        +'<div class="sl-card-actions"><button type="button" class="button button-primary" data-action="tl-h-save-'+i+'">إعادة حفظ التعديل</button>'
        +button('إلغاء','tl-h-cancel-'+i)+'</div></section></article>').join('')
      :'<p class="sl-message">لم تُسجَّل حصائل لهذا الطالب حتى الآن.</p>');
    assessments.forEach((a,i)=>{
      let grade=a.rating;
      const editor=panel.querySelector('[data-tl-h-editor="'+i+'"]');
      const chips=[...panel.querySelectorAll('[data-tl-h-grade="'+i+'"]')];
      const changeGrade=value=>{
        grade=value;
        chips.forEach(x=>{x.classList.toggle('active',x.dataset.tlHValue===value);x.setAttribute('aria-pressed',String(x.dataset.tlHValue===value))});
      };
      chips.forEach(x=>x.onclick=()=>changeGrade(x.dataset.tlHValue));
      action(panel,panel.querySelector('[data-action="tl-h-edit-'+i+'"]'),()=>{editor.hidden=false;editor.scrollIntoView({behavior:'smooth',block:'nearest'})});
      action(panel,panel.querySelector('[data-action="tl-h-cancel-'+i+'"]'),()=>{editor.hidden=true;changeGrade(a.rating);panel.querySelector('[data-tl-h-notes="'+i+'"]').value=a.notes||''});
      action(panel,panel.querySelector('[data-action="tl-h-save-'+i+'"]'),async()=>{
        const note=panel.querySelector('[data-tl-h-notes="'+i+'"]')?.value.trim()||null;
        const resultData=await rpc('update_talaqqin_assessment_guarded',{
          p_assessment_id:a.id,p_rating:grade,p_notes:note,p_expected_updated_at:a.updated_at
        });
        const confirmed=await result(sb().from('talaqqin_assessments').select('rating,notes,assessed_on').eq('id',a.id).single());
        if(confirmed.rating!==grade||(confirmed.notes||'')!==(note||''))
          throw Error('تعذر التأكد من حفظ التعديل في الخادم؛ راجع الحصيلة قبل المحاولة مجددًا.');
        if(refresh)await refresh();
        await reload();
        msg(panel,'تم تعديل حصيلة '+a.assessed_on+' وتحديث سجل الطالب.'
          +(resultData?.progressAction==='reverted'?' أُعيد الطالب إلى الدرس السابق.':'')
          +(resultData?.progressAction==='preserved'?' بقي تقدمه اللاحق محفوظًا.':''));
      });
      action(panel,panel.querySelector('[data-action="tl-h-share-'+i+'"]'),async()=>{
        const [student,att,portal]=await Promise.all([
          result(sb().from('students').select('guardian_phone').eq('id',row.studentId).single()),
          result(sb().from('student_attendance').select('status').eq('student_id',row.studentId).eq('date_key',a.assessed_on).maybeSingle()),
          guardianLink(row.studentId)
        ]);
        await showTalaqqinOutcomeCard(row,a,att?.status||'',a.assessed_on,row.circleName||'',student?.guardian_phone||'',portal);
      });
    });
  };
  await reload();
}

const talaqqinFamilyMessage=({name,date,circleName,status,lessonTitle,grade,notes,portal})=>{
  const intro='السلام عليكم ورحمة الله وبركاته\n\nولي أمر الطالب '+name+' الكريم، أسعد الله أوقاتكم بكل خير.\n\n';
  const circle=circleName||'حلقات التلقين';
  const closing=(portal?'\n\nللاطلاع على حصائل ابنكم وخطته التعليمية من بوابة ولي الأمر الخاصة به:\n'+portal:'')+'\n\nشاكرين لكم حرصكم ومتابعتكم، ونسأل الله أن يبارك في ابنكم ويعينه على إتقان القراءة.\n\nمعلم الحلقة · منصة سنابل الوحي';
  if(status==='absent')return intro+'افتقدنا ابنكم اليوم '+date+' في '+circle+'، ونرجو أن يكون بخير وعافية. نأمل منكم الاطمئنان عليه وإفادتنا ـ متى تيسر ـ بسبب غيابه؛ لنساعده على تعويض ما فاته من درس، مع التشجيع على الانتظام في الحضور.'+closing;
  if(status==='excused')return intro+'نحيطكم علمًا بأن ابنكم استأذن من الحلقة اليوم '+date+'، ونسأل الله له التيسير في شأنه. نأمل مساعدته على مراجعة ما فاته بالرفق والتشجيع، والحرص على استكمال وقت الحلقة في الأيام القادمة قدر المستطاع.'+closing;
  const saved=!!grade;
  const lateText=status==='late'?'نود إحاطتكم بأن ابنكم وصل متأخرًا إلى الحلقة اليوم. نأمل مساعدته على الحضور في الموعد حتى ينتفع بكامل وقت الدرس، مع شكرنا لحرصكم.\n\n':'';
  if(!saved)return intro+lateText+'بانتظار استكمال تقييم درس نور البيان لهذا اليوم '+date+'، وسنوافيكم بحصيلته بعد اعتماد المعلم لها.'+closing;
  const praise=['ممتاز','جيد جدًا','جيد'].includes(grade)
    ?'نسعد بتقدم ابنكم في تعلم القراءة، ونشجعه على مواصلة التدريب حتى يزداد إتقانًا وثقة.'
    :'نثق أن التكرار الهادئ والتشجيع المستمر يعينان ابنكم على تجاوز صعوبة الدرس والتقدم فيه بإذن الله.';
  return intro+'يسرنا مشاركتكم حصيلة ابنكم في '+circle+' بمنهج نور البيان بتاريخ '+date+':\n'
    +'• درس اليوم: '+(lessonTitle||'نور البيان')+'\n• التقدير: '+grade
    +(notes?'\n• ملاحظة المعلم: '+notes:'')
    +'\n\n'+lateText+praise+'\n\nنوصي بتخصيص دقائق يومية للاستماع إليه ومراجعته، والثناء على كل تقدم يحققه ولو كان يسيرًا.'+closing;
};
async function showTalaqqinOutcomeCard(row,assessment,attendance,date,circleName,guardianPhone,portal){
  // A saved attendance notice may be shared without inventing a lesson grade.
  const isNotice=attendance==='absent'||attendance==='excused'||(attendance==='late'&&!assessment);
  if(!isNotice&&(!assessment||assessment.assessed_on!==date))
    throw Error('احفظ تقييم الدرس أولًا وتحقق من ظهوره في قاعدة البيانات قبل مشاركة حصيلته.');
  let lessonTitle='';
  if(assessment){
    if(assessment.assessed_on!==date)throw Error('لا توجد حصيلة محفوظة لهذا اليوم.');
    // The dated assessment is the source of truth, even after progress advances.
    if(assessment.custom_lesson_id){
      const lesson=await result(sb().from('talaqqin_custom_lessons').select('title').eq('id',assessment.custom_lesson_id).maybeSingle());
      lessonTitle=lesson?.title||'الدرس الخاص';
    }else if(assessment.lesson_no){
      const lesson=await result(sb().from('talaqqin_lessons').select('lesson_title').eq('lesson_no',assessment.lesson_no).maybeSingle());
      lessonTitle=lesson?.lesson_title||'';
    }
    lessonTitle=lessonTitle||(assessment.custom_lesson_id?'الدرس الخاص':'الدرس رقم '+(assessment.lesson_no||'—'));
  }
  const name=row.fullName||'الطالب',grade=assessment?.rating||'',note=String(assessment?.notes||'').trim();
  const messageText=talaqqinFamilyMessage({name,date,circleName,status:attendance,lessonTitle,grade,notes:note,portal});
  const textActions=panel=>{
    action(panel,panel.querySelector('[data-action="tl-guardian-whatsapp"]'),()=>{
      openWhatsApp(guardianPhone,messageText);
      msg(panel,'فُتحت رسالة واتساب لتراجعها ثم ترسلها إلى ولي الأمر.');
    });
    action(panel,panel.querySelector('[data-action="tl-copy-text"]'),()=>{
      if(navigator.clipboard?.writeText)return navigator.clipboard.writeText(messageText).then(()=>msg(panel,'نُسخت الرسالة.')).catch(()=>{panel.querySelector('textarea')?.select();msg(panel,'حدّد نص الرسالة وانسخه يدويًا.');});
      panel.querySelector('textarea')?.select();msg(panel,'حدّد نص الرسالة وانسخه من الجهاز.');
    });
  };
  if(isNotice){
    const panel=modal('رسالة متابعة الطالب · '+name);
    panel.innerHTML='<p class="sl-help">إشعار تربوي يعتمد على حالة الحضور المحفوظة، دون إظهار تقدير درس لم يُسجّل.</p>'
      +'<label>الرسالة الموجهة لولي الأمر<textarea rows="10" readonly>'+esc(messageText)+'</textarea></label>'
      +'<div class="sl-card-actions">'+button('إرسال رسالة واتساب','tl-guardian-whatsapp')+button('نسخ الرسالة','tl-copy-text')+'</div>';
    textActions(panel);
    return;
  }
  const passed=['ممتاز','جيد جدًا','جيد'].includes(grade);
  const positive=passed?'نبارك لابنكم تقدمه في تعلم القراءة، ونحثه على الاستمرار في التدريب اليومي حتى يزداد إتقانًا وثقة.'
    :'لكل طالب وتيرته في التعلم، وبالتكرار الهادئ والتشجيع والمتابعة المنزلية يتحسن مستوى القراءة بإذن الله.';
  try{await document.fonts.ready}catch{}
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1380;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('تعذر إعداد بطاقة الحصيلة على هذا الجهاز.');
  ctx.direction='rtl';ctx.textAlign='right';ctx.fillStyle='#F8F5EE';ctx.fillRect(0,0,1080,1380);
  const gradient=ctx.createLinearGradient(0,0,1080,330);gradient.addColorStop(0,'#063B34');gradient.addColorStop(1,'#00808A');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,1080,335);ctx.fillStyle='#D8BD88';ctx.fillRect(0,323,1080,12);
  try{const logo=await canvasImage('/assets/logo-sanabil-v6.png');ctx.fillStyle='#FFFFFF';ctx.fillRect(760,32,265,112);ctx.drawImage(logo,776,46,230,83)}
  catch{ctx.fillStyle='#FFFFFF';ctx.font='700 37px Doran, Alyamama, sans-serif';ctx.fillText('سنابل الوحي',990,94)}
  ctx.fillStyle='#D8BD88';ctx.font='700 27px Alyamama, sans-serif';ctx.fillText('بطاقة الحصيلة اليومية · حلقات التلقين',730,84);
  ctx.fillStyle='#FFFFFF';ctx.font='700 46px Doran, Alyamama, sans-serif';ctx.fillText(name,730,162,640);
  ctx.fillStyle='#E7F4F0';ctx.font='400 27px Alyamama, sans-serif';ctx.fillText(circleName||'نور البيان',730,215,640);
  ctx.font='400 25px Alyamama, sans-serif';ctx.fillText('التاريخ: '+date,730,274);
  drawRound(ctx,64,375,952,415,26,'#FFFFFF','#DEE7E0');
  ctx.fillStyle='#063B34';ctx.font='700 36px Doran, Alyamama, sans-serif';ctx.fillText('حصيلة درس اليوم',952,446);
  ctx.font='700 29px Alyamama, sans-serif';
  if(attendance==='late')ctx.fillText('الحضور: متأخر',950,508);
  ctx.fillText('التقدير: '+grade,950,attendance==='late'?571:515);
  ctx.font='400 30px Alyamama, sans-serif';wrapCanvas(ctx,'الدرس: '+lessonTitle,950,634,850,48);
  ctx.fillStyle='#00808A';ctx.font='700 31px Alyamama, sans-serif';ctx.fillText('رسالة تشجيعية للأسرة',950,848);
  ctx.fillStyle='#183C33';ctx.font='400 28px Alyamama, sans-serif';wrapCanvas(ctx,positive,950,903,865,48);
  if(note){
    ctx.fillStyle='#735D37';ctx.font='700 28px Alyamama, sans-serif';ctx.fillText('ملاحظة المعلم',950,1057);
    ctx.fillStyle='#183C33';ctx.font='400 25px Alyamama, sans-serif';wrapCanvas(ctx,note.slice(0,160),950,1104,860,39);
  }
  ctx.fillStyle='#D8BD88';ctx.fillRect(64,1270,952,3);
  ctx.fillStyle='#506962';ctx.font='400 23px Alyamama, sans-serif';ctx.fillText('بالرفق والتشجيع والمراجعة اليومية تنمو مهارة القراءة',957,1324);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw Error('تعذر إعداد صورة بطاقة الحصيلة.');
  const filename='حصيلة-التلقين-'+safeFileName(name)+'-'+date+'.png',preview=URL.createObjectURL(blob);
  const panel=modal('بطاقة الحصيلة · '+name);
  panel.innerHTML='<div class="sl-tl-card-preview"><img src="'+preview+'" alt="بطاقة حصيلة '+esc(name)+'"></div>'
    +'<label>الرسالة التربوية الجاهزة<textarea rows="9" readonly>'+esc(messageText)+'</textarea></label>'
    +'<div class="sl-card-actions">'+button('مشاركة الصورة والرسالة','tl-native-share')+button('إرسال رسالة واتساب','tl-guardian-whatsapp')
    +button('حفظ صورة البطاقة','tl-download-card')+button('نسخ الرسالة','tl-copy-text')+'</div>';
  panel.closest('dialog')?.addEventListener('close',()=>URL.revokeObjectURL(preview),{once:true});
  textActions(panel);
  action(panel,panel.querySelector('[data-action="tl-native-share"]'),async()=>{
    const file=new File([blob],filename,{type:'image/png'});
    if(!navigator.share||!navigator.canShare?.({files:[file]})){
      downloadBlobFile(blob,filename);
      msg(panel,'حُفظت البطاقة في التنزيلات، ويمكن إرفاقها مع الرسالة عبر واتساب.');
      return;
    }
    try{await navigator.share({title:'حصيلة نور البيان · '+name,text:messageText,files:[file]})}
    catch(e){if(e?.name!=='AbortError')throw e}
  });
  action(panel,panel.querySelector('[data-action="tl-download-card"]'),()=>{downloadBlobFile(blob,filename);msg(panel,'جُهزت صورة البطاقة للحفظ.')});
}

async function shareOutcomeImage(student,date,lesson,recent,review,ratings,attendance,note){
  try{await document.fonts.ready;await Promise.allSettled([document.fonts.load('700 52px Doran'),document.fonts.load('400 30px Alyamama'),document.fonts.load('700 30px Alyamama')])}catch{}
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1900;const ctx=canvas.getContext('2d');
  ctx.direction='rtl';ctx.textAlign='right';

  const cream='#F8F5EE',ink='#183C33',deep='#073C34',teal='#00808A',gold='#D8BD88',lineColor='#DDE7E2',muted='#6B7D76';
  ctx.fillStyle=cream;ctx.fillRect(0,0,canvas.width,canvas.height);

  const hero=ctx.createLinearGradient(0,0,1080,320);hero.addColorStop(0,deep);hero.addColorStop(.72,'#0B5A4B');hero.addColorStop(1,'#7A632F');
  ctx.fillStyle=hero;ctx.fillRect(0,0,1080,330);
  ctx.fillStyle=gold;ctx.fillRect(0,318,1080,12);

  ctx.globalAlpha=.08;ctx.strokeStyle='#ffffff';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(120,40,210,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.arc(250,300,135,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;

  try{
    drawRound(ctx,760,38,250,112,24,'#ffffff');
    const logo=await canvasImage('/assets/logo-sanabil-v6.png');
    ctx.drawImage(logo,785,52,200,82);
  }catch{
    ctx.fillStyle='#ffffff';ctx.font='700 38px Doran, Alyamama, sans-serif';ctx.fillText('سنابل الوحي',990,95);
  }

  ctx.fillStyle=gold;ctx.font='700 28px Alyamama, sans-serif';ctx.fillText('بطاقة الحصيلة اليومية',700,78);
  ctx.fillStyle='#ffffff';ctx.font='700 52px Doran, Alyamama, sans-serif';ctx.fillText(student,700,145,620);
  ctx.fillStyle='#E9F3F0';ctx.font='400 25px Alyamama, sans-serif';ctx.fillText('متابعة الحفظ والمراجعة بتقدير مستقل',700,195);
  ctx.fillStyle='#ffffff';ctx.font='400 23px Alyamama, sans-serif';ctx.fillText('التاريخ: '+date,700,246);

  const att=attendanceAr[attendance]||attendance||'—';
  const attFill=attendance==='absent'?'#FFF0ED':attendance==='late'?'#FFF7DF':attendance==='excused'?'#F3EFE6':'#EAF5F2';
  const attText=attendance==='absent'?'#9A443D':attendance==='late'?'#8A6117':deep;
  drawRound(ctx,72,232,240,58,29,attFill);
  ctx.textAlign='center';ctx.fillStyle=attText;ctx.font='700 25px Alyamama, sans-serif';ctx.fillText('الحضور: '+att,192,270);ctx.textAlign='right';

  const absent=['absent','excused'].includes(attendance);
  const assignment=(text)=>absent?'لم يُحتسب مقرر اليوم، وسيعاد توزيعه تلقائيًا.':(text||'—');
  const gradeText=g=>absent?'—':(g||'—');
  const gradeStyle=g=>{
    if(absent)return['#F1F2EF','#777C78'];
    if(g==='ممتاز')return['#E4F2EC','#0D6A55'];
    if(g==='جيد جدًا')return['#EEF4E8','#52743A'];
    if(g==='جيد')return['#FFF4D8','#8A6117'];
    if(g==='لم يحفظ'||g==='لم يسمع')return['#FFF0ED','#9A443D'];
    return['#F1F4F2',muted];
  };
  const splitLines=(text,maxWidth)=>{
    const words=String(text||'—').split(/\s+/),out=[];let line='';
    for(const w of words){const t=line?line+' '+w:w;if(ctx.measureText(t).width>maxWidth&&line){out.push(line);line=w}else line=t}
    if(line)out.push(line);return out.length?out:['—'];
  };
  const tracks=[
    {title:'الحفظ الجديد',text:assignment(lesson),grade:gradeText(ratings?.memorization),mark:'ح'},
    {title:'المراجعة الصغرى',text:assignment(recent),grade:gradeText(ratings?.recentReview),mark:'ص'},
    {title:'المراجعة الكبرى',text:assignment(review),grade:gradeText(ratings?.review),mark:'ك'}
  ];

  let y=390;
  for(const t of tracks){
    ctx.font='400 28px Alyamama, sans-serif';
    const lines=splitLines(t.text,720),h=Math.max(190,122+lines.length*42);
    drawRound(ctx,65,y,950,h,28,'#FFFFFF',lineColor);
    ctx.fillStyle=teal;ctx.fillRect(991,y+22,8,h-44);
    drawRound(ctx,900,y+28,62,62,18,'#E9F4F1');
    ctx.textAlign='center';ctx.fillStyle=deep;ctx.font='700 28px Alyamama, sans-serif';ctx.fillText(t.mark,931,y+69);ctx.textAlign='right';
    ctx.fillStyle=deep;ctx.font='700 31px Doran, Alyamama, sans-serif';ctx.fillText(t.title,870,y+68);
    const [gf,gt]=gradeStyle(t.grade);ctx.font='700 22px Alyamama, sans-serif';const gw=Math.max(110,ctx.measureText(t.grade).width+44);
    drawRound(ctx,88,y+30,gw,52,26,gf);ctx.textAlign='center';ctx.fillStyle=gt;ctx.fillText(t.grade,88+gw/2,y+64);ctx.textAlign='right';
    ctx.fillStyle=ink;ctx.font='400 28px Alyamama, sans-serif';let ty=y+125;
    for(const ln of lines){ctx.fillText(ln,940,ty,780);ty+=42}
    y+=h+24;
  }

  const noteText=note||'لا توجد ملاحظة إضافية.';
  ctx.font='400 27px Alyamama, sans-serif';const noteLines=splitLines(noteText,790),noteH=Math.max(150,92+noteLines.length*40);
  drawRound(ctx,65,y,950,noteH,26,'#FFFDF8','#E9DDC3');
  ctx.fillStyle=gold;ctx.fillRect(991,y+20,8,noteH-40);
  ctx.fillStyle=deep;ctx.font='700 28px Doran, Alyamama, sans-serif';ctx.fillText('ملاحظة المعلم',940,y+58);
  ctx.fillStyle=muted;ctx.font='400 27px Alyamama, sans-serif';let ny=y+105;for(const ln of noteLines){ctx.fillText(ln,940,ny,790);ny+=40}
  y+=noteH+35;

  ctx.strokeStyle='#D8BD88';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(80,y);ctx.lineTo(1000,y);ctx.stroke();
  ctx.fillStyle=deep;ctx.font='700 25px Alyamama, sans-serif';ctx.fillText('سنابل الوحي',980,y+48);
  ctx.fillStyle=muted;ctx.font='400 21px Alyamama, sans-serif';ctx.fillText('متابعة تعليمية موثوقة بين الحلقة والأسرة',980,y+82);
  ctx.textAlign='left';ctx.fillStyle=teal;ctx.font='400 20px Alyamama, sans-serif';ctx.fillText('الحصيلة · '+date,80,y+82);ctx.textAlign='right';

  const blob=await new Promise(r=>canvas.toBlob(r,'image/png',0.97));if(!blob)throw Error('تعذر إنشاء بطاقة الحصيلة.');
  const file=new File([blob],`حصيلة-${student}-${date}.png`,{type:'image/png'});
  if(navigator.canShare?.({files:[file]})&&navigator.share){await navigator.share({files:[file],title:'بطاقة الحصيلة اليومية',text:`حصيلة ${student} - ${date}`});return}
  const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=file.name;a.rel='noopener';a.click();setTimeout(()=>URL.revokeObjectURL(u),2500);
}
const ageFromBirth=d=>{if(!d)return'—';const b=new Date(d+'T00:00:00'),n=new Date;if(Number.isNaN(b.getTime()))return'—';let a=n.getFullYear()-b.getFullYear();const m=n.getMonth()-b.getMonth();if(m<0||(m===0&&n.getDate()<b.getDate()))a--;return a>=0?a:'—'};
const excelApi=()=>{if(!window.SanabilExcel)throw Error('مكوّن Excel لم يكتمل تحميله؛ حدّث الصفحة ثم أعد المحاولة.');return window.SanabilExcel};

const _xlsxU16=(v,o)=>v.getUint16(o,true),_xlsxU32=(v,o)=>v.getUint32(o,true),_xlsxDec=new TextDecoder('utf-8');
const _xlsxPath=(base,target)=>{
 if(String(target||'').startsWith('/'))return String(target).replace(/^\/+/,'');
 const a=base.split('/');a.pop();
 for(const p of String(target||'').split('/')){if(!p||p==='.')continue;if(p==='..')a.pop();else a.push(p)}
 return a.join('/');
};
async function _xlsxZip(buffer){
 const view=new DataView(buffer);let eocd=-1;
 for(let i=buffer.byteLength-22,stop=Math.max(0,buffer.byteLength-70000);i>=stop;i--){if(view.getUint32(i,true)===0x06054b50){eocd=i;break}}
 if(eocd<0)throw Error('ملف الجدول غير صالح أو تالف.');
 const total=_xlsxU16(view,eocd+10),cdOffset=_xlsxU32(view,eocd+16),entries=new Map;let off=cdOffset;
 for(let n=0;n<total;n++){
   if(_xlsxU32(view,off)!==0x02014b50)throw Error('تعذر قراءة فهرس ملف الجدول.');
   const method=_xlsxU16(view,off+10),csize=_xlsxU32(view,off+20),usize=_xlsxU32(view,off+24),flen=_xlsxU16(view,off+28),xlen=_xlsxU16(view,off+30),clen=_xlsxU16(view,off+32),local=_xlsxU32(view,off+42);
   const name=_xlsxDec.decode(new Uint8Array(buffer,off+46,flen));
   if(_xlsxU32(view,local)!==0x04034b50)throw Error('تعذر قراءة محتوى ملف الجدول.');
   const lfn=_xlsxU16(view,local+26),lex=_xlsxU16(view,local+28),start=local+30+lfn+lex;
   entries.set(name,{method,csize,usize,start});off+=46+flen+xlen+clen;
 }
 const bytes=async name=>{
   const e=entries.get(name);if(!e)throw Error('جزء مفقود من ملف Excel: '+name);
   const raw=new Uint8Array(buffer,e.start,e.csize);
   if(e.method===0)return new Uint8Array(raw);
   if(e.method===8){
     if(typeof DecompressionStream!=='function')throw Error('متصفحك لا يدعم فك ضغط ملفات الجداول. استخدم إصدارًا حديثًا من متصفح كروم أو إيدج.');
     const ds=new DecompressionStream('deflate-raw'),ab=await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer();
     return new Uint8Array(ab);
   }
   throw Error('طريقة ضغط غير مدعومة في ملف الجدول.');
 };
 return{has:n=>entries.has(n),text:async n=>_xlsxDec.decode(await bytes(n))};
}
const _xlsxXml=s=>{const d=new DOMParser().parseFromString(s,'application/xml');if(d.getElementsByTagName('parsererror').length)throw Error('تعذر تحليل ملف الجدول.');return d};
const _xlsxNodes=(d,n)=>Array.from(d.getElementsByTagNameNS('*',n));
const _xlsxCol=ref=>{let n=0;for(const ch of String(ref||'').match(/^[A-Z]+/)?.[0]||''){n=n*26+(ch.charCodeAt(0)-64)}return n};
async function _xlsxWorkbook(file){
 const zip=await _xlsxZip(await file.arrayBuffer()),wdoc=_xlsxXml(await zip.text('xl/workbook.xml')),rdoc=_xlsxXml(await zip.text('xl/_rels/workbook.xml.rels')),rels=new Map;
 _xlsxNodes(rdoc,'Relationship').forEach(x=>rels.set(x.getAttribute('Id'),x.getAttribute('Target')));
 const sheets=new Map;
 _xlsxNodes(wdoc,'sheet').forEach(x=>{const rid=x.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||x.getAttribute('r:id');const t=rels.get(rid);if(t)sheets.set(x.getAttribute('name'),_xlsxPath('xl/workbook.xml',t))});
 let shared=[];
 if(zip.has('xl/sharedStrings.xml')){const sdoc=_xlsxXml(await zip.text('xl/sharedStrings.xml'));shared=_xlsxNodes(sdoc,'si').map(si=>_xlsxNodes(si,'t').map(t=>t.textContent||'').join(''))}
 const readSheet=async name=>{
   const path=sheets.get(name);if(!path)throw Error('الملف لا يحتوي ورقة «'+name+'».');
   const doc=_xlsxXml(await zip.text(path)),rows=new Map;
   for(const row of _xlsxNodes(doc,'row')){
     const rn=Number(row.getAttribute('r')||0),obj={};
     for(const cell of Array.from(row.childNodes).filter(x=>x.nodeType===1&&x.localName==='c')){
       const col=_xlsxCol(cell.getAttribute('r')),type=cell.getAttribute('t')||'',v=Array.from(cell.childNodes).find(x=>x.nodeType===1&&x.localName==='v'),is=Array.from(cell.childNodes).find(x=>x.nodeType===1&&x.localName==='is');let value='';
       if(type==='s'&&v)value=shared[Number(v.textContent)]??'';
       else if(type==='inlineStr'&&is)value=_xlsxNodes(is,'t').map(t=>t.textContent||'').join('');
       else if(v)value=v.textContent||'';
       obj[col]=String(value??'').trim();
     }
     rows.set(rn,obj);
   }
   return rows;
 };
 return{readSheet};
}
const _sourceDate=v=>{
 const s=String(v??'').trim();if(!s)return null;
 if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;
 if(/^\d+(?:\.0+)?$/.test(s)){const n=Number(s);if(n>20000&&n<80000){const d=new Date(Date.UTC(1899,11,30)+Math.round(n*86400000));return d.toISOString().slice(0,10)}}
 return s.replace(/\//g,'-');
};
async function parseEntityDatabaseNative(file){
 const book=await _xlsxWorkbook(file),studentsRows=await book.readSheet('بيانات طلاب الجهة'),circlesRows=await book.readSheet('بيانات الحلقات داخل الجهة'),entityRows=await book.readSheet('بيانات الجهة التعليمية');
 const entityName=entityRows.get(2)?.[2]||'',complex=(entityName||'').replace(/\s+بمسجد.*$/,'').trim()||'حلقات بر الوالدين',circleRows=[];
 for(const [n,row] of [...circlesRows.entries()].sort((a,b)=>a[0]-b[0])){if(n<3)continue;const name=row[2]||'',period=row[4]||'',count=row[5]||'',teacher=row[6]||'';if(name&&teacher)circleRows.push({name,period,count,teacher})}
 const primaryByTeacher=new Map;
 for(const x of circleRows){const numeric=/^\d+(?:\.0+)?$/.test(x.count)?Number(x.count):NaN;if(Number.isFinite(numeric)&&numeric>0&&!primaryByTeacher.has(x.teacher))primaryByTeacher.set(x.teacher,x.name)}
 for(const x of circleRows)if(!primaryByTeacher.has(x.teacher))primaryByTeacher.set(x.teacher,x.name);
 const students=[],errors=[];
 for(const [n,row] of [...studentsRows.entries()].sort((a,b)=>a[0]-b[0])){
   if(n<3)continue;const fullName=row[2]||'';if(!fullName)continue;
   const teacher=row[13]||'',circle=primaryByTeacher.get(teacher)||'';
   if(!teacher||!circle){errors.push('الطلاب الصف '+n+': تعذر تحديد الحلقة من اسم المعلم «'+(teacher||'غير موجود')+'».');continue}
   students.push({
     fullName,
     nationality:row[5]||null,
     birthDate:_sourceDate(row[6]),
     identityNumber:row[3]||null,
     stage:row[10]||null,
     guardianPhone:row[11]||null,
     studentPhone:row[12]||null,
     socialStatus:row[9]||null,
     evaluation:(row[14]||'').replace(/^أجيال\s*/,'التلقين ')||null,
     registrationStatus:'منتظم',
     complex,circle,teacher,active:true,
     __row:n
   });
 }
 const expected=Math.max(0,[...studentsRows.keys()].filter(n=>n>=3&&studentsRows.get(n)?.[2]).length),warnings=[];
 if(expected!==students.length)warnings.push('تمت قراءة '+students.length+' طالبًا من أصل '+expected+' سجل طالب؛ راجع الصفوف غير المكتملة.');
 if(!students.length)errors.push('لم يتم العثور على أي طالب في ورقة بيانات الطلاب.');
 return{payload:{complexes:[],mosques:[],circles:[],teachers:[],students},validation:{errors,warnings,counts:{complexes:0,mosques:0,circles:0,teachers:0,students:students.length}},source:{entityName,complex,circleRows:circleRows.length}};
}

const guardianLink=async studentId=>{const r=await rpc('get_or_create_guardian_access',{p_student_id:studentId});return location.origin+'/guardian.html?code='+encodeURIComponent(r.code)+'&v=20261015-v13.4.0'};

async function shareStudentWeekOnWhatsapp(studentId,studentName,knownPhone=''){
  const popup=window.open('about:blank','_blank');
  if(!popup)throw Error('اسمح بفتح نافذة واتساب عند مشاركة الملخص الأسبوعي.');
  try{
    const end=today(),from=new Date(new Date(end+'T12:00:00Z').getTime()-6*86400000).toISOString().slice(0,10);
    const [student,attendance,lessons,talaqqin,link]=await Promise.all([
      knownPhone?Promise.resolve({guardian_phone:knownPhone}):result(sb().from('students').select('guardian_phone').eq('id',studentId).single()),
      result(sb().from('student_attendance').select('date_key,status').eq('student_id',studentId).gte('date_key',from).lte('date_key',end).limit(10)),
      result(sb().from('outcomes').select('date_key').eq('student_id',studentId).gte('date_key',from).lte('date_key',end).limit(10)),
      result(sb().from('talaqqin_assessments').select('assessed_on').eq('student_id',studentId).gte('assessed_on',from).lte('assessed_on',end).limit(12)),
      guardianLink(studentId)
    ]);
    const phone=waPhone(student.guardian_phone);
    if(!phone||phone.length<10)throw Error('لا يوجد رقم هاتف صحيح لولي أمر الطالب.');
    const present=attendance.filter(x=>['present','late'].includes(x.status)).length;
    const absent=attendance.filter(x=>x.status==='absent').length;
    const excused=attendance.filter(x=>x.status==='excused').length;
    const count=new Set([...lessons.map(x=>x.date_key),...talaqqin.map(x=>x.assessed_on)]).size;
    const text=['السلام عليكم ورحمة الله وبركاته','أسعد الله أوقاتكم بكل خير.',
      'ملخص متابعة الطالب: '+studentName,'الفترة: '+from+' إلى '+end,
      'أيام الحضور المسجلة: '+present+'، الغياب المسجل: '+absent+'، الاستئذان: '+excused,
      'أيام الحصيلة المرصودة: '+count,
      'للاطلاع على تفاصيل التحصيل والواجبات وملاحظات المعلم، تفضلوا بزيارة بوابة ابنكم:',
      link,'شاكرين لكم تعاونكم وحرصكم على متابعة ابنكم.'].join('\n');
    popup.location.replace('https://wa.me/'+phone+'?text='+encodeURIComponent(text));
  }catch(e){try{popup.close()}catch{}throw e}
}

async function showGuardianLink(root,studentId,name){
 const url=await guardianLink(studentId);
 if(navigator.share){try{await navigator.share({title:'بوابة ولي الأمر - '+name,text:'متابعة الطالب في منصة سنابل الوحي',url});return}catch(e){if(e?.name==='AbortError')return}}
 const b=modal('بوابة ولي الأمر - '+name);b.innerHTML=`<p>هذا الرابط مخصص لولي الأمر ويعرض الحصيلة والحضور والاختبارات والخطط دون بيانات الهوية.</p><input name="link" value="${esc(url)}" readonly style="width:100%;direction:ltr"><div class="sl-toolbar">${button('نسخ الرابط','copy')}${button('فتح البوابة','open')}</div>`;action(b,b.querySelector('[data-action="copy"]'),async()=>{await navigator.clipboard.writeText(url);msg(b,'تم نسخ الرابط.')});action(b,b.querySelector('[data-action="open"]'),()=>window.open(url,'_blank','noopener,noreferrer'))
}

function canvasImage(src){return new Promise((resolve,reject)=>{const i=new Image;i.onload=()=>resolve(i);i.onerror=reject;i.src=src})}
function drawRound(ctx,x,y,w,h,r,fill,stroke){const rr=Math.min(r,w/2,h/2);ctx.beginPath();ctx.roundRect?ctx.roundRect(x,y,w,h,rr):ctx.rect(x,y,w,h);if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.stroke()}}
async function qrGraphic(text,size=320){
 if(!window.QRCode)throw Error('تعذر تحميل مكوّن الباركود؛ حدّث الصفحة ثم أعد المحاولة.');
 const host=document.createElement('div');host.style.cssText='position:fixed;left:-9999px;top:-9999px';document.body.append(host);
 try{
  new QRCode(host,{text,width:size,height:size,colorDark:'#004a3a',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});
  await new Promise(r=>setTimeout(r,120));
  const el=host.querySelector('canvas,img');if(!el)throw Error('تعذر إنشاء الباركود.');
  if(el.tagName==='CANVAS')return el;
  if(!el.complete)await new Promise((r,j)=>{el.onload=r;el.onerror=j});
  return el;
 } finally {setTimeout(()=>host.remove(),300)}
}
async function studentCardBlob(student,lookups){
 const {data,error}=await sb().functions.invoke('sanabil-student-card',{body:{studentId:student.id}});if(error){let t=error.message;try{t=(await error.context.json()).error||t}catch{}throw Error(t)}if(data?.error)throw Error(data.error);
 try{await document.fonts.ready;await Promise.allSettled([document.fonts.load('700 48px Doran'),document.fonts.load('400 28px Alyamama')])}catch{}
 const portal=data.guardianUrl,canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1420;
 const ctx=canvas.getContext('2d');ctx.direction='rtl';ctx.textAlign='right';
 ctx.fillStyle='#fbf8f2';ctx.fillRect(0,0,1080,1420);
 ctx.fillStyle='#082c27';ctx.fillRect(0,0,1080,285);
 try{const icon=await canvasImage('/assets/logo-sanabil-icon-v6.png');drawRound(ctx,870,38,120,120,25,'#ffffff');ctx.drawImage(icon,885,53,90,90)}catch{}
 ctx.textAlign='right';ctx.fillStyle='#ffffff';ctx.font='700 40px Doran, Alyamama, sans-serif';ctx.fillText('سنابل الوحي',845,91);
 ctx.font='400 20px Alyamama, sans-serif';ctx.fillStyle='#d8bd88';ctx.fillText('نحو بيئة تعليمية رائدة',845,132);
 ctx.fillStyle='#d8bd88';ctx.fillRect(0,274,1080,11);
 ctx.fillStyle='#fff';ctx.font='700 48px Doran, Alyamama, sans-serif';ctx.fillText('بطاقة متابعة الطالب',610,112);
 ctx.font='400 28px Alyamama, sans-serif';ctx.fillStyle='#e8f3ef';ctx.fillText('بوابة الأسرة · سنابل الوحي',610,165);
 const circle=lookups.circles.find(x=>x.id===student.circle_id),teacher=lookups.teachers.find(x=>x.id===student.teacher_id),complex=lookups.complexes.find(x=>x.id===student.complex_id);
 ctx.fillStyle='#183c33';ctx.font='700 47px Alyamama, sans-serif';ctx.fillText(student.full_name||'—',980,365,900);
 const rows=[['المجمع',complex?.name||'—'],['الحلقة',circle?.name||student.circle_name||'—'],['المعلم',teacher?.full_name||student.teacher_name||'—'],['المرحلة',student.stage||'—']];
 let y=425;for(const [k,v] of rows){drawRound(ctx,80,y,920,92,20,'#ffffff','#e4dccf');ctx.fillStyle='#0e5848';ctx.font='700 25px Alyamama, sans-serif';ctx.fillText(k,950,y+35);ctx.fillStyle='#263c36';ctx.font='400 28px Alyamama, sans-serif';ctx.fillText(String(v),950,y+70,820);y+=110}
 drawRound(ctx,80,860,920,420,28,'#ffffff','#d8bd88');
 if(Array.isArray(data.qrRows)&&data.qrRows.length){
   const n=Number(data.qrSize||data.qrRows.length),box=330,quiet=4,total=n+quiet*2,cell=box/total,left=375,top=895;
   ctx.fillStyle='#ffffff';ctx.fillRect(left,top,box,box);ctx.fillStyle='#004a3a';
   for(let y=0;y<n;y++){const row=String(data.qrRows[y]||'');for(let x=0;x<n;x++)if(row[x]==='1')ctx.fillRect(left+(x+quiet)*cell,top+(y+quiet)*cell,Math.ceil(cell+.25),Math.ceil(cell+.25))}
 }else if(data.qrSvg){
   const qblob=new Blob([data.qrSvg],{type:'image/svg+xml'}),qu=URL.createObjectURL(qblob),qr=await canvasImage(qu);ctx.drawImage(qr,375,895,330,330);URL.revokeObjectURL(qu);
 }else throw Error('تعذر توليد رمز بطاقة الطالب.');
 ctx.textAlign='center';ctx.fillStyle='#004a3a';ctx.font='700 27px Alyamama, sans-serif';ctx.fillText('امسح الرمز لفتح بوابة ولي الأمر',540,1260);
 ctx.fillStyle='#66736f';ctx.font='400 22px Alyamama, sans-serif';ctx.fillText('متابعة الحصيلة والحضور والخطط والاختبارات يوميًا',540,1300);
 ctx.fillStyle='#004a3a';ctx.fillRect(0,1365,1080,55);ctx.fillStyle='#fff';ctx.font='400 20px Alyamama, sans-serif';ctx.fillText('سنابل الوحي · متابعة تعليمية موثوقة بين الحلقة والأسرة',540,1400);
 const blob=await new Promise(r=>canvas.toBlob(r,'image/png',0.96));if(!blob)throw Error('تعذر إنشاء بطاقة الطالب.');
 return{blob,portal};
}
const safeFileName=x=>String(x||'طالب').replace(/[\\/:*?"<>|]/g,'-').replace(/\s+/g,' ').trim();
function downloadBlobFile(blob,name){
 const u=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=u;a.download=name;a.rel='noopener';a.style.display='none';document.body.append(a);
 a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),8000);
}
async function showStudentCard(root,student,lookups){
 const {blob,portal}=await studentCardBlob(student,lookups),url=URL.createObjectURL(blob),b=modal('بطاقة الطالب - '+student.full_name);
 const fileName='بطاقة-'+safeFileName(student.full_name)+'.png';
 b.innerHTML=`<div class="sl-student-card-preview"><img src="${url}" alt="بطاقة ${esc(student.full_name)}"></div><p class="sl-help">الباركود يفتح بوابة ولي الأمر الخاصة بهذا الطالب مباشرةً. على الهاتف يمكنك المشاركة، أو حفظ الصورة، أو فتحها وحدها ثم حفظها من المتصفح.</p><div class="sl-toolbar">${button('مشاركة البطاقة','share-card')}${button('حفظ الصورة','save-card')}${button('فتح الصورة للحفظ','open-image')}${button('نسخ رابط البوابة','copy-link')}</div>`;
 action(b,b.querySelector('[data-action="share-card"]'),async()=>{
   const file=new File([blob],fileName,{type:'image/png'});
   try{
     if(navigator.canShare?.({files:[file]})&&navigator.share){await navigator.share({files:[file],title:'بطاقة متابعة '+student.full_name,text:'بوابة ولي الأمر في منصة سنابل الوحي'});return}
     if(navigator.share){await navigator.share({title:'بوابة ولي الأمر - '+student.full_name,text:'متابعة الطالب في منصة سنابل الوحي',url:portal});return}
     downloadBlobFile(blob,fileName);msg(b,'لا يدعم هذا المتصفح مشاركة الملفات؛ تم إرسال البطاقة إلى التنزيل.');
   }catch(e){if(e?.name!=='AbortError')throw e}
 });
 action(b,b.querySelector('[data-action="save-card"]'),()=>{downloadBlobFile(blob,fileName);msg(b,'تم إرسال صورة البطاقة إلى التنزيلات.')});
 action(b,b.querySelector('[data-action="open-image"]'),()=>{const w=window.open(url,'_blank');if(!w)throw Error('تعذر فتح الصورة؛ اسمح بالنوافذ المنبثقة ثم أعد المحاولة.')});
 action(b,b.querySelector('[data-action="copy-link"]'),async()=>{await navigator.clipboard.writeText(portal);msg(b,'تم نسخ رابط بوابة ولي الأمر.')});
 b.closest('dialog')?.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(url),1000),{once:true});
}
const metricTracks=[['memorization','الحفظ الجديد'],['recentReview','المراجعة الصغرى'],['review','المراجعة الكبرى']];
const gradeOk=g=>['ممتاز','جيد جدًا','جيد'].includes(g);
const gradeFail=g=>['لم يحفظ','لم يسمع'].includes(g);
const outcomeRatings=o=>[o?.memorization_rating,o?.recent_review_rating,o?.review_rating].filter(Boolean);
const outcomeTrackRate=list=>{const r=list.flatMap(outcomeRatings);return r.length?Math.round(r.filter(gradeOk).length/r.length*100):0};
const outcomeFailCount=o=>outcomeRatings(o).filter(gradeFail).length;

const metricEmpty=()=>({errors:0,doubts:0,tajweed:0});
const metricBlank=()=>({memorization:metricEmpty(),recentReview:metricEmpty(),review:metricEmpty(),reviewPlans:{}});
const metricInt=n=>Math.max(0,Math.min(100,Math.round(Number(n)||0)));
const normalizedMetrics=m=>{
 const o=metricBlank();
 for(const [k] of metricTracks)for(const f of ['errors','doubts','tajweed'])o[k][f]=metricInt(m?.[k]?.[f]);
 if(m?.reviewPlans&&typeof m.reviewPlans==='object'&&!Array.isArray(m.reviewPlans)){
  for(const [planId,values] of Object.entries(m.reviewPlans)){
   if(!planId||!values||typeof values!=='object')continue;
   o.reviewPlans[planId]={errors:metricInt(values.errors),doubts:metricInt(values.doubts),tajweed:metricInt(values.tajweed)};
  }
 }
 return o;
};
const metricTotal=m=>{const n=normalizedMetrics(m);return metricTracks.reduce((z,[k])=>z+n[k].errors+n[k].doubts+n[k].tajweed,0)};
const metricSummary=m=>{const n=normalizedMetrics(m),e=metricTracks.reduce((z,[k])=>z+n[k].errors,0),d=metricTracks.reduce((z,[k])=>z+n[k].doubts,0),t=metricTracks.reduce((z,[k])=>z+n[k].tajweed,0);return e+d+t?`خطأ ${e} · شك ${d} · تجويد ${t}`:'لا تفاصيل'};
function editMetrics(title,initial,onSave){
 const b=modal('تفاصيل التسميع - '+title),m=normalizedMetrics(initial);
 b.innerHTML=`<form><p>هذه التفاصيل اختيارية وتفيد في اكتشاف مواضع التعثر. اتركها صفرًا إذا كنت تريد الاكتفاء بالتقدير.</p>${metricTracks.map(([k,n])=>`<fieldset><legend>${esc(n)}</legend><div class="form-grid three">${field('الأخطاء',k+'Errors','number',m[k].errors,'min="0" max="100"')}${field('الشكوك/التردد',k+'Doubts','number',m[k].doubts,'min="0" max="100"')}${field('أخطاء التجويد',k+'Tajweed','number',m[k].tajweed,'min="0" max="100"')}</div></fieldset>`).join('')}<button class="button button-primary" type="submit">حفظ التفاصيل</button></form>`;
 const form=b.querySelector('form');submit(form,async()=>{const x=metricBlank();for(const [k] of metricTracks){x[k].errors=Number(val(form,k+'Errors'));x[k].doubts=Number(val(form,k+'Doubts'));x[k].tajweed=Number(val(form,k+'Tajweed'));}onSave(normalizedMetrics(x));b.closest('dialog').close()})
}

async function showStudentProgress(root,s){
 const since=new Date(Date.now()-89*86400000).toISOString().slice(0,10);
 const [outcomes,attendance,tests,awards]=await Promise.all([
  result(sb().from('outcomes').select('date_key,memorization_rating,recent_review_rating,review_rating,new_lesson,recent_review,review,recitation_metrics').eq('student_id',s.id).gte('date_key',since).order('date_key',{ascending:false}).limit(300)),
  result(sb().from('student_attendance').select('date_key,status,note').eq('student_id',s.id).gte('date_key',since).order('date_key',{ascending:false}).limit(300)),
  result(sb().from('tests').select('performed_at,scores,syllabus_snapshot').eq('student_id',s.id).gte('performed_at',since+'T00:00:00+03:00').order('performed_at',{ascending:false}).limit(50)),
  result(sb().from('student_awards').select('title,category,awarded_on,note').eq('student_id',s.id).order('awarded_on',{ascending:false}).limit(30))
 ]);
 const outcomeRate=outcomeTrackRate(outcomes);
 const present=attendance.filter(x=>['present','late'].includes(x.status)).length,attRate=attendance.length?Math.round(present/attendance.length*100):0;
 const scores=tests.map(x=>Number(x.scores?.total)).filter(Number.isFinite),avg=scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length*10)/10:0;
 const detailCount=outcomes.reduce((n,x)=>n+metricTotal(x.recitation_metrics),0);
 const monthly={};for(const x of outcomes){const k=String(x.date_key).slice(0,7);monthly[k]??={days:0,ok:0,total:0,issues:0};monthly[k].days++;const rs=outcomeRatings(x);monthly[k].ok+=rs.filter(gradeOk).length;monthly[k].total+=rs.length;monthly[k].issues+=metricTotal(x.recitation_metrics)}
 const b=modal('تقدم الطالب - '+s.full_name);
 b.innerHTML=`<div class="stats-grid"><article class="stat-card"><span>إنجاز 90 يومًا</span><b>${outcomeRate}%</b></article><article class="stat-card"><span>الحضور</span><b>${attRate}%</b></article><article class="stat-card"><span>متوسط الاختبارات</span><b>${avg}</b></article><article class="stat-card"><span>مؤشرات التسميع</span><b>${detailCount}</b></article></div><h3>التقدم الشهري</h3>${table(['الشهر','أيام التسميع','المنجز','نسبة الإنجاز','الأخطاء/الشك/التجويد'],Object.entries(monthly).sort((a,b)=>b[0].localeCompare(a[0])).map(([k,v])=>[esc(k),esc(v.days),esc(v.ok),esc(v.total?Math.round(v.ok/v.total*100)+'%':'0%'),esc(v.issues)]))}<h3>آخر الاختبارات</h3>${table(['التاريخ','المقرر','المجموع'],tests.slice(0,10).map(x=>[esc(dateText(x.performed_at)),esc(x.syllabus_snapshot?.label||'—'),esc(x.scores?.total??'—')]))}<h3>التكريم</h3>${table(['التاريخ','التكريم','التصنيف'],awards.map(x=>[esc(x.awarded_on),esc(x.title),esc(x.category||'—')]))}`;
}
function awardStudent(root,s,onDone){
 const b=modal('تكريم الطالب - '+s.full_name),cats=['إنجاز','انضباط','تميز','سلوك','مبادرة','مسابقة','أخرى'].map(x=>({id:x,name:x}));
 b.innerHTML=`<form><div class="form-grid two">${field('عنوان التكريم','title','text','','required')}${select('التصنيف','category',cats,'إنجاز')}${field('التاريخ','awarded_on','date',today(),'required')}${field('ملاحظة','note','text','')}</div><button class="button button-primary" type="submit">حفظ التكريم</button></form>`;
 const form=b.querySelector('form');submit(form,async()=>{await result(sb().from('student_awards').insert({org_id:s.org_id,complex_id:s.complex_id,circle_id:s.circle_id,student_id:s.id,title:val(form,'title').trim(),category:val(form,'category'),awarded_on:val(form,'awarded_on'),note:val(form,'note').trim()||null}).select('id').single());b.closest('dialog').close();await onDone?.();msg(root,'تم حفظ التكريم وسيظهر في بوابة ولي الأمر.')})
}


const csv=(name,head,data)=>{const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';const url=URL.createObjectURL(new Blob(['\ufeff'+[head,...data].map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
function modal(title){const d=document.createElement('dialog');d.className='sl-dialog';d.innerHTML=`<header><h2>${esc(title)}</h2>${button('إغلاق','close')}</header><div class="sl-body"></div>`;document.body.append(d);d.querySelector('[data-action="close"]').onclick=()=>d.close();d.addEventListener('close',()=>d.remove());d.showModal();return d.querySelector('.sl-body')}
const submit=(form,fn)=>{form.addEventListener('submit',async e=>{e.preventDefault();const b=form.querySelector('[type="submit"]');if(!b||b.disabled)return;
 const savebar=form.querySelector('.sl-outcome-savebar');
 const prior=savebar?.querySelector('.sl-savebar-feedback');if(prior)prior.remove();
 b.disabled=true;b.setAttribute('aria-busy','true');const originalLabel=b.innerHTML;b.textContent='جارٍ التحقق من الحصائل وحفظها…';
 try{await measure('save:form',fn)}
 catch(error){
  const message=error?.message||'تعذر حفظ الحصيلة. بقيت المسودات محفوظة على الجهاز.';
  if(!savebar){msg(form,message,true)}
  else{
   const notice=document.createElement('p');notice.className='sl-savebar-feedback';
   notice.setAttribute('role','alert');notice.setAttribute('aria-live','assertive');
   notice.textContent=message;notice.style.cssText='background:#fff1ec;color:#80261f;border-radius:12px;padding:12px 16px;line-height:1.8;margin:10px 0;font-weight:600';
   const offending=[...form.querySelectorAll('[data-student-card]')].find(card=>{
    const name=card.querySelector('h3')?.textContent?.trim();
    return name&&message.includes(name);
   });
   if(offending){
    const go=document.createElement('button');go.type='button';go.className='button button-soft';
    go.textContent='الانتقال إلى الطالب لاستكمال الحصيلة';
    go.style.cssText='display:block;margin-top:8px';
    go.addEventListener('click',()=>offending.scrollIntoView({behavior:'smooth',block:'center'}));
    notice.append(go);
   }
   savebar.insertBefore(notice,savebar.querySelector('.sl-savebar-actions'));
   notice.scrollIntoView({behavior:'smooth',block:'nearest'});
  }
 }finally{b.disabled=false;b.removeAttribute('aria-busy');b.innerHTML=originalLabel}
})};
let lookupPromise=null,lookupAt=0;
async function lookups(){
 if(!lookupPromise||Date.now()-lookupAt>120000){
  lookupAt=Date.now();
  const loader=()=>Promise.all([
   rows('complexes','id,name,org_id',{active:true}),
   rows('circles','id,name,complex_id,org_id,mosque_id,circle_type,session_period,declared_student_count,assignment_note',{active:true}),
   rows('teachers','id,full_name,circle_id,complex_id,user_id,phone,job_title,source_ref',{active:true}),
   result(sb().from('circle_teachers').select('circle_id,teacher_id,is_primary,active').eq('active',true).order('circle_id'))
  ]).then(([complexes,circles,teachers,circleTeachers])=>({complexes,circles,teachers,circleTeachers}));
  const pending=measure('load:lookups',()=>window.SanabilOffline?window.SanabilOffline.readThrough('lookups',loader):loader());
  lookupPromise=pending;
  pending.catch(()=>{if(lookupPromise===pending)lookupPromise=null});
 }
 return lookupPromise;
}
let sanabilAutoPrepareBusy=false;
const SANABIL_AUTO_PREP_DAYS=9; // Yesterday, today, and seven following dates.
const riyadhDate=()=>{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()),p=t=>parts.find(x=>x.type===t)?.value||'';return p('year')+'-'+p('month')+'-'+p('day')};
const addUtcDays=(ymd,n)=>{const d=new Date(ymd+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
async function autoPrepareSanabilOffline({manualCircle='',anchor='',force=false}={}){
 if(!navigator.onLine||!window.SanabilOffline)return {total:0,loaded:0,offline:true};
 if(sanabilAutoPrepareBusy)return {busy:true};
 const uid=await window.SanabilOffline.userId(),l=await lookups();
 const selected=localStorage.getItem('sanabil_outcome_selected_circle_v1:'+uid)||'';
 const teacherIds=new Set((l.teachers||[]).filter(t=>t.user_id===uid).map(t=>t.id));
 const assigned=new Set((l.teachers||[]).filter(t=>t.user_id===uid&&t.circle_id).map(t=>t.circle_id));
 for(const link of l.circleTeachers||[])if(link.active!==false&&teacherIds.has(link.teacher_id))assigned.add(link.circle_id);
 const choices=[];
 const eligible=id=>(l.circles||[]).some(c=>c.id===id);
 const append=id=>{if(id&&eligible(id)&&!choices.includes(id))choices.push(id)};
 if(manualCircle)append(manualCircle);
 else{
  append(selected);
  for(const c of l.circles||[])if(assigned.has(c.id))append(c.id);
 }
 if(!choices.length)return {total:0,loaded:0,reason:'لم تُحدَّد حلقة لإعدادها محليًا.'};
 const circles=manualCircle?choices:choices.slice(0,1);
 const base=anchor||riyadhDate();
 const dayOffsets=manualCircle?[0,1,2,3,4,5,6,7]:[-1,0,1];
 let loaded=0,total=0;
 sanabilAutoPrepareBusy=true;
 try{
  for(const circle of circles){
   const stampKey='sanabil-auto-offline-v1:'+uid+':'+circle+':'+base;
   let stamp={};
   try{stamp=JSON.parse(localStorage.getItem(stampKey)||'{}')||{}}catch{}
   // A completed cache gets refreshed every 12h, failures retry after 30min.
   const age=Date.now()-Number(stamp.at||0);
   if(!force && age<(stamp.complete?12*3600000:30*60000))continue;
   let circleLoaded=0,circleTotal=0;
   for(const n of dayOffsets){
    if(!navigator.onLine)break;
    if(!force){
     while(!document.hidden&&navigator.onLine&&window.SanabilPerformance&&!window.SanabilPerformance.backgroundReady())await new Promise(resolve=>setTimeout(resolve,1000));
     if(document.hidden||!navigator.onLine)break;
    }
    const date=addUtcDays(base,n);
    const operations=[
     ['circle_session_access',{p_circle_id:circle,p_date:date}],
     ['get_day_types_guarded',{p_circle_id:circle,p_date:date}],
     ['get_daily_assignments',{p_circle_id:circle,p_date:date}]
    ];
    const done=[];
    for(const [name,args] of operations){
     try{
      const key='rpc:'+name+':'+JSON.stringify(args||{});
      const fresh=!force&&!manualCircle&&name!=='circle_session_access'&&
       await window.SanabilOffline.hasFreshSnapshot?.(key,5*60000);
      if(!fresh)await rpc(name,args);
      done.push({status:'fulfilled'});
     }catch{done.push({status:'rejected'})}
    }
    if(!force)await new Promise(resolve=>setTimeout(resolve,1000));
    circleTotal+=done.length;circleLoaded+=done.filter(x=>x.status==='fulfilled').length;
   }
   loaded+=circleLoaded;total+=circleTotal;
   // Stamp even failed attempts to prevent a flood when returning to the dashboard.
   localStorage.setItem(stampKey,JSON.stringify({at:Date.now(),complete:circleLoaded===dayOffsets.length*3,count:circleLoaded,expected:dayOffsets.length*3}));
   if(!navigator.onLine)break;
  }
  return {total,loaded,circles:circles.length,complete:total>0&&total===loaded};
 }finally{sanabilAutoPrepareBusy=false}
}
window.SanabilAutoOffline={refresh:autoPrepareSanabilOffline};
const teacherDirectory=teachers=>{
 const used=new Set();
 return teachers.filter(t=>{
  const identity=t.user_id?'user:'+t.user_id:'teacher:'+t.id;
  if(used.has(identity))return false;
  used.add(identity);return true;
 });
};
const teacherLinkForCircle=(data,circleId)=>{
 const links=(data.circleTeachers||[]).filter(x=>x.circle_id===circleId&&x.active!==false)
    .sort((a,b)=>Number(b.is_primary===true)-Number(a.is_primary===true));
 return links.map(x=>data.teachers.find(t=>t.id===x.teacher_id)).filter(Boolean);
};
const teachersForCircle=(data,circleId)=>{
 // Only a current explicit link to an officially registered teacher is suitable
 // for NEW student assignments. Historical teacher_id values are preserved.
 return teacherDirectory(teacherLinkForCircle(data,circleId).filter(t=>Boolean(t.user_id)).slice(0,1));
};
const teacherAssignmentInfo=(data,circleId)=>{
 const linked=teacherLinkForCircle(data,circleId),legacy=data.teachers.filter(t=>t.circle_id===circleId);
 return {primary:linked[0]||null,
    legacyConflict:legacy.length>1||linked.length>1||(legacy.length>0&&!linked.length)||(linked.length>0&&legacy.some(t=>!linked.some(a=>a.id===t.id))),
    mismatches:legacy.filter(t=>linked.length&&!linked.some(a=>a.id===t.id))
 };
};
const teacherAssignmentWarnings=data=>{
 const warnings=[];
 for(const c of data.circles||[]){
  const info=teacherAssignmentInfo(data,c.id);
  if(info.legacyConflict)warnings.push('الحلقة «'+c.name+'»: سجلات معلمين قديمة تخالف المعلم المعتمد؛ يرجى مراجعتها دون حذف السجل التعليمي.');
 }
 const groups=new Map();
 for(const link of data.circleTeachers||[]){
  if(link.active===false)continue;
  const c=data.circles.find(x=>x.id===link.circle_id),t=data.teachers.find(x=>x.id===link.teacher_id);
  if(!c||!t)continue;
  const key=(t.user_id||t.id)+'::'+(c.session_period||'غير محدد');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push({circle:c,teacher:t});
 }
 for(const group of groups.values()){
  if(group.length>1)warnings.push('المعلم «'+group[0].teacher.full_name+'» له عدة حلقات في فترة «'+(group[0].circle.session_period||'غير محدد')+'»: '+group.map(x=>x.circle.name).join('، ')+'؛ يلزم التحقق من أيامها الفعلية.');
 }
 return [...new Set(warnings)];
};
const teacherWarningsHtml=data=>{
 const w=teacherAssignmentWarnings(data);
 return w.length?'<section class="sl-assignment-warning" role="note"><strong>إسنادات قائمة تحتاج مراجعة ('+w.length+')</strong><ul>'+w.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><p>لم تتغير سجلات الطلاب أو المعلمين تلقائيًا.</p></section>':'';
};
function bindScope(form,data,initial={}){const cx=form.querySelector('[name="complex_id"]'),ci=form.querySelector('[name="circle_id"]'),te=form.querySelector('[name="teacher_id"]');const opts=(el,items,value)=>{if(!el)return;el.innerHTML='<option value="">اختر</option>'+items.map(x=>`<option value="${esc(x.id)}">${esc(x.name||x.full_name)}</option>`).join('');if(items.some(x=>x.id===value))el.value=value;else if(items.length===1)el.value=items[0].id;};const teachers=()=>opts(te,teachersForCircle(data,ci.value),initial.teacher_id);const circles=()=>{opts(ci,data.circles.filter(x=>x.complex_id===cx.value),initial.circle_id);teachers()};opts(cx,data.complexes,initial.complex_id);cx.onchange=circles;ci.onchange=teachers;circles()}
async function adminCall(action,payload={}){const {data,error}=await sb().functions.invoke('sanabil-user-admin',{body:{action,...payload}});if(error){let m;try{m=(await error.context.json()).error}catch{}throw Error(m||error.message)}return data}

const userWhatsAppPhone=value=>{
 const digits=String(value||'').replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
 const phone=waPhone(digits);
 if(!/^[1-9]\d{9,14}$/.test(phone)||(/^966/.test(phone)&&!/^9665\d{8}$/.test(phone)))throw Error('أدخل رقم جوال صحيحًا مع رمز الدولة، مثل 05xxxxxxxx أو +9665xxxxxxxx.');
 return phone;
};
const userWelcomeMessage=(u,password='')=>[
 'السلام عليكم ورحمة الله وبركاته،',
 'الأستاذ/ '+(u.display_name||'الفاضل')+'، حفظكم الله.',
 '',
 'يسر إدارة سنابل الوحي تزويدكم ببيانات حسابكم للمساهمة في خدمة كتاب الله ومتابعة تعلم طلابنا:',
 'رابط المنصة: https://snabilalwahy.com/',
 'البريد الإلكتروني: '+u.email,
 password?'كلمة المرور المؤقتة: '+password:'كلمة المرور: استخدم كلمة مرور حسابك، وإن نسيتها فاختر «نسيت كلمة المرور» في صفحة الدخول.',
 '',
 'نأمل منكم العناية بتحديث الحضور والحصيلة في وقتها، ودقة متابعة الطلاب؛ فانتظام المتابعة يعين على جودة التعلم ويعزز أثر تعليم القرآن الكريم.',
 password?'يرجى تغيير كلمة المرور المؤقتة بعد الدخول، والمحافظة على خصوصية بيانات الحساب.':'يرجى المحافظة على خصوصية بيانات الحساب.',
 'بارك الله في جهودكم، وجعل ما تقدمونه في ميزان حسناتكم.',
 'إدارة منصة سنابل الوحي'
].join('\n');
function userWhatsAppDialog(u,password=''){
 if(!u.active||!u.email)throw Error('فعّل الحساب وتأكد من بريده الإلكتروني قبل إرسال بيانات الدخول.');
 const b=modal('إرسال بيانات الدخول عبر واتساب');
 b.innerHTML='<p>المستلم: <strong>'+esc(u.display_name)+'</strong> · '+esc(u.email)+'</p>'+
 field('رقم واتساب المستلم','recipient_phone','tel',u.phone||'','required autocomplete="tel"')+
 '<p>راجع رقم المستلم والرسالة قبل فتح واتساب.</p><label>معاينة الرسالة<textarea name="welcome_message" rows="13" readonly style="width:100%;box-sizing:border-box;white-space:pre-wrap"></textarea></label>'+
 button('فتح واتساب لإرسال بيانات الدخول','send-user-whatsapp');
 b.querySelector('textarea').value=userWelcomeMessage(u,password);
 const d=b.closest('dialog');
 d.addEventListener('close',()=>{password='';b.querySelector('textarea').value='';},{once:true});
 action(b,b.querySelector('[data-action="send-user-whatsapp"]'),()=>{
  const phone=userWhatsAppPhone(b.querySelector('[name="recipient_phone"]').value);
  const link=document.createElement('a');
  link.href='https://wa.me/'+phone+'?text='+encodeURIComponent(b.querySelector('textarea').value);
  link.target='_blank';link.rel='noopener noreferrer';link.click();
  msg(b,'فُتحت الرسالة في واتساب؛ راجع المستلم ثم اضغط إرسال هناك.');
 });
}
const userWhatsAppButton=i=>'<button type="button" class="button button-soft" data-action="user-wa-'+i+'" title="إرسال بيانات الدخول عبر واتساب" aria-label="إرسال بيانات الدخول عبر واتساب"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8.5 8.7a7 7 0 0 0 5.4 5.4l1.3-1.1"/></svg><span>واتساب</span></button>';

async function studentsPage(root){
 const [l,a]=await Promise.all([lookups(),access()]);let page=0,term='',current=[],circleFilter='',teacherFilter='';const selected=new Set(),canMove=a.roles.some(r=>['admin','manager','supervisor'].includes(r)),canImport=a.roles.includes('admin'),supervisorOperations=a.roles.some(r=>['admin','manager','supervisor'].includes(r));
 const rosterAccess=await rpcDirect('list_teacher_student_roster_access',{});
 const canRoster=supervisorOperations||rosterAccess.some(x=>x.enabled&&!x.mayManage);
 root.innerHTML=
  '<section class="sl-students-workspace">'+
  '<div class="sl-toolbar" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:9px">'+
  `${field('بحث بالاسم','search')}${select('الحلقة','circleFilter',[{id:'',name:'كل الحلقات'},...l.circles])}${select('المعلم','teacherFilter',[{id:'',name:'كل المعلمين'},...teacherDirectory(l.teachers).map(t=>({id:t.id,name:t.full_name}))])}${button('بحث','search')}`+
  '</div><div class="sl-toolbar">'+
  `${canRoster?button('إضافة طالب','add'):''}${canRoster?button('استيراد وتصدير ملفات الجداول','roster-excel'):''}${button('تصدير البيانات المعروضة','export')}`+
  '</div>'+
  (supervisorOperations?'<details style="margin:12px 0"><summary style="cursor:pointer;padding:10px;font-weight:700">إدارة المعلمين والحلقات والمجمع</summary><div class="sl-toolbar">'+
  `${supervisorOperations?button('إدارة المستخدمين','manage-users')+button('إنشاء حلقة','add-circle')+button('إضافة مسجد','add-mosque')+button('تفويض إدارة الطلاب','delegate-roster'):''}${button('المعلمون','teachers')}${button('الحلقات والإسناد','circles')}${canMove?button('إسناد حلقات للمعلم','teacher-assign'):''}${canImport?button('استيراد قاعدة الجهة','import-entity-db'):''}`+
  '</div></details>':'')+
  `${canMove?'<details style="margin:12px 0"><summary style="cursor:pointer;padding:10px;font-weight:700">تحديد الطلاب والنقل الجماعي</summary><div class="sl-toolbar">'+button('تحديد المعروض','select-page')+button('إلغاء التحديد','clear-selection')+button('نقل المحددين','bulk-move')+button('نقل حلقة كاملة','move-circle')+'</div></details>':''}`+
  '<div class="sl-import-warning" hidden></div><p class="sl-help sl-selection-status"></p><div class="sl-data" style="max-width:100%;overflow-x:auto"></div>'+
  '<div class="sl-toolbar">'+`${button('السابق','prev')}`+'<span class="sl-page"></span>'+`${button('التالي','next')}`+'</div></section>';
 const status=()=>{const el=root.querySelector('.sl-selection-status');if(el)el.textContent=canMove?(selected.size?'تم تحديد '+selected.size+' طالبًا للنقل الجماعي.':'يمكن تحديد عدة طلاب ثم نقلهم دفعة واحدة إلى حلقة أخرى.'):'عرض بيانات الطلاب والإسناد حسب صلاحيتك.'};


 if(supervisorOperations)action(root,root.querySelector('[data-action="delegate-roster"]'),()=>{
   const d=modal('تفويض المعلم بإدارة طلاب حلقته');
   const allowed=rosterAccess.filter(x=>x.mayManage);
   d.innerHTML='<p class="sl-help">التفويض اختياري لكل حلقة. عند تفعيله يستطيع المعلم استيراد الطلاب وتحديث بياناتهم وإيقاف قيد الطالب دون حذف الحصائل والخطط والاختبارات. لا يشمل المعلمين أو الحلقات.</p>'+
     (allowed.length?allowed.map((x,i)=>'<label style="display:flex;justify-content:space-between;gap:10px;margin:10px 0">'+
       '<strong>'+esc(x.name)+'</strong><input type="checkbox" data-delegate-circle="'+i+'" '+(x.enabled?'checked':'')+'></label>').join(''):
       '<p>أنشئ حلقة أو اختر مجمعًا تملك صلاحيته أولًا.</p>');
   d.querySelectorAll('[data-delegate-circle]').forEach(input=>{
     input.onchange=async()=>{
       const circle=allowed[Number(input.dataset.delegateCircle)];
       input.disabled=true;
       try{await rpc('manage_teacher_student_import_permission',{p_circle_id:circle.circleId,p_enabled:input.checked});
         circle.enabled=input.checked;msg(d,'تم حفظ تفويض المعلم للحلقة.')}
       catch(e){input.checked=!input.checked;msg(d,e.message,true)}
       finally{input.disabled=false}
     };
   });
 });
 if(canRoster)action(root,root.querySelector('[data-action="roster-excel"]'),async()=>{
   const d=modal('استيراد وتصدير قاعدة الحلقات والطلاب');
   const isManager=supervisorOperations;
   const permitted=rosterAccess.filter(x=>isManager?x.mayManage:x.enabled&&!x.mayManage);
   const complexOptions=isManager?l.complexes.map(c=>({id:c.id,name:c.name})):
     l.complexes.filter(c=>permitted.some(x=>x.complexId===c.id)).map(c=>({id:c.id,name:c.name}));
   d.innerHTML='<p class="sl-help">حمّل القالب ثم عبّئ الورقة المطلوبة وأعد رفع الملف. التحديث يطابق الرمز أو الهوية ويحافظ على التاريخ السابق، ولا يحذف غياب الصف من Excel أي طالب.</p>'+
     '<div class="form-grid two">'+
     '<label>المجمع<select name="import_complex">'+complexOptions.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></label>'+
     '<label>الحلقة<select name="import_circle"></select></label>'+
     '<label>نوع البيانات<select name="import_mode">'+
       (isManager?'<option value="all">الحلقات والمعلمون والطلاب</option><option value="circles">الحلقات فقط</option><option value="teachers">المعلمون فقط</option>':'')+
       '<option value="students">الطلاب فقط</option></select></label>'+
     '</div><p class="sl-help">المعلم الجديد يحتاج حساب مستخدم رسميًا مسبقًا؛ يُستخدم بريد حسابه لمطابقة الإسناد. تفويض المعلم يقتصر على طلاب حلقته.</p>'+
     '<div style="display:flex;gap:9px;flex-wrap:wrap;margin:10px 0">'+
       '<button type="button" class="button button-soft" data-roster-template>تنزيل نموذج Excel</button>'+
       '<button type="button" class="button button-soft" data-roster-export>تصدير البيانات المحددة</button></div>'+
     '<label>رفع ملف Excel بعد تعبئته<input type="file" name="roster_file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>'+
     '<div data-roster-preview role="status"></div>'+
     '<button type="button" class="button button-primary" data-roster-commit disabled>تدقيق واعتماد الاستيراد</button>'+
     (!isManager?'<div style="margin-top:18px"><button type="button" class="button button-soft" data-roster-students>تعديل الطلاب وإيقاف القيود</button><div data-roster-student-actions></div></div>':'');
   const cx=d.querySelector('[name="import_complex"]'),ci=d.querySelector('[name="import_circle"]'),
     mode=d.querySelector('[name="import_mode"]'),file=d.querySelector('[name="roster_file"]'),
     preview=d.querySelector('[data-roster-preview]'),go=d.querySelector('[data-roster-commit]');
   const allowedInComplex=id=>permitted.filter(x=>x.complexId===id);
   const fill=()=>{
     ci.innerHTML=(isManager?'<option value="">جميع حلقات المجمع</option>':'')+
       allowedInComplex(cx.value).map(x=>'<option value="'+esc(x.circleId)+'">'+esc(x.name)+'</option>').join('');
     if(!isManager&&allowedInComplex(cx.value).length)ci.value=allowedInComplex(cx.value)[0].circleId;
   };
   cx.onchange=fill;fill();
   if(!complexOptions.length){preview.textContent='لا توجد حلقات مفوضة أو مجمعات مصرح بها.';go.disabled=true;return}
   d.querySelector('[data-roster-template]').onclick=()=>excelApi().template();
   const fetchAll=async(table,where)=>{
     const out=[];
     for(let n=0;n<15000;n+=500){
       let q=sb().from(table).select('*').order('id').range(n,n+499);
       for(const [k,v]of Object.entries(where||{}))q=q.eq(k,v);
       const chunk=await result(q);out.push(...chunk);
       if(chunk.length<500)break;
       if(n+500>=15000)throw Error('تجاوز السجل 15000 صف. قسّم التصدير حسب الحلقة.');
     }
     return out;
   };
   d.querySelector('[data-roster-export]').onclick=async()=>{
     preview.textContent='جارٍ إعداد تصدير Excel...';
     try{
       const cid=cx.value, circle=ci.value;
       const complex=l.complexes.filter(x=>x.id===cid);
       const circles=l.circles.filter(x=>x.complex_id===cid&&(!circle||x.id===circle));
       const teachers=l.teachers.filter(x=>x.complex_id===cid&&(!circle||x.circle_id===circle));
       const mosques=await fetchAll('mosques',{complex_id:cid});
       const students=await fetchAll('students',circle?{circle_id:circle}:{complex_id:cid});
       const what=mode.value;
       await excelApi().exportMaster({
         complexes:isManager?complex:[],
         mosques:isManager?mosques:[],
         circles:isManager&&['all','circles'].includes(what)?circles:[],
         teachers:isManager&&['all','teachers'].includes(what)?teachers:[],
         students:['all','students'].includes(what)?students:[]});
       preview.textContent='اكتمل إنشاء ملف Excel ضمن نطاق صلاحياتك.';
     }catch(e){preview.textContent='تعذر التصدير: '+e.message}
   };
   let parsed=null;
   file.onchange=async()=>{
     go.disabled=true;parsed=null;
     try{
       if(!file.files?.[0])return;
       parsed=await excelApi().parse(file.files[0]);
       if(parsed.validation?.errors?.length)throw Error('يرجى تصحيح ملف Excel قبل اعتماده:\n'+parsed.validation.errors.slice(0,12).join('\n'));
       const what=mode.value;
       const filtered={complexes:[],mosques:[],
         circles:isManager&&['all','circles'].includes(what)?parsed.payload.circles:[],
         teachers:isManager&&['all','teachers'].includes(what)?parsed.payload.teachers:[],
         students:['all','students'].includes(what)?parsed.payload.students:[]};
       const cid=cx.value,cp=l.complexes.find(x=>x.id===cid);
       const allowed=new Set(allowedInComplex(cid).map(x=>x.circleId));
       for(const type of ['circles','teachers','students'])for(const row of filtered[type]){
         if(!row.complex)row.complex=cp.name;
         if(row.complex!==cp.name&&row.complex!==cid)
           throw Error('يوجد في ملف Excel سجل تابع لمجمع مختلف عن المجمع المختار.');
         if(ci.value&&type==='students'){
           const rec=l.circles.find(x=>x.id===ci.value);
           if(!isManager){row.circle=rec?.name||row.circle;row.complex=cp.name;row.teacher=l.teachers.find(t=>t.id===permitted.find(x=>x.circleId===ci.value)?.teacherId)?.full_name||row.teacher}
           else if(row.circle!==rec?.name&&row.circle!==rec?.id)throw Error('الملف يحتوي طالبًا من حلقة أخرى؛ اختر جميع الحلقات أو صحّح الملف.');
         }
       }
       if(!isManager&&filtered.students.length>300)throw Error('استيراد المعلم لا يتجاوز 300 طالب دفعة واحدة.');
       const total=filtered.circles.length+filtered.teachers.length+filtered.students.length;
       if(!total)throw Error('ورقة البيانات المختارة فارغة.');
       if(total>1000)throw Error('الحد الأعلى 1000 سجل للدفعة. قسّم الملف حسب الحلقات أو المجمعات.');
       const missingEmails=filtered.teachers.filter(t=>!t.email&&!t.id);
       if(missingEmails.length)throw Error('أضف البريد الإلكتروني الرسمي لكل معلم جديد في ورقة المعلمين: '+missingEmails.slice(0,4).map(t=>t.fullName).join('، '));
       preview.textContent='اجتاز الملف الفحص الأولي: '+filtered.circles.length+' حلقة، '+filtered.teachers.length+
         ' معلمًا، '+filtered.students.length+' طالبًا. لن تُحذف السجلات الغائبة عن الملف، وستتم مراجعة الإسنادات والصلاحيات مرة ثانية في الخادم.';
       parsed.filtered=filtered;go.disabled=false;
     }catch(e){parsed=null;preview.textContent=e.message}
   };
   mode.onchange=()=>{parsed=null;file.value='';go.disabled=true;preview.textContent='اختر ملف Excel بعد تحديد نوع البيانات.'};
   go.onclick=async()=>{
     if(!parsed?.filtered)return;
     const payload=parsed.filtered;
     if(!confirm('تأكيد استيراد البيانات المحددة؟ لن تُحذف السجلات غير الواردة في الملف، وستبقى الحصائل والخطط السابقة محفوظة.'))return;
     go.disabled=true;
     try{
       const resultData=isManager?await rpc('import_scoped_roster_guarded',{p_org_id:a.org_id,p_payload:payload}):
         await rpc('import_teacher_students_guarded',{p_circle_id:ci.value,p_rows:payload.students});
       preview.textContent='تم تنفيذ الاستيراد: '+(resultData.students||0)+' طالب، '+(resultData.teachers||0)+' معلم، '+(resultData.circles||0)+' حلقة.';
       lookupPromise=null;lookupAt=0;await load();
     }catch(e){preview.textContent='تعذر الاستيراد، ولم يعتمد الخادم الدفعة: '+e.message;go.disabled=false}
   };
   if(!isManager){
     const edit=d.querySelector('[data-roster-students]'),target=d.querySelector('[data-roster-student-actions]');
     edit.onclick=async()=>{
       if(!ci.value)throw Error('اختر الحلقة.');
       const people=await result(sb().from('students').select('id,full_name').eq('circle_id',ci.value).eq('active',true).order('full_name').limit(250));
       target.innerHTML='<p class="sl-help">الإيقاف يحفظ الخطط والحصائل والاختبارات السابقة، ويمكن للمشرف إعادة تنشيط القيد لاحقًا.</p>'+
         people.map((x,i)=>'<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 0"><span>'+esc(x.full_name)+'</span>'+
           '<button type="button" class="button button-soft" data-roster-deactivate="'+i+'">إيقاف قيد الطالب</button></div>').join('');
       target.querySelectorAll('[data-roster-deactivate]').forEach(b=>{
         b.onclick=async()=>{
           const person=people[Number(b.dataset.rosterDeactivate)];
           if(!confirm('تأكيد إيقاف قيد «'+person.full_name+'» مع إبقاء جميع سجلاته التاريخية؟'))return;
           await rpc('deactivate_teacher_student_guarded',{p_student_id:person.id});
           b.closest('div').remove();msg(d,'أُوقف القيد مع حفظ التاريخ السابق.');
         };
       });
     };
   }
 });

 if(supervisorOperations){
  const reloadDirectory=async(message)=>{
   lookupPromise=null;lookupAt=0;
   await studentsPage(root);
   if(message)msg(root,message);
  };
  action(root,root.querySelector('[data-action="manage-users"]'),()=>window.SanabilComplexStaff?.open?.());
  action(root,root.querySelector('[data-action="add-circle"]'),async()=>{
   const mosques=await result(sb().from('mosques').select('id,name,complex_id').eq('active',true).order('name'));
   const b=modal('إنشاء حلقة في المجمع');
   const kinds=[{id:'حلقة حفظ',name:'حلقة حفظ'},{id:'حلقات التلقين',name:'حلقات التلقين'},{id:'حلقة إجازة',name:'حلقة إجازة'},{id:'حلقة تصحيح التلاوة فقط',name:'حلقة تصحيح التلاوة فقط'}];
   const periods=[{id:'الفجر',name:'الفجر'},{id:'الظهر',name:'الظهر'},{id:'العصر',name:'العصر'},{id:'المغرب',name:'المغرب'},{id:'العشاء',name:'العشاء'},{id:'وقت مرن (عن بعد)',name:'وقت مرن (عن بعد)'}];
   b.innerHTML='<form><p class="sl-help">إنشاء الحلقات دون حد عددي ثابت، داخل المجمع والمساجد المصرح لك بها.</p><div class="form-grid two">'+
    select('المجمع','complex_id',l.complexes)+select('المسجد','mosque_id',[])+
    field('اسم الحلقة','name','text','','required maxlength="150"')+
    select('نوع الحلقة','circle_type',kinds,'حلقة حفظ')+select('الفترة','session_period',periods,'العصر')+
    '</div><button type="submit" class="button button-primary">حفظ الحلقة الجديدة</button></form>';
   const f=b.querySelector('form'),cx=f.elements.complex_id,mo=f.elements.mosque_id;
   if(l.complexes.length===1)cx.value=l.complexes[0].id;
   const fill=()=>{
    const available=mosques.filter(m=>m.complex_id===cx.value);
    mo.innerHTML='<option value="">اختر المسجد</option>'+available.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');
    if(available.length===1)mo.value=available[0].id;
   };
   cx.onchange=fill;fill();
   submit(f,async()=>{
    const mosque=mosques.find(m=>m.id===mo.value&&m.complex_id===cx.value);
    const name=val(f,'name').trim();
    if(!l.complexes.some(c=>c.id===cx.value)||!mosque)throw Error('اختر مسجدًا في مجمعك. إذا لم يوجد، استخدم زر إضافة مسجد.');
    if(!name)throw Error('اسم الحلقة مطلوب.');
    await result(sb().from('circles').insert({id:'circle-'+crypto.randomUUID(),org_id:a.org_id,complex_id:cx.value,mosque_id:mosque.id,name,circle_type:val(f,'circle_type'),session_period:val(f,'session_period'),active:true}).select('id').single());
    b.closest('dialog').close();await reloadDirectory('تم إنشاء الحلقة بنجاح. أضف معلمًا ثم استوعب الطلاب أو أضفهم يدويًا.');
   });
  });
  action(root,root.querySelector('[data-action="add-mosque"]'),()=>{
   const b=modal('إضافة مسجد إلى المجمع');
   b.innerHTML='<form><p class="sl-help">حدد موقع المسجد بدقة ليُستخدم مع ضوابط حضور المعلمين. النطاق الافتراضي 100 متر.</p><div class="form-grid two">'+
    select('المجمع','complex_id',l.complexes)+field('اسم المسجد','name','text','','required maxlength="150"')+
    field('خط العرض','latitude','number','','required step="any" min="-90" max="90"')+
    field('خط الطول','longitude','number','','required step="any" min="-180" max="180"')+
    '</div><button type="button" class="button button-soft" data-action="current-gps">استخدام موقعي الحالي</button><button type="submit" class="button button-primary">إضافة المسجد</button></form>';
   const f=b.querySelector('form');if(l.complexes.length===1)f.elements.complex_id.value=l.complexes[0].id;
   action(b,b.querySelector('[data-action="current-gps"]'),async()=>{
    const pos=await bestGeoPosition();f.elements.latitude.value=pos.coords.latitude;f.elements.longitude.value=pos.coords.longitude;
   });
   submit(f,async()=>{
    if(!l.complexes.some(c=>c.id===val(f,'complex_id')))throw Error('اختر مجمعك.');
    const latitude=Number(val(f,'latitude')),longitude=Number(val(f,'longitude')),name=val(f,'name').trim();
    if(!name||!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)throw Error('أدخل اسم المسجد وإحداثيات صحيحة.');
    const config={kind:'config',period:null,action:'both',weekdays:['0','1','2','3','4'],startPrayer:'Asr',endPrayer:'Maghrib',durationMinutes:0,lateAllowMinutes:15,earlyArrivalMinutes:15,earlyLeaveMinutes:15,absenceAfterMinutes:60,checkoutGraceMinutes:120};
    await result(sb().from('mosques').insert({id:'mosque-'+crypto.randomUUID(),org_id:a.org_id,complex_id:val(f,'complex_id'),name,latitude,longitude,radius_meters:100,attendance_windows:[config],timezone:'Asia/Riyadh',active:true}).select('id').single());
    b.closest('dialog').close();await reloadDirectory('أُضيف المسجد بنطاق بصمة 100 متر. يمكنك الآن إنشاء حلقاته.');
   });
  });
 }
 if(canMove)action(root,root.querySelector('[data-action="teacher-assign"]'),()=>{
  const b=modal('إسناد أكثر من حلقة للمعلم');
  b.innerHTML=teacherWarningsHtml(l)+'<form><p class="sl-help">يسمح بإسناد معلم لعدة حلقات دون تداخل أيام وفترات العمل. لا يتغير معلم الطلاب السابقين تلقائيًا.</p><div class="form-grid two">'+
    select('المعلم','teacher_id',teacherDirectory(l.teachers).filter(t=>Boolean(t.user_id)).map(t=>({id:t.id,name:t.full_name})))+
    select('الحلقة','circle_id',l.circles.map(c=>({id:c.id,name:c.name+' — '+(c.session_period||'دون فترة')})))+
    '</div><p class="sl-help" data-assignment-preview></p><button type="submit" class="button button-primary">اعتماد إسناد الحلقة</button></form>';
  const form=b.querySelector('form'),preview=b.querySelector('[data-assignment-preview]');
  const render=()=>{
    const ci=l.circles.find(x=>x.id===form.elements.circle_id.value);
    const t=l.teachers.find(x=>x.id===form.elements.teacher_id.value);
    const current=ci?teacherAssignmentInfo(l,ci.id).primary:null;
    const linked=(l.circleTeachers||[]).filter(x=>x.active!==false&&x.teacher_id===t?.id)
      .map(x=>l.circles.find(c=>c.id===x.circle_id)).filter(Boolean);
    preview.textContent='المعلم الحالي للحلقة: '+(current?.full_name||'لا يوجد')+
      ' · الفترة: '+(ci?.session_period||'غير محددة')+
      (linked.length?' · حلقات هذا المعلم: '+linked.map(x=>x.name+' ('+x.session_period+')').join('، '):'');
  };
  form.elements.teacher_id.onchange=render;form.elements.circle_id.onchange=render;render();
  submit(form,async()=>{
   const circle=form.elements.circle_id.value,teacher=form.elements.teacher_id.value;
   if(!circle||!teacher)throw Error('اختر المعلم والحلقة.');
   const original=teacherAssignmentInfo(l,circle).primary;
   const replace=original&&original.id!==teacher;
   if(replace&&!confirm('الحلقة مسندة حاليًا إلى «'+original.full_name+'». هل تريد اعتماد المعلم الجديد دون تغيير بيانات الطلاب السابقة؟'))return;
   const output=await rpc('assign_circle_teacher_guarded',{p_circle_id:circle,p_teacher_id:teacher,p_replace:!!replace});
   if(!output?.ok)throw Error('تعذر اعتماد الإسناد.');
   b.closest('dialog').close();lookupPromise=null;await studentsPage(root);
   msg(root,'حُفظ إسناد الحلقة بعد التحقق من عدم تعارض الفترات. لم تُحذف بيانات المعلمين أو الطلاب.');
  });
 });
 action(root,root.querySelector('[data-action="teachers"]'),()=>{const b=modal('المعلمون وإسناد الحلقات');b.innerHTML=teacherWarningsHtml(l)+table(['المعلم','الحالة','المسمى','الجوال','الحلقات'],teacherDirectory(l.teachers).map(t=>{const samePerson=l.teachers.filter(x=>x.user_id&&t.user_id?x.user_id===t.user_id:x.id===t.id);const ids=new Set(samePerson.flatMap(x=>{
  const assigned=(l.circleTeachers||[]).filter(link=>link.teacher_id===x.id&&link.active!==false).map(link=>link.circle_id);
  if(x.circle_id&&!teacherLinkForCircle(l,x.circle_id).length&&teachersForCircle(l,x.circle_id).some(t=>t.id===x.id))assigned.push(x.circle_id);
  return assigned;
 }).filter(Boolean));const names=[...ids].map(id=>l.circles.find(c=>c.id===id)?.name||id).join('، ');return[esc(t.full_name),esc(t.user_id?'مرتبط بحساب مستخدم':'⚠️ سجل بلا حساب دخول'),esc(t.job_title||'—'),esc(t.phone||'—'),esc(names||'لا يوجد إسناد معتمد')]}))});
 action(root,root.querySelector('[data-action="circles"]'),async()=>{
  const b=modal('الحلقات وإسناد الطلاب');
  const studentRows=await result(sb().from('students').select('circle_id').eq('active',true));
  const counts=studentRows.reduce((m,x)=>(m[x.circle_id]=(m[x.circle_id]||0)+1,m),{});
  const groups=l.complexes.filter(x=>l.circles.some(c=>c.complex_id===x.id));
  let scope=groups[0]?.id||'all';
  b.innerHTML=teacherWarningsHtml(l)+
   '<label style="display:block;margin:12px 0">عرض حلقات المجمع'+
   '<select data-circles-complex-filter style="display:block;width:100%;padding:10px" aria-label="اختيار مجمع الحلقات">'+
   groups.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+
   '<option value="all">كل المجمعات</option></select></label>'+
   '<p class="sl-help">تظهر حلقات مجمع واحد افتراضيًا. عند اختيار كل المجمعات تُفصل الحلقات حسب مجمعها.</p>'+
   '<div data-circles-complex-table></div>';
  const pick=b.querySelector('[data-circles-complex-filter]'),zone=b.querySelector('[data-circles-complex-table]');
  pick.value=scope;
  const render=()=>{
    scope=pick.value;
    const displayed=scope==='all'?groups:groups.filter(g=>g.id===scope);
    zone.innerHTML=displayed.map(g=>{
      const scoped=l.circles.filter(ci=>ci.complex_id===g.id);
      return '<section><h3>'+esc(g.name)+' — '+scoped.length+' حلقة</h3>'+
       table(['الحلقة','النوع','الفترة','المعلم','العدد الفعلي','بيان المصدر'],scoped.map(ci=>{
         const info=teacherAssignmentInfo(l,ci.id);
         const ts=(info.primary?.full_name||'')+(info.legacyConflict?' ⚠️ إسناد قديم يحتاج مراجعة':'');
         const declared=ci.assignment_note||((ci.declared_student_count??'')!==''?'المثبت في المصدر: '+ci.declared_student_count:'—');
         return [esc(ci.name)+'<small style="display:block;opacity:.75">'+esc(g.name)+'</small>',esc(ci.circle_type||'—'),esc(ci.session_period||'—'),esc(ts||'غير مسند'),esc(counts[ci.id]||0),esc(declared)];
       }))+'</section>';
    }).join('')||'<p>لا توجد حلقات في المجمع المختار.</p>';
  };
  pick.onchange=render;render();
 });
 if(canImport)action(root,root.querySelector('[data-action="import-entity-db"]'),()=>{
   const b=modal('استيراد قاعدة بيانات الجهة');
   b.innerHTML=`<p>اختر ملف قاعدة بيانات الجهة الأصلي كما صدر من نموذج الجمعية. سيقرأ النظام ورقة الطلاب والحلقات، ويسند كل طالب تلقائيًا إلى الحلقة الأساسية لمعلمه.</p><label>ملف قاعدة البيانات<input type="file" name="entity_file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label><div class="sl-import-preview"><p>لم يتم اختيار ملف بعد.</p></div><button type="button" class="button button-primary" data-action="run-import" disabled>استيراد الطلاب إلى المنصة</button>`;
   const input=b.querySelector('[name="entity_file"]'),preview=b.querySelector('.sl-import-preview'),go=b.querySelector('[data-action="run-import"]');let parsed=null;
   input.addEventListener('change',async()=>{go.disabled=true;parsed=null;try{
     const file=input.files?.[0];if(!file)throw Error('اختر ملف Excel.');
     parsed=await parseEntityDatabaseNative(file);
     const v=parsed.validation;
     preview.innerHTML=`<div class="stats-grid"><article class="stat-card"><span>الطلاب الجاهزون للاستيراد</span><b>${esc(v.counts.students)}</b></article><article class="stat-card"><span>الجهة</span><b>${esc(parsed.source.complex||'—')}</b></article></div>${v.errors.length?'<h3>أخطاء تمنع الاستيراد</h3><ul>'+v.errors.slice(0,30).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}${v.warnings.length?'<h3>تنبيهات</h3><ul>'+v.warnings.slice(0,30).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}${!v.errors.length?'<p>تمت قراءة الملف بنجاح. سيُحدّث الطالب الموجود إذا تطابقت هويته، ويُضاف الطالب الجديد إلى حلقته.</p>':''}`;
     go.disabled=!!v.errors.length||!v.counts.students;
   }catch(e){preview.innerHTML='<p role="alert">'+esc(e.message)+'</p>'}});
   action(b,go,async()=>{if(!parsed||parsed.validation.errors.length)throw Error('اختر ملفًا سليمًا أولًا.');if(!confirm('تأكيد استيراد '+parsed.validation.counts.students+' طالبًا إلى قاعدة سنابل الوحي؟'))return;
     const payload=JSON.parse(JSON.stringify(parsed.payload,(k,v)=>k==='__row'?undefined:v));
     const r=await rpc('bulk_import_master_data',{p_org_id:a.org_id,p_payload:payload});
     lookupPromise=null;selected.clear();page=0;await load();
     preview.innerHTML=`<h3>تم الاستيراد بنجاح</h3><p>الطلاب المعالجون: ${esc(r.students)} — المنقولون بين الحلقات: ${esc(r.movedStudents)}</p>`;
     go.disabled=true;msg(root,'تم استيراد قاعدة الطلاب وتحديث الإسناد.')
   });
 });

 const moveDialog=(ids)=>{
   if(!canMove)throw Error('النقل متاح للمشرف أو المدير.');
   const b=modal(ids.length>1?'نقل جماعي للطلاب':'نقل الطالب');
   b.innerHTML=`<form><p>سيُنقل السجل التعليمي كاملًا: الحصيلة والخطط والحضور والاختبارات، ولا تُفقد النتائج السابقة.</p><div class="form-grid two">${select('الحلقة الجديدة','circle_id',l.circles)}${select('المعلم','teacher_id',[])}</div><p class="sl-help">عدد الطلاب المحددين: ${ids.length}</p><button type="submit" class="button button-primary">تنفيذ النقل</button></form>`;
   const form=b.querySelector('form'),ci=form.elements.circle_id,te=form.elements.teacher_id;
   const fillTeachers=()=>{const list=teachersForCircle(l,ci.value);te.innerHTML='<option value="">المعلم الأساسي تلقائيًا</option>'+list.map(t=>`<option value="${esc(t.id)}">${esc(t.full_name)}</option>`).join('')};
   ci.onchange=fillTeachers;fillTeachers();
   submit(form,async()=>{if(!ci.value)throw Error('اختر الحلقة الجديدة.');if(!confirm('تأكيد نقل '+ids.length+' طالبًا إلى الحلقة المختارة؟'))return;let moved=0;for(let n=0;n<ids.length;n+=200){const r=await rpc('move_students_bulk_with_history',{p_student_ids:ids.slice(n,n+200),p_circle_id:ci.value,p_teacher_id:te.value||null});moved+=Number(r.moved||0)}ids.forEach(id=>selected.delete(id));b.closest('dialog').close();lookupPromise=null;await load();status();msg(root,'تم نقل '+moved+' طالبًا مع كامل سجلهم التعليمي.')});
 };
 const load=async()=>{
  let q=sb().from('students').select('*').eq('active',true).order('full_name').order('id').range(page*50,page*50+49);
  if(term)q=q.ilike('full_name','%'+term.replace(/[%_]/g,'')+'%');
  if(circleFilter)q=q.eq('circle_id',circleFilter);
  if(teacherFilter){
   const teacher=l.teachers.find(x=>x.id===teacherFilter);
   const ids=teacher?.user_id?l.teachers.filter(x=>x.user_id===teacher.user_id).map(x=>x.id):[teacherFilter];
   if(ids.length>1)q=q.in('teacher_id',ids);else q=q.eq('teacher_id',ids[0]);
  }
  current=await result(q);
  root.querySelector('.sl-data').innerHTML=table([canMove?'اختيار':'#','الاسم','العمر','المستوى','الحلقة','نوع الحلقة','المعلم','ولي الأمر','الإجراءات'],current.map((s,i)=>[
   canMove?`<input type="checkbox" data-student-select="${esc(s.id)}" ${selected.has(s.id)?'checked':''} aria-label="اختيار ${esc(s.full_name)}">`:esc(i+1),
   esc(s.full_name),esc(ageFromBirth(s.birth_date)),esc(s.memorization_level||s.evaluation||s.stage||'—'),esc(l.circles.find(c=>c.id===s.circle_id)?.name||s.circle_name),
   esc(l.circles.find(c=>c.id===s.circle_id)?.circle_type||'—'),
   esc(l.teachers.find(t=>t.id===s.teacher_id)?.full_name||s.teacher_name||'غير مسند'),esc(s.guardian_phone||'—'),
   button('تعديل','edit-'+i)+(canMove?button('نقل','move-'+i):'')+button('التقدم','progress-'+i)+button('تكريم','award-'+i)+button('بطاقة الطالب','card-'+i)+button('بوابة ولي الأمر','guardian-'+i)+button('إيقاف','off-'+i)
  ]));
  if(!current.length)root.querySelector('.sl-data').insertAdjacentHTML('afterbegin',
    '<p class="sl-help" role="status">لا توجد سجلات طلاب في نطاق الاختيار الحالي. إذا لم يُستورد الطلاب إلى هذا المجمع بعد، استخدم استيراد Excel؛ لا يعني ذلك فقد بيانات المجمعات الأخرى.</p>');
  root.querySelectorAll('[data-student-select]').forEach(x=>x.onchange=()=>{x.checked?selected.add(x.dataset.studentSelect):selected.delete(x.dataset.studentSelect);status()});
  root.querySelector('.sl-page').textContent='صفحة '+(page+1);root.querySelector('[data-action="prev"]').disabled=page===0;root.querySelector('[data-action="next"]').disabled=current.length<50;
  current.forEach((s,i)=>{
   action(root,root.querySelector(`[data-action="edit-${i}"]`),()=>edit(s));
   if(canMove)action(root,root.querySelector(`[data-action="move-${i}"]`),()=>moveDialog([s.id]));
   action(root,root.querySelector(`[data-action="progress-${i}"]`),()=>showStudentProgress(root,s));
   action(root,root.querySelector(`[data-action="award-${i}"]`),()=>awardStudent(root,s,load));
   action(root,root.querySelector(`[data-action="card-${i}"]`),()=>showStudentCard(root,s,l));
   action(root,root.querySelector(`[data-action="guardian-${i}"]`),()=>showGuardianLink(root,s.id,s.full_name));
   action(root,root.querySelector(`[data-action="off-${i}"]`),async()=>{if(!confirm('إيقاف الطالب وإخفاؤه من القوائم اليومية مع حفظ سجلاته؟'))return;if(!supervisorOperations)await rpc('deactivate_teacher_student_guarded',{p_student_id:s.id});else await result(sb().from('students').update({active:false}).eq('id',s.id).select('id').single());selected.delete(s.id);await load();status()})
  });
  status()
 };
 const edit=s=>{
  const b=modal(s?'تعديل بيانات الطالب':'إضافة طالب');
  b.innerHTML=`<form><div class="form-grid two">${field('الاسم الثلاثي','full_name','text',s?.full_name||'','required')}${field('الهوية أو الإقامة','identity_number','text',s?.identity_number||'')}${field('الجنسية','nationality','text',s?.nationality||'')}${field('الميلاد ميلادي','birth_date','date',s?.birth_date||'')}${field('الميلاد هجري','birth_date_hijri','text',s?.birth_date_hijri||'')}${field('انتهاء الهوية','identity_expiry','date',s?.identity_expiry||'')}${field('المرحلة الدراسية','stage','text',s?.stage||'')}${field('المستوى/المقدار السابق','memorization_level','text',s?.memorization_level||s?.evaluation||'')}${field('جوال الطالب','student_phone','tel',s?.student_phone||'')}${field('جوال ولي الأمر','guardian_phone','tel',s?.guardian_phone||'')}${select('المجمع','complex_id',l.complexes,s?.complex_id)}${select('الحلقة','circle_id',l.circles,s?.circle_id)}${select('المعلم','teacher_id',teachersForCircle(l,s?.circle_id||'').map(t=>({id:t.id,name:t.full_name})),s?.teacher_id)}</div><button type="submit" class="button button-primary">حفظ الطالب</button></form>`;
  const form=b.querySelector('form');bindScope(form,l,s||{});
  form.querySelectorAll('input[type="date"]').forEach(x=>{x.dir='ltr';x.lang='en';x.style.textAlign='left';});
  // A student's teacher is derived from the circle's explicit ACTIVE assignment.
  // Preserve old mismatching links only while the record is being reviewed.
  const ci=form.elements.circle_id,cx=form.elements.complex_id,te=form.elements.teacher_id;
  const hint=document.createElement('p');hint.className='sl-help sl-teacher-auto-hint';
  te.closest('label')?.insertAdjacentElement('afterend',hint);
  const updateTeacher=()=>{
   const circle=l.circles.find(c=>c.id===ci.value);
   const list=teachersForCircle(l,ci.value);
   if(circle&&cx.value!==circle.complex_id)cx.value=circle.complex_id;
   te.replaceChildren();
   const blank=document.createElement('option');blank.value='';blank.textContent='يُحدد من إسناد الحلقة';te.append(blank);
   for(const t of list){const option=document.createElement('option');option.value=t.id;option.textContent=t.full_name;te.append(option)}
   const preserve=s&&ci.value===s.circle_id&&!list.some(t=>t.id===s.teacher_id);
   if(preserve&&s.teacher_id){const original=l.teachers.find(x=>x.id===s.teacher_id);const option=document.createElement('option');option.value=s.teacher_id;option.textContent=(original?.full_name||'المعلم السابق')+' (إسناد قديم للمراجعة)';te.append(option)}
   te.value=preserve?s.teacher_id||'':list[0]?.id||'';
   const info=teacherAssignmentInfo(l,ci.value);
   hint.textContent=!circle?'اختر الحلقة لربط المعلم تلقائيًا.':!list.length?'هذه الحلقة ليس لها إسناد معلم معتمد؛ افتح «إسناد حلقات للمعلم» أولًا.':
      preserve?'هذا الطالب مرتبط بمعلم سابق مختلف عن المعتمد؛ لن نغيّر ارتباطه دون مراجعة.':
      'المعلم المعتمد للحلقة: '+list[0].full_name+(info.legacyConflict?' · توجد سجلات إسناد قديمة بحاجة مراجعة':'');
  };
  const oldCi=ci.onchange;ci.onchange=e=>{if(oldCi)oldCi(e);updateTeacher()};
  const oldCx=cx.onchange;cx.onchange=e=>{if(oldCx)oldCx(e);updateTeacher()};
  updateTeacher();
  submit(form,async()=>{
   const row=Object.fromEntries(new FormData(form));if(row.full_name.trim().split(/\s+/).length<3)throw Error('أدخل الاسم الثلاثي');if(!row.circle_id||!row.complex_id)throw Error('اختر المجمع والحلقة');
   for(const k of ['student_phone','guardian_phone']){row[k]=row[k].replace(/[\s()-]/g,'');if(row[k]&&!/^(?:05\d{8}|(?:\+?966)5\d{8}|\d{9,15})$/.test(row[k]))throw Error('رقم الجوال غير صحيح')}
   for(const k of Object.keys(row))if(row[k]==='')row[k]=null;
   row.full_name=row.full_name.trim();row.full_name_normalized=row.full_name.replace(/[إأآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ');
   const circle=l.circles.find(c=>c.id===row.circle_id);if(!circle)throw Error('الحلقة غير موجودة');
   const permittedTeacher=teachersForCircle(l,row.circle_id);
   const unchangedLegacy=s&&s.circle_id===row.circle_id&&s.teacher_id===row.teacher_id;
   if(!permittedTeacher.some(x=>x.id===row.teacher_id)&&!unchangedLegacy)
      throw Error('لا يمكن حفظ الطالب دون معلم معتمد لهذه الحلقة. راجع إسناد المعلمين.');
   row.org_id=circle.org_id;row.circle_name=circle.name;row.teacher_name=l.teachers.find(t=>t.id===row.teacher_id)?.full_name||null;
   let moved=false;
   if(supervisorOperations&&s&&(s.circle_id!==row.circle_id||s.teacher_id!==row.teacher_id)){await rpc('move_student_with_history',{p_student_id:s.id,p_circle_id:row.circle_id,p_teacher_id:row.teacher_id});moved=s.circle_id!==row.circle_id}
   if(!supervisorOperations){
     // The teacher may manage only a supervisor-delegated, officially assigned circle.
     const permitted=rosterAccess.some(x=>x.circleId===row.circle_id&&x.enabled&&!x.mayManage);
     if(!permitted||(s&&s.circle_id!==row.circle_id))throw Error('هذه الحلقة خارج التفويض؛ النقل بين الحلقات متاح للمشرف فقط.');
     if(!s&&!row.identity_number&&!row.birth_date)throw Error('أدخل هوية الطالب أو تاريخ ميلاده لمنع تكرار القيد.');
     await rpc('import_teacher_students_guarded',{p_circle_id:row.circle_id,p_rows:[{
       id:s?.id||null,fullName:row.full_name,identityNumber:row.identity_number,
       birthDate:row.birth_date,birthDateHijri:row.birth_date_hijri,identityExpiry:row.identity_expiry,
       nationality:row.nationality,stage:row.stage,memorizationLevel:row.memorization_level,
       studentPhone:row.student_phone,guardianPhone:row.guardian_phone,
       complex:l.complexes.find(x=>x.id===row.complex_id)?.name||row.complex_id,
       circle:circle.name,teacher:row.teacher_name
     }]});
   }else if(s)await result(sb().from('students').update(row).eq('id',s.id).select('id').single());
   else await result(sb().from('students').insert({...row,id:crypto.randomUUID(),active:true}).select('id').single());
   b.closest('dialog').close();lookupPromise=null;await load();msg(root,moved?'نُقل الطالب وحصيلته وخططه واختباراته إلى الحلقة الجديدة وحُفظت بياناته.':'حُفظت بيانات الطالب.')
  })
 };
 action(root,root.querySelector('[data-action="search"]'),async()=>{term=val(root,'search').trim();page=0;await load()});
 root.querySelector('[name="circleFilter"]').onchange=async e=>{circleFilter=e.target.value;page=0;await load()};
 root.querySelector('[name="teacherFilter"]').onchange=async e=>{teacherFilter=e.target.value;page=0;await load()};
 action(root,root.querySelector('[data-action="add"]'),()=>edit(null));
 if(canMove){
   action(root,root.querySelector('[data-action="select-page"]'),()=>{current.forEach(s=>selected.add(s.id));root.querySelectorAll('[data-student-select]').forEach(x=>x.checked=true);status()});
   action(root,root.querySelector('[data-action="clear-selection"]'),()=>{selected.clear();root.querySelectorAll('[data-student-select]').forEach(x=>x.checked=false);status()});
   action(root,root.querySelector('[data-action="bulk-move"]'),()=>{if(!selected.size)throw Error('حدد طالبًا واحدًا على الأقل.');moveDialog([...selected])});
   action(root,root.querySelector('[data-action="move-circle"]'),async()=>{if(!circleFilter)throw Error('اختر الحلقة المراد نقل طلابها أولًا من مرشح الحلقة.');const src=l.circles.find(c=>c.id===circleFilter),all=await result(sb().from('students').select('id').eq('active',true).eq('circle_id',circleFilter).order('full_name'));if(!all.length)throw Error('لا يوجد طلاب نشطون في هذه الحلقة.');if(!confirm('سيتم تجهيز جميع طلاب «'+(src?.name||'الحلقة')+'» وعددهم '+all.length+' للنقل الجماعي. متابعة؟'))return;moveDialog(all.map(x=>x.id))});
 }
 action(root,root.querySelector('[data-action="prev"]'),async()=>{page--;await load()});
 action(root,root.querySelector('[data-action="next"]'),async()=>{page++;await load()});
 action(root,root.querySelector('[data-action="export"]'),()=>excelApi().exportTable('سجل الطلاب',['الاسم','العمر','المستوى','الحلقة','نوع الحلقة','المعلم','جوال ولي الأمر'],current.map(s=>[s.full_name,ageFromBirth(s.birth_date),s.memorization_level||s.evaluation||s.stage,s.circle_name,l.circles.find(c=>c.id===s.circle_id)?.circle_type||'',s.teacher_name,s.guardian_phone]),[['عدد الطلاب',current.length]]));
 if(canImport){const cr=await sb().from('students').select('id',{count:'exact',head:true}).eq('active',true),n=cr.count||0,w=root.querySelector('.sl-import-warning');if(n<=1&&w){w.hidden=false;w.innerHTML='<b>تنبيه:</b> قاعدة الطلاب المرفقة لم تُستورد بعد. الموجود فعليًا الآن '+n+' طالب فقط. اضغط «استيراد قاعدة الجهة» واختر ملف قاعدة الجهة لإدخال الـ87 طالبًا.'}}
 await load()
}

/* Local-only filtering of the current outcome session. Never fetch, remove,
   reorder or re-render student cards while the teacher enters unsaved grades. */
/* Presentation only: the original detail nodes stay in their form, with the same
   handlers, values, validation, and guarded save/movement paths. */
function mountDailyRoster(box,grid,cards,names,search,preferenceKey){
 if(!cards.length)return null;
 const form=grid.closest('.sl-outcome-session');
 if(!form)return null;
 const make=(tag,cls,label)=>{
  const e=document.createElement(tag);if(cls)e.className=cls;if(label)e.textContent=label;
  if(tag==='button')e.type='button';return e;
 };
 const wrap=make('section','sl-day-roster');
 wrap.dir='rtl';wrap.setAttribute('aria-label','سجل اليوم');
 const head=make('div','sl-day-roster-head');
 const heading=make('div','');
 heading.append(make('h3','','سجل اليوم'),make('p','','طلاب اليوم · اختر طالبًا لفتح حصيلته في صفحة واحدة.'));
 const controls=make('div','sl-day-roster-controls');
 const views=make('div','sl-day-roster-views');
 views.setAttribute('role','group');views.setAttribute('aria-label','طريقة عرض طلاب اليوم');
 const tiles=make('button','button button-soft','بطاقات'),list=make('button','button button-soft','قائمة');
 const sizeLabel=make('div','sl-day-roster-size');
 sizeLabel.setAttribute('role','group');sizeLabel.setAttribute('aria-label','حجم البطاقات');
 const sizeTitle=make('span','','حجم البطاقات');
 const steps=make('div','sl-day-roster-size-steps');
 const shrink=make('button','button button-soft','−'),grow=make('button','button button-soft','+');
 shrink.setAttribute('aria-label','تصغير البطاقات');grow.setAttribute('aria-label','تكبير البطاقات');
 const sizeText=make('span','sl-day-roster-size-value');sizeText.setAttribute('role','status');
 steps.append(shrink,sizeText,grow);sizeLabel.append(sizeTitle,steps);
 views.append(tiles,list);controls.append(views,sizeLabel);head.append(heading,controls);
 const deck=make('div','sl-day-roster-deck');deck.setAttribute('role','list');
 const empty=make('p','sl-day-roster-empty','لا يوجد طالب مطابق للبحث.');empty.hidden=true;
 const detail=make('dialog','sl-day-roster-dialog');
 const header=make('header','sl-day-outcome-header'),title=make('h2','','حصيلة الطالب');
 title.id='sl-day-outcome-title';detail.setAttribute('aria-labelledby',title.id);
 const back=make('button','button button-soft sl-day-outcome-close','×');
 back.setAttribute('aria-label','إغلاق الحصيلة والعودة إلى سجل اليوم');back.autofocus=true;
 header.append(title,back);
 const body=make('div','sl-day-outcome-body');
 const footer=make('footer','sl-day-outcome-footer');
 const feedback=make('p','sl-day-outcome-feedback');
 feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
 const approve=make('button','button sl-day-outcome-approve','اعتماد الحصيلة');
 const cancel=make('button','button button-soft','إلغاء');
 footer.append(feedback,approve,cancel);
 search.before(wrap);
 wrap.append(head,search,deck,empty);grid.before(detail);body.append(grid);detail.append(header,body,footer);
 grid.classList.add('sl-day-roster-grid');
 let selected=-1,openToken=0,queuedApproval=null;
 const labels={saved:'محفوظة',draft:'مسودة',queued:'بانتظار المزامنة',saving:'جارٍ الحفظ'};
 const tones={present:'حاضر',late:'متأخر',excused:'مستأذن',absent:'غائب'};
 const rows=cards.map((card,i)=>{
  // Move the live controls without rebuilding or dropping their existing listeners.
  const dayControls=card.querySelector('.sl-student-day-kind');
  if(dayControls){
   let tools=card.querySelector('.sl-student-tools');
   if(!tools||tools.closest('[hidden]')){
    tools=make('details','sl-student-tools sl-day-extra-tools');
    tools.append(make('summary','','أدوات الطالب'));
    card.append(tools);
   }
   tools.querySelector('summary').after(dayControls);
  }
  const row=make('div','sl-day-roster-row');row.setAttribute('role','listitem');
  const button=make('button','sl-day-roster-open');
  button.setAttribute('aria-label',names[i]+' · فتح الحصيلة');
  button.title=names[i];
  const identity=make('span','sl-day-roster-identity');
  identity.append(make('strong','',names[i]),make('small','','فتح الحصيلة'));
  const status=make('span','sl-day-roster-status');
  button.append(identity,status);row.append(button);deck.append(row);
  button.addEventListener('click',()=>open(i));
  return {row,button,status,save:card.querySelector('[data-save-status]'),
   saveButton:card.querySelector('[data-action="save-student-'+i+'"]')};
 });
 function mode(value,persist=false){
  value=value==='list'?'list':'cards';deck.dataset.view=value;
  sizeLabel.hidden=value==='list';
  tiles.setAttribute('aria-pressed',String(value==='cards'));
  list.setAttribute('aria-pressed',String(value==='list'));
  if(persist)try{localStorage.setItem(preferenceKey,value)}catch{}
 }
 let preferred='';try{preferred=localStorage.getItem(preferenceKey)}catch{}
 mode(preferred);
 const sizeKey=preferenceKey+':size';
 const sizes=['micro','dense','compact','small','medium','large'];
 const sizeNames=['الأدق','أدق','أصغر','صغير','متوسط','كبير'];
 let sizeIndex=3;
 function resize(value,persist=false){
  sizeIndex=sizes.includes(value)?sizes.indexOf(value):3;
  value=sizes[sizeIndex];sizeText.textContent=sizeNames[sizeIndex];deck.dataset.cardSize=value;
  shrink.disabled=sizeIndex===0;grow.disabled=sizeIndex===sizes.length-1;
  if(persist)try{localStorage.setItem(sizeKey,value)}catch{}
 }
 let preferredSize='';try{preferredSize=localStorage.getItem(sizeKey)}catch{}
 resize(preferredSize);
 shrink.addEventListener('click',()=>resize(sizes[Math.max(0,sizeIndex-1)],true));
 grow.addEventListener('click',()=>resize(sizes[Math.min(sizes.length-1,sizeIndex+1)],true));
 tiles.addEventListener('click',()=>mode('cards',true));
 list.addEventListener('click',()=>mode('list',true));
 function refresh(i){
  const {status,save}=rows[i],mark=save?.dataset.saved;
  const att=cards[i].dataset.attendance;
  status.dataset.mark=mark||'new';
  status.textContent=[labels[mark]||'لم تُسجّل',
   (mark||att!=='present')?tones[att]:null].filter(Boolean).join(' · ');
  if(i===selected)reflectApproval();
 }
 function reflectSearch(){
  let n=0;
  rows.forEach(({row},i)=>{row.hidden=cards[i].hidden;if(!row.hidden)n++});
  empty.hidden=n!==0;
  if(selected>=0&&cards[selected].hidden)close(false);
 }
 function reflectApproval(){
  const entry=rows[selected];if(!entry)return;
  const {saveButton,save}=entry;
  const allowed=!!saveButton&&!saveButton.closest('[hidden]');
  approve.hidden=!allowed;
  approve.disabled=!allowed||saveButton.disabled;
  feedback.textContent=save?.textContent||'';
  if(queuedApproval?.i===selected&&queuedApproval.token===openToken&&save?.dataset.saved!=='queued'){
   const confirmed=save?.dataset.saved==='saved';
   queuedApproval=null;if(confirmed)close();
  }
 }
 function close(focus=true){
  const previous=selected;
  cards[previous]?.classList.remove('sl-day-roster-active');
  selected=-1;queuedApproval=null;
  if(detail.open){if(detail.close)detail.close();else detail.removeAttribute('open')}
  if(focus&&previous>=0&&wrap.isConnected){
   const button=rows[previous].button;
   button.focus({preventScroll:true});button.scrollIntoView?.({block:'nearest'});
  }
 }
 function open(i){
  if(!wrap.isConnected||!Number.isInteger(i)||!cards[i])return false;
  const input=search.querySelector('input');
  if(cards[i].hidden&&input?.value){input.value='';input.dispatchEvent(new Event('input',{bubbles:true}))}
  if(cards[i].hidden)return false;
  if(box.classList.contains('sl-quick-mode'))box.querySelector('.sl-quick-mode-toggle')?.click();
  if(box.classList.contains('sl-quick-mode'))return false;
  if(selected!==i||!detail.open){openToken++;queuedApproval=null}
  cards[selected]?.classList.remove('sl-day-roster-active');
  selected=i;cards[i].classList.add('sl-day-roster-active');
  title.textContent=names[i];reflectApproval();
  if(!detail.open){if(detail.showModal)detail.showModal();else detail.setAttribute('open','')}
  body.scrollTop=0;back.focus({preventScroll:true});
  return true;
 }
 function approvalTicket(i){return selected===i&&detail.open?openToken:null}
 function approved(i,ticket){
  if(ticket===null||approvalTicket(i)!==ticket)return;
  const status=rows[i].save?.dataset.saved;
  if(status==='saved')close();
  else if(status==='queued')queuedApproval={i,token:ticket};
 }
 back.addEventListener('click',()=>close());
 cancel.addEventListener('click',()=>close());
 approve.addEventListener('click',()=>rows[selected]?.saveButton?.click());
 detail.addEventListener('cancel',event=>{event.preventDefault();close()});
 detail.addEventListener('close',()=>{if(!detail.open&&selected>=0)close()});
 // Enter in a student's input must not submit the whole circle behind the dialog.
 detail.addEventListener('click',event=>{if(event.target.closest?.('[data-return-to-video]'))close(false)},true);
 form.addEventListener('submit',event=>{
  if(!detail.open)return;
  event.preventDefault();event.stopImmediatePropagation();
 },true);
 wrap.closest('.sl-data')?._sanabilDayRoster?.dispose();
 box.classList.add('sl-day-roster-mounted');
 const byCard=new Map(cards.map((card,i)=>[card,i]));
 const updates=new MutationObserver(records=>{
  const pending=new Set();
  for(const item of records){
   const element=item.target.nodeType===3?item.target.parentElement:item.target;
   const i=byCard.get(element?.closest?.('.sl-student-card'));
   if(i!==undefined)pending.add(i);
  }
  for(const i of pending)refresh(i);
 });
 updates.observe(grid,{subtree:true,attributes:true,childList:true,characterData:true,attributeFilter:['data-saved','data-attendance','disabled','hidden']});
 const lifecycle=new MutationObserver(()=>{if(!wrap.isConnected)dispose()});
 lifecycle.observe(document.body,{subtree:true,childList:true});
 function dispose(){
  updates.disconnect();lifecycle.disconnect();close(false);
  if(box._sanabilDayRoster===api){delete box._sanabilDayRoster;box.classList.remove('sl-day-roster-mounted')}
 }
 const api={open,reflectSearch,approvalTicket,approved,dispose,
  leave:i=>{if(selected===i)close(false)}};box._sanabilDayRoster=api;
 cards.forEach((_,i)=>refresh(i));return api;
}

function installOutcomeStudentSearch(box,names,initialValue='',onChange=null,studentIds=[],dailyRosterKey=''){
 const grid=box.querySelector('.sl-student-grid');
 if(!grid||!names?.length)return;
 const cards=[...grid.children].filter(el=>el.classList?.contains('sl-student-card'));
 if(cards.length!==names.length){
   console.warn('تعذر تفعيل البحث: عدد الطلاب لا يطابق عدد بطاقات الحصيلة.');
   return;
 }
 cards.forEach((card,i)=>{
  if(studentIds[i]){card.dataset.outcomeStudentId=studentIds[i];card.tabIndex=-1}
 });
 const search=document.createElement('section');
 search.className='sl-outcome-student-search';
 search.setAttribute('role','search');
 search.setAttribute('aria-label','البحث عن طالب في جلسة الحصيلة');
 search.innerHTML='<label for="sl-outcome-search-input">البحث عن الطالب</label>'+
   '<div class="sl-outcome-search-controls">'+
   '<input id="sl-outcome-search-input" type="search" autocomplete="off" enterkeyhint="search" placeholder="اكتب اسم الطالب أو جزءًا منه…" aria-controls="sl-outcome-student-grid">'+
   '<button type="button" class="button button-soft" data-outcome-search-clear aria-label="مسح البحث">مسح</button></div>'+
   '<small data-outcome-search-count role="status" aria-live="polite"></small>';
 grid.id='sl-outcome-student-grid';
 const mount=grid.closest('form')||grid;
 mount.parentElement.insertBefore(search,mount);
 const roster=dailyRosterKey&&box.closest('[data-teacher-view]')?.dataset.teacherView!=='fast'
  ?mountDailyRoster(box,grid,cards,names,search,dailyRosterKey):null;
 const input=search.querySelector('input'),clear=search.querySelector('[data-outcome-search-clear]'),
   counter=search.querySelector('[data-outcome-search-count]');
 // Independent floating controls remain in reach while the teacher scrolls.
 // No card is re-rendered or mutated, so unsaved grades/notes are preserved.
 document.querySelector('[data-outcome-float-nav]')?.remove();
 const navigation=document.createElement('nav');
 navigation.className='sl-outcome-float-nav';
 navigation.dataset.outcomeFloatNav='true';
 navigation.setAttribute('aria-label','التنقل بين بطاقات الطلاب وأطراف الصفحة');
 navigation.innerHTML=
  '<button type="button" data-float-top aria-label="بداية الصفحة" title="بداية الصفحة"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14M6 15l6-6 6 6M6 20l6-6 6 6"/></svg></button>'+
  '<button type="button" data-real-prev aria-label="الطالب السابق" title="الطالب السابق"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 15 7-7 7 7"/></svg></button>'+
  '<output data-float-count aria-live="off" aria-label="موقع الطالب">—</output>'+
  '<button type="button" data-real-next aria-label="الطالب التالي" title="الطالب التالي"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg></button>'+
  '<button type="button" data-float-bottom aria-label="نهاية الصفحة" title="نهاية الصفحة"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 4 6 6 6-6M6 9l6 6 6-6M5 20h14"/></svg></button>';
 document.body.append(navigation);
 const prevButton=navigation.querySelector('[data-real-prev]'),nextButton=navigation.querySelector('[data-real-next]'),
  topButton=navigation.querySelector('[data-float-top]'),bottomButton=navigation.querySelector('[data-float-bottom]'),
  count=navigation.querySelector('[data-float-count]');
 const visibleCards=()=>cards.filter(card=>card.isConnected&&!card.hidden);
 const motion=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
 let activeCard=-1,movingUntil=0,frame=0,removed=false;
 // Current card follows the viewport after manual scrolling, instead of
 // returning the user to whichever card was selected several minutes ago.
 const activePosition=visible=>{
  if(!visible.length)return -1;
  const anchor=Math.min(Math.max(window.innerHeight*.38,100),440);
  const first=visible[0].getBoundingClientRect();
  const last=visible[visible.length-1].getBoundingClientRect();
  if(first.top>anchor)return -1; // before the first student
  if(last.bottom<anchor)return visible.length-1; // after the last student
  let best=0,distance=Infinity;
  for(let i=0;i<visible.length;i++){
   const r=visible[i].getBoundingClientRect();
   if(r.top<=anchor&&r.bottom>=anchor)return i;
   const d=r.top>anchor?r.top-anchor:anchor-r.bottom;
   if(d<distance){distance=d;best=i}
  }
  return best;
 };
 const currentPosition=visible=>performance.now()<movingUntil&&activeCard>=0
  ?visible.findIndex(card=>cards.indexOf(card)===activeCard):activePosition(visible);
 const updateFloatingStatus=()=>{
  if(removed)return;
  if(!grid.isConnected||document.querySelector('.login-shell')){cleanup();return}
  const visible=visibleCards(),n=visible.length,index=currentPosition(visible);
  navigation.hidden=!!roster||!n;
  if(!n)return;
  const position=index<0?0:index+1;
  count.textContent=position+' / '+n;
  count.setAttribute('aria-label','البطاقة '+position+' من '+n);
  prevButton.disabled=index<=0;
  nextButton.disabled=index>=n-1;
  topButton.disabled=(window.scrollY||document.scrollingElement?.scrollTop||0)<4;
  const page=document.scrollingElement||document.documentElement;
  bottomButton.disabled=(window.scrollY||page.scrollTop||0)+window.innerHeight>=page.scrollHeight-4;
 };
 const updateLater=()=>{if(frame)return;frame=requestAnimationFrame(()=>{frame=0;updateFloatingStatus()})};
 const moveToCard=direction=>{
  const visible=visibleCards();if(!visible.length)return;
  const index=currentPosition(visible);
  const next=Math.max(0,Math.min(visible.length-1,index+direction));
  if(index===next)return;
  const target=visible[next];if(!target)return;
  const started=performance.now();activeCard=cards.indexOf(target);movingUntil=started+750;
  target.scrollIntoView({behavior:motion(),block:'start'});
  window.SanabilPerformance?.afterPaintActual('switch',started,()=>target.isConnected&&!target.hidden);
  updateFloatingStatus();
 };
 prevButton.addEventListener('click',()=>moveToCard(-1));
 nextButton.addEventListener('click',()=>moveToCard(1));
 topButton.addEventListener('click',()=>{
  activeCard=-1;movingUntil=0;window.scrollTo({top:0,behavior:motion()});updateLater();
 });
 bottomButton.addEventListener('click',()=>{
  const page=document.scrollingElement||document.documentElement;
  activeCard=-1;movingUntil=0;
  window.scrollTo({top:page.scrollHeight,behavior:motion()});updateLater();
 });
 const onScroll=()=>updateLater();
 document.addEventListener('scroll',onScroll,{capture:true,passive:true});
 window.addEventListener('resize',onScroll,{passive:true});
 window.addEventListener('hashchange',onScroll);
 const observer=new MutationObserver(()=>{
  if(!grid.isConnected)cleanup();
 });
 // The route may replace the whole session; remove its detached floating toolbar.
 observer.observe(document.body,{childList:true,subtree:true});
 function cleanup(){
  if(removed)return;
  removed=true;observer.disconnect();
  document.removeEventListener('scroll',onScroll,true);
  window.removeEventListener('resize',onScroll);
  window.removeEventListener('hashchange',onScroll);
  if(frame)cancelAnimationFrame(frame);
  navigation.remove();
 }

 const normalize=value=>String(value||'').normalize('NFKC')
   .replace(/[\u064B-\u065F\u0670\u0640]/g,'')
   .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
   .replace(/\s+/g,' ').trim().toLocaleLowerCase('ar');
 const normalizedNames=names.map(normalize);
 const apply=()=>{
   const value=input.value,terms=normalize(value).split(' ').filter(Boolean);
   let visible=0;
   cards.forEach((card,i)=>{
     const match=terms.every(term=>normalizedNames[i].includes(term));
     card.hidden=!match;
     if(match)visible++;
   });
   roster?.reflectSearch();
   clear.disabled=!value;
   if(!cards[activeCard]||cards[activeCard].hidden){activeCard=-1;movingUntil=0}
   updateFloatingStatus();
   counter.textContent=terms.length
     ?'النتائج: '+visible.toLocaleString('ar-SA')+' من '+names.length.toLocaleString('ar-SA')+' طالبًا'+(visible?'':' — لا يوجد طالب مطابق')
     :'جميع الطلاب: '+names.length.toLocaleString('ar-SA')+' · البحث للعرض فقط ولا يؤثر في الحفظ الجماعي';
   if(typeof onChange==='function')onChange(value);
 };
 input.value=initialValue||'';
 input.addEventListener('input',apply);
 const pending=box.closest('.sl-content')?.dataset.videoOutcomeTarget;
 if(pending){
  const card=cards.find(c=>c.dataset.outcomeStudentId===pending);
  if(card){
   delete box.closest('.sl-content').dataset.videoOutcomeTarget;
   setTimeout(()=>{if(card.isConnected&&!roster?.open(cards.indexOf(card))){card.scrollIntoView({behavior:'smooth',block:'start'});card.focus({preventScroll:true})}},0);
  }
 }
 if(window.SanabilVoice?.mount)window.SanabilVoice.mount(box,{cards,names,ids:studentIds});
 // The memorization cards live inside a submission form. Search Enter must not save it.
 input.addEventListener('keydown',event=>{
   if(event.key==='Enter')event.preventDefault();
   if(event.key==='Escape'&&input.value){event.preventDefault();input.value='';apply()}
 });
 clear.addEventListener('click',()=>{input.value='';apply();input.focus()});
 apply();
}


const dayKindLabels={study:'يوم دراسي',test:'يوم اختبار',holiday:'يوم إجازة',unaccounted:'غير محتسب'};
const dayKindOptions=(selected,includeInherit=false,groupType='study')=>
  (includeInherit?'<option value="inherit" '+(selected==='inherit'?'selected':'')+'>بحسب الحلقة: '+dayKindLabels[groupType]+'</option>':'')+
  Object.entries(dayKindLabels).map(([value,label])=>'<option value="'+value+'" '+(selected===value?'selected':'')+'>'+label+'</option>').join('');
const effectiveDayKind=(data,studentId)=>data?.overrides?.[studentId]||data?.defaultType||'study';
const needsDayAttendance=kind=>kind==='study'||kind==='test';
function mountDayKindToolbar(root,box,{circle,date,studentCount,dayData,reload,hasDrafts=()=>false}){
  root.querySelector('.sl-day-kind-toolbar')?.remove();
  const bar=document.createElement('section');
  bar.className='sl-day-kind-toolbar';bar.dir='rtl';
  bar.innerHTML='<div><b>تصنيف اليوم للحلقة</b><small>التصنيف الافتراضي: يوم دراسي. يمكنك تخصيص تصنيف طالب من بطاقته.</small></div>'+
   '<div class="sl-day-kind-actions"><select aria-label="تصنيف اليوم لجميع طلاب الحلقة" data-day-global>'+
   dayKindOptions(dayData.defaultType||'study')+'</select>'+
   '<button type="button" class="button button-primary" data-day-global-save>اعتماد للجميع</button></div>'+
   '<p role="status" aria-live="polite" data-day-global-info></p>';
  box.parentNode.insertBefore(bar,box);
  const select=bar.querySelector('[data-day-global]'),button=bar.querySelector('[data-day-global-save]'),
    info=bar.querySelector('[data-day-global-info]');
  button.addEventListener('click',async()=>{
    const kind=select.value;
    if(kind===(dayData.defaultType||'study')){info.textContent='تصنيف الحلقة معتمد بالفعل.';return}
    if(hasDrafts()&&!confirm('توجد تقديرات أو ملاحظات غير محفوظة. احفظ الحصائل أولًا؛ هل تريد الاستمرار في تغيير تصنيف اليوم؟'))return;
    if(!confirm('هل تريد اعتماد «'+dayKindLabels[kind]+'» لطلاب الحلقة؟ ستُرحّل المقررات غير المنجزة، ولن تُمس الحصائل المحفوظة.'))return;
    select.disabled=true;button.disabled=true;info.textContent='جارٍ اعتماد التصنيف وتحديث خطط الطلاب…';
    try{
      const resultData=await rpc('set_day_type_guarded',{p_circle_id:circle,p_date:date,p_day_type:kind,p_student_id:null});
      info.textContent='تم اعتماد التصنيف لـ '+(resultData.students||0)+' طالبًا.';
      reload();
    }catch(e){info.textContent='تعذر اعتماد التصنيف: '+(e.message||'خطأ غير معروف');select.value=dayData.defaultType||'study'}
    finally{select.disabled=false;button.disabled=false}
  });
}
function attachStudentDayKindControls(box,students,dayData,{circle,date,reload,hasDrafts=()=>false}){
  students.forEach((student,i)=>{
    const card=box.querySelector('[data-student-card="'+i+'"],[data-tl-card="'+i+'"]');
    if(!card)return;
    const custom=dayData?.overrides?.[student.studentId];
    const kind=effectiveDayKind(dayData,student.studentId);
    const header=card.querySelector('header');
    if(!header)return;
    const wrap=document.createElement('div');wrap.className='sl-student-day-kind';
    wrap.innerHTML='<label>تصنيف اليوم<select data-day-student="'+i+'" aria-label="تصنيف يوم '+esc(student.fullName)+'">'+
      dayKindOptions(custom||'inherit',true,dayData?.defaultType||'study')+'</select></label>';
    header.insertAdjacentElement('afterend',wrap);
    // Short daily memorization-only opt-out; unlike "غير محتسب", major reviews
    // remain due. One guarded transaction shifts the memorization schedule.
    const memPlan=student.memorization?.planId;
    if(memPlan&&kind==='study'&&date>=today()){
      const skip=document.createElement('button');
      skip.type='button';skip.className='button button-soft';
      skip.textContent='تأجيل حفظ اليوم (إجراء اختياري)';
      skip.title='مقرر الحفظ موجود في بطاقة الطالب. استخدم هذا الزر فقط إذا أردت ترحيله إلى اليوم الدراسي التالي مع بقاء المراجعات.';
      skip.setAttribute('aria-label','تأجيل مقرر الحفظ لهذا الطالب إلى اليوم الدراسي التالي');
      wrap.append(skip);
      skip.addEventListener('click',async()=>{
        if(hasDrafts()&&!confirm('توجد حصيلة غير محفوظة؛ احفظها قبل استثناء الحفظ. هل تريد الاستمرار؟'))return;
        if(!confirm('استثناء مقرر الحفظ الجديد لهذا الطالب اليوم وترحيله إلى اليوم الدراسي التالي؟ تبقى المراجعات مطلوبة.'))return;
        skip.disabled=true;
        try{
          await rpc('skip_memorization_today_guarded',{p_plan_id:memPlan,p_date:date});
          reload();
        }catch(e){msg(box,'تعذر استثناء الحفظ: '+(e.message||'خطأ غير معروف'),true)}
        finally{skip.disabled=false}
      });
    }
    const select=wrap.querySelector('select');
    select.addEventListener('change',async()=>{
      const next=select.value;
      const before=custom||'inherit';
      if(next===before)return;
      if(hasDrafts()&&!confirm('توجد حصائل غير محفوظة. قد تحتاج إلى حفظها قبل تغيير التصنيف. هل تريد الاستمرار؟')){select.value=before;return}
      if(!confirm('تغيير تصنيف '+student.fullName+' إلى '+(next==='inherit'?'تصنيف الحلقة':dayKindLabels[next])+'؟')){select.value=before;return}
      select.disabled=true;
      try{
        await rpc('set_day_type_guarded',{p_circle_id:circle,p_date:date,p_day_type:next,p_student_id:student.studentId});
        reload();
      }catch(e){select.value=before;msg(box,'تعذر تغيير تصنيف الطالب: '+(e.message||''),true)}
      finally{select.disabled=false}
    });
  });
}


function showFamilyExcuses(box,requests){
  box.querySelector('.sl-family-excuses')?.remove();
  if(!requests?.length)return;
  const notice=document.createElement('section');notice.className='sl-family-excuses';
  const display=()=>{
    notice.innerHTML='<h3>طلبات استئذان أولياء الأمور</h3>'+
      '<div class="sl-family-excuse-list">'+requests.map((r,i)=>
      '<article class="sl-family-excuse"><b>'+esc(r.studentName||'الطالب')+'</b>'+
      '<span>'+esc({health:'ظرف صحي',family:'ظرف عائلي',travel:'سفر',other:'سبب آخر'}[r.reason]||r.reason)+'</span>'+
      (r.note?'<small>'+esc(r.note)+'</small>':'')+
      '<span class="sl-family-excuse-state">'+esc({pending:'بانتظار القرار',approved:'معتمد',declined:'غير معتمد'}[r.status]||r.status)+'</span>'+
      (r.status==='pending'?'<div class="sl-family-excuse-buttons"><button type="button" data-approve-excuse="'+i+'">اعتماد</button>'+
        '<button type="button" data-decline-excuse="'+i+'">عدم الاعتماد</button></div>':'')+'</article>').join('')+'</div>'+
      '<p class="sl-help">استئذان الأسرة طلب للمراجعة؛ اعتماد الطلب لا يغيّر التحضير تلقائيًا. حدّد الطالب «مستأذن» أثناء التحضير ثم احفظه.</p>';
    requests.forEach((r,i)=>['approved','declined'].forEach(kind=>{
      const button=notice.querySelector('[data-'+(kind==='approved'?'approve':'decline')+'-excuse="'+i+'"]');
      if(!button)return;
      button.onclick=async()=>{
        button.disabled=true;
        try{
          const confirmed=await rpc('review_guardian_excuse_guarded',{
            p_student_id:r.studentId,p_date:r.date,p_decision:kind,p_note:null
          });
          r.status=confirmed.status;display();
          msg(box,'تم تحديث طلب الاستئذان. استكمل حفظ حضور الطالب من بطاقته.');
        }catch(e){button.disabled=false;msg(box,e.message,true)}
      };
    }));
  };
  display();
  box.prepend(notice);
}

async function loadSessionAbsences(circle,date){
 return measure('session:absences',async()=>{
  const loader=()=>result(sb().from('student_attendance').select('student_id,absence_reason').eq('circle_id',circle).eq('date_key',date));
  return window.SanabilOffline?window.SanabilOffline.readThrough('absence-reasons:'+circle+':'+date,loader).catch(e=>{if(!navigator.onLine)return [];throw e}):loader();
 });
}
async function loadCircleSessionData(circle,date,talaqqin){
 const args={p_circle_id:circle,p_date:date};
 const [dayData,familyRequests,assignments,absences]=await Promise.all([
  rpc('get_day_types_guarded',args),
  rpc('get_guardian_excuses_for_circle_guarded',args).catch(()=>[]),
  talaqqin?Promise.resolve(null):rpc('get_daily_assignments',args),
  talaqqin?Promise.resolve([]):loadSessionAbsences(circle,date)
 ]);
 return {dayData,familyRequests,assignments,absences};
}
async function mountTeacherTools(root,a){
 if(!a.roles.includes('teacher')||a.roles.some(r=>['admin','manager','supervisor'].includes(r)))return;
 const tools=document.createElement('details');tools.className='sl-teacher-tools';
 tools.innerHTML='<summary>أدوات الحلقة والطالب · اضغط لعرض التفاصيل</summary><div class="sl-toolbar">'+
 button('✎ الخطط','workspace-plans')+button('▣ الاختبارات','workspace-tests')+
 button('◉ الزيارات الإشرافية','workspace-supervision')+button('♙ إدارة الطلاب','workspace-students')+
 '</div><div class="sl-workspace-panel" hidden></div>';
 root.append(tools);
 const panel=tools.querySelector('.sl-workspace-panel');let generation=0;
 const open=async(key,studentId,firstAssignmentDate)=>{
  tools.open=true;panel.hidden=false;const ticket=++generation;
  panel.innerHTML=button('إخفاء التفاصيل والعودة للحصيلة','workspace-close')+'<div data-workspace-content>جارٍ التحميل…</div>';
  panel.querySelector('button').onclick=()=>{tools.open=false;root.querySelector('.sl-session-filter')?.scrollIntoView({block:'start'})};
  const body=panel.querySelector('[data-workspace-content]');body.dataset.focusStudent=studentId||'';
  if(key==='plans'&&firstAssignmentDate)body.dataset.firstAssignmentDate=firstAssignmentDate;
  try{
   if(key==='students'){
    const permissions=await rpcDirect('list_teacher_student_roster_access',{});
    if(!permissions.some(x=>x.enabled&&!x.mayManage))throw Error('لم يُفعّل تفويض إدارة الطلاب لحلقاتك. اطلب من مشرف المجمع تفعيله.');
   }
   if(ticket!==generation)return;
   const render={plans:plansPage,tests:testsPage,students:studentsPage,supervision:window.SanabilSupervision?.page}[key];
   if(!render)throw Error('تعذر تحميل الأداة. حدّث الصفحة وأعد المحاولة.');
   await render(body);
   if(studentId&&key==='plans'){
    const filter=body.querySelector('[data-plan-student-filter]');
    if(filter){filter.value=studentId;filter.dispatchEvent(new Event('change'))}
   }
  }catch(e){if(ticket===generation)body.textContent=e.message}
  if(ticket===generation)tools.scrollIntoView({block:'start',behavior:'smooth'});
 };
 for(const key of ['plans','tests','students','supervision'])action(tools,tools.querySelector('[data-action="workspace-'+key+'"]'),()=>open(key));
 root._openTeacherTool=open;
}
async function teacherViewModes(){return rows('complex_teacher_views','complex_id,mode')}
const recitationTrackDefaults={
 memorization:{label:'الحفظ الجديد',enabled:true},recentReview:{label:'المراجعة الصغرى',enabled:true},
 review:{label:'المراجعة الكبرى',enabled:true}
};
function recitationOutcomeMetrics(student,current){
 const m=normalizedMetrics(current), settings=recitationTrackSettings(student.recitationTrackSettings);
 for(const k of ['memorization','recentReview','review'])if(!settings[k].enabled)m[k]=metricEmpty();
 if(!settings.review.enabled)m.reviewPlans={};
 return m;
}
const recitationTrackSettings=state=>Object.fromEntries(Object.entries(recitationTrackDefaults).map(([k,d])=>[
 k,{label:typeof state?.[k]?.label==='string'&&state[k].label.trim()?state[k].label:d.label,enabled:state?.[k]?.enabled!==false}
]));
function applyRecitationTracks(student,settings){
 const masks=recitationTrackSettings(settings);
 const named=(plan,k)=>plan&&masks[k].enabled?{...plan,trackLabel:masks[k].label}:null;
 const reviews=masks.review.enabled?(student.reviews||[]).map(plan=>({
  ...plan,planName:masks.review.label!==recitationTrackDefaults.review.label
   ?masks.review.label+((student.reviews||[]).length>1&&plan.planName?' · '+plan.planName:''):plan.planName
 } )):[];
 return {...student,memorization:named(student.memorization,'memorization'),
  recentReview:named(student.recentReview,'recentReview'),reviews,review:reviews[0]||null,recitationTrackSettings:masks};
}
async function openRecitationTrackEditor(root,circle,date){
 if(!circle||!date)throw Error('اختر الحلقة والتاريخ أولًا.');
 if(!navigator.onLine)throw Error('يتطلب تعديل الأركان اتصالًا بالإنترنت.');
 const args={p_circle_id:circle,p_date:date};
 const [day,targets]=await Promise.all([
  rpcDirect('get_day_types_guarded',args),
  rpcDirect('get_recitation_track_targets_guarded',{p_circle_id:circle})
 ]);
 const oldSettings=recitationTrackSettings(day?.recitationTracks);
 const circles=Array.isArray(targets?.circles)?targets.circles:[];
 const d=modal('أركان التسميع اليومي');
 d.innerHTML='<form><p>إعداد أركان التسميع بتاريخ '+esc(date)+'. إعدادات الاختبارات لا تتغير.</p>'+
  select('نطاق التطبيق','scope',[{id:'single',name:'الحلقة الحالية'},{id:'selected',name:'حلقات محددة'},...(targets?.allAllowed?[{id:'all',name:'كل حلقات المجمع ('+circles.length+')'}]:[])],'single')+
  '<fieldset data-track-targets hidden><legend>حدد الحلقات</legend>'+
  circles.map(x=>'<label><input type="checkbox" name="targetCircle" value="'+esc(x.id)+'" '+(x.id===circle?'checked':'')+'> '+esc(x.name||x.id)+'</label>').join('')+
  '</fieldset><div data-track-mode hidden>'+select('ما الذي تريد تعميمه؟','bulkMode',[{id:'names',name:'المسميات فقط (دون تغيير التفعيل)'},{id:'full',name:'المسميات والتفعيل'}],'names')+'</div>'+
  Object.entries(recitationTrackDefaults).map(([k,def])=>'<fieldset><legend>'+esc(def.label)+'</legend><label data-track-activation><input type="checkbox" name="'+k+'On" '+
   (oldSettings[k].enabled?'checked':'')+'> تفعيل الركن</label>'+field('اسم الركن عند المعلم',k+'Label','text',oldSettings[k].label,'required maxlength="48"')+'</fieldset>').join('')+
  '<p class="sl-help">الأسماء قابلة للتعديل بعد بدء الرصد. لا يتغير التفعيل في حلقة رُصدت حصيلتها؛ إذا تعارض التفعيل فلا يُحفظ التعميم في أي حلقة.</p><button type="submit" class="button button-primary">حفظ الأركان</button></form>';
 const form=d.querySelector('form'),scope=form.elements.scope,mode=form.elements.bulkMode;
 const sync=()=>{
  form.querySelector('[data-track-targets]').hidden=scope.value!=='selected';
  form.querySelector('[data-track-mode]').hidden=scope.value==='single';
  form.querySelectorAll('[data-track-activation]').forEach(x=>{x.hidden=scope.value!=='single'&&mode.value!=='full';x.style.display=x.hidden?'none':'';});
 };
 scope.onchange=sync;mode.onchange=sync;sync();
 submit(form,async()=>{
  const p_tracks=Object.fromEntries(Object.keys(oldSettings).map(k=>[k,{label:val(form,k+'Label').trim(),enabled:form.elements[k+'On'].checked}]));
  let count=1;
  if(scope.value==='single') await rpcDirect('set_circle_recitation_tracks_guarded',{...args,p_tracks});
  else{
   const ids=Array.from(form.querySelectorAll('[name="targetCircle"]:checked'),x=>x.value);
   if(scope.value==='selected'&&!ids.length)throw Error('اختر حلقة واحدة على الأقل.');
   const saved=await rpcDirect('set_circle_recitation_tracks_bulk_guarded',{...args,p_tracks,p_scope:scope.value,p_circle_ids:scope.value==='selected'?ids:[],p_names_only:mode.value!=='full'});
   count=saved.appliedCount;
  }
  await rpc('get_day_types_guarded',args).catch(()=>{});
  d.closest('dialog')?.close();
  msg(root,'حُفظت أركان التسميع في '+count+' من الحلقات للتاريخ المحدد. أعد فتح الجلسة لرؤية الإعداد.');
 });
}
const isNooraniCircle=c=>/النوراني[ةه]/u.test(String(c?.name||'')+' '+String(c?.circle_type||''));
const isNoorBayanCircle=c=>c?.circle_type==='حلقات التلقين'&&!isNooraniCircle(c);
const isTalaqqinPlanCircle=c=>isNooraniCircle(c)||isNoorBayanCircle(c);
const openNooraniPractice=lesson=>{
 const body=modal('القاعدة النورانية · الدروس صوتًا وصورة');
 const frame=document.createElement('iframe');
 frame.title='منهج القاعدة النورانية';
 frame.src='/noorani-practice.html?embed=1&lesson='+encodeURIComponent(Number(lesson)||1);
 frame.allow='fullscreen';frame.allowFullscreen=true;
 frame.style.cssText='display:block;width:100%;height:min(74dvh,800px);border:0';
 const fallback=document.createElement('a');
 fallback.href=frame.src;fallback.target='_blank';fallback.rel='noopener';
 fallback.textContent='فتح الدروس في صفحة مستقلة';
 body.closest('dialog').style.maxWidth='min(1080px,96vw)';body.append(fallback,frame);
};
const nooraniLevels=[{id:'good',name:'جيد'},{id:'very_good',name:'جيد جدًا'},{id:'excellent',name:'ممتاز'}];
const nooraniRatings=[...nooraniLevels,{id:'repeat',name:'يحتاج إعادة'}];
const nooraniLessons=Array.from({length:16},(_,i)=>({id:i+1,name:'الدرس '+(i+1).toLocaleString('ar-SA')}));
const nooraniReview=(lesson,plan)=>lesson<=4
 ?{unit:'lessons',count:lesson-1,label:lesson===1?'لا مراجعة قبل الدرس الأول':'جميع الدروس السابقة (١ إلى '+(lesson-1).toLocaleString('ar-SA')+')'}
 :{unit:'pages',count:lesson>=10?plan.final:plan.middle,label:(lesson>=10?plan.final:plan.middle).toLocaleString('ar-SA')+' صفحات من السابق'};
const nooraniReviewForStudent=(lesson,plan,student)=>{
 if(!student.reviewMode||student.reviewAmount==null)return nooraniReview(lesson,plan);
 const unit=student.reviewMode;
 const count=lesson===1?0:unit==='lessons'?Math.min(lesson-1,student.reviewAmount):student.reviewAmount;
 return {unit,count,label:count.toLocaleString('ar-SA')+' '+(unit==='lessons'?'دروس':'صفحات')+' وفق الخطة الخاصة'};
};
const nooraniOptional=(root,key,min,max)=>val(root,key)===''?null:nooraniInt(root,key,min,max);
const nooraniInt=(root,key,min,max)=>{
 const node=root.querySelector('[name="'+key+'"]'),value=node?.value.trim(),n=Number(value);
 if(!value||!Number.isInteger(n)||n<min||n>max)throw Error('أدخل عددًا من '+min+' إلى '+max+'.');
 return n;
};
const nooraniNumber=(label,k,v,min=1,max=50)=>'<label>'+esc(label)+'<input name="'+k+'" type="number" inputmode="numeric" min="'+min+'" max="'+max+'" step="1" value="'+esc(v??'')+'" required></label>';
async function openNooraniWorkspace(circles,initial,date=null,canManageComplex=false){
 const c=circles.filter(isNooraniCircle);
 if(!c.length)throw Error('لا توجد حلقة نورانية مسندة إلى حسابك.');
 const b=modal(date?'تسميع النورانية · '+date:'الخطة العامة · النورانية');
 b.innerHTML=(c.length>1?select('الحلقة','nooraniCircle',c,c.find(x=>x.id===initial)?.id||c[0].id):'<p>'+esc(c[0].name)+'</p>')+'<div data-noorani-workspace></div>';
 const content=b.querySelector('[data-noorani-workspace]');let epoch=0;
 async function render(notice=''){
  const sequence=++epoch, circle=b.querySelector('[name="nooraniCircle"]')?.value||c[0].id;
  content.innerHTML='<p class="sl-help" role="status">جارٍ جلب خطة النورانية…</p>';
  let state;
  try{state=await rpcDirect('get_noorani_workspace',{p_circle:circle,p_date:date})}catch(e){if(sequence===epoch)msg(content,e.message,true);return}
  if(sequence!==epoch||!content.isConnected)return;
  const plan=state.plan, students=state.students||[];
  const summary='<section class="sl-plan-builder"><h3>الخطة العامة للنورانية · ١٦ درسًا</h3><p>الدرس اليومي بالأسطر: جيد '+esc(plan.good)+'، جيد جدًا '+esc(plan.very_good)+'، ممتاز '+esc(plan.excellent)+
   '.</p><p>المراجعة: الدروس ١–٤ جميع ما سبق، ومن ٥ إلى ٩ '+esc(plan.middle)+' صفحات، ومن ١٠ إلى ١٦ '+esc(plan.final)+' صفحات.</p></section>';
  const editor=date?'':'<details><summary>تعديل الخطة الافتراضية</summary><fieldset data-noorani-plan class="sl-plan-builder"><legend>نطاق التطبيق ومقادير الدرس والمراجعة</legend>'+
   (canManageComplex?select('تطبيق الخطة على','nooraniScope',[{id:'circle',name:'الحلقة المختارة'},{id:'complex',name:'المجمع كاملًا · حلقات النورانية'}],'circle'):'<p>تنطبق التعديلات على الحلقة المسندة إلى حسابك فقط.</p>')+
   '<div class="form-grid two">'+
   nooraniNumber('جيد · أسطر','good',plan.good)+nooraniNumber('جيد جدًا · أسطر','very_good',plan.very_good)+nooraniNumber('ممتاز · أسطر','excellent',plan.excellent)+
   nooraniNumber('٥ إلى ٩ · صفحات','middle',plan.middle)+nooraniNumber('١٠ إلى ١٦ · صفحات','final',plan.final)+
   '</div><p data-noorani-plan-info>'+esc(plan.source==='circle'?'تستخدم الحلقة خطة خاصة بها.':plan.source==='complex'?'ترث الحلقة خطة المجمع.':'تستخدم الحلقة الخطة العامة للنورانية.')+'</p>'+
   '<p>الخطة البديلة للطالب ومقاديره الخاصة والحصائل السابقة لا تتغير.</p>'+button('حفظ الخطة الافتراضية','noorani-save-plan')+
   (plan.source==='circle'?button('إلغاء تخصيص الحلقة والعودة إلى الافتراضي','noorani-inherit'):'')+'</fieldset></details>';
  content.innerHTML=summary+editor+button('عرض دروس القاعدة النورانية صوتًا وصورة','noorani-lesson-library')+(date&&!state.allowed?'<p class="sl-rule-note">الجلسة مقفلة لهذا التاريخ؛ يمكن عرض الحصيلة السابقة فقط.</p>':'')+
   '<p data-noorani-status role="status">'+esc(notice)+'</p>'+
   (students.length?select('الطالب','nooraniStudent',students,content.dataset.lastStudent||students[0].id)+'<div data-noorani-student></div>':'<p>لا يوجد طلاب نشطون ضمن إسنادك في هذه الحلقة.</p>');
  action(content,content.querySelector('[data-action="noorani-lesson-library"]'),()=>openNooraniPractice(1));
  const form=content.querySelector('[data-noorani-plan]'),scopeInput=form?.querySelector('[name="nooraniScope"]');
  const planButton=form?.querySelector('[data-action="noorani-save-plan"]');
  const resetButton=form?.querySelector('[data-action="noorani-inherit"]');
  let editingPlan=plan,planToken=0;
  scopeInput?.addEventListener('change',async()=>{
   const token=++planToken,whole=scopeInput.value==='complex';
   planButton.disabled=true; if(resetButton)resetButton.hidden=whole;
   try{
    const next=whole?await rpcDirect('get_noorani_complex_plan',{p_circle:circle}):plan;
    if(token!==planToken||sequence!==epoch)return;
    editingPlan=next;
    for(const k of ['good','very_good','excellent','middle','final'])form.querySelector('[name="'+k+'"]').value=next[k];
    form.querySelector('[data-noorani-plan-info]').textContent=whole
      ?'التعديل يشمل حلقات النورانية في هذا المجمع التي لا تملك خطة خاصة.'
      :'التعديل يخص الحلقة المختارة فقط.';
    planButton.disabled=false;
   }catch(e){if(token===planToken&&sequence===epoch)msg(form,e.message,true)}
  });
  action(content,resetButton,async()=>{
   await rpcDirect('reset_noorani_circle_plan',{p_circle:circle,p_revision:plan.revision});
   if(sequence===epoch)await render('عادت الحلقة إلى الخطة الافتراضية الموروثة.');
  });
  action(content,form?.querySelector('[data-action="noorani-save-plan"]'),async()=>{
   const [good,vg,ex,mid,fin]=['good','very_good','excellent','middle','final'].map(k=>nooraniInt(form,k,1,50));
   if(good>vg||vg>ex)throw Error('لا يجوز أن ينقص مقدار الأسطر في المستوى الأعلى.');
   const whole=scopeInput?.value==='complex';
   await rpcDirect(whole?'save_noorani_complex_plan':'save_noorani_circle_plan',{p_circle:circle,p_revision:editingPlan.revision,p_good:good,p_very_good:vg,p_excellent:ex,p_middle:mid,p_final:fin});
   if(sequence===epoch)await render(whole?'حُفظت الخطة الافتراضية لمجمع النورانية.':'حُفظت الخطة الخاصة بهذه الحلقة.');
  });
  const picker=content.querySelector('[name="nooraniStudent"]'), panel=content.querySelector('[data-noorani-student]');
  if(!picker)return;
  if(!picker.value)picker.value=students[0].id;
  const showStudent=()=>{
   const st=students.find(x=>x.id===picker.value);if(!st){panel.innerHTML='';return}
   content.dataset.lastStudent=st.id;
   const place='<fieldset class="sl-plan-builder" data-noorani-position><legend>موضع الطالب ومستواه</legend><div class="form-grid two">'+
    select('المستوى','nooraniLevel',nooraniLevels,st.level)+select('الدرس الحالي','nooraniLesson',nooraniLessons,st.lesson)+'</div>'+
    '<details'+(st.linesOverride!=null||st.reviewMode?' open':'')+'><summary>تخصيص خطة الطالب</summary><p>اترك المقادير الخاصة فارغة إذا أردت إرجاع الطالب إلى افتراضي الحلقة أو المجمع.</p><div class="form-grid two">'+
    nooraniNumber('أسطر خاصة بالطالب (اختياري)','linesOverride',st.linesOverride).replace(' required','')+
    select('وحدة مراجعة خاصة','reviewOverride',[{id:'lessons',name:'دروس'},{id:'pages',name:'صفحات'}],st.reviewMode,'حسب الخطة الافتراضية')+
    nooraniNumber('مقدار المراجعة الخاصة (اختياري)','reviewAmount',st.reviewAmount,0).replace(' required','')+'</div></details>'+
    button('حفظ مستوى الطالب وموضعه','noorani-save-position')+'</fieldset>';
   const savePlace=()=>{
    const el=panel.querySelector('[data-noorani-position]');
    action(panel,el?.querySelector('[data-action="noorani-save-position"]'),async()=>{
     const level=val(el,'nooraniLevel'),lesson=Number(val(el,'nooraniLesson'));
     if(!nooraniLevels.some(x=>x.id===level)||lesson<1||lesson>16)throw Error('اختر المستوى والدرس أولًا.');
     const unit=val(el,'reviewOverride')||null,amount=nooraniOptional(el,'reviewAmount',0,50);
     if((unit===null)!==(amount===null))throw Error('لتخصيص المراجعة، اختر الوحدة والمقدار معًا.');
     await rpcDirect('save_noorani_student_settings',{p_circle:circle,p_student:st.id,p_level:level,p_lesson:lesson,p_revision:st.revision,
       p_lines:nooraniOptional(el,'linesOverride',1,50),p_review_unit:unit,p_review_count:amount});
     if(sequence===epoch)await render('حُفظ مستوى الطالب وموضعه.');
    });
   };
   if(!date){panel.innerHTML=place;savePlace();return}
   const prev=st.daily, lesson=prev?.lesson||st.lesson, target=prev?.target||st.linesOverride||plan[st.level];
   if(!lesson||!target){
    panel.innerHTML='<p>حدد مستوى الطالب ودرسه قبل تسجيل أول تسميع.</p>'+(state.allowed?place:'');savePlace();return;
   }
   if(!state.allowed){
    panel.innerHTML=prev?'<p>الدرس '+esc(lesson)+' · الأسطر المسمّعة '+esc(prev.lines)+' · المراجعة '+esc(prev.count)+' '+(prev.unit==='pages'?'صفحات':'دروس')+' · '+esc(nooraniRatings.find(x=>x.id===prev.rating)?.name||'')+'</p>':'<p>لا توجد حصيلة مسجلة لهذا اليوم.</p>';
    return;
   }
   const review=nooraniReviewForStudent(lesson,plan,st);
   panel.innerHTML='<fieldset class="sl-plan-builder" data-noorani-recitation><legend>حصيلة التسميع · الدرس '+esc(lesson)+'</legend>'+
    '<p>مقدار الدرس: '+esc(target)+' أسطر. '+(prev?'المراجعة المحفوظة تُعرض أدناه.':'المراجعة المقترحة: '+esc(review.label)+'.')+'</p><div class="form-grid two">'+
    nooraniNumber('الأسطر التي سُمّعت','lines',prev?.lines??target,0)+
    select('وحدة المراجعة','unit',[{id:'lessons',name:'دروس'},{id:'pages',name:'صفحات'}],prev?.unit||review.unit)+
    nooraniNumber('المقدار الذي سُمّع في المراجعة','count',prev?.count??review.count,0)+
    select('التقدير','rating',nooraniRatings,prev?.rating)+'</div>'+
    '<p class="sl-help">أدخل ما سُمّع بالفعل. في الدرس الأول لا مراجعة.</p>'+button('فتح الدرس صوتًا وصورة','noorani-open-lesson')+
    button('حفظ حصيلة النورانية','noorani-save-recitation')+'</fieldset>'+
    (prev?'':'<details><summary>تعديل مستوى الطالب أو نقله إلى درس آخر</summary>'+place+'</details>');
   savePlace();
   const f=panel.querySelector('[data-noorani-recitation]'), unit=f.querySelector('[name="unit"]'),count=f.querySelector('[name="count"]');
   const updateBound=reset=>{
    const max=unit.value==='lessons'?lesson-1:lesson===1?0:50;
    count.max=String(max);
    if(reset)count.value=String(unit.value===review.unit?review.count:0);
   };
   updateBound(false);unit.addEventListener('change',()=>updateBound(true));
   action(panel,f.querySelector('[data-action="noorani-open-lesson"]'),()=>openNooraniPractice(lesson));
   action(panel,f.querySelector('[data-action="noorani-save-recitation"]'),async()=>{
    const rating=val(f,'rating');if(!nooraniRatings.some(x=>x.id===rating)||!['pages','lessons'].includes(unit.value))throw Error('اختر التقدير ووحدة المراجعة.');
    await rpcDirect('save_noorani_recitation',{p_circle:circle,p_student:st.id,p_date:date,p_lesson:lesson,
     p_lines:nooraniInt(f,'lines',0,50),p_unit:unit.value,p_count:nooraniInt(f,'count',0,Number(count.max)),p_rating:rating,
     p_revision:prev?.revision||0,p_plan_revision:plan.revision,p_position_revision:st.revision});
    if(sequence===epoch)await render('حُفظت حصيلة النورانية لهذا اليوم.');
   });
  };
  picker.addEventListener('change',showStudent);showStudent();
 }
 b.querySelector('[name="nooraniCircle"]')?.addEventListener('change',()=>{delete content.dataset.lastStudent;void render()});
 await render();
}

async function outcomesPage(root){
 const liveSessionOpenedAt=performance.now();
 const [l,a]=await Promise.all([lookups(),access()]);
 const canEditRecitationTracks=a?.roles?.some(role=>['admin','manager','supervisor'].includes(role));
 const freeLiveDemoEnabled=a?.roles?.some(role=>['admin','manager','supervisor','teacher'].includes(role))===true;
 const nooraniCircles=l.circles.filter(isNooraniCircle);
 const activeUserId=await window.SanabilOffline?.userId?.().catch(()=>null)||(await sb().auth.getSession()).data?.session?.user?.id||'anonymous';
 const activeSessionKey='sanabil_outcome_active_v2:'+activeUserId;
 const selectedCircleKey='sanabil_outcome_selected_circle_v1:'+activeUserId;
 const circleCounts=new Map();
 try{const members=await rows('students','circle_id',{active:true});for(const st of members)circleCounts.set(st.circle_id,(circleCounts.get(st.circle_id)||0)+1)}catch(e){console.warn('تعذر عد طلاب الحلقات',e)}
 const circleChoices=l.circles.map(c=>({...c,name:c.name+(circleCounts.has(c.id)?' · '+circleCounts.get(c.id)+' طالبًا':' · لا يوجد طلاب')}));
 const selectedSaved=localStorage.getItem(selectedCircleKey);
 const selectedDefault=l.circles.find(c=>c.id===selectedSaved)||l.circles.find(c=>(circleCounts.get(c.id)||0)>0)||l.circles[0];
 root.innerHTML=`<section class="sl-session-head"><div><span class="sl-kicker">جلسة الحلقة اليومية</span><h2>التحضير والحصيلة</h2><p>حضّر الطلاب جماعيًا، ثم قيّم كل مسار على حدة. إذا تعددت المراجعات الكبرى فلكل خطة تقدير مستقل وترحيل مستقل.</p></div></section><div class="sl-toolbar sl-session-filter">${select('الحلقة','circle',circleChoices,selectedDefault?.id||'')}${field('التاريخ','date','date',today())}${button('فتح جلسة اليوم','load')}${nooraniCircles.length?button('تسميع النورانية','noorani-session'):''}${canEditRecitationTracks?button('أركان التسميع اليومي','edit-recitation-tracks'):''}${button('تحديث البيانات المحلية','prepare-offline')}${freeLiveDemoEnabled?button('التسميع المرئي','free-live-demo'):''}</div><div class="sl-data"></div>`;
 // Restore an active visual-recitation invitation after returning from WhatsApp,
 // even if Android rebuilt the daily outcomes page or reloaded the PWA tab.
 if(freeLiveDemoEnabled&&window.SanabilFreeLive?.restore){
  const restoredButton=root.querySelector('[data-action="free-live-demo"]');
  if(restoredButton)restoredButton.disabled=true;
  window.SanabilFreeLive.restore(root).then(restored=>{
   if(restored){
    const selected=root.querySelector('[name="circle"]')?.value;
    if(selected)localStorage.setItem(selectedCircleKey,selected);
   }
  }).catch(e=>{
   if(root.isConnected)msg(root,'يمكن إعادة فتح التسميع المرئي: '+(e?.message||'تعذرت استعادة الرابط.'),true);
  }).finally(()=>{if(restoredButton?.isConnected)restoredButton.disabled=false});
 }
 action(root,root.querySelector('[data-action="free-live-demo"]'),async()=>{
   const circle=val(root,'circle');
   if(!circle)throw Error('اختر الحلقة قبل بدء التجربة.');
   if(!window.SanabilFreeLive)throw Error('لم تُحمّل وحدة التسميع المجانية. أعد تحديث الصفحة.');
   await window.SanabilFreeLive.open(root,{circleId:circle});
 });
 action(root,root.querySelector('[data-action="prepare-offline"]'),async()=>{
  if(!navigator.onLine)throw Error('التحديث اليدوي يحتاج اتصالًا بالإنترنت. يمكن متابعة العمل بالبيانات المحفوظة سابقًا.');
  const circle=val(root,'circle'),date=val(root,'date');if(!circle||!date)throw Error('اختر الحلقة والتاريخ.');
  const report=await autoPrepareSanabilOffline({manualCircle:circle,anchor:date,force:true});
  if(report.busy)throw Error('يجري الآن تجهيز الحلقات تلقائيًا؛ انتظر اكتمال التحديث.');
  if(!report.complete)throw Error('تم تحديث '+report.loaded+' من '+report.total+' مجموعة. احتفظ بالإنترنت لاستكمال تجهيز بقية الأيام.');
  msg(root,'بيانات الحلقة متاحة محليًا لهذه الأيام الثمانية. يحدثها التطبيق تلقائيًا عندما يتوفر الإنترنت.');
 });
 const noorTrigger=root.querySelector('[data-action="noorani-session"]');
 if(noorTrigger){
   const filter=root.querySelector('[name="circle"]');
   const show=()=>{noorTrigger.hidden=!nooraniCircles.some(c=>c.id===filter.value)};
   filter.addEventListener('change',show);root.querySelector('[data-action="load"]')?.addEventListener('click',show);show();
   action(root,noorTrigger,()=>{
     const circle=val(root,'circle'),date=val(root,'date');
     if(!date||!nooraniCircles.some(c=>c.id===circle))throw Error('اختر حلقة نورانية وتاريخ التسميع.');
     return openNooraniWorkspace(nooraniCircles.filter(c=>c.id===circle),circle,date);
   });
 }
 action(root,root.querySelector('[data-action="edit-recitation-tracks"]'),()=>openRecitationTrackEditor(root,val(root,'circle'),val(root,'date')));
 action(root,root.querySelector('[data-action="load"]'),async()=>{
  const circle=val(root,'circle'),date=val(root,'date');if(!circle||!date)throw Error('اختر الحلقة والتاريخ');
  localStorage.setItem(selectedCircleKey,circle);
  if(navigator.onLine)scheduleSanabilOfflineRefresh();
  // Each data RPC enforces its own server-side scope. Do not render until access resolves.
  const circleMeta=l.circles.find(x=>x.id===circle);
  if(isNooraniCircle(circleMeta)){
    const box=root.querySelector('.sl-data');
    box.innerHTML='<section class="sl-session-head"><div><span class="sl-kicker">حلقات التلقين</span><h3>القاعدة النورانية · '+esc(circleMeta.name)+'</h3>'+
      '<p>تسميع الدرس بالأسطر، والمراجعة بالدروس أو الصفحات.</p></div>'+button('فتح سجل تسميع النورانية','noorani-open-current')+'</section>';
    action(box,box.querySelector('[data-action="noorani-open-current"]'),()=>openNooraniWorkspace([circleMeta],circle,date));
    return openNooraniWorkspace([circleMeta],circle,date);
  }
  const [sessionInfo,{dayData,familyRequests,assignments,absences},planEditPolicy]=await Promise.all([
   measure('session:permission',async()=>{
    const info=await rpc('circle_session_access',{p_circle_id:circle,p_date:date});
    if(navigator.onLine)return info;
    const local=localSessionAllowed(info,date);return {...info,allowed:local.allowed,reason:local.reason||info?.reason};
   }),
   measure('session:data',()=>loadCircleSessionData(circle,date,circleMeta?.circle_type==='حلقات التلقين')),
   rpcDirect('get_complex_teacher_plan_permission',{p_complex_id:circleMeta?.complex_id})
    .catch(error=>{console.warn('تعذر قراءة صلاحية تعديل المقرر',error);return null})
  ]);
  const showCounters=planEditPolicy?.showCounters!==false;
  const readOnly=!sessionInfo?.allowed;
  const allowRangeEdit=!readOnly && (
   a.roles?.some(role=>['admin','manager','supervisor'].includes(role)) ||
   planEditPolicy?.allowTeacherEdit===true);
  if(!readOnly)localStorage.setItem(activeSessionKey,JSON.stringify({circle,date,openedAt:new Date().toISOString()}));
  let studentSearchText='';
  const reloadDay=()=>root.querySelector('[data-action="load"]')?.click();
  const activeKind=id=>effectiveDayKind(dayData,id);
  const absenceNote=(kind)=>kind==='holiday'?'إجازة: لا تسجل حصيلة أو غياب، ولا يحاسب الطالب على هذا اليوم.':
    kind==='unaccounted'?'غير محتسب: خارج الأيام التعليمية، ولا تسجل له حصيلة.':
    kind==='test'?'يوم اختبار مستقل: لا يوجد حفظ جديد؛ تُرصد المراجعات الصغرى والكبرى فقط.':'';
  const addDayToolbar=box=>mountDayKindToolbar(root,box,{
    circle,date,studentCount:0,dayData,reload:reloadDay,
    hasDrafts:()=>!!box.querySelector('[data-save-status][data-saved="draft"],[data-save-status][data-saved="queued"]')
  });
  if(circleMeta?.circle_type==='حلقات التلقين'){
    if(date!==today()){
      const box=root.querySelector('.sl-data');
      const [all,previous]=await Promise.all([
        rpc('get_talaqqin_dashboard',{}),
        result(sb().from('talaqqin_assessments')
          .select('student_id,lesson_no,rating,notes,assessed_on')
          .eq('circle_id',circle).eq('assessed_on',date).order('created_at',{ascending:false}).limit(150))
      ]);
      const students=(all||[]).filter(x=>x.circleId===circle);
      const latest=new Map();for(const a of previous)if(!latest.has(a.student_id))latest.set(a.student_id,a);
      const found=students.filter(x=>latest.has(x.studentId));
      box.innerHTML='<section class="sl-session-head"><div><h3>تصحيح حصائل التلقين ليوم '+esc(date)+'</h3>'
        +'<p>يمكن فتح السجل السابق وتعديل التقدير أو الملاحظة، دون إنشاء درس جديد أو تغيير تاريخ الحصيلة.</p></div></section>'
        +(found.length?'<div class="sl-student-grid">'+found.map((r,i)=>{
          const a=latest.get(r.studentId);
          return '<article class="sl-student-card"><h3>'+esc(r.fullName)+'</h3><p>الدرس رقم '+esc(a.lesson_no)+' · التقدير: '+esc(a.rating)+'</p>'
            +button('تعديل الحصيلة السابقة','tl-old-'+i)+'</article>';
        }).join('')+'</div>':'<p class="sl-message">لم تُحفظ حصائل تلقين لهذا التاريخ ضمن الحلقة المختارة.</p>');
      installOutcomeStudentSearch(box,found.map(r=>r.fullName),studentSearchText,value=>{studentSearchText=value},found.map(r=>r.studentId));
      addDayToolbar(box);
      attachStudentDayKindControls(box,found,dayData,{circle,date,reload:reloadDay});
      found.forEach((r,i)=>action(box,box.querySelector('[data-action="tl-old-'+i+'"]'),
        ()=>showTalaqqinAssessmentHistory(box,r,async()=>{
          const a=await result(sb().from('talaqqin_assessments')
            .select('rating,lesson_no').eq('student_id',r.studentId)
            .eq('assessed_on',date).order('created_at',{ascending:false}).limit(1));
          const card=box.querySelector('[data-action="tl-old-'+i+'"]')?.closest('.sl-student-card');
          if(card&&a[0])card.querySelector('p').textContent='الدرس رقم '+a[0].lesson_no+' · التقدير: '+a[0].rating;
        },date)));
      return;
    }
    const box=root.querySelector('.sl-data');
    // Unsaved grades and notes remain intact when another student is saved or attendance refreshes.
    const talaqqinDrafts=new Map(),attendanceDrafts=new Map();
    const renderTalaqqin=async()=>{
      const [all,attRows,assessments]=await Promise.all([
        rpc('get_talaqqin_dashboard',{}),
        result(sb().from('student_attendance').select('student_id,status,note,absence_reason').eq('circle_id',circle).eq('date_key',date)),
        result(sb().from('talaqqin_assessments').select('id,student_id,lesson_no,custom_lesson_id,rating,notes,assessed_on,created_at,updated_at').eq('circle_id',circle).eq('assessed_on',date).order('created_at',{ascending:false}).limit(250))
      ]);
      const items=(all||[]).filter(x=>x.circleId===circle),attMap=new Map((attRows||[]).map(x=>[x.student_id,x]));
      const assessmentMap=new Map();
      for(const a of assessments||[])if(!assessmentMap.has(a.student_id))assessmentMap.set(a.student_id,a);
      const storedLessonIds=[...new Set([...assessmentMap.values()].map(a=>a.lesson_no).filter(Boolean))];
      const storedLessons=storedLessonIds.length?await result(sb().from('talaqqin_lessons').select('lesson_no,lesson_title').in('lesson_no',storedLessonIds)):[];
      const storedTitles=new Map(storedLessons.map(a=>[a.lesson_no,a.lesson_title]));
      const states=items.map(r=>({status:attendanceDrafts.get(r.studentId)?.status??attMap.get(r.studentId)?.status??'',note:attendanceDrafts.get(r.studentId)?.note??attMap.get(r.studentId)?.note??'',absenceReason:attendanceDrafts.get(r.studentId)?.absenceReason??attMap.get(r.studentId)?.absence_reason??''}));
      const attChoices=(i,current)=>Object.entries(attendanceAr).map(([id,name])=>'<button type="button" class="sl-choice sl-att-choice '+(current===id?'active':'')+'" data-tl-att="'+i+'" data-tl-att-value="'+esc(id)+'">'+esc(name)+'</button>').join('');
      const summary=()=>{const m={present:0,late:0,excused:0,absent:0,unset:0};states.forEach((x,i)=>{if(!needsDayAttendance(activeKind(items[i].studentId)))return;x.status&&m[x.status]!==undefined?m[x.status]++:m.unset++});return '<span>حاضر <b>'+m.present+'</b></span><span>متأخر <b>'+m.late+'</b></span><span>مستأذن <b>'+m.excused+'</b></span><span>غائب <b>'+m.absent+'</b></span>'+(m.unset?'<span class="warn">غير محضر <b>'+m.unset+'</b></span>':'')};
      box.innerHTML='<section class="sl-session-head"><div><span class="sl-kicker">حلقات التلقين</span><h3>جلسة التلقين اليومية</h3><p>اختر تقدير درس نور البيان أمام اسم الطالب، ثم احفظ حصيلته مباشرة. إدارة الخطط والدروس الخاصة من صفحة الخطط.</p></div></section>'+
       '<div class="sl-bulkbar"><div><b>التحضير الجماعي</b><small>حدد الجميع حاضرين ثم عدّل حالات الغياب والتأخر والاستئذان.</small></div><div class="sl-bulk-actions">'+button('الجميع حاضر','tl-all-present')+button('حفظ التحضير','tl-save-attendance')+'</div></div><div class="sl-att-summary">'+summary()+'</div>'+
       (items.length?'<div class="sl-student-grid">'+items.map((r,i)=>{
        const ll=r.lesson||{},saved=assessmentMap.get(r.studentId),draft=talaqqinDrafts.get(r.studentId)||{},chosen=draft.rating??saved?.rating??'',placed=!!r.placementSet,pg=ll.pageFrom?('صفحة '+ll.pageFrom+(ll.pageTo!==ll.pageFrom?'–'+ll.pageTo:'')):(placed?'القراءة من المصحف':'—'),isCustom=r.lessonSource==='custom',blocked=['absent','excused'].includes(states[i].status),mismatch=!!(saved&&!isCustom&&placed&&!r.completed&&talaqqinRank(r.currentLessonNo)<talaqqinRank(saved.lesson_no)),savedTitle=saved?(storedTitles.get(saved.lesson_no)||(saved.custom_lesson_id?'الدرس الخاص':'الدرس رقم '+saved.lesson_no)):'',advanced=!!(saved&&!isCustom&&talaqqinRank(r.currentLessonNo)>talaqqinRank(saved.lesson_no));
        return '<article class="sl-student-card" data-tl-card="'+i+'"><header><div class="sl-student-no">'+(i+1)+'</div><div><h3>'+esc(r.fullName)+'</h3><small>منهج نور البيان</small></div></header>'+
         '<div class="sl-att-grid">'+attChoices(i,states[i].status)+'</div>'+
         '<label class="sl-absence-reason" '+(states[i].status==='absent'?'':'hidden')+'>نوع الغياب<select data-tl-absence-reason="'+i+'"><option value="">اختر نوع الغياب</option><option value="excused" '+(states[i].absenceReason==='excused'?'selected':'')+'>غياب بعذر</option><option value="unexcused" '+(states[i].absenceReason==='unexcused'?'selected':'')+'>غياب بدون عذر</option></select></label>'+
         '<label class="sl-note">ملاحظة الحضور<input data-tl-note="'+i+'" value="'+esc(states[i].note)+'" placeholder="ملاحظة اختيارية"></label>'+
         '<section class="sl-track"><div class="sl-track-head"><div><b>'+(saved?'الدرس الذي سُمِّع في هذا التاريخ':isCustom?'درس خاص':'الدرس الحالي')+'</b><span>'+esc(saved?savedTitle:(r.completed?'أتم المنهج':(!placed?'لم يحدد موضع البداية':(ll.title||'—'))))+'</span></div></div>'+
          (advanced?'<p class="sl-help"><b>الدرس التالي بعد الحصيلة:</b> '+esc(ll.title||('رقم '+r.currentLessonNo))+'</p>':'')+
          (placed&&!isCustom&&r.lessonDailyHoldUntil?'<p class="sl-help" role="status"><b>تمديد الدرس بالأيام:</b> أُضيف '+esc(r.lessonDailyExtraDays||0)+' يومًا؛ تاريخ انتهاء التمديد '+esc(r.lessonDailyHoldUntil)+'. لا يُرحّل الطالب قبل نهاية المدة، ويمكن تكرار التمديد.</p>':'')+
         '<p class="sl-help">'+(placed?(esc(ll.unitName||'')+' · '+esc(pg)):'حدد موضع بداية الطالب من زر «تحديد موضع البداية» قبل التقييم.')+'</p>'+
         (blocked?'<p class="sl-absence-note">الطالب '+(states[i].status==='absent'?'غائب':'مستأذن')+'؛ لا يسجل له تقييم درس اليوم.</p>':'')+
         (mismatch?'<p class="sl-absence-note" role="alert">تنبيه: حصيلة اليوم محفوظة لدرس «'+esc(storedTitles.get(saved.lesson_no)||('رقم '+saved.lesson_no))+'»، بينما موضع الطالب الحالي «'+esc(ll.title||('رقم '+r.currentLessonNo))+'». يجب تصحيح ارتباط الحصيلة بالدرس قبل التقدير والمشاركة.</p>':'')+
          '<section class="sl-tl-outcome"><div class="sl-tl-outcome-heading"><b>تقدير درس اليوم</b><small>'+(saved?'محفوظ · يمكن تعديل التقدير وإعادة الحفظ':(['absent','excused'].includes(states[i].status)?'لا يُقيّم الطالب الغائب أو المستأذن':'اختر التقدير المناسب'))+'</small></div>'+
         '<div class="sl-tl-grade-grid" role="group" aria-label="تقدير درس '+esc(r.fullName)+'">'+
         [{value:'ممتاز',label:'ممتاز'},{value:'جيد جدًا',label:'جيد جدًا'},{value:'جيد',label:'جيد'},
          {value:'يحتاج إعادة',label:'يحتاج إعادة'},{value:'لم يسمع',label:'لم يسمع / لم يقع الدرس'}]
         .map(g=>'<button type="button" class="sl-choice sl-tl-grade '+(chosen===g.value?'active':'')+'" data-tl-grade-student="'+i+'" data-tl-grade-value="'+esc(g.value)+'" aria-pressed="'+(chosen===g.value)+'" '+(!saved&&(readOnly||blocked||!placed||r.completed)?'disabled':'')+'>'+esc(g.label)+'</button>').join('')+
         '</div>'+
         '<label class="sl-tl-notes">ملاحظة المعلم (اختيارية)<textarea data-tl-assessment-note="'+i+'" rows="2" placeholder="ملاحظة تربوية مختصرة" '+(!saved&&(readOnly||blocked||!placed||r.completed)?'disabled':'')+'>'+esc(draft.notes??saved?.notes??'')+'</textarea></label>'+
         '<div class="sl-tl-primary-actions"><button type="button" class="button button-primary" data-action="tl-save-'+i+'" '+(!saved&&(readOnly||blocked||!placed||r.completed)?'disabled':'')+'>'+(saved?'تحديث الحصيلة':'حفظ الحصيلة')+'</button>'+
         '<button type="button" class="button button-soft" data-action="tl-card-'+i+'" '+(!saved&&!['absent','excused','late'].includes(attMap.get(r.studentId)?.status)?'disabled':'')+'>مشاركة الحصيلة</button>'+(mismatch?button('تصحيح درس الحصيلة','tl-correct-lesson-'+i):'')+'</div>'+
         '</section>'+
         '<div class="sl-card-actions sl-tl-tools">'+
           (placed&&!r.completed&&ll.pageFrom?button('معاينة الدرس','to-open-'+i):'')+
           button(placed?'تعديل الموضع':'تحديد موضع البداية','to-place-'+i)
           +(placed&&!r.completed&&!isCustom?button('تمديد الدرس بالأيام','to-extend-'+i):'')
           +button('سجل الحصائل السابقة','tl-history-'+i)+button('ملخص الأسبوع','tl-weekly-'+i)+button('ترشيح للاختبار','tl-nominate-'+i)+
         '</div>'+
         (placed&&!r.completed?'<details class="sl-tl-more"><summary>تدريب تفاعلي</summary><div class="sl-card-actions">'+button('فتح التدريب','to-media-'+i)+'</div></details>':'')+
         '</section></article>'
       }).join('')+'</div>':'<p class="sl-message">لا يوجد طلاب نشطون مسندون إلى حلقة التلقين حاليًا.</p>');
      showFamilyExcuses(box,familyRequests);
      addDayToolbar(box);
      attachStudentDayKindControls(box,items,dayData,{circle,date,reload:reloadDay,hasDrafts:()=>talaqqinDrafts.size>0||attendanceDrafts.size>0});
      installOutcomeStudentSearch(box,items.map(r=>r.fullName),studentSearchText,value=>{studentSearchText=value},items.map(r=>r.studentId));

      items.forEach((r,i)=>{
        const kind=activeKind(r.studentId),card=box.querySelector('[data-tl-card="'+i+'"]');
        if(!card||kind==='study')return;
        const grade=card.querySelector('.sl-tl-outcome'),tools=card.querySelector('.sl-tl-tools'),preview=card.querySelector('.sl-tl-more');
        if(grade)grade.hidden=true;if(tools)tools.hidden=true;if(preview)preview.hidden=true;
        const note=document.createElement('p');note.className='sl-day-kind-notice';note.textContent=absenceNote(kind);
        card.querySelector('.sl-att-grid')?.before(note);
        if(!needsDayAttendance(kind)){
          const attend=card.querySelector('.sl-att-grid'),attNote=card.querySelector('[data-tl-note]')?.closest('label');
          if(attend)attend.hidden=true;if(attNote)attNote.hidden=true;
        }
      });
      box.querySelectorAll('[data-tl-absence-reason]').forEach(el=>el.addEventListener('change',()=>{
        const i=Number(el.dataset.tlAbsenceReason),r=items[i];if(!r)return;
        attendanceDrafts.set(r.studentId,{...attendanceDrafts.get(r.studentId),status:states[i].status,
          absenceReason:el.value});
      }));
      box.querySelectorAll('[data-tl-note]').forEach(input=>input.addEventListener('input',()=>{
        const i=Number(input.dataset.tlNote),r=items[i];if(!r)return;
        states[i].note=input.value;
        attendanceDrafts.set(r.studentId,{...attendanceDrafts.get(r.studentId),status:states[i].status,note:input.value});
      }));
      if(readOnly)box.querySelectorAll('[data-tl-att],[data-tl-note],[data-tl-absence-reason],[data-action="tl-all-present"],[data-action="tl-save-attendance"]').forEach(el=>el.disabled=true);
      const refreshSummary=()=>{const el=box.querySelector('.sl-att-summary');if(el)el.innerHTML=summary();items.forEach((r,i)=>{const reason=box.querySelector('[data-tl-absence-reason="'+i+'"]')?.closest('label');if(reason)reason.hidden=states[i].status!=='absent'||!needsDayAttendance(activeKind(r.studentId));const absent=['absent','excused'].includes(states[i].status),locked=!assessmentMap.has(r.studentId)&&(readOnly||absent||!r.placementSet||r.completed);const note=box.querySelector('[data-tl-note="'+i+'"]')?.closest('label');if(note)note.hidden=!['late','absent','excused'].includes(states[i].status);box.querySelectorAll('[data-tl-grade-student="'+i+'"]').forEach(b=>b.disabled=locked);const save=box.querySelector('[data-action="tl-save-'+i+'"]');if(save)save.disabled=locked;const textarea=box.querySelector('[data-tl-assessment-note="'+i+'"]');if(textarea)textarea.disabled=locked})};refreshSummary();
      box.querySelectorAll('[data-tl-att]').forEach(b=>b.onclick=()=>{if(readOnly)return;const i=Number(b.dataset.tlAtt);states[i].status=b.dataset.tlAttValue;attendanceDrafts.set(items[i].studentId,{...attendanceDrafts.get(items[i].studentId),status:states[i].status,note:box.querySelector('[data-tl-note="'+i+'"]')?.value||states[i].note,absenceReason:box.querySelector('[data-tl-absence-reason="'+i+'"]')?.value||null});box.querySelectorAll('[data-tl-att="'+i+'"]').forEach(x=>x.classList.toggle('active',x.dataset.tlAttValue===states[i].status));refreshSummary()});
      action(box,box.querySelector('[data-action="tl-all-present"]'),()=>{if(readOnly)throw Error('هذه الجلسة للعرض فقط.');states.forEach((x,i)=>{if(!needsDayAttendance(activeKind(items[i].studentId)))return;x.status='present';attendanceDrafts.set(items[i].studentId,{status:'present',note:box.querySelector('[data-tl-note="'+i+'"]')?.value||''});box.querySelectorAll('[data-tl-att="'+i+'"]').forEach(b=>b.classList.toggle('active',b.dataset.tlAttValue==='present'))});refreshSummary();msg(box,'تم تحديد الجميع حاضرين؛ عدّل حالات الاستثناء ثم احفظ التحضير.')});
      action(box,box.querySelector('[data-action="tl-save-attendance"]'),async()=>{
        const miss=states.findIndex((x,i)=>needsDayAttendance(activeKind(items[i].studentId))&&!x.status);
        if(miss>=0)throw Error('لم يتم تحضير الطالب: '+items[miss].fullName);
        const missedReason=states.findIndex((x,i)=>needsDayAttendance(activeKind(items[i].studentId))&&x.status==='absent'&&!box.querySelector('[data-tl-absence-reason="'+i+'"]')?.value);
        if(missedReason>=0)throw Error('حدد نوع غياب الطالب: '+items[missedReason].fullName);
        const payload=items.filter(r=>needsDayAttendance(activeKind(r.studentId))).map(r=>{
          const i=items.indexOf(r);return {studentId:r.studentId,status:states[i].status,
          note:box.querySelector('[data-tl-note="'+i+'"]')?.value.trim()||null,
          absenceReason:states[i].status==='absent'?(box.querySelector('[data-tl-absence-reason="'+i+'"]')?.value||''):null};
        });
        if(!payload.length){msg(box,'لا يوجد تحضير لتسجيله في يوم إجازة أو غير محتسب.');return}
        await ensureCircleSession(circle,date,true);const rr=await rpcOffline('save_student_attendance_guarded',{p_circle_id:circle,p_date:date,p_rows:payload},'تحضير حلقة التلقين');
        msg(box,rr.queued?'حُفظ التحضير محليًا وسيتم إرساله تلقائيًا فور عودة الاتصال.':'تم حفظ تحضير '+rr.saved+' طالبًا.');if(!rr.queued){attendanceDrafts.clear();await renderTalaqqin();}
      });
      items.forEach((r,i)=>{
        const nomination=box.querySelector('[data-action="tl-nominate-'+i+'"]');
        if(nomination)action(box,nomination,async()=>{const panel=modal('ترشيح الطالب '+r.fullName+' للاختبار');await requestPanel(panel,{studentId:r.studentId,onCreated:()=>msg(box,'تم تسجيل ترشيح '+r.fullName+' للاختبار وسيصل لمشرف المجمع في سنابل الوحي.')})});
        const ll=r.lesson||{},savedStatus=attMap.get(r.studentId)?.status||'';
        const draftFor=()=>talaqqinDrafts.get(r.studentId)||{};
        const updateDraft=patch=>talaqqinDrafts.set(r.studentId,{...draftFor(),...patch});
        const selectedGrade=()=>draftFor().rating??assessmentMap.get(r.studentId)?.rating??'';
        const syncGradeButtons=()=>{
          const current=selectedGrade(),absent=['absent','excused'].includes(states[i].status);
          const locked=!assessmentMap.has(r.studentId)&&(readOnly||absent||!r.placementSet||r.completed);
          box.querySelectorAll('[data-tl-grade-student="'+i+'"]').forEach(b=>{
            b.classList.toggle('active',b.dataset.tlGradeValue===current);
            b.setAttribute('aria-pressed',String(b.dataset.tlGradeValue===current));
            b.disabled=locked;
          });
          const ta=box.querySelector('[data-tl-assessment-note="'+i+'"]');if(ta)ta.disabled=locked;
          const save=box.querySelector('[data-action="tl-save-'+i+'"]');if(save)save.disabled=locked;
        };
        box.querySelectorAll('[data-tl-grade-student="'+i+'"]').forEach(b=>b.onclick=()=>{
          updateDraft({rating:b.dataset.tlGradeValue});syncGradeButtons();
        });
        const noteBox=box.querySelector('[data-tl-assessment-note="'+i+'"]');
        if(noteBox)noteBox.addEventListener('input',()=>updateDraft({notes:noteBox.value}));
        const ensureReady=()=>{
          if(activeKind(r.studentId)!=='study')throw Error('لا يُقيَّم درس جديد إلا في يوم دراسي.');
          if(readOnly)throw Error('جلسة اليوم خارج وقت الحفظ المسموح.');
          if(!r.placementSet||r.completed)throw Error('حدد موضع الطالب أو تأكد من أن المنهج لم يكتمل.');
          if(!savedStatus||savedStatus!==states[i].status)throw Error('احفظ حضور هذا الطالب أولًا قبل تقييم درسه.');
          if(['absent','excused'].includes(savedStatus))throw Error('لا يسجل تقييم لطالب غائب أو مستأذن.');
        };
        const save=box.querySelector('[data-action="tl-save-'+i+'"]');
        if(save)action(box,save,async()=>{
          const realSaveStarted=performance.now();
          const rating=selectedGrade(),notes=noteBox?.value.trim()||null,saved=assessmentMap.get(r.studentId);
          if(!rating)throw Error('اختر أحد تقديرات الدرس أولًا.');
          if(saved&&!r.completed&&r.lessonSource!=='custom'&&talaqqinRank(r.currentLessonNo)<talaqqinRank(saved.lesson_no))throw Error('الحصيلة مرتبطة بدرس آخر؛ اضغط «تصحيح درس الحصيلة» أولًا.');
          let response;
          if(saved){
            response=await rpc('update_talaqqin_assessment_guarded',{
              p_assessment_id:saved.id,p_rating:rating,p_notes:notes,p_expected_updated_at:saved.updated_at
            });
          }else{
            ensureReady();
            await ensureCircleSession(circle,date,true);
            response=await rpc('save_talaqqin_assessment_guarded',{p_student_id:r.studentId,p_rating:rating,p_notes:notes});
          }
          const confirmed=await result(sb().from('talaqqin_assessments')
            .select('rating,notes,assessed_on').eq('student_id',r.studentId).eq('assessed_on',date)
            .order('created_at',{ascending:false}).limit(1));
          if(!confirmed?.length||confirmed[0].rating!==rating||(confirmed[0].notes||'')!==(notes||''))
            throw Error('تعذر تأكيد التعديل من قاعدة البيانات. راجع السجل قبل محاولة الحفظ مجددًا.');
          const savedPosition=save.getBoundingClientRect().top;
          talaqqinDrafts.delete(r.studentId);
          await renderTalaqqin();
          const freshSave=box.querySelector('[data-action="tl-save-'+i+'"]');
          if(freshSave)window.scrollBy(0,freshSave.getBoundingClientRect().top-savedPosition);
          const progressNote=response?.progressAction==='reverted'?' أُعيد الطالب إلى الدرس لتكراره.':
            response?.progressAction==='advanced'?' تم تحديث تقدم الطالب إلى الدرس التالي.':
            response?.progressAction==='preserved'?' حُفظت الدرجة مع الحفاظ على دروسه اللاحقة.':'';
          window.SanabilPerformance?.recordActual('save_talaqqin',performance.now()-realSaveStarted);
          msg(box,(saved?'تم تحديث':'تم حفظ')+' حصيلة '+r.fullName+' والتحقق منها في قاعدة البيانات.'+progressNote);
        });
        const correction=box.querySelector('[data-action="tl-correct-lesson-'+i+'"]');
        if(correction)action(box,correction,async()=>{
          const recorded=assessmentMap.get(r.studentId);
          if(!recorded||!r.currentLessonNo)throw Error('أعد فتح جلسة الطالب للتحقق من الدرس.');
          const oldTitle=storedTitles.get(recorded.lesson_no)||('الدرس '+recorded.lesson_no);
          const currentTitle=r.lesson?.title||('الدرس '+r.currentLessonNo);
          if(!confirm('حصيلة يوم '+date+' مرتبطة بـ «'+oldTitle+'». هل تريد ربطها بدلًا من ذلك بالدرس الحالي «'+currentTitle+'» وتحديث تقدم الطالب؟ سيتم توثيق العملية.'))return;
          await rpc('correct_talaqqin_assessment_lesson_guarded',{
            p_assessment_id:recorded.id,p_new_lesson_no:Number(r.currentLessonNo),
            p_expected_updated_at:recorded.updated_at
          });
          const verified=await result(sb().from('talaqqin_assessments').select('lesson_no').eq('id',recorded.id).single());
          if(Number(verified.lesson_no)!==Number(r.currentLessonNo))throw Error('تعذر تأكيد تصحيح الدرس.');
          talaqqinDrafts.delete(r.studentId);
          await renderTalaqqin();
          msg(box,'صُحِّح ارتباط الحصيلة بالدرس الصحيح في قاعدة البيانات، ويمكن مشاركة البطاقة المحدثة.');
        });
        const weekly=box.querySelector('[data-action="tl-weekly-'+i+'"]');
        if(weekly)action(box,weekly,()=>shareStudentWeekOnWhatsapp(r.studentId,r.fullName,r.guardianPhone||''));
        const share=box.querySelector('[data-action="tl-card-'+i+'"]');
        if(share)action(box,share,async()=>{
          const freshRows=await result(sb().from('talaqqin_assessments')
            .select('id,student_id,lesson_no,custom_lesson_id,rating,notes,assessed_on,updated_at')
            .eq('student_id',r.studentId).eq('assessed_on',date)
            .order('updated_at',{ascending:false}).limit(1));
          const saved=freshRows[0]||null,savedAttendance=attMap.get(r.studentId)?.status||'';
          if(!saved&&!['absent','excused','late'].includes(savedAttendance))
            throw Error('احفظ حصيلة الطالب قبل مشاركتها.');
          if(saved&&!r.completed&&talaqqinRank(r.currentLessonNo)<talaqqinRank(saved.lesson_no))throw Error('صحح درس الحصيلة قبل مشاركتها مع ولي الأمر.');
          // Verify the persisted attendance and grade, not unsaved form changes.
          const [student,portal]=await Promise.all([result(sb().from('students').select('guardian_phone').eq('id',r.studentId).single()),guardianLink(r.studentId)]);
          await showTalaqqinOutcomeCard(r,saved,savedAttendance,date,circleMeta?.name||'',student?.guardian_phone||'',portal);
        });
        syncGradeButtons();
        action(box,box.querySelector('[data-action="tl-history-'+i+'"]'),()=>showTalaqqinAssessmentHistory(box,r,renderTalaqqin));
        const op=box.querySelector('[data-action="to-open-'+i+'"]');
        if(op){op.dataset.tlHandled='1';op.onclick=e=>{e.preventDefault();e.stopPropagation();try{openTalaqqinLesson(ll,r,i)}catch(err){alert(err?.message||'تعذر فتح معاينة الدرس.')}}}
        const md=box.querySelector('[data-action="to-media-'+i+'"]');
        if(md){md.dataset.tlHandled='1';md.onclick=e=>{e.preventDefault();e.stopPropagation();try{openTalaqqinPractice(r,i)}catch(err){alert(err?.message||'تعذر فتح التدريب التفاعلي.')}}}
        const pl=box.querySelector('[data-action="to-place-'+i+'"]');if(pl)action(box,pl,()=>placeTalaqqinStudent(root,r,renderTalaqqin));
         const extend=box.querySelector('[data-action="to-extend-'+i+'"]');
         if(extend)action(box,extend,()=>extendTalaqqinLessonDays(root,r,renderTalaqqin));
      });
      // احتياط للجوال إذا أعاد المتصفح بناء عقد الأزرار بعد الرسم.
      box._talaqqinVisibleRows=items;
      if(!box._talaqqinFallbackBound){
       box._talaqqinFallbackBound=true;
       box.addEventListener('click',e=>{
        const btn=e.target.closest?.('button[data-action^="to-open-"],button[data-action^="to-media-"]');
        if(!btn||btn.dataset.tlHandled==='1')return;
        const m=btn.dataset.action.match(/to-(open|media)-(\d+)/);if(!m)return;
        const idx=Number(m[2]),row=box._talaqqinVisibleRows?.[idx];if(!row)return;
        e.preventDefault();e.stopPropagation();
        try{m[1]==='open'?openTalaqqinLesson(row.lesson||{},row,idx):openTalaqqinPractice(row,idx)}
        catch(err){alert(err?.message||'تعذر فتح الدرس.')}
       },{capture:true});
      }
    };
    await renderTalaqqin();
    return;
  }
  const arkan=recitationTrackSettings(dayData?.recitationTracks);
  let students=assignments.map(s=>activeKind(s.studentId)==='study'?applyRecitationTracks(s,arkan):s);
  const noScheduledAssignments=students.length>0&&students.every(s=>!s.memorization&&!s.recentReview&&!(s.reviews||[]).length)&&!(dayData.testReviews||[]).length;
  const renderStarted=performance.now();
  const box=root.querySelector('.sl-data'),gradeItems=['ممتاز','جيد جدًا','جيد','لم يسمع','لم يحفظ'];
  // On examination dates, grade prior review ranges independently from the regular lesson plan.
  const testSnapshots=new Map();
  for(const item of dayData.testReviews||[]){
    if(!testSnapshots.has(item.studentId))testSnapshots.set(item.studentId,[]);
    testSnapshots.get(item.studentId).push(item);
  }
  students=students.map(s=>{
    if(activeKind(s.studentId)!=='test')return s;
    const prior=testSnapshots.get(s.studentId)||[];
    const recent=prior.find(x=>x.type==='recent_review');
    return {...s,memorization:null,
      recentReview:recent?{planId:recent.planId,planName:recent.name,from:recent.from,to:recent.to,dayId:null,rating:recent.grade}:null,
      recentReviewRating:recent?.grade||'',
      reviews:prior.filter(x=>x.type==='review').map(x=>({
        planId:x.planId,planName:x.name,from:x.from,to:x.to,rating:x.grade,dayId:null
      }))};
  });
  const stateBanner=(!navigator.onLine?'<div class="sl-outcome-info" role="status">وضع دون اتصال: البيانات محفوظة من آخر فتح؛ تظهر الحصائل الجديدة «معلقة» حتى يؤكدها الخادم.</div>':'')+(!students.length?'<div class="sl-outcome-info sl-outcome-info-empty" role="status">لا يوجد طلاب نشطون مسندون لهذه الحلقة. اختر حلقة أخرى، أو راجع إسناد الطلاب في صفحة الطلاب.</div>':
    noScheduledAssignments?'<div class="sl-outcome-info" role="status">'+(Object.values(arkan).some(x=>!x.enabled)?'لا توجد أركان تسميع مفعّلة لها مقرر في هذه الجلسة. يمكن تسجيل التحضير. ': 'لا توجد مقررات مجدولة بتاريخ ')+esc(date)+'؛ قد يكون يوم إجازة وفق الخطط. الطلاب وخططهم لم يُحذفوا.'+'</div>':'')+
    (readOnly?'<div class="sl-outcome-info sl-outcome-readonly" role="status">استعراض فقط: '+esc(sessionInfo?.reason||'جلسة الإدخال غير متاحة الآن')+'. لا يمكن تعديل التقديرات أو الحفظ.</div>':'');
  const metrics=new Map(students.map(s=>{
    const m=normalizedMetrics(s.recitationMetrics);
    if(activeKind(s.studentId)==='test'){
      for(const x of testSnapshots.get(s.studentId)||[]){
        const saved=x.metrics||{};
        if(x.type==='recent_review')m.recentReview={...metricEmpty(),...saved};
        else m.reviewPlans[x.planId]={...metricEmpty(),...saved};
      }
    }
    return [s.studentId,m];
  }));
  const mushaf=window.SanabilMushaf;
  const mushafNotes=students.map(s=>mushaf?.split(s.notes||s.attendanceNote||'')||{text:s.notes||s.attendanceNote||'',marks:[]});
  const reasonMap=new Map(absences.map(x=>[x.student_id,x.absence_reason||'']));
  const states=students.map((s,i)=>({
    attendance:s.attendanceStatus||(needsDayAttendance(activeKind(s.studentId))?'present':''),
    absenceReason:reasonMap.get(s.studentId)||'',
    note:mushafNotes[i].text,
    ratings:{memorization:s.memorizationRating||'',recentReview:s.recentReviewRating||''},
    reviewPlans:Object.fromEntries((s.reviews||[]).map(r=>[r.planId,r.rating||'']))
  }));
  const draftKey='sanabil_outcome_drafts_v2:'+activeUserId+':'+circle+':'+date;
  let drafts={};
  try{const old=JSON.parse(localStorage.getItem(draftKey)||'{}');if(old&&typeof old==='object')drafts=old}catch{}
  students.forEach((s,i)=>{const d=drafts[s.studentId];if(!d)return;
    // الخادم مرجع الحصيلة بعد الحفظ؛ لا تُستعاد مسودة أقدم من آخر حفظ موثق.
    const savedAt=Date.parse(s.outcomeSavedAt||'');
    const draftAt=Date.parse(d.updatedAt||'');
    if(Number.isFinite(savedAt)&&(!Number.isFinite(draftAt)||draftAt<=savedAt)){
      delete drafts[s.studentId];
      return;
    }
    if(d.attendance)states[i].attendance=d.attendance;
    if(typeof d.absenceReason==='string')states[i].absenceReason=d.absenceReason;
    if(typeof d.note==='string')states[i].note=d.note;
    if(Array.isArray(d.mushafMarks))mushafNotes[i].marks=mushaf?.normalize(d.mushafMarks)||[];
    if(Array.isArray(d.mushafManual))mushafNotes[i].manual=mushaf?.manualKeys(d.mushafManual)||[];
    if(d.ratings&&typeof d.ratings==='object')states[i].ratings={...states[i].ratings,...d.ratings};
    if(d.reviewPlans&&typeof d.reviewPlans==='object')states[i].reviewPlans={...states[i].reviewPlans,...d.reviewPlans};
    if(d.metrics)metrics.set(s.studentId,normalizedMetrics(d.metrics));
  });
  const saveDrafts=()=>{try{if(Object.keys(drafts).length)localStorage.setItem(draftKey,JSON.stringify(drafts));else localStorage.removeItem(draftKey)}catch(e){console.warn('تعذر حفظ المسودة المحلية',e)}};
  // احذف النسخ المحلية المنتهية بمجرد تحميل الحصيلة المحفوظة بالخادم.
  saveDrafts();
  const gradeValue=(st,key)=>key.startsWith('review:')?(st.reviewPlans[key.slice(7)]||''):(st.ratings[key]||'');
  const setGrade=(st,key,value)=>{if(key.startsWith('review:'))st.reviewPlans[key.slice(7)]=value;else st.ratings[key]=value};
  const attButtons=(i,current)=>Object.entries(attendanceAr).map(([id,name])=>`<button type="button" class="sl-choice sl-att-choice ${current===id?'active':''}" data-att-student="${i}" data-att-value="${id}">${esc(name)}</button>`).join('');
  const recordGradeSource=(i,key,source)=>{
    if(!source)return;
    const manual=new Set(mushafNotes[i].manual||[]);
    if(source==='manual')manual.add(key);else manual.delete(key);
    mushafNotes[i].manual=mushaf?.manualKeys([...manual])||[];
  };
  const gradeButtons=(i,key,current)=>gradeItems.map(g=>`<button type="button" class="sl-choice sl-grade-choice ${current===g?'active':''}" data-grade-student="${i}" data-grade-key="${esc(key)}" data-grade-value="${esc(g)}">${esc(g)}</button>`).join('');
  const metricFor=(i,key)=>{
    const m=metrics.get(students[i].studentId)||metricBlank();
    if(!key.startsWith('review:'))return m[key]||metricEmpty();
    const id=key.slice(7);
    return m.reviewPlans?.[id]||((students[i].reviews||[]).length===1?m.review:metricEmpty());
  };
  const metricControls=(i,key)=>{
    if(!showCounters)return '';
    const m=metricFor(i,key);
    return '<div class="sl-metric-bar" role="group" aria-label="عدادات التسميع المستقلة">'+
      [['errors','الأخطاء'],['doubts','الشكوك'],['tajweed','التجويد']].map(([f,label])=>
        '<div class="sl-metric-counter sl-metric-'+f+'"><span class="sl-metric-title">'+label+'</span><div class="sl-metric-buttons" role="group" aria-label="'+label+'">'+
        '<button type="button" data-metric-step="-1" data-metric-student="'+i+'" data-metric-key="'+esc(key)+'" data-metric-field="'+f+'" aria-label="إنقاص '+label+' في '+(key.startsWith('review:')?'المراجعة الكبرى':key==='recentReview'?'المراجعة الصغرى':'الحفظ')+'">−</button>'+
        '<input type="number" min="0" max="100" inputmode="numeric" aria-label="عدد '+label+'" data-metric-count data-metric-student="'+i+'" data-metric-key="'+esc(key)+'" data-metric-field="'+f+'" value="'+metricInt(m[f])+'">'+
        '<button type="button" data-metric-step="1" data-metric-student="'+i+'" data-metric-key="'+esc(key)+'" data-metric-field="'+f+'" aria-label="زيادة '+label+' في '+(key.startsWith('review:')?'المراجعة الكبرى':key==='recentReview'?'المراجعة الصغرى':'الحفظ')+'">+</button>'+
        '</div></div>').join('')+'</div>';
  };
  // Teacher-facing daily lesson displays only the actual Quran passage.
  const lessonRangeLabel=a=>{
    if(!a)return'لا يوجد مقرر';
    const start=a.from||a.plannedFrom||a.segments?.[0]?.from||{};
    const end=a.to||a.segments?.[a.segments.length-1]?.to||{};
    const sName=whatsappSurahName(start),eName=whatsappSurahName(end);
    const sAyah=Number(start.ayahNo||start.ayah)||0,eAyah=Number(end.ayahNo||end.ayah)||0;
    if(sName&&eName&&sAyah&&eAyah){
      if(sName===eName)return 'سورة '+sName+'، من الآية '+sAyah+' إلى الآية '+eAyah;
      return 'من سورة '+sName+'، الآية '+sAyah+' إلى سورة '+eName+'، الآية '+eAyah;
    }
    return String(a.displayLabel||segmentsOnlyText(a.segments)||'المقرر غير محدد');
  };
  const track=(a,i,key,title,actionId)=>{
    if(!a)return '<section class="sl-track is-empty"><div class="sl-track-head"><b>'+esc(title)+'</b><span>لا يوجد مقرر</span></div></section>';
    const display=esc(lessonRangeLabel(a)),id=esc(actionId);
    const editor='<div class="sl-inline-lesson-editor" data-range-editor="'+id+'" hidden>'+
      '<div class="sl-inline-range-grid">'+
      '<label>من سورة<select name="fromSurah" aria-label="سورة بداية '+esc(title)+'"></select></label>'+
      '<label>الآية<input name="fromAyah" type="number" min="1" inputmode="numeric" aria-label="آية البداية"></label>'+
      '<label>إلى سورة<select name="toSurah" aria-label="سورة نهاية '+esc(title)+'"></select></label>'+
      '<label>الآية<input name="toAyah" type="number" min="1" inputmode="numeric" aria-label="آية النهاية"></label>'+
      '</div><p class="sl-inline-range-message" data-range-feedback role="status" aria-live="polite"></p>'+
      '<div class="sl-inline-range-actions"><button type="button" class="button button-primary" data-action="range-save-'+id+'">حفظ المقرر</button>'+
      '<button type="button" class="button button-soft" data-action="range-cancel-'+id+'">إلغاء</button></div></div>';
    return '<section class="sl-track sl-quran-track" data-daily-track="'+id+'">'+
      '<div class="sl-track-head"><div class="sl-lesson-summary"><b>'+esc(title)+'</b>'+
      '<span class="sl-lesson-range" data-range-display="'+id+'">'+display+'</span></div>'+
      '<div class="sl-lesson-tools">'+button('فتح المصحف','mushaf-'+actionId)+
      (allowRangeEdit&&a.dayId&&a.unit!=='lessons'?'<button type="button" class="button button-soft sl-edit-daily-amount" data-action="adjust-'+id+'" aria-expanded="false">تعديل المقرر</button>':'')+
      '</div></div>'+editor+
      '<div class="sl-grade-grid">'+gradeButtons(i,key,gradeValue(states[i],key))+'</div>'+metricControls(i,key)+'</section>';
  };
  const openInlineRangeEditor=(assignment,title,id,studentId)=>{
    const section=box.querySelector('[data-daily-track="'+id+'"]');
    if(!section)throw Error('تعذر العثور على بطاقة المقرر.');
    const panel=section.querySelector('[data-range-editor]'),label=section.querySelector('[data-range-display]'),
      edit=section.querySelector('[data-action="adjust-'+id+'"]'),
      feedback=section.querySelector('[data-range-feedback]'),
      save=section.querySelector('[data-action="range-save-'+id+'"]'),
      cancel=section.querySelector('[data-action="range-cancel-'+id+'"]');
    if(!panel||!edit||!save||!cancel)return;
    const initialStart=assignment.from||assignment.plannedFrom||{},
      initialEnd=assignment.to||{};
    let catalogRows=[];
    let ready=false,loading=false,busy=false;
    const inform=(text,warning=false)=>{feedback.textContent=text;feedback.style.color=warning?'#a02737':'#48695c'};
    const toggle=expanded=>{
      panel.hidden=!expanded;
      label.hidden=expanded;
      edit.setAttribute('aria-expanded',String(expanded));
      if(expanded)panel.scrollIntoView({block:'nearest',behavior:'smooth'});
    };
    const setAyahs=(selectName,ayahName,number)=>{
      const surah=panel.querySelector('[name="'+selectName+'"]'),ayah=panel.querySelector('[name="'+ayahName+'"]');
      if(!surah||!ayah)return;
      const meta=catalogRows;
      const row=meta.find(x=>Number(x.surahNo)===Number(surah.value));
      const upper=Math.max(1,Number(row?.ayahCount)||1);
      const n=Math.min(upper,Math.max(1,Number(number)||1));
      ayah.max=String(upper);ayah.value=String(n);
    };
    const prepare=async()=>{
      if(ready||loading)return;
      loading=true;edit.disabled=true;save.disabled=true;
      inform('جارٍ تجهيز سور القرآن والآيات…');
      try{
        const catalog=await quranCatalog();
        if(!panel.isConnected)return;
        catalogRows=catalog;
        const entries=(catalog||[]).map(x=>'<option value="'+esc(x.surahNo)+'">'+esc(x.name)+'</option>').join('');
        for(const [field,ref] of [['fromSurah',initialStart],['toSurah',initialEnd]]){
          const select=panel.querySelector('[name="'+field+'"]');
          select.innerHTML=entries;
          select.value=String(ref.surahNo||1);
          if(!select.value)select.selectedIndex=0;
        }
        for(const [surah,ayah,ref] of [['fromSurah','fromAyah',initialStart],['toSurah','toAyah',initialEnd]]){
          setAyahs(surah,ayah,ref.ayahNo||ref.ayah||1);
          panel.querySelector('[name="'+surah+'"]').addEventListener('change',()=>setAyahs(surah,ayah,1));
          panel.querySelector('[name="'+ayah+'"]').addEventListener('change',e=>setAyahs(surah,ayah,e.target.value));
        }
        ready=true;
        inform('عدّل الآيات ثم اضغط «حفظ المقرر».');
      }catch(e){inform('تعذر تحميل فهرس السور: '+(e?.message||'أعد المحاولة.'),true)}
      finally{loading=false;edit.disabled=false;save.disabled=!ready}
    };
    edit.addEventListener('click',async()=>{
      if(readOnly||!allowRangeEdit){inform('تعديل المقرر غير متاح بحسب سياسة هذا المجمع أو ضوابط الجلسة.',true);return}
      if(panel.hidden){toggle(true);await prepare()}else toggle(false);
    });
    cancel.addEventListener('click',()=>{toggle(false);inform('')});
    save.addEventListener('click',async()=>{
      if(busy||!ready||readOnly||!allowRangeEdit)return;
      const input=name=>Number(panel.querySelector('[name="'+name+'"]')?.value);
      const values=[input('fromSurah'),input('fromAyah'),input('toSurah'),input('toAyah')];
      if(values.some(x=>!Number.isInteger(x)||x<1)){inform('حدد السورة والآية الصحيحتين لبداية المقرر ونهايته.',true);return}
      busy=true;save.disabled=true;cancel.disabled=true;edit.disabled=true;
      inform('جارٍ التحقق من المقرر وحماية الحصائل المعتمدة وإعادة حساب الترحيل…');
      try{
        saveDrafts();
        const changed=await rpc('update_quran_daily_range_guarded',{
          p_day_id:assignment.dayId,
          p_from_surah:values[0],p_from_ayah:values[1],
          p_to_surah:values[2],p_to_ayah:values[3]
        });
        const confirmed=await result(sb().from('plan_days').select('target_from,target_to')
          .eq('id',assignment.dayId).single());
        if(!confirmed||Number(confirmed.target_from?.ayahIndex)!==Number(changed.from?.ayahIndex)
          ||Number(confirmed.target_to?.ayahIndex)!==Number(changed.to?.ayahIndex))
          throw Error('وصل طلب الحفظ، ولكن لم تتطابق بداية المقرر ونهايته مع قاعدة البيانات. راجعها قبل إعادة الإرسال.');
        if(changed.unchanged){
          inform('المقرر مطابق لما هو محفوظ مسبقًا؛ لم تكن هناك حاجة إلى إعادة جدولة.');
          toggle(false);
        }else{
          inform(changed.assessmentRestored?'تم تصحيح المقرر مع المحافظة على تقديرات الحصيلة والحضور، وأُعيد احتساب الترحيل بأمان.':'حُفظ المقرر الجديد وأُعيدت جدولة الأيام غير المنجزة.');
          // Refresh linked review assignments after a real change only.
          root.querySelector('[data-action="load"]')?.click();
        }
      }catch(e){
        inform(e?.message||'تعذر حفظ المقرر. راجع البداية والنهاية ثم أعد المحاولة.',true);
      }finally{busy=false;save.disabled=false;cancel.disabled=false;edit.disabled=false}
    });
  };
  const renderSummary=()=>{const counts={present:0,late:0,excused:0,absent:0,unset:0};states.forEach((x,i)=>{if(!needsDayAttendance(activeKind(students[i].studentId)))return;Object.prototype.hasOwnProperty.call(counts,x.attendance)&&x.attendance!=='unset'?counts[x.attendance]++:counts.unset++});const el=box.querySelector('.sl-att-summary');if(el)el.innerHTML=`<span>حاضر <b>${counts.present}</b></span><span>متأخر <b>${counts.late}</b></span><span>مستأذن <b>${counts.excused}</b></span><span>غائب <b>${counts.absent}</b></span>${counts.unset?`<span class="warn">غير محضر <b>${counts.unset}</b></span>`:''}`};
  const syncCard=(i,refreshSummary=true)=>{
    const st=states[i],card=box.querySelector(`[data-student-card="${i}"]`),blocked=['absent','excused'].includes(st.attendance);if(!card)return;
    card.dataset.attendance=st.attendance||'unset';
    const kind=activeKind(students[i].studentId);
    const reason=card.querySelector('[data-quran-absence-reason]')?.closest('label');
    if(reason)reason.hidden=st.attendance!=='absent'||!needsDayAttendance(kind);
    if(!needsDayAttendance(kind))return;
    card.querySelectorAll('[data-att-student]').forEach(b=>b.classList.toggle('active',b.dataset.attValue===st.attendance));
    card.querySelectorAll('[data-grade-student]').forEach(b=>{b.disabled=blocked;b.classList.toggle('active',b.dataset.gradeValue===gradeValue(st,b.dataset.gradeKey))});
    const note=card.querySelector('.sl-absence-note');if(note)note.textContent=blocked?'لن يُحتسب مقرر هذا اليوم، وسيعاد توزيع كل خطة متأثرة تلقائيًا.':'';
    if(blocked){st.ratings={memorization:'',recentReview:''};st.reviewPlans={};card.querySelectorAll('[data-grade-student]').forEach(b=>b.classList.remove('active'))}
    card.querySelectorAll('[data-metric-count],[data-metric-step]').forEach(b=>b.disabled=blocked);
    if(refreshSummary)renderSummary();
  };
  const studentTracks=(s,i)=>{
    const kind=activeKind(s.studentId);
    if(!needsDayAttendance(kind))return '<p class="sl-day-kind-notice">'+esc(absenceNote(kind))+'</p>';
    const settings=recitationTrackSettings(s.recitationTrackSettings);
    const reviews=(s.reviews||[]).map((a,j)=>track(a,i,'review:'+a.planId,a.planName||(settings.review.label+' '+(j+1)),`r-${i}-${j}`)).join('');
    const empty='<section class="sl-track is-empty"><div class="sl-track-head"><b>'+esc(settings.review.label)+'</b><span>لا توجد خطة لهذا الركن اليوم</span></div></section>';
    return (kind==='test'||!settings.memorization.enabled?'':track(s.memorization,i,'memorization',settings.memorization.label,`m-${i}`))+
     (settings.recentReview.enabled?track(s.recentReview,i,'recentReview',settings.recentReview.label,`s-${i}`):'')+
     (settings.review.enabled?(reviews||empty):'');
  };
  // إجراءات حصيلة كل طالب: حفظ بارز وتوزيع ثابت للجوال والأجهزة اللوحية.
  const outcomeIconPaths={
    save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    whatsapp:'<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8.6 8.7c.6 2.8 2.2 4.5 5.3 5.6l1.4-1.1"/>',
    card:'<rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="8" cy="11" r="2"/><path d="M5 16c.6-2 5.4-2 6 0M14 10h5M14 14h5"/>',
    guardian:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'
  };
  const outcomeAction=(label,id,iconName,extraClass)=>`<button type="button" class="button sl-outcome-action ${extraClass}" data-action="${esc(id)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${outcomeIconPaths[iconName]}</svg><span>${esc(label)}</span></button>`;
  box.innerHTML=stateBanner+`<div class="sl-bulkbar"><div><b>التحضير الجماعي</b><small>حدد الجميع حاضرين ثم عدّل حالات الاستثناء فقط.</small></div><div class="sl-bulk-actions">${button('الجميع حاضر','all-present')}${button('حفظ التحضير فقط','save-attendance')}</div></div><div class="sl-att-summary"></div><form class="sl-outcome-session" novalidate><div class="sl-student-grid">${students.length?students.map((s,i)=>`<article class="sl-student-card" data-student-card="${i}"><header><div class="sl-student-no">${i+1}</div><div><h3>${esc(s.fullName)}</h3><small>${(s.reviews||[]).length>1?'لديه '+s.reviews.length+' مراجعات كبرى اليوم':'التحضير والحصيلة'}</small></div></header><div class="sl-att-grid" ${needsDayAttendance(activeKind(s.studentId))?'':'hidden'}>${attButtons(i,states[i].attendance)}</div>
<label class="sl-absence-reason" ${states[i].attendance==='absent'&&needsDayAttendance(activeKind(s.studentId))?'':'hidden'}>نوع الغياب
<select data-quran-absence-reason="${i}" aria-label="نوع غياب ${esc(s.fullName)}">
<option value="">اختر نوع الغياب</option>
<option value="excused" ${states[i].absenceReason==='excused'?'selected':''}>غياب بعذر</option>
<option value="unexcused" ${states[i].absenceReason==='unexcused'?'selected':''}>غياب بدون عذر</option>
</select></label><p class="sl-absence-note"></p><div class="sl-tracks">${studentTracks(s,i)}</div><label class="sl-note" ${needsDayAttendance(activeKind(s.studentId))?'':'hidden'}>ملاحظة<input name="note${i}" value="${esc(states[i].note)}" placeholder="ملاحظة اختيارية"></label><div class="sl-card-actions sl-outcome-actions" ${needsDayAttendance(activeKind(s.studentId))?'':'hidden'}>${outcomeAction('حفظ الحصيلة','save-student-'+i,'save','sl-outcome-primary')}<small class="sl-student-save-status" data-save-status="${i}" role="status" aria-live="polite"></small><details class="sl-student-tools"><summary>أدوات الطالب</summary>${button('✎ إنشاء أو تعديل الخطة','student-plan-'+i)}<div class="sl-outcome-secondary-row">${outcomeAction('واتساب','wa-'+i,'whatsapp','sl-outcome-secondary')}${outcomeAction('بطاقة الحصيلة','img-'+i,'card','sl-outcome-secondary')}${outcomeAction('ملخص الأسبوع','weekly-'+i,'whatsapp','sl-outcome-secondary')}${outcomeAction('بوابة ولي الأمر','portal-'+i,'guardian','sl-outcome-guardian')}${outcomeAction('ترشيح للاختبار','nominate-'+i,'guardian','sl-outcome-secondary')}</div></details></div></article>`).join(''):'<div class="sl-empty">لا يوجد طلاب نشطون في الحلقة.</div>'}</div><section class="sl-savebar sl-outcome-savebar" aria-label="حفظ الحصيلة الجماعية وإغلاق الجلسة"><div class="sl-savebar-copy"><b>حصيلة الحلقة كاملة</b><small>كل مراجعة كبرى تُحفظ وتُرحّل بصورة مستقلة. تأكد من حفظ بيانات الطلاب قبل إغلاق الجلسة.</small></div><div class="sl-savebar-actions"><button class="button button-primary sl-savebar-submit" type="submit" ${students.length?'':'disabled'}><span class="sl-savebar-icon" aria-hidden="true">▣</span><span>حفظ حصيلة الحلقة وإنهاء الجلسة</span></button>${button('إغلاق الجلسة','close-outcome-session')}</div></section></form>`;
  showFamilyExcuses(box,familyRequests);
  addDayToolbar(box);
  attachStudentDayKindControls(box,students,dayData,{circle,date,reload:reloadDay,
    hasDrafts:()=>Object.keys(drafts).length>0});
  installOutcomeStudentSearch(box,students.map(s=>s.fullName),studentSearchText,value=>{studentSearchText=value},students.map(s=>s.studentId),'sanabil_daily_roster_view_v1:'+activeUserId);
  const form=box.querySelector('form');
  // A checked appearance is an editable default, not a server-side attendance record.
  // Opening a session performs NO attendance write.
  const pendingAttendanceNotice=document.createElement('p');
  pendingAttendanceNotice.className='sl-outcome-info sl-att-default-notice';
  pendingAttendanceNotice.textContent='جميع الطلاب حاضرون افتراضيًا في الواجهة؛ لا يُثبت حضورهم في الخادم إلا عند حفظ التحضير أو حصيلة الطالب. غيّر حالات الاستثناء قبل الاعتماد.';
  box.querySelector('.sl-bulkbar')?.append(pendingAttendanceNotice);
  students.forEach((s,i)=>{
    action(box,box.querySelector('[data-action="student-plan-'+i+'"]'),()=>{
      box._sanabilDayRoster?.leave(i);
      return root._openTeacherTool?root._openTeacherTool('plans',s.studentId,!readOnly&&activeKind(s.studentId)==='study'&&date===today()?date:undefined):navigateView('plans');
    });
    const nomination=box.querySelector('[data-action="nominate-'+i+'"]');
    if(nomination)action(box,nomination,async()=>{const panel=modal('ترشيح الطالب '+s.fullName+' للاختبار');await requestPanel(panel,{studentId:s.studentId,onCreated:()=>msg(box,'تم تسجيل ترشيح '+s.fullName+' للاختبار وسيصل لمشرف المجمع في سنابل الوحي.')})});
    const status=box.querySelector('[data-save-status="'+i+'"]');if(!status)return;
    if(drafts[s.studentId]){status.textContent='مسودة محلية لم تُؤكَّد بعد';status.dataset.saved='draft'}
    else if(s.outcomeSavedAt){status.textContent='حصيلة محفوظة ومؤكدة في قاعدة البيانات';status.dataset.saved='saved'}
  });
  const outcomeNote=(x)=>mushaf?.pack(x.note,['present','late'].includes(x.att)?x.mushafMarks:[],x.mushafManual)||x.note;
  const rowData=(s,i)=>{const st=states[i],reviews=(s.reviews||[]).map(a=>({planId:a.planId,name:a.planName||'المراجعة الكبرى',assignment:assignmentText(a),grade:st.reviewPlans[a.planId]||''}));return{att:st.attendance,absenceReason:st.attendance==='absent'?st.absenceReason||'':null,note:val(form,'note'+i),ratings:{memorization:s.memorization?st.ratings.memorization||'':'',recentReview:s.recentReview?st.ratings.recentReview||'':'',reviewPlans:Object.fromEntries(reviews.filter(r=>r.grade).map(r=>[r.planId,r.grade]))},lesson:assignmentText(s.memorization),recent:assignmentText(s.recentReview),reviews,metrics:recitationOutcomeMetrics(s,metrics.get(s.studentId))||metricBlank(),mushafMarks:mushafNotes[i].marks,mushafManual:mushafNotes[i].manual||[]}};
  let scheduleOutcomeAutoSave=()=>{};
  let updateOutcomeIssues=()=>{};
  const persistDraft=(i,{schedule=true}={})=>{const s=students[i],x=rowData(s,i);
    drafts[s.studentId]={attendance:x.att,absenceReason:x.absenceReason,note:x.note,mushafMarks:x.mushafMarks,mushafManual:x.mushafManual,ratings:x.ratings,reviewPlans:{...x.ratings.reviewPlans},metrics:normalizedMetrics(x.metrics),updatedAt:new Date().toISOString()};
    saveDrafts();
    const status=box.querySelector('[data-save-status="'+i+'"]');if(status){status.textContent='غير محفوظ — مسودة على الجهاز';status.dataset.saved='draft';delete status.dataset.operationId}
    if(schedule){saveErrors.delete(i);scheduleOutcomeAutoSave(i)}
    updateOutcomeIssues();
  };
  const clearDraft=i=>{
    delete drafts[students[i].studentId];saveDrafts();
    if(autoTimers.has(i)){clearTimeout(autoTimers.get(i));autoTimers.delete(i)}
    autoPending.delete(i);saveErrors.delete(i);updateOutcomeIssues();
  };
  // Exam reviews are saved outside ordinary plan progress.
  const testReviewRatings=(student,row)=>({
    ...(student.recentReview?{[student.recentReview.planId]:row.ratings.recentReview||''}:{}),
    ...Object.fromEntries(row.reviews.map(r=>[r.planId,r.grade||'']))
  });
  const testReviewMetrics=(student,row)=>{
    const m=normalizedMetrics(row.metrics),out={};
    if(student.recentReview)out[student.recentReview.planId]=m.recentReview;
    for(const r of row.reviews)out[r.planId]=m.reviewPlans?.[r.planId]||metricEmpty();
    return out;
  };
  const saveTestReviewStudent=(student,row)=>rpc('save_test_day_reviews_guarded',{
    p_student_id:student.studentId,p_date:date,p_attendance:row.att,
    p_absence_reason:row.absenceReason,p_notes:outcomeNote(row),
    p_ratings:testReviewRatings(student,row),p_metrics:testReviewMetrics(student,row)
  });
  // تأكيد مستقل: لا نعتمد رسالة النجاح حتى تعيد قاعدة البيانات التقديرات والعدادات ذاتها.
  const confirmSaved=async(s,x,loadedRows=null)=>{
    if(activeKind(s.studentId)==='test'){
      const [dayInfo,att]=await Promise.all([
        rpc('get_day_types_guarded',{p_circle_id:circle,p_date:date}),
        result(sb().from('student_attendance').select('status,absence_reason')
          .eq('student_id',s.studentId).eq('date_key',date).maybeSingle())
      ]);
      if(att?.status!==x.att||(x.att==='absent'&&att.absence_reason!==x.absenceReason))
        throw Error('حالة حضور الاختبار أو سبب الغياب لم يتطابق مع الخادم.');
      if(['absent','excused'].includes(x.att))return att;
      for(const [planId,rating] of Object.entries(testReviewRatings(s,x))){
        const saved=(dayInfo.testReviews||[]).find(q=>q.studentId===s.studentId&&q.planId===planId);
        if(!saved||saved.grade!==rating)throw Error('درجة المراجعة في يوم الاختبار لم تتطابق مع المحفوظ.');
      }
      return att;
    }
    const saved=loadedRows
      ?(loadedRows||[]).find(item=>item.studentId===s.studentId)
      :await rpc('get_student_daily_assignment_guarded',{p_student_id:s.studentId,p_date:date});
    if(!saved||saved.attendanceStatus!==x.att)throw Error('لم تتطابق حالة الحضور مع البيانات التي أعادها الخادم.');
    if(['absent','excused'].includes(x.att)||(!s.memorization&&!s.recentReview&&!x.reviews.length))return saved;
    if(s.memorization&&(saved.memorizationRating||'')!==(x.ratings.memorization||''))throw Error('لم تتطابق درجة الحفظ المحفوظة.');
    if(s.recentReview&&(saved.recentReviewRating||'')!==(x.ratings.recentReview||''))throw Error('لم تتطابق درجة المراجعة الصغرى.');
    for(const review of x.reviews){
      const actual=(saved.reviews||[]).find(r=>r.planId===review.planId);
      if(!actual||actual.rating!==review.grade)throw Error('لم تتطابق درجة '+review.name+' المحفوظة.');
    }
    const expected=normalizedMetrics(x.metrics),actual=normalizedMetrics(saved.recitationMetrics);
    for(const track of ['memorization','recentReview','review']){
      for(const field of ['errors','doubts','tajweed']){
        if(expected[track][field]!==actual[track][field])throw Error('لم يتطابق عدد '+field+' بعد الحفظ في '+track+'.');
      }
    }
    const keys=new Set([...Object.keys(expected.reviewPlans||{}),...Object.keys(actual.reviewPlans||{})]);
    for(const key of keys)for(const field of ['errors','doubts','tajweed']){
      if((expected.reviewPlans[key]?.[field]||0)!==(actual.reviewPlans[key]?.[field]||0))
        throw Error('لم يتطابق عدد الأخطاء/الشكوك/التجويد في إحدى المراجعات الكبرى.');
    }
    if((saved.notes||'').trim()!==outcomeNote(x).trim())throw Error('لم تُستعد ملاحظة الطالب بالصيغة المحفوظة.');
    if(!saved.outcomeSavedAt)throw Error('لم يُؤكِّد الخادم وقت حفظ الحصيلة.');
    return saved;
  };
  const setMetric=(i,key,field,value)=>{
    if(['absent','excused'].includes(states[i].attendance))return;
    const m=normalizedMetrics(metrics.get(students[i].studentId));
    const target=key.startsWith('review:')?(m.reviewPlans[key.slice(7)]||(m.reviewPlans[key.slice(7)]=((students[i].reviews||[]).length===1?{...m.review}:metricEmpty()))):(m[key]||metricEmpty());
    target[field]=metricInt(value);
    if(key.startsWith('review:'))for(const f of ['errors','doubts','tajweed'])m.review[f]=metricInt(Object.values(m.reviewPlans).reduce((n,r)=>n+(r[f]||0),0));
    metrics.set(students[i].studentId,m);
    box.querySelectorAll('[data-metric-count]').forEach(el=>{if(Number(el.dataset.metricStudent)===i&&el.dataset.metricKey===key&&el.dataset.metricField===field)el.value=String(target[field])});
    persistDraft(i);
  };
  const validateAttendance=()=>{
    const miss=states.findIndex((x,i)=>needsDayAttendance(activeKind(students[i].studentId))&&!x.attendance);
    if(miss>=0)throw Error('لم يتم تحضير الطالب: '+students[miss].fullName);
    const missingReason=states.findIndex((x,i)=>needsDayAttendance(activeKind(students[i].studentId))
      &&x.attendance==='absent'&&!['excused','unexcused'].includes(x.absenceReason));
    if(missingReason>=0)throw Error('حدد غياب الطالب بعذر أو بدون عذر: '+students[missingReason].fullName);
  };
  const validateRow=(s,x)=>{
    if(!needsDayAttendance(activeKind(s.studentId)))return;
    if(!x.att)throw Error('حدد حضور الطالب: '+s.fullName);
    if(x.att==='absent'&&!['excused','unexcused'].includes(x.absenceReason))
      throw Error('حدد نوع غياب الطالب: '+s.fullName);
    if(['absent','excused'].includes(x.att))return;if(s.memorization&&!x.ratings.memorization)throw Error('اختر تقدير الحفظ الجديد للطالب: '+s.fullName);if(s.recentReview&&!x.ratings.recentReview)throw Error('اختر تقدير المراجعة الصغرى للطالب: '+s.fullName);for(const r of x.reviews)if(!r.grade)throw Error('اختر تقدير «'+r.name+'» للطالب: '+s.fullName)};
  box.querySelectorAll('[data-quran-absence-reason]').forEach(el=>el.addEventListener('change',()=>{
    const i=Number(el.dataset.quranAbsenceReason);states[i].absenceReason=el.value;persistDraft(i);
  }));
  box.querySelectorAll('[data-att-student]').forEach(b=>b.onclick=()=>{
    const i=Number(b.dataset.attStudent);if(!needsDayAttendance(activeKind(students[i].studentId)))return;
    states[i].attendance=b.dataset.attValue;
    if(states[i].attendance!=='absent'){states[i].absenceReason='';const sel=box.querySelector('[data-quran-absence-reason="'+i+'"]');if(sel)sel.value=''}
    syncCard(i);persistDraft(i);
    if(states[i].attendance==='present'||states[i].attendance==='late')box._sanabilQuick?.seed?.();
  });
  box.querySelectorAll('[data-grade-student]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.gradeStudent);setGrade(states[i],b.dataset.gradeKey,b.dataset.gradeValue);recordGradeSource(i,b.dataset.gradeKey,'manual');syncCard(i);persistDraft(i)});
  box.querySelectorAll('[data-metric-step]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.metricStudent),k=b.dataset.metricKey,f=b.dataset.metricField;setMetric(i,k,f,metricInt(metricFor(i,k)[f])+Number(b.dataset.metricStep))});
  box.querySelectorAll('[data-metric-count]').forEach(b=>b.addEventListener('change',()=>setMetric(Number(b.dataset.metricStudent),b.dataset.metricKey,b.dataset.metricField,b.value)));
  form.addEventListener('input',e=>{const m=String(e.target.name||'').match(/^note(\d+)$/);if(m)persistDraft(Number(m[1]))});
  action(box,box.querySelector('[data-action="all-present"]'),()=>{states.forEach((x,i)=>{if(!needsDayAttendance(activeKind(students[i].studentId)))return;x.attendance='present';x.absenceReason='';syncCard(i);persistDraft(i)});box._sanabilQuick?.seed?.();msg(box,'تم تحضير الجميع وتعبئة الممتاز المبدئي للحصائل الجديدة؛ عدّل الاستثناءات وأكّد التسميع قبل الاعتماد.')});
  action(box,box.querySelector('[data-action="close-outcome-session"]'),()=>{if(Object.keys(drafts).length&&!confirm('توجد حصائل غير محفوظة في قاعدة البيانات. ستبقى مسوداتها على الجهاز. هل تريد إغلاق الجلسة؟'))return;localStorage.removeItem(activeSessionKey);box.innerHTML='<p class="sl-message">أغلقت جلسة الحصيلة في هذا الجهاز. يمكنك إعادة فتحها ما دام الوقت والصلاحية يسمحان بذلك.</p>'});
  const studentSaves=new Map();
  const saveOneStudent=async(i,{defer=false}={})=>{
    if(studentSaves.has(i)){
      await studentSaves.get(i).catch(()=>{});
      if(!drafts[students[i].studentId])return {ok:true,alreadyConfirmed:true};
    }
    const pending=(async()=>{
    const s=students[i];
    try{
    const realSaveStarted=performance.now();
    const x=rowData(s,i);if(!x.att)throw Error('حضّر الطالب أولًا.');
    validateRow(s,x);
    const accessStarted=performance.now();
    if(!defer||activeKind(s.studentId)==='test')await ensureCircleSession(circle,date,true);
    window.SanabilPerformance?.recordActual('save_student_access',performance.now()-accessStarted);
    // ثبِّت المسودة قبل الإرسال حتى لا تضيع إذا اكتمل الحفظ بينما تغيرت الصفحة.
    persistDraft(i,{schedule:false});
    const payload={studentId:s.studentId,ratings:x.ratings,notes:outcomeNote(x),attendanceStatus:x.att,attendanceNote:x.note,absenceReason:x.absenceReason,recitationMetrics:normalizedMetrics(x.metrics)};
    const before=JSON.stringify(drafts[s.studentId]||null);
    const status=box.querySelector('[data-save-status="'+i+'"]');
    const writeStarted=performance.now();
    const r=activeKind(s.studentId)==='test'?await saveTestReviewStudent(s,x):await rpcOffline('save_daily_outcomes_guarded',{p_date:date,p_rows:[payload]},'حصيلة '+s.fullName,{defer});
    if(!r.queued)window.SanabilPerformance?.recordActual('save_student_write',performance.now()-writeStarted);
    if(r.queued){
      if(status){status.textContent='محفوظ مؤقتًا على الجهاز · بانتظار المزامنة';status.dataset.saved='queued';status.dataset.operationId=r.operationId}
      msg(box,'حصيلة '+s.fullName+' في انتظار المزامنة. لا تعتبر الحصيلة مؤكدة في الخادم بعد.');
      updateOutcomeIssues();
      const onConfirmed=async event=>{
        if(event.detail?.id!==r.operationId)return;
        window.removeEventListener('sanabil-offline-confirmed',onConfirmed);
        if(!form.isConnected||status?.dataset.operationId!==r.operationId)return;
        try{
          await confirmSaved(s,x);
          if(status?.dataset.operationId!==r.operationId)return;
          const unchanged=JSON.stringify(drafts[s.studentId]||null)===before;
          if(unchanged)clearDraft(i);
          if(status){status.textContent=unchanged?'تمت المزامنة والتحقق من الخادم':'تمت مزامنة نسخة سابقة · توجد تعديلات أحدث';status.dataset.saved=unchanged?'saved':'draft';delete status.dataset.operationId}
          updateOutcomeIssues();
        }catch(error){
          if(status?.dataset.operationId!==r.operationId)return;
          const reason=error?.message||'تعذر التحقق بعد المزامنة';
          saveErrors.set(i,reason);
          if(status){status.textContent='حُفظت العملية · '+reason+' · المسودة محفوظة';status.dataset.saved='draft';delete status.dataset.operationId}
          updateOutcomeIssues();
          console.warn('التحقق بعد المزامنة:',reason);
        }
      };
      window.addEventListener('sanabil-offline-confirmed',onConfirmed);
      return;
    }
    const verifyStarted=performance.now();
    try{
      await confirmSaved(s,x);
      window.SanabilPerformance?.recordActual('save_student_verify',performance.now()-verifyStarted);
    }
    catch(err){
      if(status){status.textContent='تعذر تأكيد الحفظ · المسودة محفوظة';status.dataset.saved='draft'}
      throw Error('أُرسل طلب الحفظ، ولكن التحقق من البيانات لم يكتمل: '+err.message+' المسودة محفوظة على الجهاز.');
    }
    const unchanged=JSON.stringify(drafts[s.studentId]||null)===before;
    if(unchanged){clearDraft(i);window.SanabilPerformance?.recordActual('save_student',performance.now()-realSaveStarted)}
    if(status){status.textContent=unchanged?'تم الحفظ والتحقق من الخادم':'حُفظت نسخة سابقة · توجد تعديلات أحدث';status.dataset.saved=unchanged?'saved':'draft'}
    msg(box,unchanged?'تم حفظ حصيلة '+s.fullName+' والتأكد من مطابقة التقديرات والعدادات في قاعدة البيانات.':'تم حفظ نسخة سابقة من حصيلة '+s.fullName+'، لكن توجد تعديلات أحدث لم تُحفظ بعد.');
    window.SanabilLiveOps?.record?.(circle,'outcome_save',performance.now()-realSaveStarted,true);
    updateOutcomeIssues();
    }catch(error){
      const reason=error?.message||'تعذر تأكيد الحفظ من الخادم';
      saveErrors.set(i,reason);
      const status=box.querySelector('[data-save-status="'+i+'"]');
      if(status){status.textContent=reason+' · لم تُؤكَّد الحصيلة';status.dataset.saved='draft'}
      updateOutcomeIssues();
      throw Error('حصيلة '+s.fullName+': '+reason);
    }
    })();
    studentSaves.set(i,pending);
    try{return await pending}finally{if(studentSaves.get(i)===pending)studentSaves.delete(i)}
  };
  students.forEach((s,i)=>action(box,box.querySelector('[data-action="save-student-'+i+'"]'),async()=>{
    const roster=box._sanabilDayRoster;
    const ticket=roster?.approvalTicket(i);
    const result=await saveOneStudent(i);
    roster?.approved(i,ticket);
    return result;
  }));
  // Debounce each edited student, and use the exact existing guarded write/readback.
  // Never upload provisional 'all excellent' grades before teacher verification.
  const autoTimers=new Map(),autoPending=new Set(),autoInFlight=new Set(),saveErrors=new Map();
  const autoStatus=()=>autoPending.size===1?'حصيلة واحدة في انتظار الحفظ التلقائي':autoPending.size+' حصائل في انتظار الحفظ التلقائي';
  const autoBadge=document.createElement('small');
  autoBadge.className='sl-autosave-message';autoBadge.setAttribute('role','status');
  box.querySelector('.sl-savebar-copy')?.append(autoBadge);
  const issuePanel=document.createElement('details');
  issuePanel.className='sl-outcome-issues';
  issuePanel.style.cssText='grid-column:1 / -1;width:100%;margin:12px 0;padding:12px;border:1px solid #a3c5b7;border-radius:12px;direction:rtl;max-width:100%;';
  const issueTitle=document.createElement('summary');issueTitle.style.cssText='cursor:pointer;font-weight:800;line-height:1.7';
  const issueList=document.createElement('div');issueList.style.cssText='display:grid;gap:8px;margin-top:12px;max-height:40vh;overflow:auto';
  issuePanel.append(issueTitle,issueList);
  box.querySelector('.sl-outcome-savebar')?.prepend(issuePanel);
  const showStudent=i=>{
    const found=box._sanabilDayRoster?.open(i)||box._sanabilQuick?.showDetailed?.(i);
    const card=box.querySelector('[data-student-card="'+i+'"]');
    if(!found&&card){
      if(box.classList.contains('sl-quick-mode'))box.querySelector('.sl-quick-mode-toggle')?.click();
      card.scrollIntoView({behavior:'smooth',block:'center'});
    }
    if(!card){msg(box,'تعذر تحديد بطاقة الطالب، أعد فتح الحصيلة دون حذف المسودات.',true);return}
    card.querySelector('[data-save-status]')?.setAttribute('role','alert');
  };
  updateOutcomeIssues=()=>{
    const problems=students.map((student,i)=>({student,i,status:box.querySelector('[data-save-status="'+i+'"]')}))
      .filter(x=>!!drafts[x.student.studentId]||['draft','queued','saving'].includes(x.status?.dataset.saved)||saveErrors.has(x.i));
    issuePanel.hidden=!problems.length;
    issueTitle.textContent=problems.length===1?'حصيلة طالب واحد لم تُؤكَّد في الخادم — اضغط لعرضه':
      problems.length+' حصائل لم تُؤكَّد في الخادم — اضغط لعرض الطلاب';
    autoBadge.textContent=problems.length?issueTitle.textContent:'جميع المسودات المحفوظة أُكّدت على الخادم';
    issueList.replaceChildren();
    for(const {student,i,status} of problems){
      const link=document.createElement('button');link.type='button';link.className='button button-soft';
      link.style.cssText='display:block;text-align:right;white-space:normal;overflow-wrap:anywhere;min-height:50px';
      const reason=saveErrors.get(i)||status?.textContent||'مسودة محلية تنتظر التحقق';
      link.textContent=student.fullName+' — '+reason+' · عرض الحصيلة';
      link.addEventListener('click',()=>showStudent(i));issueList.append(link);
    }
  };
  updateOutcomeIssues();
  const drainAuto=async()=>{
    if(!box.isConnected||readOnly)return;
    while(autoInFlight.size<2&&autoPending.size){
      const i=[...autoPending].find(index=>!autoInFlight.has(index));
      if(i===undefined)break;
      const manualButton=box.querySelector('[data-action="save-student-'+i+'"]');
      if(manualButton?.disabled){setTimeout(drainAuto,700);break}
      autoPending.delete(i);
      const x=rowData(students[i],i);
      if(box._sanabilQuick?.isProvisional?.(i)){updateOutcomeIssues();continue}
      try{validateRow(students[i],x)}catch(error){
        const reason=error?.message||'حصيلة غير مكتملة';
        saveErrors.set(i,reason);
        const status=box.querySelector('[data-save-status="'+i+'"]');
        if(status){status.textContent=reason+' · المسودة باقية';status.dataset.saved='draft'}
        updateOutcomeIssues();continue
      }
      if(!drafts[students[i].studentId])continue;
      if(box.querySelector('[data-save-status="'+i+'"]')?.dataset.saved==='queued')continue;
      if(autoInFlight.has(i))continue;
      autoInFlight.add(i);
      (async()=>{
        const status=box.querySelector('[data-save-status="'+i+'"]');
        try{
          if(status){status.textContent='جارٍ حفظ الحصيلة تلقائيًا…';status.dataset.saved='saving'}
          await saveOneStudent(i,{defer:true});
        }catch(error){
          const reason=error?.message||'تعذر الحفظ';
          saveErrors.set(i,reason);
          if(status){status.textContent=reason+' · المسودة محفوظة';status.dataset.saved='draft'}
          updateOutcomeIssues();
          console.warn('حفظ تلقائي:',reason);
        }finally{
          autoInFlight.delete(i);
          updateOutcomeIssues();
          drainAuto();
        }
      })();
    }
  };
  scheduleOutcomeAutoSave=i=>{
    if(readOnly||!needsDayAttendance(activeKind(students[i].studentId)))return;
    if(autoTimers.has(i))clearTimeout(autoTimers.get(i));
    autoTimers.set(i,setTimeout(()=>{
      autoTimers.delete(i);autoPending.add(i);updateOutcomeIssues();drainAuto();
    },1100));
  };
  updateOutcomeIssues();
  action(box,box.querySelector('[data-action="save-attendance"]'),async()=>{const attendanceWriteAt=performance.now();validateAttendance();await ensureCircleSession(circle,date,true);const payload=students.filter(s=>needsDayAttendance(activeKind(s.studentId))).map(s=>{
    const i=students.indexOf(s);return{studentId:s.studentId,status:states[i].attendance,
      absenceReason:states[i].attendance==='absent'?states[i].absenceReason:null,note:val(form,'note'+i)||null};
  });
  if(!payload.length){msg(box,'هذا يوم إجازة أو غير محتسب ولا يوجد تحضير.');return}const r=await rpcOffline('save_student_attendance_guarded',{p_circle_id:circle,p_date:date,p_rows:payload},'تحضير الطلاب');msg(box,r.queued?'حُفظ التحضير محليًا وسيتم إرساله تلقائيًا فور عودة الاتصال.':`تم حفظ تحضير ${r.saved} طالبًا.`);if(!r.queued)window.SanabilLiveOps?.record?.(circle,'attendance_save',performance.now()-attendanceWriteAt,true)});
  renderSummary();
  window.SanabilLiveOps?.record?.(circle,'session_open',performance.now()-liveSessionOpenedAt,true);
  // Quick mode uses the same guarded draft, grading, and server-verified save pipeline.
  window.SanabilQuickOutcomes?.mount?.({
    box,form,students,states,readOnly,activeKind,needsDayAttendance,showCounters,
    gradeValue,setGrade:(state,key,value,source)=>{
      setGrade(state,key,value);
      const i=states.indexOf(state);if(i>=0)recordGradeSource(i,key,source);
    },metricFor,setMetric,persistDraft,syncCard,
    complexId:l.circles.find(c=>c.id===circle)?.complex_id||'',
    sessionDate:date,
    bulkNominate:(!readOnly&&a.roles.includes('teacher'))?ids=>window.SanabilTeacherFastPath?.bulkNominate?.({
     students,studentIds:ids,circle,server:sb()
    }):null,
    changeAttendance:(i,value)=>{
      if(readOnly||!needsDayAttendance(activeKind(students[i].studentId)))return;
      const absent=value.startsWith('absent:');
      states[i].attendance=absent?'absent':value;
      states[i].absenceReason=absent?value.slice(7):'';
      const sel=box.querySelector('[data-quran-absence-reason="'+i+'"]');
      if(sel)sel.value=states[i].absenceReason;
      syncCard(i);persistDraft(i);
    },
    bulkDayKind:async(studentIds,kind)=>{
      if(readOnly)throw Error('هذه الجلسة لا تسمح بالتعديل.');
      if(!studentIds?.length)throw Error('لم تحدد طلابًا.');
      if(Object.keys(drafts).length&&
        !confirm('توجد مسودات حصائل لم تُعتمد. سيُعاد فتح الجلسة بعد تصنيف اليوم؛ تأكد من عدم فقد أي مسودة. متابعة؟'))throw Error('أُلغيت العملية حفاظًا على المسودات.');
      await ensureCircleSession(circle,date,true);
      const output=await rpc('set_day_types_bulk_guarded',{
        p_circle_id:circle,p_date:date,p_day_type:kind,p_student_ids:studentIds
      });
      msg(box,'تم تعديل يوم '+(output.updated||0)+' من '+studentIds.length+' طالبًا دفعة واحدة.');
      reloadDay();
    }
  });
  if(box._sanabilDayRoster&&box.classList.contains('sl-quick-mode'))box.querySelector('.sl-quick-mode-toggle')?.click();
  // Teacher shortcuts are explicitly selected; no learner is ever advanced automatically.
  window.SanabilTeacherProductivity?.mount?.({
    box,circle,date,teacherId:activeUserId,students,readOnly
  });
  students.forEach((s,i)=>{
    syncCard(i,false);
    const mushafAssignments=[['m-'+i,s.memorization,'memorization'],['s-'+i,s.recentReview,'recentReview'],...(s.reviews||[]).map((a,j)=>['r-'+i+'-'+j,a,'review:'+a.planId])];
    for(const [id,a,track] of mushafAssignments){
      const btn=box.querySelector(`[data-action="mushaf-${id}"]`);
      if(btn)action(box,btn,async()=>{
        if(!mushaf)throw Error('لم يصل تحديث المصحف. حدّث الصفحة وأعد المحاولة.');
        const blocked=()=>readOnly||activeKind(s.studentId)==='test'||!needsDayAttendance(activeKind(s.studentId))||!['present','late'].includes(states[i].attendance);
        const quick=box._sanabilQuick;
        let timer;
        const policyOk=!blocked()&&typeof quick?.gradeFromMushaf==='function'&&await Promise.race([
          quick.policyReady,new Promise(resolve=>{timer=setTimeout(()=>resolve(false),5000)})
        ]).finally(()=>clearTimeout(timer));
        if(!btn.isConnected)return;
        const data=mushafNotes[i],manual=()=>((data.manual||[]).includes(track)||gradeValue(states[i],track)==='لم يسمع');
        const score=marks=>quick.gradeFromMushaf(track,mushaf.countMarks(a,marks,track));
        const gradeText=()=>{const value=gradeValue(states[i],track);
          return (!policyOk?'التقدير الحالي: ':manual()?'التقدير اليدوي: ':'التقدير: ')+(value||'غير محدد')
            +(!policyOk&&!blocked()?' · تعذّر تحميل لائحة المجمع':'');};
        const refresh=()=>{syncCard(i);quick?.refresh?.(i);persistDraft(i,{schedule:false});};
        const applyAutoGrade=policyOk?next=>{
          if(blocked())throw Error('التحرير غير متاح لهذه الحصيلة.');
          setGrade(states[i],track,score(next));recordGradeSource(i,track,'rubric');refresh();
        }:undefined;
        mushaf.open({assignment:a,track,anchor:btn,marks:data.marks,readOnly:blocked(),gradeText,applyAutoGrade,onChange:next=>{
          if(blocked())throw Error('التحرير غير متاح لهذه الحصيلة.');
          const proposed=outcomeNote({att:states[i].attendance,note:val(form,'note'+i),mushafMarks:next,mushafManual:data.manual});
          if(proposed.length>12000)throw Error('بلغت الحصيلة الحد المسموح للملاحظات.');
          const prev=mushaf.countMarks(a,data.marks,track),now=mushaf.countMarks(a,next,track);
          data.marks=next;
          if(policyOk&&!manual()&&(prev.errors!==now.errors||prev.doubts!==now.doubts)){
            setGrade(states[i],track,score(next));recordGradeSource(i,track,'rubric');
          }
          refresh();
        }});
      });
      const edit=box.querySelector(`[data-action="adjust-${id}"]`);
      if(edit)openInlineRangeEditor(a,id.startsWith('m-')?'الحفظ الجديد':id.startsWith('s-')?'المراجعة الصغرى':'المراجعة الكبرى',id,s.studentId);
    }
    const md=box.querySelector(`[data-action="metrics-${i}"]`);if(md)action(box,md,()=>{if(['absent','excused'].includes(states[i].attendance))throw Error('لا تسجل تفاصيل تسميع لطالب غائب أو مستأذن.');editMetrics(s.fullName,metrics.get(s.studentId),x=>{metrics.set(s.studentId,x);msg(box,'حُفظت التفاصيل مؤقتًا؛ احفظ حصيلة الحلقة لتثبيتها.')})});
    const bw=box.querySelector(`[data-action="wa-${i}"]`);if(bw)action(box,bw,async()=>{
      const x=rowData(s,i);if(!x.att)throw Error('حدّد حالة حضور الطالب أولًا.');
      if(!['absent','excused'].includes(x.att))validateRow(s,x);
      // افتح نافذة واتساب في ضغطة المعلم نفسها لتجنب حظرها عند انتظار رابط ولي الأمر.
      const phone=waPhone(s.guardianPhone);
      if(!phone||phone.length<10)throw Error('لا يوجد رقم جوال صحيح لولي الأمر.');
      const popup=window.open('about:blank','_blank');
      // A blocked popup falls back to the ready dialog's direct link.
      try{
        // لا تُرسل حصيلة غير مؤكدة؛ رسالة الغياب والاستئذان تعتمد على الحضور المحفوظ.
        try{await confirmSaved(s,x)}
        catch(e){
          if(readOnly)throw Error('لا يمكن إرسال الحصيلة قبل اعتمادها: '+e.message);
          // The teacher explicitly requested sharing: save the assessment
          // first, then demand an authoritative readback before composing.
          await saveOneStudent(i);
          try{await confirmSaved(s,x)}
          catch(err){throw Error('لم يؤكد الخادم هذه الحصيلة بعد؛ لن تُرسل نسخة غير معتمدة. '+err.message)}
        }
        const portal=await optionalGuardianLink(s.studentId);
        const text=guardianWhatsappMessage({
          studentName:s.fullName,date,status:x.att,
          memorization:{assignment:s.memorization,grade:x.ratings.memorization},
          recentReview:{assignment:s.recentReview,grade:x.ratings.recentReview},
          reviews:(s.reviews||[]).map((r,j)=>({
            name:r.planName||'المراجعة الكبرى '+(j+1),assignment:r,
            grade:x.ratings.reviewPlans[r.planId]||''
          })),
          notes:x.note,portal
        });
        if(JSON.stringify(rowData(s,i))!==JSON.stringify(x))throw Error('تغيرت الحصيلة أثناء تجهيز الرسالة؛ احفظ التعديل ثم أعد المشاركة.');
        readyWhatsApp(phone,text,popup);
      }catch(err){try{popup?.close()}catch{}throw err}
    });
    const bi=box.querySelector(`[data-action="img-${i}"]`);if(bi)action(box,bi,async()=>{const x=rowData(s,i);if(!x.att)throw Error('حضّر الطالب أولًا.');if(!['absent','excused'].includes(x.att))validateRow(s,x);const reviewText=x.reviews.length?x.reviews.map(r=>r.name+': '+r.assignment+(r.grade?' · '+r.grade:'')).join('؛ '):'—';await shareOutcomeImage(s.fullName,date,x.lesson,x.recent,reviewText,{memorization:x.ratings.memorization,recentReview:x.ratings.recentReview,review:''},x.att,x.note)});
    const week=box.querySelector('[data-action="weekly-'+i+'"]');
    if(week)action(box,week,()=>shareStudentWeekOnWhatsapp(s.studentId,s.fullName,s.guardianPhone));
    const pg=box.querySelector(`[data-action="portal-${i}"]`);if(pg)action(box,pg,()=>showGuardianLink(box,s.studentId,s.fullName))
  });
  if(readOnly){
    box.querySelectorAll('[data-quran-absence-reason],[data-att-student],[data-grade-student],[data-metric-step],[data-metric-count],[data-action="all-present"],[data-action="save-attendance"],[data-action^="save-student-"],[data-action="close-outcome-session"]').forEach(el=>{el.disabled=true;el.setAttribute('aria-disabled','true')});
  }
  if(readOnly){const verify=box.querySelector('.sl-savebar-submit');if(verify){verify.title=sessionInfo?.reason||'الجلسة للعرض فقط';const label=verify.querySelector('span:last-child');if(label)label.textContent='التحقق من إتاحة حفظ الحصيلة';}}
  submit(form,async()=>{
    if(readOnly){
      const fresh=await rpcDirect('circle_session_access',{p_circle_id:circle,p_date:date});
      if(fresh?.allowed){msg(root,'تجدّدت صلاحية الحفظ. أعد فتح الجلسة لاستكمال الحصائل.');reloadDay();return}
      throw Error('الحفظ غير متاح حاليًا بحسب ضوابط الحلقة: '+(fresh?.reason||sessionInfo?.reason||'راجع مشرف المجمع')+'. لن تُفقد أي مسودة محفوظة على الجهاز.');
    }
    const realSaveStarted=performance.now();
    const captured=students.map((s,i)=>({s,i,kind:activeKind(s.studentId)}))
      .filter(item=>needsDayAttendance(item.kind));
    if(!captured.length){msg(box,'جميع الطلاب في إجازة أو يوم غير محتسب؛ لا تسجل حصيلة اليوم.');return}
    await ensureCircleSession(circle,date,true);
    const failures=[],queued=[];
    // Each student is saved and verified independently; one invalid record must
    // never prevent other classmates from being confirmed and cleared locally.
    for(const {s,i} of captured){
      const status=box.querySelector('[data-save-status="'+i+'"]');
      if(!drafts[s.studentId]&&status?.dataset.saved==='saved')continue;
      // A previously queued payload remains in IndexedDB until acknowledged.
      // Re-submitting it here would create duplicate pending operations.
      if(status?.dataset.saved==='queued'){queued.push(s.fullName);continue}
      try{
        const row=rowData(s,i);
        validateRow(s,row);
        await saveOneStudent(i);
        if(status?.dataset.saved==='queued')queued.push(s.fullName);
      }catch(error){
        const reason=String(error?.message||'تعذر الحفظ');
        saveErrors.set(i,reason);
        if(status){status.dataset.saved='draft';status.textContent=reason+' · المسودة محفوظة'}
        failures.push(s.fullName+' — '+reason);
      }
      updateOutcomeIssues();
    }
    const remaining=Object.keys(drafts).filter(id=>students.some(s=>s.studentId===id));
    if(failures.length||queued.length||remaining.length){
      updateOutcomeIssues();
      issuePanel.open=true;
      msg(box,'لم تُغلق الجلسة. تم حفظ ما أمكن والتحقق منه، وبقيت '+remaining.length+
        ' مسودات على الجهاز، منها '+failures.length+' تحتاج معالجة و'+queued.length+
        ' تنتظر المزامنة. راجع أسماء الطلاب وأسباب التعثر في «حصائل لم تُؤكَّد» ثم أعد المحاولة.',true);
      scheduleOfflineSync(1200);
      return;
    }
    localStorage.removeItem(activeSessionKey);
    window.SanabilPerformance?.recordActual('save_all',performance.now()-realSaveStarted);
    box.innerHTML='<p class="sl-message" role="status">تم حفظ حصائل جميع الطلاب المطلوبين والتحقق من الخادم، وأُغلقت الجلسة دون مسودات معلقة.</p>';
  });
  window.SanabilPerformance?.record('session:render',performance.now()-renderStarted);
  // Optional navigation must never delay opening attendance or outcome controls.
  if(noScheduledAssignments){
   const owner=box.querySelector('.sl-outcome-session');
   measure('session:next-day',()=>result(sb().from('plan_days').select('date_key').eq('circle_id',circle).gte('date_key',date).order('date_key',{ascending:true}).limit(1)))
    .then(days=>{const next=days?.[0]?.date_key;if(!next||next===date||!owner?.isConnected)return;
     const target=box.querySelector('.sl-outcome-info');if(!target)return;
     const btn=document.createElement('button');btn.type='button';btn.className='button button-soft';btn.textContent='عرض اليوم التعليمي التالي: '+next;
     btn.onclick=()=>{root.querySelector('[name="date"]').value=next;root.querySelector('[data-action="load"]')?.click()};target.append(btn);
    }).catch(e=>console.warn('تعذر تحديد اليوم التعليمي التالي',e));
  }
 })
 let pendingRefreshObserver=null;
 const refreshSelection=()=>{
   const btn=root.querySelector('[data-action="load"]');
   root.querySelector('.sl-data').innerHTML='<p class="sl-outcome-info" role="status">جارٍ تحديث طلاب الحلقة ومقرراتهم…</p>';
   if(!btn)return;
   if(!btn.disabled){btn.click();return}
   // لا تُهمَل آخر حلقة/تاريخ اختاره المعلم إذا تغيّر المدخل أثناء تحميل سابق.
   if(pendingRefreshObserver)return;
   pendingRefreshObserver=new MutationObserver(()=>{
     if(btn.disabled)return;
     pendingRefreshObserver.disconnect();pendingRefreshObserver=null;
     if(root.isConnected)btn.click();
   });
   pendingRefreshObserver.observe(btn,{attributes:true,attributeFilter:['disabled']});
 };
 root.querySelector('[name="circle"]').addEventListener('change',()=>{localStorage.setItem(selectedCircleKey,val(root,'circle'));refreshSelection()});
 root.querySelector('[name="date"]').addEventListener('change',refreshSelection);
 await mountTeacherTools(root,a);
 const viewModes=a.roles.includes('teacher')?await teacherViewModes():[];
 const modeFor=c=>viewModes.find(x=>x.complex_id===c?.complex_id)?.mode||'both';
 const fastPath=window.SanabilTeacherFastPath;
 const launch=fastPath?.consumeLaunch?.(activeUserId,l.circles);
 const fastSession=fastPath?.mountOutcomes?.({root,access:a,user:activeUserId,circles:l.circles,
  navigate:navigateView,server:sb(),modeFor});
 if(launch){
  root.querySelector('[name="circle"]').value=launch.circle;
  root.querySelector('[name="date"]').value=launch.date;
  fastSession?.update?.();
  setTimeout(()=>{if(root.isConnected)root.querySelector('[data-action="load"]')?.click()},0);
 }else try{const active=JSON.parse(localStorage.getItem(activeSessionKey)||'null');
  // تبقى جلسة اليوم مفتوحة عند التنقل ولو كان تاريخ الحصيلة المختار مختلفًا عن اليوم الحالي.
  const openedDay=active?.openedAt?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(active.openedAt)):null;
  if(active?.date&&openedDay===today()&&l.circles.some(c=>c.id===active.circle)){
   root.querySelector('[name="circle"]').value=active.circle;root.querySelector('[name="date"]').value=active.date;
   setTimeout(()=>root.querySelector('[data-action="load"]')?.click(),0);
  }
 }catch{}
}


async function talaqqinPlansPage(root,scope){
 const all=scope?.circles||[],noorani=all.filter(isNooraniCircle),bayan=all.filter(isNoorBayanCircle);
 const actor=await access();
 const canManageComplex=(actor?.roles||[]).some(x=>['admin','manager','supervisor'].includes(x));
 root.innerHTML='<section class="sl-session-head"><div><span class="sl-kicker">الخطط التعليمية</span><h2>خطط حلقات التلقين</h2>'+
  '<p>لكل مسار منهجه وخطته وحصيلته.</p></div></section><nav class="sl-plan-type-tabs" aria-label="مسارات حلقات التلقين">'+
  (bayan.length?button('مسار نور البيان','talaqqin-bayan'):'')+(noorani.length?button('مسار القاعدة النورانية','talaqqin-noorani'):'')+
  '</nav><section data-talaqqin-body></section>';
 const box=root.querySelector('[data-talaqqin-body]'),tabs=['bayan','noorani'];
 let pending=0;
 const pick=async key=>{
  const token=++pending,section=document.createElement('section');
  box.replaceChildren(section);
  for(const value of tabs){
   const tab=root.querySelector('[data-action="talaqqin-'+value+'"]');
   if(tab){tab.setAttribute('aria-pressed',String(key===value));tab.classList.toggle('button-primary',key===value)}
  }
  if(key==='bayan'){await noorBayanPlansPage(section,{...scope,circles:bayan});return}
  if(token!==pending)return;
  section.innerHTML='<section class="sl-plan-catalog"><h3>القاعدة النورانية · ١٦ درسًا</h3>'+
   '<p>طبّق خطة الحلقة أو افتراضي المجمع، ثم خصّص مستوى أي طالب ومقداره عند الحاجة.</p>'+
   button('الخطة العامة للنورانية','noorani-plan')+button('الدروس صوتًا وصورة','noorani-media')+'</section>';
  action(section,section.querySelector('[data-action="noorani-plan"]'),()=>openNooraniWorkspace(noorani,null,null,canManageComplex));
  action(section,section.querySelector('[data-action="noorani-media"]'),()=>openNooraniPractice(1));
 };
 for(const key of tabs)action(root,root.querySelector('[data-action="talaqqin-'+key+'"]'),()=>pick(key));
 if(bayan.length||noorani.length)await pick(bayan.length?'bayan':'noorani');
 else box.textContent='لا توجد حلقات تلقين مسندة إلى حسابك.';
}
async function noorBayanPlansPage(root,scope){
  const circles=(scope?.circles||[]).filter(isNoorBayanCircle);
  if(!circles.length){
    root.innerHTML='<section class="sl-session-head"><h2>خطط حلقات التلقين</h2><p>لم تُسند إليك حاليًا حلقة تلقين نشطة.</p></section>';
    return;
  }
  root.innerHTML='<section class="sl-session-head"><h2>خطط الطلاب · حلقات التلقين</h2><p>حدد موضع البداية، واضبط مدة الوحدات لكل طالب، وأنشئ الدروس الخاصة أو مدّد الدرس عند الحاجة. تبقى هذه الإعدادات خارج صفحة الحصيلة اليومية.</p></section><p class="sl-help">جارٍ جلب خطط التلقين…</p>';
  const all=await rpc('get_talaqqin_dashboard',{});
  const circleIds=new Set(circles.map(x=>x.id));
  const students=(all||[]).filter(x=>circleIds.has(x.circleId)).sort((a,b)=>String(a.fullName||'').localeCompare(String(b.fullName||''),'ar'));
  root.innerHTML='<section class="sl-session-head"><div><span class="sl-kicker">خطط الطلاب</span><h2>خطط نور البيان · حلقات التلقين</h2>'
    +'<p>يمكن تقصير مدة وحدات نور البيان أو زيادتها بالأسابيع حسب مستوى الطالب، ولو تجاوز مجموعها خمسين أسبوعًا. تمديد الدرس بالأيام من الحصيلة اليومية.</p></div>'
    +button('عرض منهج نور البيان','tl-reference')+'</section>'
    +(students.length?'<div class="sl-plan-grid">'+students.map((r,i)=>{
       const l=r.lesson||{},weeks=r.pacing?.totalWeeks||50;
       const circle=circles.find(c=>c.id===r.circleId);
       return '<article class="sl-plan-card sl-tl-plan-card"><header><div><span class="sl-plan-type">حلقات التلقين</span><h3>'+esc(r.fullName)+'</h3>'
        +'<small>'+esc(circle?.name||'')+'</small></div>'
        +'<span class="sl-plan-status">'+esc(r.completed?'أتم المنهج':r.placementSet?'نشط':'بانتظار تحديد المستوى')+'</span></header>'
        +'<div class="sl-plan-facts"><span><b>الدرس الحالي</b>'+esc(r.completed?'أتم منهج نور البيان':r.placementSet?l.title||'—':'لم يحدد موضع البداية')+'</span>'
        +'<span><b>مدة الخطة الشخصية</b>'+esc(weeks)+' أسبوعًا</span>'
        +'<span><b>وحدة المنهج</b>'+esc(l.unitName||'—')+'</span>'
        +'<span><b>الدرس الخاص</b>'+esc(r.activeCustomLesson?'نشط':'لا يوجد')+'</span></div>'
        +'<div class="sl-card-actions">'
        +button(r.placementSet?'تعديل الموضع':'تحديد موضع البداية','tl-plan-place-'+i)
        +button('تعديل مدة الخطة بالأسابيع','tl-plan-pace-'+i)
        +(r.placementSet&&!r.completed&&r.lessonSource!=='custom'?button('زيادة مدة الدرس بالأسابيع','tl-plan-extend-'+i):'')
        +(r.placementSet&&!r.completed&&!r.activeCustomLesson?button('إضافة درس خاص','tl-plan-custom-'+i):'')
        +(r.activeCustomLesson?button('إلغاء الدرس الخاص','tl-plan-cancel-'+i):'')
        +'</div></article>';
     }).join('')+'</div>':'<p class="sl-message">لا يوجد طلاب نشطون في حلقات التلقين المسندة إليك.</p>');
  action(root,root.querySelector('[data-action="tl-reference"]'),showTalaqqinCurriculum);
  const refresh=()=>talaqqinPlansPage(root,scope);
  students.forEach((r,i)=>{
    action(root,root.querySelector('[data-action="tl-plan-place-'+i+'"]'),()=>placeTalaqqinStudent(root,r,refresh));
    action(root,root.querySelector('[data-action="tl-plan-pace-'+i+'"]'),()=>paceTalaqqinStudent(root,r,refresh));
    action(root,root.querySelector('[data-action="tl-plan-extend-'+i+'"]'),()=>extendTalaqqinLesson(root,r,refresh));
    action(root,root.querySelector('[data-action="tl-plan-custom-'+i+'"]'),()=>addCustomTalaqqinLesson(root,r,refresh));
    action(root,root.querySelector('[data-action="tl-plan-cancel-'+i+'"]'),()=>cancelCustomTalaqqinLesson(root,r,refresh));
  });
}

const sanabilPlanCatalogHtml=(methods=[],approved=null)=>{
 const escPlan=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const plans=[{name:'خطة حلقات بر الوالدين',code:'bir_alwalidayn',intro:'منهج متدرج للحفظ والمراجعة بحسب مقدار الدرس.'},
  {name:'برنامج أقوم',code:'aqom',intro:'برنامج بمسارين ومستويات أداء تراعي الفروق بين الطلاب.'},
  {name:'خطة خاصة',code:'custom',intro:'يحدد المعلم مقدار الحفظ والمراجعة بحسب مستوى الطالب.'},
  {name:'خطة علاجية',code:'remedial',intro:'مرحلة مؤقتة لمعالجة الضعف قبل الانتقال إلى المنهج المعتمد.'}];
 if(approved?.name)plans.unshift({name:approved.name,code:'complex_default',
  intro:'الخطة الافتراضية المعتمدة للمجمع. تُطبّق على الطالب الذي لا توجد لديه خطة نشطة.'});
 const detail=m=>{
  if(!m)return '<p>تُضبط التفاصيل عند اختيار المسار وإنشاء خطة الطالب.</p>';
  const config=m.config||{};
  let blocks=[];
  if(Array.isArray(config.levels))blocks.push('<b>مستويات المنهج</b><ul>'+config.levels.map(x=>
    '<li>'+escPlan(x.name||x.label||x.id||'مستوى')+
    (x.targetLines?' — '+escPlan(x.targetLines)+' أسطر':'')+
    (Array.isArray(x.targetPattern)?' — أنماط مقادير: '+escPlan(x.targetPattern.join('، '))+' أسطر':'')+
    '</li>').join('')+'</ul>');
  if(config.paths&&typeof config.paths==='object')blocks.push('<b>المسارات</b><ul>'+Object.entries(config.paths).map(([id,p])=>
   '<li>'+escPlan(p?.name||({path1:'المسار الأول',path2:'المسار الثاني'}[id]||id))+
   (Array.isArray(p?.levels)?' — '+p.levels.length+' مستويات':'')+'</li>').join('')+'</ul>');
  return blocks.join('')||'<p>تظهر تفاصيل المنهج ومستوياته عند إنشاء خطة الطالب.</p>';
 };
 return '<section class="sl-plan-catalog" dir="rtl"><h2>دليل الخطط التعليمية</h2>'+
  '<p>يمكن لمشرف المجمع الاطلاع على أنواع الخطط وآلياتها قبل إنشاء أي حلقة أو إضافة معلم أو طالب. العرض لا يُنشئ سجلات أو تكليفات.</p>'+
  '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:12px">'+
  plans.map(p=>{const m=(methods||[]).find(x=>x.code===p.code);
   return '<article style="border:1px solid #b9cec6;border-radius:12px;padding:14px"><h3>'+escPlan(m?.name||p.name)+'</h3>'+
    '<p>'+escPlan(m?.description||p.intro)+'</p><details><summary style="cursor:pointer;font-weight:700">عرض الآلية والمستويات</summary>'+
    '<div style="line-height:1.8;padding-top:9px">'+detail(m)+'</div></details></article>'}).join('')+'</div>'+
  '<p class="sl-help">التسلسل: إنشاء المجمع والحلقة ← إضافة المعلم والطلاب ← إعداد خطة الطالب. المراجعة الصغرى تتبع موضع الدرس، والمراجعة الكبرى تدور بحسب المقدار المختار.</p></section>';
};

const scopeStudentsToPlanCircle=(records,circleId)=>records.filter(student=>student.circle_id===circleId);
const complexPlanStages=[{id:'secondary',name:'الثانوية'},{id:'middle',name:'المتوسطة'},
 {id:'primary_upper',name:'الابتدائية العليا'},{id:'foundations',name:'التأسيس (الابتدائية الدنيا)'}];
const complexPlanGrades=[{id:'excellent',name:'ممتاز'},{id:'very_good',name:'جيد جدًا'},{id:'good',name:'جيد'}];
const complexPlanStageHint=value=>{
 const stage=String(value||'').trim();
 if(['ثانوي','الثانوي','الثانوية'].includes(stage))return 'secondary';
 if(['متوسط','المتوسط','المتوسطة'].includes(stage))return 'middle';
 if(['الابتدائية العليا','ابتدائي عليا'].includes(stage))return 'primary_upper';
 if(['الابتدائية الدنيا','التأسيس','ابتدائي دنيا'].includes(stage))return 'foundations';
 return '';
};
const complexPlanUnits=[
 {id:'lines',name:'أسطر'},{id:'pages',name:'صفحات'},{id:'ayahs',name:'آيات'},{id:'surahs',name:'سور'},
 {id:'juz',name:'أجزاء'},{id:'hizb',name:'أحزاب'},{id:'half_hizb',name:'أنصاف أحزاب'},{id:'quarter_hizb',name:'أرباع أحزاب'},{id:'lessons',name:'دروس'}
];
const complexPlanDirections=[{id:'toward_nas',name:'نحو الناس'},{id:'toward_fatiha',name:'نحو الفاتحة'}];
const complexPlanNames={memorization:'الحفظ الجديد',recent:'المراجعة الصغرى',major:'المراجعة الكبرى'};
const complexPlanDefault=(id,manage=false)=>rpcDirect('get_complex_plan_default',{p_complex_id:id,p_manage:manage});
const circlePlanDefault=(id,manage=false)=>rpcDirect('get_circle_plan_default',{p_circle_id:id,p_manage:manage});
const complexPlanEditorControl=()=>button('الخطة العامة للمجمع','complex-plan-default');
const complexPlanPlanAmount=t=>t?(String(t.amount)+' '+(complexPlanUnits.find(u=>u.id===t.unit)?.name||'')):'غير مفعّلة';
const renderComplexPlanReference=(label,body)=>body?'<details><summary>'+esc(label)+'</summary><p style="white-space:pre-line">'+esc(body)+'</p></details>':'';
async function openComplexPlanEditor(root,complex,circle=null){
 if(!complex&&!circle)throw Error('لا يوجد نطاق متاح للخطة.');
 const target=circle||complex,scopeLabel=circle?'الحلقة':'المجمع';
 const b=modal(circle?'الخطة العامة للحلقة':'الخطة العامة للمجمع');
 const stateBox=document.createElement('div');stateBox.setAttribute('aria-live','polite');
 b.append(stateBox);stateBox.textContent='جارٍ تحميل خطة '+target.name+'…';
 let state;
 const render=()=>{
   const draft=state.draft||state.approved||{name:'خطة '+target.name};
   const tracks=['memorization','recent','major'].map(k=>{
     const t=draft[k]||{}, review=k!=='memorization', required=review&&state.requireReviews;
     if(!review&&draft.boundaries)return '<fieldset class="sl-plan-builder"><legend>الحفظ الجديد</legend>'
       +select('اتجاه الحفظ',k+'Direction',complexPlanDirections,t.direction||'')
       +'<p class="sl-help">يُحدد المقدار من حدود المرحلة والتقدير أدناه.</p></fieldset>';
     const units=complexPlanUnits.filter(u=>k==='major'?!['lines','lessons'].includes(u.id):k==='recent'?['pages','ayahs','surahs','lessons'].includes(u.id):['lines','pages','ayahs','surahs'].includes(u.id));
     return '<fieldset class="sl-plan-builder"><legend>'+esc(complexPlanNames[k])+'</legend>'
       +(review?'<label><input name="'+k+'Enabled" type="checkbox" '+(draft[k]?'checked ':'')+(required?'aria-describedby="complex-required-reviews"':'')+'> إدراج '+esc(complexPlanNames[k])+' في الخطة</label>':'')
       +'<div class="form-grid two">'+select('الوحدة',k+'Unit',units,t.unit||'')
       +field('المقدار اليومي',k+'Amount','number',t.amount??'','min="1" max="45" step="1"')
       +(k==='recent'?'':select('الاتجاه',k+'Direction',complexPlanDirections,t.direction||''))
       +'</div></fieldset>';
   }).join('');
   const boundaries=draft.boundaries?'<fieldset class="sl-plan-builder"><legend>حدود الحفظ حسب المرحلة والتقدير</legend>'
     +complexPlanStages.map(st=>'<h4>'+esc(st.name)+'</h4><div class="form-grid two">'+complexPlanGrades.map(gr=>{
       const key=st.id+'_'+gr.id, t=draft.boundaries[st.id]?.[gr.id]||{};
       return select(gr.name+' · الوحدة',key+'Unit',complexPlanUnits.slice(0,2),t.unit||'')
         +field(gr.name+' · المقدار',key+'Amount','number',t.amount??'','required min="1" max="45" step="1"');
     }).join('')+'</div>').join('')
     +'<p class="sl-help">هذه الحدود تحدد مقدار الحفظ عند اختيار المرحلة والتقدير. استخدم «خطة خاصة» عندما ينص المرجع على أن يحدد المعلم المقدار.</p></fieldset>':'';
   stateBox.innerHTML='<p class="sl-rule-note"><b>'+esc(target.name)+'</b> · '+(state.approved?'مفعّلة للطلاب بلا خطة قائمة':state.inherits?'تتبع افتراضي المجمع: '+esc(state.inherits):'لا توجد افتراضية مفعّلة')
     +'</p><form><p>لا تتأثر الخطط أو الحصائل الحالية. عند إعداد خطة لأول مرة تُستخدم الافتراضية المعتمدة؛ يستطيع المعلم اختيار خطة خاصة أو علاجية بدلًا منها. '
     +(circle?'تتقدم افتراضية الحلقة على افتراضي المجمع.':'الحلقات التي لها افتراضية معتمدة تحتفظ بها.')+'</p>'
     +field('اسم الخطة','name','text',draft.name,'required maxlength="120"')
     +(state.requireReviews?'<p id="complex-required-reviews" class="sl-help">حدد المراجعة الصغرى والكبرى كلًّا على حدة قبل الاعتماد.</p>':'')
     +renderComplexPlanReference('مرجع الحفظ',draft.memorizationPolicy)
     +renderComplexPlanReference('مرجع المراجعة',draft.reviewPolicy)+tracks+boundaries
     +'<div class="sl-toolbar">'+button('حفظ مسودة','complex-draft')+button('اعتمادها خطة افتراضية','complex-approve')
     +(state.approved?button('إيقاف الافتراضية','complex-disable'):'')+'</div></form>';
   const form=stateBox.querySelector('form');
   form.addEventListener('submit',event=>event.preventDefault());
   let busy=false;
   const save=async mode=>{
     if(busy)return;
     let config=null;
     if(mode!=='disable'){
       if(!form.reportValidity())return;
       config={...draft,name:val(form,'name').trim()};
       for(const k of ['memorization','recent','major']){
         if(k==='memorization'&&draft.boundaries){
           const direction=val(form,k+'Direction');config[k]=direction?{direction}:null;continue;
         }
         const unit=val(form,k+'Unit'), amount=Number(val(form,k+'Amount')), direction=k==='recent'?null:val(form,k+'Direction');
         const use=k==='memorization'?!!(unit||amount||direction):form.elements[k+'Enabled'].checked;
         if(use&&(!unit||!Number.isInteger(amount)||amount<1||amount>45||(k!=='recent'&&!direction)))
           throw Error('استكمل الوحدة والمقدار والاتجاه في قسم '+complexPlanNames[k]+'.');
         config[k]=use?{unit,amount,...(direction?{direction}:{})}:null;
       }
       if(draft.boundaries)config.boundaries=Object.fromEntries(complexPlanStages.map(st=>[st.id,
         Object.fromEntries(complexPlanGrades.map(gr=>{const key=st.id+'_'+gr.id;
           return [gr.id,{unit:val(form,key+'Unit'),amount:Number(val(form,key+'Amount'))}];
         }))]));
     }
     if(mode==='approve'&&!confirm((circle?'تفعيل الافتراضية لهذه الحلقة فقط':'تفعيل الافتراضية على مستوى المجمع')+'، دون تغيير الخطط أو الحصائل الحالية؟'))return;
     if(mode==='disable'&&!confirm('إيقاف الافتراضية دون تعديل خطط أي طالب حالي؟'))return;
     busy=true;
     const controls=Array.from(form.elements);controls.forEach(e=>{e.disabled=true});
     try {
       state=await rpcDirect(circle?'set_circle_plan_default':'set_complex_plan_default',
         {...(circle?{p_circle_id:circle.id}:{p_complex_id:complex.id}),p_expected_revision:state.revision,p_action:mode,p_draft:config});
       render();msg(stateBox,mode==='draft'?'حُفظت المسودة دون تغيير الخطة المفعلة.':mode==='approve'?(circle?'اعتُمدت الخطة الافتراضية للحلقة.':'اعتُمدت الخطة الافتراضية للمجمع.'):'أُوقفت الخطة الافتراضية. الخطة المحفوظة متاحة للتعديل.');
     } finally {busy=false;controls.forEach(e=>{e.disabled=false})}
   };
   for(const mode of ['draft','approve','disable'])action(stateBox,form.querySelector('[data-action="complex-'+mode+'"]'),()=>save(mode));
 };
 try{
   state=circle?await circlePlanDefault(circle.id,true):await complexPlanDefault(complex.id,true);
   if(!state?.canManage)throw Error('لا تملك صلاحية تعديل الخطة العامة ضمن هذا النطاق.');
   render();
 }catch(error){stateBox.textContent=error.message||'تعذر تحميل الخطة العامة.'}
}

function resolvePlanStudentTeacher(s,scope,actorId,teacherOnly){
 const c=(scope.circles||[]).find(c=>c.id===s.circle_id);
 if(!c)return s;
 const direct=(scope.circleTeachers||[]).filter(x=>x.circle_id===c.id&&x.active!==false)
  .sort((x,y)=>Number(y.is_primary===true)-Number(x.is_primary===true));
 const valid=(scope.teachers||[]).filter(t=>t.active!==false&&t.user_id&&t.complex_id===c.complex_id
  &&(!c.org_id||!t.org_id||c.org_id===t.org_id));
 const ids=new Set(direct.map(l=>l.teacher_id));
 const official=teacherOnly
  ?valid.filter(t=>t.user_id===actorId&&(ids.has(t.id)||t.circle_id===c.id))
        .sort((a,b)=>Number(b.circle_id===c.id)-Number(a.circle_id===c.id)||String(a.id).localeCompare(String(b.id)))[0]
  :direct.map(x=>valid.find(t=>t.id===x.teacher_id)).find(Boolean);
 const retain=teacherOnly?official?.id===s.teacher_id:ids.has(s.teacher_id);
 // The server checks the actual account and circle; never borrow another teacher identity.
 return official&&!retain?{...s,teacher_id:official.id,previous_teacher_id:s.teacher_id,
   assignment_note:'استُخدم معلم الحلقة المسند رسميًا بدل إسناد الطالب القديم.'}:s;
}
async function plansPage(root){
 const scope=await lookups();
 const accessInfo=await access();
 const canManageComplexPlan=(accessInfo?.roles||[]).some(role=>['admin','manager','supervisor'].includes(role));
 const manageDefault=complexId=>{
   const complexes=scope.complexes||[];
   if(complexId)return openComplexPlanEditor(root,complexes.find(c=>c.id===complexId));
   const picker=modal('اختر مجمعًا لإدارة خطته');
   picker.innerHTML=select('المجمع','complex',complexes)+button('فتح الخطة العامة','open-complex-plan');
   action(picker,picker.querySelector('[data-action="open-complex-plan"]'),()=>{
     const chosen=complexes.find(c=>c.id===val(picker,'complex'));
     if(!chosen)throw Error('اختر المجمع أولًا.');
     picker.closest('dialog').close();return openComplexPlanEditor(root,chosen);
   });
 };
 const defaultButton=canManageComplexPlan&&(scope.complexes||[]).length?complexPlanEditorControl():'';
 const bindComplexEditor=id=>action(root,root.querySelector('[data-action="complex-plan-default"]'),()=>manageDefault(id));
 const scopeKey='sanabil_plan_scope_v1:'+(accessInfo?.profile?.id||'');
 const wholeChoices=canManageComplexPlan?(scope.complexes||[]).map(c=>({id:'complex:'+c.id,name:'المجمع كاملًا · '+c.name,complex:c})):[];
 const currentWhole=wholeChoices.find(c=>c.id===localStorage.getItem(scopeKey));
 const talaqqinEntry=scope.circles.some(isTalaqqinPlanCircle)?button('خطط حلقات التلقين','open-talaqqin-plans'):'';
 const bindTalaqqinEntry=()=>action(root,root.querySelector('[data-action="open-talaqqin-plans"]'),async()=>{
   const b=modal('خطط حلقات التلقين');await talaqqinPlansPage(b,scope);
 });
 const scopePicker=(circles,current)=>wholeChoices.length
   ?select('نطاق الخطة','planCircle',[...wholeChoices,...circles],current)
   :select('الحلقة الحالية','planCircle',circles,current);
 const bindScopePicker=(circles,onCircle)=>{
   root.querySelector('[name="planCircle"]')?.addEventListener('change',event=>{
     const chosen=event.currentTarget.value;
     if(wholeChoices.some(c=>c.id===chosen)){
       localStorage.setItem(scopeKey,chosen);
       plansPage(root).catch(e=>msg(root,e.message,true));
     }else if(circles.some(c=>c.id===chosen)){
       localStorage.removeItem(scopeKey);onCircle(chosen);
     }
   });
 };
 if(currentWhole&&(!scope.circles.length||scope.circles.some(c=>!isTalaqqinPlanCircle(c)))){
   const [methods,approval]=await Promise.all([rpc('list_plan_methodologies',{}).catch(()=>[]),
     navigator.onLine?complexPlanDefault(currentWhole.complex.id).catch(()=>null):Promise.resolve(null)]);
   const circles=scope.circles.filter(c=>!isTalaqqinPlanCircle(c));
   root.innerHTML='<div class="sl-toolbar sl-plan-circle-filter">'+scopePicker(circles,currentWhole.id)+'</div>'+
     '<section class="sl-session-head"><div><span class="sl-kicker">نطاق الخطة: المجمع كاملًا</span><h2>'+esc(currentWhole.complex.name)+'</h2>'+
     '<p>أنشئ خطة افتراضية لجميع حلقات القرآن في هذا المجمع دون اختيار حلقة. وتبقى افتراضية الحلقة الخاصة مقدمة على افتراضي المجمع. الخطط والحصائل الحالية لا تتغير.</p></div></section>'+
     '<div class="sl-toolbar">'+defaultButton+talaqqinEntry+'</div>'+sanabilPlanCatalogHtml(methods,approval?.approved);
   bindComplexEditor(currentWhole.complex.id);bindTalaqqinEntry();
   bindScopePicker(circles,chosen=>{
     const actorId=accessInfo?.profile?.id||'';
     localStorage.setItem('sanabil_plan_selected_circle_v1:'+actorId,chosen);
     localStorage.setItem('sanabil_outcome_selected_circle_v1:'+actorId,chosen);
     plansPage(root).catch(e=>msg(root,e.message,true));
   });
   return;
 }
 // Catalog is available before a supervisor creates the first complex/circle/teacher/student.
 if(!scope.circles.length){
   const methods=await rpc('list_plan_methodologies',{}).catch(()=>[]);
   root.innerHTML=(wholeChoices.length?'<div class="sl-toolbar sl-plan-circle-filter">'+scopePicker([],'')+'</div>':'')+defaultButton+sanabilPlanCatalogHtml(methods)+'<p class="sl-empty">ابدأ بإنشاء الحلقات ثم إضافة المعلمين والطلاب لتفعيل إنشاء الخطط.</p>';
   bindComplexEditor();bindScopePicker([],()=>{});
   return;
 }
 if(scope.circles.every(isTalaqqinPlanCircle)){
   await talaqqinPlansPage(root,scope);
   return;
 }
 const talaqqinCircles=new Set(scope.circles.filter(isTalaqqinPlanCircle).map(c=>c.id));
 const [allStudents,methodologies,actor]=await Promise.all([
   rows('students','id,full_name,teacher_id,circle_id,current_surah,current_ayah,memorization_level,stage',{active:true}),
   rpc('list_plan_methodologies',{}).catch(()=>[]),
   accessInfo
 ]);
 const actorId=actor?.profile?.id||'';
 const actorRoles=new Set(actor?.roles||[]);
 const teacherOnly=actorRoles.has('teacher')&&!['admin','manager','supervisor'].some(role=>actorRoles.has(role));
 const teacherIds=new Set((scope.teachers||[]).filter(t=>t.active!==false&&t.user_id===actorId).map(t=>t.id));
 const assignedCircleIds=new Set((scope.teachers||[]).filter(t=>teacherIds.has(t.id)).map(t=>t.circle_id));
 for(const link of scope.circleTeachers||[])if(link.active!==false&&teacherIds.has(link.teacher_id))assignedCircleIds.add(link.circle_id);
 const planCircles=scope.circles.filter(c=>!talaqqinCircles.has(c.id)&&(!teacherOnly||assignedCircleIds.has(c.id)));
 const planCircleKey='sanabil_plan_selected_circle_v1:'+actorId;
 const outcomeCircleKey='sanabil_outcome_selected_circle_v1:'+actorId;
 const savedOutcomeCircle=localStorage.getItem(outcomeCircleKey);
 const savedPlanCircle=localStorage.getItem(planCircleKey);
 const selectedPlanCircle=planCircles.find(c=>c.id===savedOutcomeCircle)?.id
   ||planCircles.find(c=>c.id===savedPlanCircle)?.id
   ||planCircles.find(c=>allStudents.some(s=>s.active!==false&&s.circle_id===c.id))?.id
   ||planCircles[0]?.id||'';
 if(!selectedPlanCircle&&talaqqinCircles.size){await talaqqinPlansPage(root,scope);return}
 if(!selectedPlanCircle){
   root.innerHTML=(wholeChoices.length?'<div class="sl-toolbar sl-plan-circle-filter">'+scopePicker([],'')+'</div>':'')+defaultButton+sanabilPlanCatalogHtml(methodologies)+'<p class="sl-empty">لا توجد حلقة قرآن مسندة إلى حسابك لإعداد خطط طلابها.</p>';
   bindComplexEditor();bindScopePicker([],()=>{});
   return;
 }
 const complexId=planCircles.find(c=>c.id===selectedPlanCircle)?.complex_id||'';
 const approvedComplexPlan=complexId&&navigator.onLine
   ?await circlePlanDefault(selectedPlanCircle).catch(()=>null):null;
 const selectedCircle=planCircles.find(c=>c.id===selectedPlanCircle);
 const circleEditorButton=approvedComplexPlan?.canManage?button('الخطة الافتراضية للحلقة','circle-plan-default'):'';
 const bindCircleEditor=()=>action(root,root.querySelector('[data-action="circle-plan-default"]'),()=>
   openComplexPlanEditor(root,scope.complexes.find(c=>c.id===complexId),selectedCircle));
 const defaultScopeNote=approvedComplexPlan?.approved
   ?'<p class="sl-rule-note">الافتراضية المعتمدة: '+esc(approvedComplexPlan.approved.name)+' · '+
     (approvedComplexPlan.scopeToken?.startsWith('circle:')?'خطة الحلقة':'خطة المجمع الموروثة')+'</p>':'';
 const applyApprovedPlan=(approval,args)=>rpcDirect('apply_circle_plan_default',
   {...args,p_approved_revision:approval.approvedRevision,p_scope_token:approval.scopeToken});
 const students=scopeStudentsToPlanCircle(allStudents,selectedPlanCircle).filter(s=>!talaqqinCircles.has(s.circle_id))
   .map(s=>resolvePlanStudentTeacher(s,scope,actorId,teacherOnly));
 const quranStudentIds=new Set(students.map(s=>s.id));
 const staleAssignments=students.filter(x=>x.previous_teacher_id).length;

 if(!students.length){
   root.innerHTML='<div class="sl-toolbar sl-plan-circle-filter">'
     +scopePicker(planCircles,selectedPlanCircle)
     +defaultButton+circleEditorButton+talaqqinEntry+'</div>'+defaultScopeNote+sanabilPlanCatalogHtml(methodologies,approvedComplexPlan?.approved)
     +'<p class="sl-empty">لا يوجد طلاب نشطون في الحلقة المحددة. اختر حلقة أخرى أو أضف طلابًا لهذه الحلقة.</p>';
   bindComplexEditor(complexId);bindCircleEditor();bindTalaqqinEntry();
   bindScopePicker(planCircles,chosen=>{
     localStorage.setItem(planCircleKey,chosen);localStorage.setItem(outcomeCircleKey,chosen);
     plansPage(root).catch(e=>msg(root,e.message,true));
   });
   return;
 }
 const typeName={memorization:'الحفظ الجديد',recent_review:'المراجعة الصغرى',review:'المراجعة الكبرى'};
 const unitName={lines:'سطر',pages:'صفحة',ayahs:'آية',surahs:'سورة',juz:'جزء',hizb:'حزب',half_hizb:'نصف حزب',quarter_hizb:'ربع حزب'};
 const directionName={toward_nas:'نحو الناس',toward_fatiha:'نحو الفاتحة'};
 const week=[['0','الأحد'],['1','الاثنين'],['2','الثلاثاء'],['3','الأربعاء'],['4','الخميس'],['5','الجمعة'],['6','السبت']];
 const memUnits=[{id:'lines',name:'أسطر'},{id:'pages',name:'صفحات'},{id:'ayahs',name:'آيات'}];
 const customMemUnits=[...memUnits,{id:'surahs',name:'سور'}];
 const recentUnits=[{id:'pages',name:'صفحات'},{id:'ayahs',name:'آيات'},{id:'surahs',name:'سور'},{id:'lessons',name:'درس (آخر الدروس المكتملة)'}];
 const majorUnits=[{id:'quarter_hizb',name:'ربع حزب'},{id:'half_hizb',name:'نصف حزب'},{id:'hizb',name:'حزب'},{id:'juz',name:'جزء'},{id:'surahs',name:'سور'},{id:'pages',name:'صفحات'},{id:'ayahs',name:'آيات'}];
 const dirs=[{id:'toward_nas',name:'نحو الناس'},{id:'toward_fatiha',name:'نحو الفاتحة'}];
 const qpcUnits=new Set(['juz','hizb','half_hizb','quarter_hizb']);
 const commonDays=selected=>`<fieldset><legend>أيام الإجازة الأسبوعية</legend><div class="sl-checks">${week.map(([id,n])=>`<label><input type="checkbox" name="wd${id}" ${selected.includes(id)?'checked':''}> ${n}</label>`).join('')}</div></fieldset>`;
 const unitOptions=(el,items,value)=>{el.innerHTML=items.map(x=>`<option value="${x.id}">${x.name}</option>`).join('');el.value=items.some(x=>x.id===value)?value:items[0].id};
 const startBasisItems=[{id:'plan',name:'من تاريخ بدء الخطة'},{id:'test',name:'من موعد الاختبار القادم'}];
 const riyadhDate=x=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x));
 const resolvePlanStart=async form=>{
   if((val(form,'startBasis')||'plan')!=='test')return val(form,'start');
   const studentId=val(form,'student');if(!studentId)throw Error('اختر الطالب أولًا.');
   const q=sb().from('exam_schedules').select('scheduled_at,status').eq('student_id',studentId).gte('scheduled_at',new Date().toISOString()).neq('status','cancelled').order('scheduled_at',{ascending:true}).limit(1);
   const list=await result(q);
   if(!list.length)throw Error('لا يوجد للطالب موعد اختبار قادم؛ اختر البدء من تاريخ الخطة أو قم بجدولة الاختبار أولًا.');
   return riyadhDate(list[0].scheduled_at);
 };
 const methodItems=[
   {id:'bir_alwalidayn',name:'خطة حلقات بر الوالدين'},
   {id:'aqom',name:'برنامج أقوم'},
   {id:'custom',name:'خطة خاصة'},
   {id:'remedial',name:'خطة علاجية'}
 ];
 const predefinedMethods=new Set(['bir_alwalidayn','aqom']);
 const profileName={excellent:'ممتاز',average:'متوسط',weak:'ضعيف'};
 const normSurahName=s=>String(s||'').normalize('NFD').replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ء/g,'').replace(/ـ/g,'').trim();
 const studentStart=async student=>{
   if(!student?.current_surah)return null;
   const cat=await quranCatalog(),n=normSurahName(student.current_surah),row=(cat||[]).find(x=>normSurahName(x.name)===n);
   return row?{surahNo:Number(row.surahNo),ayahNo:Math.max(1,Number(student.current_ayah)||1)}:null;
 };
 const levelMatches=(lv,s,a)=>{
   const fs=Number(lv.fromSurahNo),ts=Number(lv.toSurahNo),fa=Number(lv.fromAyah||1),ta=Number(lv.toAyah||999);
   if(fs===ts)return s===fs&&a>=fa&&a<=ta;
   if(s===fs)return a>=fa;
   if(s===ts)return a<=ta;
   return s<fs&&s>ts;
 };
 const methodologyLevel=(code,path,s,a)=>{
   const m=(methodologies||[]).find(x=>x.code===code);if(!m)return null;
   const levels=code==='aqom'?(m.config?.paths?.[path]?.levels||[]):(m.config?.levels||[]);
   return levels.find(lv=>levelMatches(lv,Number(s),Number(a)||1))||null;
 };
 const methodologyByCode=code=>(methodologies||[]).find(x=>x.code===code);
 const methodLabel=p=>['complex_default','circle_default'].includes(p?.methodology_meta?.source)?(p.methodology_meta.name||'الخطة الافتراضية'):p?.methodology_code==='bir_alwalidayn'?'خطة حلقات بر الوالدين':p?.methodology_code==='aqom'?'برنامج أقوم':p?.methodology_code==='remedial'?'خطة علاجية':p?.methodology_code==='custom'?'خطة خاصة':'خطة خاصة';
 const targetMethodLabel=code=>code==='aqom'?'برنامج أقوم':'خطة حلقات بر الوالدين';

 root.innerHTML=`<div class="sl-toolbar sl-plan-circle-filter">${scopePicker(planCircles,selectedPlanCircle)}</div>${staleAssignments?'<p role="alert" class="sl-rule-note">تنبيه: '+staleAssignments+' طالبًا لهم إسنادات معلمين قديمة. سيستخدم إنشاء الخطة المعلم الرسمي للحلقة، ولن تُعدّل السجلات التاريخية تلقائيًا.</p>':''}<section class="sl-session-head"><div><span class="sl-kicker">الخطة التعليمية</span><h2>بناء خطة الطالب</h2><p>الحفظ الجديد يحدد موضع تقدم الطالب، والمراجعة الصغرى تظل لصيقة بآخر موضع في الدرس، أما المراجعة الكبرى فتقبل السور والصفحات والآيات والأجزاء والأحزاب وأنصاف الأحزاب وأرباع الأحزاب.</p></div></section>
 <div class="sl-rule-note"><b>المراجعة الصغرى:</b> لا تختار لها سورة بداية ولا اتجاهًا. إذا اخترت «درس» تُحسب من الدروس المكتملة السابقة ليوم التسميع. أما المقادير الأخرى فتتبع موقع الحفظ بالمقدار المحدد، وتتحرك مع الدرس يومًا بيوم.</div>
 <div class="sl-rule-note"><b>المراجعة الكبرى:</b> يمكن ضبطها بالجزء أو الحزب أو نصف الحزب أو ربع الحزب، كما يمكن ضبطها بالسور أو الصفحات أو الآيات. وإذا انتهت المراجعة الصغرى داخل حزب أو بين حدَّين تحزيبيين، يضيف النظام المقدار الواقع بينها وبين أقرب تقسيم تلقائيًا؛ فلا يبقى محفوظ بلا مراجعة ولا يتكرر المقرر.</div>
 <div class="sl-rule-note"><b>أنواع الخطط:</b> اختر «خطة حلقات بر الوالدين» أو «برنامج أقوم» ليبني النظام الخطة وفق المنهج المعتمد حتى الختم، أو «خطة خاصة» لبناء خطة فردية بحسب مستوى الطالب وقدراته، أو «خطة علاجية» كخطة مؤقتة تهيئ الطالب للانتقال إلى أحد البرنامجين المعتمدين.</div>
 <div class="sl-toolbar">${button('إعداد خطة الطالب','bundle')}${button('إضافة مسار منفرد','new')}${defaultButton}${circleEditorButton}${actorRoles.has('admin')||actorRoles.has('manager')||actorRoles.has('supervisor')?button('أيام الإجازة والتقويم','calendar-days'):''}</div>${defaultScopeNote}${sanabilPlanCatalogHtml(methodologies,approvedComplexPlan?.approved)}<section class="sl-juz-exam-alerts" aria-live="polite"></section><div class="sl-data"></div><section class="sl-plan-archives"></section>`;

 if(talaqqinCircles.size){
   const quranMarkup=root.innerHTML;
   root.innerHTML='<nav class="sl-plan-type-tabs" aria-label="مسار خطط الطلاب">'
     +'<button type="button" class="button button-primary" data-action="tab-quran" aria-pressed="true">خطط حلقات القرآن</button>'
     +'<button type="button" class="button button-soft" data-action="tab-talaqqin" aria-pressed="false">خطط حلقات التلقين</button></nav>'
     +'<div data-plan-tab-panel="quran">'+quranMarkup+'</div><div data-plan-tab-panel="talaqqin" hidden></div>';
   const q=root.querySelector('[data-plan-tab-panel="quran"]'),t=root.querySelector('[data-plan-tab-panel="talaqqin"]');
   const qButton=root.querySelector('[data-action="tab-quran"]'),tButton=root.querySelector('[data-action="tab-talaqqin"]');
   const switchPlanTab=async kind=>{
     const showT=kind==='talaqqin';
     q.hidden=showT;t.hidden=!showT;
     qButton.className='button '+(!showT?'button-primary':'button-soft');
     tButton.className='button '+(showT?'button-primary':'button-soft');
     qButton.setAttribute('aria-pressed',String(!showT));tButton.setAttribute('aria-pressed',String(showT));
     if(showT&&!t.dataset.loaded){
       await talaqqinPlansPage(t,scope);
       t.dataset.loaded='1';
     }
   };
   action(root,qButton,()=>switchPlanTab('quran'));
   action(root,tButton,()=>switchPlanTab('talaqqin'));
 }

 const planCard=(p,i)=>{
   const recent=p.type==='recent_review',qpc=p.type==='review'&&qpcUnits.has(p.unit),mem=p.type==='memorization',preliminary=mem&&p.methodology_code==='aqom'&&p.methodology_level==='preliminary';
   const timeFacts=mem
     ?`<span><b>بدء الخطة</b>${esc(p.start_date)}</span><span><b>${preliminary?'نهاية المرحلة التمهيدية المتوقعة':p.methodology_code==='remedial'?'تقدير انتهاء المقرر النظري (الخطة العلاجية مؤقتة)':'ختم الحفظ المتوقع (قبل أيام التسميع)'}</b>${esc(p.projected_completion_date||p.end_date||'—')}</span><span><b>أيام التعليم المتوقعة</b>${esc(p.projected_teaching_days??'—')}</span><span><b>المنهج</b>${esc(methodLabel(p))}${p.methodology_level?(preliminary?' · المرحلة التمهيدية':' · المستوى '+esc(p.methodology_level)):''}${p.methodology_profile?' · '+esc(profileName[p.methodology_profile]||p.methodology_profile):''}</span>`
     :`<span><b>المدة</b>${esc(p.start_date+' — '+p.end_date)}</span>`;
   const remedial=p.type==='memorization'&&p.methodology_code==='remedial',remedialTarget=p.methodology_meta?.targetMethodology||'bir_alwalidayn';
   const facts=recent
    ?`<span><b>المقدار</b>${esc(p.daily_amount+' '+(unitName[p.unit]||p.unit))}</span><span><b>المنهج</b>نافذة متحركة تبدأ من نهاية الدرس وتتجه نحو الناس</span><span><b>الارتباط</b>تتبع خطة الحفظ تلقائيًا</span>${timeFacts}`
    :`<span><b>المقدار</b>${preliminary?'مقررات ثابتة بحسب مراحل أقوم':esc(p.daily_amount+' '+(unitName[p.unit]||p.unit))}</span><span><b>الاتجاه</b>${esc(directionName[p.direction]||p.direction)}</span><span><b>البداية</b>${esc(qref(p.start_ref))}</span>${timeFacts}${remedial?`<span><b>الهدف العلاجي</b>التهيئة للانتقال إلى ${esc(targetMethodLabel(remedialTarget))}</span><span><b>طبيعة الخطة</b>مؤقتة وتنتهي عند اعتماد جاهزية الطالب للبرنامج المستهدف</span>`:''}${qpc?`<span><b>وحدة المراجعة</b>${esc(unitName[p.unit]||p.unit)}</span>`:''}${p.type==='review'?'<span><b>التكرار</b>دوري تلقائي</span>':''}`;
   return `<article class="sl-plan-card"><header><div><span class="sl-plan-type">${esc(typeName[p.type]||p.type)}</span><h3>${esc(p.name||typeName[p.type]||p.type)}</h3><small>${esc(students.find(s=>s.id===p.student_id)?.full_name||p.student_id)}</small></div><span class="sl-plan-status">نشطة</span></header><div class="sl-plan-facts">${facts}</div><div class="sl-card-actions">${button('الأيام والمقررات','days-'+i)}${mem?button('تسميع السور','surahs-'+i):''}${button('تعديل الخطة','edit-'+i)}${mem?button('تغيير البرنامج والأركان الثلاثة','switch-'+i):''}${remedial?button('الانتقال للخطة المستهدفة','transition-'+i):''}${button('أرشفة الخطة','remove-'+i)}</div></article>`;
 };

 let activePlans=[],focusStudent=root.dataset.focusStudent||'',studentChoiceRows=[...students],updateArchives=()=>{};
 const studentById=new Map(students.map(s=>[s.id,s]));
 const groupOrder={memorization:0,recent_review:1,review:2};
 const renderGroupedPlans=()=>{
   const container=root.querySelector('.sl-data');if(!container)return;
   const groups=new Map();
   activePlans.forEach((plan,i)=>{
     const list=groups.get(plan.student_id)||[];
     list.push({plan,index:i});groups.set(plan.student_id,list);
   });
   const ordered=[...groups].sort(([a],[b])=>
     (studentById.get(a)?.full_name||a).localeCompare(studentById.get(b)?.full_name||b,'ar'));
   // Choose from the whole authorized circle, including students with only archived
   // plans. An active-plan list is NOT a valid student picker.
   const choices=studentChoiceRows.map(person=>
     '<option value="'+esc(person.id)+'"'+(focusStudent===person.id?' selected':'')+'>'+
     esc(person.full_name||'طالب مسجل')+'</option>').join('');
   const activeShown=focusStudent?(groups.get(focusStudent)||[]).length:activePlans.length;
   const countLabel=focusStudent?'المسارات النشطة للطالب: '+activeShown:
     'الطلاب أصحاب الخطط: '+ordered.length+' · المسارات النشطة: '+activePlans.length;
   const firstId=ordered[0]?.[0];
   const cards=ordered.map(([id,items])=>{
     items.sort((a,b)=>(groupOrder[a.plan.type]??9)-(groupOrder[b.plan.type]??9)||
       String(a.plan.name||'').localeCompare(String(b.plan.name||''),'ar'));
     const kinds=new Set(items.map(x=>x.plan.type));
     return '<section class="sl-student-plan-group" data-plan-student="'+esc(id)+'"'+
       (focusStudent&&focusStudent!==id?' hidden':'')+'>'+
       '<details class="sl-student-plan-details"'+(focusStudent===id||!focusStudent&&id===firstId?' open':'')+'>'+
       '<summary class="sl-student-plan-heading"><strong>'+esc(studentById.get(id)?.full_name||'طالب مسجل')+
       '</strong><span>'+items.length+' مسارات — عرض التفاصيل</span></summary>'+
       '<div class="sl-plan-grid">'+items.map(({plan,index})=>planCard(plan,index)).join('')+'</div>'+
       '<p class="sl-plan-missing">'+
       (!kinds.has('memorization')?'لا توجد خطة حفظ نشطة · ':'')+
       (!kinds.has('recent_review')?'لا توجد مراجعة صغرى نشطة · ':'')+
       (!kinds.has('review')?'لا توجد مراجعة كبرى نشطة':'')+
       '</p></details></section>';
   }).join('');
   container.innerHTML='<div class="sl-plan-group-controls">'+
     '<label>خطط الطالب<select data-plan-student-filter><option value="">جميع الطلاب</option>'+choices+'</select></label>'+
     '<span data-plan-active-count>'+countLabel+'</span></div>'+
     '<div class="sl-plan-list" data-plan-visible-list>'+cards+'</div>'+
     '<p class="sl-empty" data-plan-no-active'+(activeShown?' hidden':'')+'>'+
     (focusStudent?'لا توجد خطط نشطة لهذا الطالب؛ افتح «الخطط السابقة والمؤرشفة» أدناه لمراجعة خططه.':
       'لا توجد خطط نشطة بعد. ابدأ بإعداد خطة لأحد الطلاب.')+'</p>';
   container.querySelector('[data-plan-student-filter]')?.addEventListener('change',e=>{
     focusStudent=e.target.value;
     const matching=groups.get(focusStudent)||[];
     container.querySelectorAll('[data-plan-student]').forEach(group=>{
       group.hidden=!!focusStudent&&group.dataset.planStudent!==focusStudent;
       if(focusStudent&&group.dataset.planStudent===focusStudent){
         const details=group.querySelector('details');if(details)details.open=true;
       }
     });
     const count=container.querySelector('[data-plan-active-count]');
     if(count)count.textContent=focusStudent?'المسارات النشطة للطالب: '+matching.length:
       'الطلاب أصحاب الخطط: '+ordered.length+' · المسارات النشطة: '+activePlans.length;
     const empty=container.querySelector('[data-plan-no-active]');
     if(empty){
       empty.hidden=!!(focusStudent?matching.length:activePlans.length);
       empty.textContent=focusStudent?'لا توجد خطط نشطة لهذا الطالب؛ راجع الأرشيف بالأسفل.':'لا توجد خطط نشطة.';
     }
     updateArchives();
   });
 };
 const focusPlanStudent=id=>{
   const filter=root.querySelector('[data-plan-student-filter]');
   if(!filter)return;
   filter.value=id;filter.dispatchEvent(new Event('change'));
 };
 const load=async()=>{
   // Limit every read to the selected circle. Do not load all of the complex's
   // plans, and do not reread per student when changing the filter.
   const [plans,archiveStudents,archivedRows]=await Promise.all([
     result(sb().from('plans').select('*').eq('status','active')
       .eq('circle_id',selectedPlanCircle).order('student_id',{ascending:true}).limit(850)),
     result(sb().from('students').select('id,full_name,circle_id')
       .eq('circle_id',selectedPlanCircle).limit(800)),
     result(sb().from('plans').select('id,name,type,status,student_id,start_date,updated_at')
       .eq('status','cancelled').eq('circle_id',selectedPlanCircle)
       .order('updated_at',{ascending:false}).limit(850))
   ]);
   activePlans=plans.filter(p=>quranStudentIds.has(p.student_id));
   const archiveNames=new Map(archiveStudents.map(s=>[s.id,s.full_name]));
   for(const student of students)archiveNames.set(student.id,student.full_name);
   const archivedIds=new Set(archiveStudents.map(x=>x.id));
   const archived=archivedRows.filter(p=>archivedIds.has(p.student_id));
   const ids=new Set([...students.map(x=>x.id),...archived.map(x=>x.student_id)]);
   studentChoiceRows=[...ids].map(id=>({id,full_name:archiveNames.get(id)||'طالب مسجل'}))
     .sort((a,b)=>a.full_name.localeCompare(b.full_name,'ar'));
   if(focusStudent&&!ids.has(focusStudent))focusStudent='';
   const archives=root.querySelector('.sl-plan-archives');
   updateArchives=()=>{
     if(!archives)return;
     const visible=focusStudent?archived.filter(p=>p.student_id===focusStudent):archived;
     const selectedName=focusStudent?(archiveNames.get(focusStudent)||'الطالب'):'طلاب الحلقة';
     archives.innerHTML='<details class="sl-plan-archives-details">'+
       '<summary>الخطط السابقة والمؤرشفة — '+esc(selectedName)+' ('+visible.length+')</summary>'+
       '<p class="sl-help">'+(focusStudent?'خطط هذا الطالب السابقة فقط. ':'خطط طلاب الحلقة السابقة. ')+
       'الأرشيف للقراءة دون تغيير الإنجازات.</p>'+
       (visible.length?visible.map((p,j)=>
         '<div class="sl-archive-plan-line"><b>'+esc(archiveNames.get(p.student_id)||'طالب مسجل')+'</b>'+
         '<span>'+esc(typeName[p.type]||'خطة تعليمية')+'</span>'+
         '<span>بدأت '+esc(p.start_date||'—')+'</span>'+
         '<button type="button" class="button button-soft" data-archived-plan="'+j+'">عرض السجل</button></div>').join(''):
         '<p class="sl-empty">لا توجد خطط مؤرشفة '+(focusStudent?'لهذا الطالب.':'في الحلقة.')+'</p>')+
       '</details>';
     archives.querySelectorAll('[data-archived-plan]').forEach(btn=>{
       btn.onclick=async()=>{
         const plan=visible[Number(btn.dataset.archivedPlan)];
         if(!plan||focusStudent&&plan.student_id!==focusStudent)return;
         const d=modal('سجل الخطة السابقة');
         d.innerHTML='<p class="sl-help">جارٍ تحميل الأيام السابقة دون تعديلها...</p>';
         try{
           const list=await result(sb().from('plan_days')
             .select('date_key,display_label,status,rating,target_from,target_to')
             .eq('plan_id',plan.id).order('date_key',{ascending:true}).limit(80));
           const statusAr={completed:'منجز',carried:'مُرحّل',planned:'مخطط',not_done:'لم يُنجز'};
           d.innerHTML='<p>الطالب: '+esc(archiveNames.get(plan.student_id)||'طالب مسجل')+
             ' · تاريخ البدء: '+esc(plan.start_date||'—')+'</p>'+
             '<p class="sl-help">عرض أول '+list.length+' يومًا محفوظًا دون تغيير سجله.</p>'+
             table(['التاريخ','المقرر','الحالة'],list.map(x=>[esc(x.date_key),
               esc(x.display_label||qref(x.target_from)+' ← '+qref(x.target_to)),
               esc(statusAr[x.status]||x.status)]));
         }catch(err){d.textContent='تعذر قراءة الأرشيف: '+err.message}
       };
     });
   };
   renderGroupedPlans();
   updateArchives();
   activePlans.forEach((p,i)=>{
     action(root,root.querySelector(`[data-action="remove-${i}"]`),async()=>{
       const label=p.name||typeName[p.type]||'الخطة';
       if(!confirm('أرشفة «'+label+'» وإخفاؤها من الخطط النشطة؟ ستُحفظ جميع أيامها وحصائلها دون حذف.'))return;
       const r=await rpc('remove_plan',{p_plan_id:p.id});await load();
       msg(root,'أُرشفت الخطة دون حذف أيامها أو حصائلها؛ يمكنك مراجعتها في قسم الخطط المؤرشفة.');
     });

     action(root,root.querySelector(`[data-action="days-${i}"]`),async()=>{
       const b=modal('أيام الخطة - '+(p.name||typeName[p.type]||p.type));
       let currentPage=0;
        const pageSize=60;
        const render=async()=>{
          // Fetch only the visible page. Long plans may contain nearly 2,000 days.
          const {data:days,count,error}=await sb().from('plan_days').select('*',{count:'exact'})
            .eq('plan_id',p.id).order('date_key',{ascending:true}).order('id',{ascending:true})
            .range(currentPage*pageSize,currentPage*pageSize+pageSize-1);
          if(error)throw Error(error.message);
          const total=count||0,totalPages=Math.max(1,Math.ceil(total/pageSize));
          if(currentPage>=totalPages){currentPage=totalPages-1;return render()}
          // Holidays remain visible in the plan calendar without being teaching
          // assignments or being counted as an uncompleted lesson.
          const first=days?.[0]?.date_key||p.start_date;
          const last=days?.[days.length-1]?.date_key||p.start_date;
          const dates=await rpc('get_student_classified_dates_guarded',{
            p_student_id:p.student_id,
            p_from:currentPage===0?p.start_date:first,
            p_to:last
          });
          const holidays=(dates||[]).filter(x=>x.type==='holiday').map(x=>({
            date_key:x.date,specialHoliday:true
          }));
          const displayed=[...days,...holidays].sort((a,b)=>
            String(a.date_key).localeCompare(String(b.date_key))||Number(!!b.specialHoliday)-Number(!!a.specialHoliday));
          const intro=p.type==='recent_review'
            ?'<p class="sl-help">المراجعة الصغرى تتبع نهاية درس الحفظ ولا تُستثنى بشكل مستقل.</p>'
            :qpcUnits.has(p.unit)&&p.type==='review'?'<p class="sl-help">تُحتسب المراجعات وفق حدود التحزيب المعتمدة في المصحف المدني.</p>'
            :'<p class="sl-help">كل درس من دروس الحفظ الجديد ينتهي عند نهاية السورة، ولا يجمع مع سورة أخرى.</p>';
          const markedQuery=await sb().from('plan_days').select('date_key').eq('plan_id',p.id)
            .neq('status','planned').order('date_key',{ascending:false}).limit(1);
          if(markedQuery.error)throw Error(markedQuery.error.message);
          const latestMarked=markedQuery.data?.[0]?.date_key||'';
          const statuses={planned:'مجدول',completed:'منجز',carried:'مُرحّل إلى اليوم التالي',
            not_done:'لم يُنجز',excluded:'مستثنى',cancelled:'ملغى'};
          const statusText=d=>d.specialHoliday?'إجازة':statuses[d.status]||'قيد المتابعة';
          const labelFor=d=>segmentsOnlyText(d.segments)||
            (d.display_label||qref(d.target_from)+' ← '+qref(d.target_to));
          const fmtDate=date=>{
            const y=String(date||'').split('-');if(y.length!==3)return String(date||'');
            const dt=new Date(y[0]+'-'+y[1]+'-'+y[2]+'T12:00:00Z');
            return new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(dt);
          };
          const cardHtml=d=>{
            const oldCrossing=p.type==='memorization'&&!d.specialHoliday&&
              Number(d.target_from?.surahNo||0)!==Number(d.target_to?.surahNo||0);
            const scored=!!d.rating||Number(d.completed_amount||0)>0||d.status!=='planned';
            const historical=!!latestMarked&&String(d.date_key)<latestMarked;
            const excluded=oldCrossing?'يحتاج المقرر إلى إعادة توزيع قبل اعتماد حصيلته':p.type==='recent_review'?'تتبع خطة الحفظ':scored?'تم اعتماد الحصيلة':
              historical?'لا يمكن الاستثناء بعد رصد يوم لاحق':
              '<button type="button" class="button button-soft" data-action="x'+days.indexOf(d)+'">استثناء اليوم القادم</button>';
            return '<article class="sl-plan-day-card" style="border:1px solid #b5cfc6;border-radius:13px;padding:13px;margin:9px 0;max-width:100%;overflow-wrap:anywhere">'+
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:9px;flex-wrap:wrap">'+
              '<strong>'+esc(fmtDate(d.date_key))+'</strong>'+
              '<span style="padding:5px 9px;border:1px solid #9cbdb0;border-radius:999px">'+esc(statusText(d))+'</span></div>'+
              '<p style="font-size:1.02rem;line-height:1.85;margin:10px 0">'+(d.specialHoliday?'إجازة تعليمية — لا يوجد مقرر':esc(labelFor(d)))+'</p>'+ 
              (oldCrossing?'<p role="alert" style="color:#e4b15a;font-weight:700">تنبيه: هذا مقرر قديم يجمع بين سورتين؛ يلزم تصحيح توزيع الأيام المستقبلية.</p>':'')+
              (d.specialHoliday?'':('<div style="display:flex;gap:12px;flex-wrap:wrap;font-size:.9rem;opacity:.92">'+
                '<span><b>المطلوب:</b> '+esc(Number(d.target_amount||0))+' '+esc(unitName[p.unit]||p.unit)+'</span>'+
                '<span><b>المنجز:</b> '+esc(Number(d.completed_amount||0))+'</span>'+
                (Number(d.cycle_no||1)>1?'<span><b>الدورة:</b> '+esc(d.cycle_no)+'</span>':'')+
                '</div><div style="margin-top:8px">'+excluded+'</div>'))+'</article>';
          };
          b.innerHTML=intro+
            '<div class="sl-toolbar" style="justify-content:space-between;gap:8px;flex-wrap:wrap">'+
            '<span>الأيام '+(currentPage*pageSize+1)+'–'+Math.min(total,(currentPage+1)*pageSize)+' من '+total+
            ' · الصفحة '+(currentPage+1)+' من '+totalPages+'</span>'+
            '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
            '<button type="button" class="button button-soft" data-action="plan-prev" '+(currentPage===0?'disabled':'')+'>السابق</button>'+
            '<button type="button" class="button button-soft" data-action="plan-next" '+(currentPage>=totalPages-1?'disabled':'')+'>التالي</button>'+
            '</div></div><div class="sl-plan-day-list" style="max-width:100%;overflow:hidden">'+displayed.map(cardHtml).join('')+'</div>';
          action(b,b.querySelector('[data-action="plan-prev"]'),async()=>{if(currentPage>0){currentPage--;await render()}});
          action(b,b.querySelector('[data-action="plan-next"]'),async()=>{if(currentPage<totalPages-1){currentPage++;await render()}});
          if(p.type!=='recent_review')days.forEach((d,j)=>{const x=b.querySelector('[data-action="x'+j+'"]');if(x)action(b,x,async()=>{if(!confirm('استثناء '+d.date_key+' وإعادة جدولة الأيام التالية؟'))return;const r=await rpc('exclude_plan_date',{p_plan_id:p.id,p_date:d.date_key});msg(b,'تم الاستثناء ونقل '+r.movedDays+' يومًا.');await render();await load()})});
        };await render()
     });

     if(p.type==='memorization'){
       action(root,root.querySelector('[data-action="surahs-'+i+'"]'),async()=>{
         const b=modal('تسميع السور كاملة — '+esc(students.find(x=>x.id===p.student_id)?.full_name||'الطالب'));
         const refreshSurahs=async()=>{
           const tasks=await rpc('list_surah_recitation_tasks',{p_plan_id:p.id});
           b.innerHTML='<p class="sl-help">عند إنهاء حفظ آخر آية من السورة يفتح النظام مرحلة تسميع السورة كاملة. يحدد المعلم عدد أيامها، ويعتمد التسميع اليومي. لا تُعتمد بداية السورة التالية قبل إنهاء هذه المرحلة.</p>'+
            (tasks.length?tasks.map((task,j)=>'<section class="sl-plan-day-card" style="margin:10px 0;border:1px solid #a5c3b9;padding:12px;border-radius:12px">'+
              '<h3>سورة '+esc(task.surahName||task.surahNo)+'</h3><p>الحالة: '+esc({pending:'بانتظار تحديد أيام التسميع',scheduled:'جارٍ تسميع السورة',completed:'اكتمل تسميع السورة'}[task.status]||task.status)+
              ' — '+esc(task.completedDays)+' من '+esc(task.requiredDays||'غير محدد')+' يوم</p>'+
              (task.status==='completed'?'':('<label>عدد أيام تسميع السورة<input data-recitation-days="'+j+'" type="number" min="1" max="60" value="'+esc(task.requiredDays||1)+'"></label>'+
               '<div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0"><button type="button" class="button button-soft" data-days-save="'+j+'">حفظ الأيام</button>'+
               (task.requiredDays?'<button type="button" class="button button-primary" data-day-confirm="'+j+'">اعتماد تسميع اليوم</button>':'')+'</div>'))+
              '</section>').join(''):'<p class="sl-empty">لا توجد سورة أنهى الطالب حفظها بالكامل بعد؛ ستظهر تلقائيًا فور اعتماد حصيلة آخر آية.</p>');
           tasks.forEach((task,j)=>{
             const set=b.querySelector('[data-days-save="'+j+'"]');
             if(set)action(b,set,async()=>{
               const days=Number(b.querySelector('[data-recitation-days="'+j+'"]')?.value);
               if(!Number.isInteger(days)||days<1||days>60)throw Error('اختر من 1 إلى 60 يومًا.');
               await rpc('set_surah_recitation_days',{p_task_id:task.id,p_days:days});
               await refreshSurahs();
               msg(b,'حُددت مدة تسميع السورة بنجاح.');
             });
             const done=b.querySelector('[data-day-confirm="'+j+'"]');
             if(done)action(b,done,async()=>{
               if(!confirm('هل سمّع الطالب سورة '+(task.surahName||task.surahNo)+' اليوم بالفعل؟'))return;
               const recorded=await rpc('record_surah_recitation_day',{p_task_id:task.id});
               await refreshSurahs();
               msg(b,recorded.completed?'اكتمل تسميع السورة ويمكن بدء السورة التالية.':'حُفظ تسميع اليوم بنجاح.');
             });
           });
         };
         await refreshSurahs();
       });
     }

     const transitionBtn=root.querySelector(`[data-action="transition-${i}"]`);
     if(transitionBtn)action(root,transitionBtn,async()=>{
       const target=p.methodology_meta?.targetMethodology||'bir_alwalidayn';
       await createBundle({studentId:p.student_id,methodology:target,transitionFromPlanId:p.id});
     });

     const switchButton=root.querySelector(`[data-action="switch-${i}"]`);
     if(switchButton)action(root,switchButton,()=>createBundle({
       studentId:p.student_id,
       methodology:methodItems.some(m=>m.id===p.methodology_code)?p.methodology_code:'custom',
       aqomPath:p.methodology_meta?.path|| (p.methodology_level==='preliminary'?'preliminary':null),
       aqomProfile:p.methodology_profile||null,
       replaceFromPlanId:p.id
     }));
     action(root,root.querySelector(`[data-action="edit-${i}"]`),async()=>{
       const b=modal('تعديل '+(p.name||typeName[p.type]||p.type)),excluded=(p.excluded_weekdays||[]).map(Number),sr=p.start_ref||{};
       if(p.type==='memorization'&&(p.methodology_code==='aqom'||p.methodology_code==='bir_alwalidayn')){
         b.innerHTML='<p class="sl-rule-note"><b>'+esc(p.methodology_code==='aqom'?'برنامج أقوم':'خطة حلقات بر الوالدين')+':</b> تغيير مقدار الحفظ في البرنامج المعتمد يجب أن يراجع توزيع منهجه ومستوياته كاملةً، بدلًا من تحويله إلى خطة يدوية قد تفقد ترتيب المقررات. '+(p.methodology_level==='preliminary'?'التاريخ الحالي هو نهاية المرحلة التمهيدية، وليس ختم القرآن.':'')+'</p>'+
           '<p>لتغيير البرنامج أو تعديل أركان الحفظ والمراجعتين، افتح محرر البرنامج الكامل. ستُحفظ نتائج البرنامج السابق عند اعتماد البديل بنجاح.</p>'+
           '<button type="button" class="button button-primary" data-open-program-switch>تغيير البرنامج والأركان الثلاثة</button>';
         action(b,b.querySelector('[data-open-program-switch]'),()=>{
           b.closest('dialog').close();
           createBundle({studentId:p.student_id,methodology:p.methodology_code,aqomPath:p.methodology_meta?.path||(p.methodology_level==='preliminary'?'preliminary':null),aqomProfile:p.methodology_profile||null,replaceFromPlanId:p.id});
         });
         return;
       }
       if(p.type==='review'){
         b.innerHTML=`<form><p class="sl-help">تدور المراجعة داخل كامل المحفوظ المستنتج من خطة الحفظ. حدد المقدار والاتجاه فقط؛ يتجدد الجدول تلقائيًا وتبقى الحصائل السابقة محفوظة.</p><div class="form-grid two">${field('اسم المراجعة','planName','text',p.name||'المراجعة الكبرى')}${select('الوحدة','unit',majorUnits,p.unit)}${field('المقدار','amount','number',p.daily_amount,'min="1" max="45" required')}${select('الاتجاه','direction',dirs,p.direction)}</div><button type="submit" class="button button-primary">حفظ المراجعة</button></form>`;
         const form=b.querySelector('form');submit(form,async()=>{
           await rpc('save_memorized_review_guarded',{p_plan_id:p.id,p_student_id:p.student_id,p_teacher_id:p.teacher_id,p_unit:val(form,'unit'),p_daily_amount:Number(val(form,'amount')),p_direction:val(form,'direction'),p_start_date:p.start_date,p_excluded_weekdays:p.excluded_weekdays||[5,6],p_name:val(form,'planName').trim()});
           b.closest('dialog').close();await load();msg(root,'تم تحديث المراجعة ضمن محفوظ الطالب وحفظ نتائجه السابقة.');
         });return;
       }
       if(p.type==='recent_review'){
         b.innerHTML=`<form><p class="sl-help"><b>المراجعة الصغرى لا تملك بداية مستقلة.</b> اختر مقدار المراجعة. عند اختيار «درس» يُحسب العدد من آخر دروس الحفظ المكتملة قبل هذا اليوم، دون درس اليوم.</p><div class="form-grid two">${select('الوحدة','unit',recentUnits,p.unit)}${field('المقدار','amount','number',p.daily_amount,'min="1" max="45" required')}${field('بداية الإعداد','start','date',p.start_date,'required')}${field('نهاية الإعداد','end','date',p.end_date,'required')}</div>${commonDays(excluded.map(String))}<button type="submit" class="button button-primary">حفظ المراجعة الصغرى</button></form>`;
         const form=b.querySelector('form');submit(form,async()=>{if(val(form,'end')<val(form,'start'))throw Error('تحقق من تاريخ البداية والنهاية.');const ex=week.filter(([id])=>form.querySelector(`[name="wd${id}"]`).checked).map(([id])=>Number(id));await rpc('save_recent_review_plan',{p_plan_id:p.id,p_student_id:p.student_id,p_teacher_id:p.teacher_id,p_unit:val(form,'unit'),p_daily_amount:Number(val(form,'amount')),p_start_date:val(form,'start'),p_end_date:val(form,'end'),p_excluded_weekdays:ex,p_status:'active'});await rpc('sync_student_review_plans',{p_student_id:p.student_id});b.closest('dialog').close();await load();msg(root,'تم تحديث المراجعة الصغرى وربطها بنهاية درس الطالب يومًا بيوم.')});
         return;
       }

       const units=p.type==='review'?majorUnits:memUnits,mem=p.type==='memorization';
       b.innerHTML=`<form>${p.type==='review'?field('اسم المراجعة','planName','text',p.name||''):''}<div class="form-grid two">${select('الوحدة','unit',units,p.unit)}${field('المقدار اليومي','amount','number',p.daily_amount,'min="1" max="45" required')}${select('الاتجاه','direction',dirs,p.direction)}${select('سورة البداية','surah',[])}${select('آية البداية','ayah',[])}${field('بداية الخطة','start','date',p.start_date,'required')}${mem?'':field('نهاية الخطة','end','date',p.end_date,'required')}</div>${commonDays(excluded.map(String))}${mem?`<p class="sl-rule-note"><b>الختم المتوقع الحالي:</b> ${esc(p.projected_completion_date||p.end_date||'—')} · ${esc(p.projected_teaching_days??'—')} يومًا تعليميًا. سيعاد حسابه تلقائيًا بعد الحفظ.</p>`:''}<p class="sl-help">إذا سبق تنفيذ الخطة فلن يسمح النظام بإعادة توليد تاريخها؛ أنهِها وأنشئ خطة جديدة عند الحاجة إلى تغيير جوهري.</p><label class="sl-plan-version-choice"><input type="checkbox" name="newVersion"> اعتماد مسار متابعة جديد من تاريخ البدء المختار، مع أرشفة الخطة السابقة وحفظ جميع إنجازاتها</label><p class="sl-help" data-plan-version-info>إذا بدأت الخطة فعليًا فلا تُستبدل أيامها القديمة؛ اختر مسار متابعة جديدًا بتاريخ اليوم أو بعده.</p><button type="submit" class="button button-primary">حفظ وإعادة التوزيع</button></form>`;
       const form=b.querySelector('form');await quranPair(form,'surah','ayah',{surah:sr.surahNo||sr.surah_no,ayah:sr.ayahNo||sr.ayah});
       const versionBox=form.elements.newVersion,versionInfo=form.querySelector('[data-plan-version-info]');
       const pendingProbe=await sb().from('plan_days').select('date_key,target_from')
         .eq('plan_id',p.id).gte('date_key',today()).eq('status','planned')
         .order('date_key',{ascending:true}).limit(1);
       // Read a single marker, never download the student's historical plan days.
       const historyProbe=await sb().from('plan_days').select('id').eq('plan_id',p.id)
         .or('rating.not.is.null,completed_amount.gt.0,carry_in.gt.0,carry_out.gt.0,status.neq.planned').limit(1);
       if(historyProbe.error)throw Error(historyProbe.error.message);
       const alreadyUsed=(historyProbe.data||[]).length>0;
       if(alreadyUsed){
         versionBox.checked=true;versionBox.disabled=true;
         form.elements.start.value=today();
         const next=pendingProbe.data?.[0]?.target_from;
         if(next?.surahNo&&next?.ayahNo){
           await quranPair(form,'surah','ayah',{surah:next.surahNo,ayah:next.ayahNo});
         }
         versionInfo.textContent='هذه خطة سبق تنفيذ بعض أيامها؛ سيُنشأ مسار متابعة جديد ابتداء من اليوم أو تاريخ قادم. تأكد من بداية المقرر واتجاهه قبل الاعتماد. يُحفظ السجل القديم كما هو.';
       }
       submit(form,async()=>{if(!mem&&val(form,'end')<val(form,'start'))throw Error('تحقق من تاريخ البداية والنهاية.');const ex=week.filter(([id])=>form.querySelector(`[name="wd${id}"]`).checked).map(([id])=>Number(id));const isVersion=versionBox.checked;if(isVersion&&!confirm('سيُحفظ سجل الخطة القديمة وتُؤرشف، ويبدأ المسار الجديد من '+val(form,'start')+'. هل اعتمدت موضع المقرر الجديد؟'))return;const r=isVersion?await rpc('revise_active_plan_guarded',{p_plan_id:p.id,p_start_date:val(form,'start'),p_unit:val(form,'unit'),p_daily_amount:Number(val(form,'amount')),p_direction:val(form,'direction'),p_start_surah:Number(val(form,'surah')),p_start_ayah:Number(val(form,'ayah')),p_end_date:mem?null:val(form,'end'),p_excluded_weekdays:ex,p_new_name:p.type==='review'?val(form,'planName').trim():null}):mem
         ?await rpc('save_memorization_plan_whole_ayah',{p_plan_id:p.id,p_student_id:p.student_id,p_teacher_id:p.teacher_id,p_program_id:p.program_id||null,p_unit:val(form,'unit'),p_daily_amount:Number(val(form,'amount')),p_direction:val(form,'direction'),p_start_surah:Number(val(form,'surah')),p_start_ayah:Number(val(form,'ayah')),p_start_date:val(form,'start'),p_excluded_weekdays:ex,p_status:'active',p_replace_existing:true,p_methodology_code:p.methodology_code||null,p_methodology_level:p.methodology_level||null,p_methodology_profile:p.methodology_profile||null,p_methodology_meta:p.methodology_meta||{}})
         :await rpc('save_plan_with_days',{p_plan_id:p.id,p_student_id:p.student_id,p_teacher_id:p.teacher_id,p_program_id:p.program_id||null,p_type:p.type,p_unit:val(form,'unit'),p_daily_amount:Number(val(form,'amount')),p_direction:val(form,'direction'),p_start_surah:Number(val(form,'surah')),p_start_ayah:Number(val(form,'ayah')),p_start_date:val(form,'start'),p_end_date:val(form,'end'),p_excluded_weekdays:ex,p_status:'active',p_replace_existing:true});if(!isVersion)await rpc('sync_student_review_plans',{p_student_id:p.student_id});if(!isVersion&&p.type==='review'&&val(form,'planName').trim())await rpc('update_plan_details_guarded',{p_plan_id:p.id,p_name:val(form,'planName').trim()});b.closest('dialog').close();await load();msg(root,isVersion?'اعتمد مسار المتابعة الجديد مع حفظ سجل الخطة السابقة.':mem?`تم تحديث خطة الحفظ. الختم المتوقع ${r.projectedCompletionDate||'—'} بعد ${r.projectedTeachingDays||0} يومًا تعليميًا.`:`تم تحديث الخطة وتوليد ${r.generatedDays} يومًا.`)});
     });
   });
 };

 const createSingle=async()=>{
   const b=modal('إضافة مسار تعليمي');
   b.innerHTML=`<form><p class="sl-rule-note">إذا وجد مسار حفظ أو مراجعة صغرى نشط سنفتح تعديله بدل إنشاء نسخة متعارضة. يمكنك إضافة مراجعة كبرى جديدة مستقلة.</p><div class="form-grid two">${select('الطالب','student',students.map(s=>({id:s.id,name:s.full_name})))}${select('المسار','type',[{id:'memorization',name:'الحفظ الجديد'},{id:'recent_review',name:'المراجعة الصغرى'},{id:'review',name:'المراجعة الكبرى'}],'memorization')}${field('اسم الخطة (للمراجعة الكبرى)','planName','text','')}${select('المقدار بوحدة','unit',memUnits,'lines')}${field('المقدار اليومي','amount','number','5','min="1" max="45" required')}<div data-independent>${select('الاتجاه','direction',dirs,'toward_nas')}</div><div data-independent>${select('سورة البداية','surah',[])}</div><div data-independent>${select('آية البداية','ayah',[])}</div>${select('بداية التنفيذ','startBasis',startBasisItems,'plan')}${field('تاريخ بدء الخطة','start','date',today(),'required')}<div data-end-wrap>${field('نهاية الخطة','end','date','','required')}</div></div>${commonDays(['5','6'])}<p class="sl-help" data-track-help></p><p class="sl-rule-note" data-forecast style="display:none"></p><button type="submit" class="button button-primary">إنشاء المسار</button></form>`;
   const form=b.querySelector('form'),typeEl=form.querySelector('[name="type"]'),unitEl=form.querySelector('[name="unit"]'),nameEl=form.querySelector('[name="planName"]'),help=form.querySelector('[data-track-help]'),forecast=form.querySelector('[data-forecast]'),endWrap=form.querySelector('[data-end-wrap]');
   await quranFields(form);
   const excludedDays=()=>week.filter(([id])=>form.querySelector(`[name="wd${id}"]`).checked).map(([id])=>Number(id));
   let forecastToken=0;
   const refreshForecast=async()=>{
     const token=++forecastToken;
     if(typeEl.value!=='memorization'){forecast.style.display='none';return}
     try{
       forecast.style.display='';forecast.innerHTML='<b>جارٍ حساب موعد الختم المتوقع…</b>';
       const startDate=await resolvePlanStart(form);
       const r=await rpc('preview_memorization_plan',{p_start_surah:Number(val(form,'surah')),p_start_ayah:Number(val(form,'ayah')),p_unit:val(form,'unit'),p_daily_amount:Number(val(form,'amount')),p_direction:val(form,'direction'),p_start_date:startDate,p_excluded_weekdays:excludedDays()});
       if(token!==forecastToken)return;
       form.querySelector('[name="end"]').value=r.projectedEndDate||'';
       forecast.innerHTML='<b>الختم المتوقع تلقائيًا:</b> '+esc(r.projectedEndDate||'—')+' · '+esc(r.teachingDays||0)+' يومًا تعليميًا · إجمالي '+esc(r.totalUnits||0)+' '+esc(unitName[val(form,'unit')]||val(form,'unit'))+'. لا يلزم إدخال تاريخ نهاية للحفظ.';
     }catch(e){if(token===forecastToken)forecast.innerHTML='<b>تعذر حساب التوقع:</b> '+esc(e.message)}
   };
   const refresh=()=>{const t=typeEl.value,recent=t==='recent_review',mem=t==='memorization';unitOptions(unitEl,mem?memUnits:t==='review'?majorUnits:recentUnits,mem?'lines':t==='review'?'hizb':'pages');form.querySelectorAll('[data-independent]').forEach(x=>x.style.display=(recent||(!mem&&!x.querySelector('[name=direction]')))?'none':'');nameEl.closest('label').style.display=t==='review'?'':'none';endWrap.style.display='none';form.querySelector('[name="end"]').required=false;help.innerHTML=recent?'<b>نافذة لصيقة بالدرس:</b> لا تختار البداية أو الاتجاه؛ تبدأ المراجعة من نهاية درس ذلك اليوم وتتجه دائمًا نحو الناس.':t==='review'?'<b>المراجعة الكبرى:</b> اختر الوحدة المناسبة: جزء، حزب، نصف حزب، ربع حزب، أو غيرها من الوحدات المتاحة.':'حدد بداية الدرس واتجاه الانتقال. تاريخ الختم يحسبه النظام تلقائيًا من مقدار الحفظ وأيام الدوام.';if(mem)setTimeout(refreshForecast,0);else forecast.style.display='none'};
   typeEl.onchange=refresh;
   form.addEventListener('change',()=>{if(typeEl.value==='memorization')setTimeout(refreshForecast,0)});
   form.querySelector('[name="amount"]').addEventListener('input',()=>{if(typeEl.value==='memorization')setTimeout(refreshForecast,120)});
   refresh();
   submit(form,async()=>{
     const student=students.find(s=>s.id===val(form,'student')&&s.circle_id===selectedPlanCircle);if(!student?.teacher_id)throw Error('اختر طالبًا من الحلقة المختارة ومسندًا إلى معلم.');
     const startDate=await resolvePlanStart(form),excluded=excludedDays(),t=val(form,'type'),track={id:crypto.randomUUID(),type:t,unit:val(form,'unit'),dailyAmount:Number(val(form,'amount'))};
     const same=activePlans.find(x=>x.student_id===student.id&&x.type===t);
     if(same&&t!=='review'){
       const pos=activePlans.indexOf(same);
       b.closest('dialog').close();
       focusPlanStudent(student.id);
       msg(root,'للطالب مسار نشط من هذا النوع؛ انتقلنا إلى تعديل الخطة بدل إنشاء نسخة متعارضة.');
       root.querySelector('[data-action="edit-'+pos+'"]')?.click();
       return;
     }
     if(t!=='recent_review'){track.direction=val(form,'direction');track.startSurah=Number(val(form,'surah'));track.startAyah=Number(val(form,'ayah'));if(t==='review')track.name=val(form,'planName').trim()}
     let r;
     if(t==='memorization'){
       r=await rpc('save_memorization_plan_whole_ayah',{p_plan_id:track.id,p_student_id:student.id,p_teacher_id:student.teacher_id,p_program_id:null,p_unit:track.unit,p_daily_amount:track.dailyAmount,p_direction:track.direction,p_start_surah:track.startSurah,p_start_ayah:track.startAyah,p_start_date:startDate,p_excluded_weekdays:excluded,p_status:'active',p_replace_existing:false,p_methodology_code:null,p_methodology_level:null,p_methodology_profile:null,p_methodology_meta:{}});
     }else{
       r=await rpc('save_plan_bundle',{p_student_id:student.id,p_teacher_id:student.teacher_id,p_start_date:startDate,p_end_date:null,p_excluded_weekdays:excluded,p_tracks:[track]});
     }
     // The whole-ayah bundle already runs dependent-review synchronization.
     if(t==='review')await rpc('sync_student_review_plans',{p_student_id:student.id});
     b.closest('dialog').close();await load();
     msg(root,t==='memorization'?'تم إنشاء خطة الحفظ. الختم المتوقع '+(r.projectedEndDate||'—')+' بعد '+(r.teachingDays||0)+' يومًا تعليميًا.':t==='recent_review'?'تم إنشاء المراجعة الصغرى كنافذة متحركة ملاصقة للدرس.':'تم إنشاء المسار وتوزيعه.');
   });
 };
 const createBundle=async(initial={})=>{
   const b=modal('خطة طالب متكاملة');
   const memBuilder=`<fieldset class="sl-plan-builder"><legend><label><input type="checkbox" name="usemem" checked> الحفظ الجديد</label></legend><div class="form-grid two">${select('الوحدة','memUnit',memUnits,'lines')}${field('المقدار اليومي','memAmount','number',5,'min="1" max="45" required')}${select('الاتجاه','memDirection',dirs,'toward_nas')}${select('سورة البداية','memSurah',[])}${select('آية البداية','memAyah',[])}</div><p class="sl-help" data-method-guide>في وحدة الأسطر لا يقسم النظام الآية: يختار أقرب نهاية آية للمقدار المطلوب، وعند تعادل النقص والزيادة يرجح الزيادة.</p></fieldset>`;
   const recentBuilder=`<fieldset class="sl-plan-builder" data-recent-box><legend><label><input type="checkbox" name="userecent" checked> المراجعة الصغرى</label></legend><div class="form-grid two">${select('المقدار بوحدة','recentUnit',recentUnits,'pages')}${field('المقدار','recentAmount','number',2,'min="1" max="45" required')}</div><p class="sl-help"><b>نافذة مرتبطة بالدرس:</b> تتحرك تلقائيًا مع موضع الحفظ الجديد نحو المحفوظ السابق.</p></fieldset>`;
   b.innerHTML=`<form><div class="form-grid two">${select('الطالب','student',students.map(s=>({id:s.id,name:s.full_name})))}${select('نوع الخطة','methodology',methodItems,'bir_alwalidayn')}${select('بداية التنفيذ','startBasis',startBasisItems,'plan')}${field('تاريخ بدء الخطة','start','date',today(),'required')}<label data-aqom-path style="display:none">مسار برنامج أقوم<select name="aqomPath"><option value="preliminary">المرحلة التمهيدية</option><option value="path1">المسار الأول · 10 مستويات</option><option value="path2">المسار الثاني · 20 مستوى</option></select></label><label data-aqom-profile style="display:none">مستوى الطالب<select name="aqomProfile"><option value="excellent">ممتاز</option><option value="average">متوسط</option><option value="weak">ضعيف</option></select></label><label data-remedial-target style="display:none">الخطة المستهدفة بعد العلاج<select name="remedialTarget"><option value="bir_alwalidayn">خطة حلقات بر الوالدين</option><option value="aqom">برنامج أقوم</option></select></label><div data-bundle-end-wrap style="display:none">${field('نهاية المسارات (عند عدم اختيار الحفظ)','end','date','')}</div></div><p class="sl-rule-note" data-method-summary><b>خطة حلقات بر الوالدين:</b> سيحدد النظام المستوى تلقائيًا من موضع الطالب ويبني الخطة وفق المنهج المعتمد.</p><p class="sl-rule-note" data-bundle-forecast><b>جارٍ حساب موعد الختم المتوقع…</b></p>${commonDays(['5','6'])}<div class="sl-plan-builders">${memBuilder}${recentBuilder}<section data-major-section><div class="sl-builder-head"><div><h3>المراجعات الكبرى</h3><p>في الخطة الخاصة والعلاجية يمكن للمعلم ضبط المراجعات بحسب حاجة الطالب. وفي خطة بر الوالدين تظهر تعليمات المراجعة المعتمدة بحسب المستوى.</p></div>${button('إضافة مراجعة كبرى','add-review')}</div><div class="sl-review-builders"></div></section></div><button type="submit" class="button button-primary button-wide">إنشاء خطة الطالب</button></form>`;
   const form=b.querySelector('form'),container=form.querySelector('.sl-review-builders'),bundleForecast=form.querySelector('[data-bundle-forecast]'),bundleEndWrap=form.querySelector('[data-bundle-end-wrap]'),methodSummary=form.querySelector('[data-method-summary]'),methodGuide=form.querySelector('[data-method-guide]'),recentBox=form.querySelector('[data-recent-box]'),majorSection=form.querySelector('[data-major-section]');let reviewIndex=0,currentMethod={code:'bir_alwalidayn',level:null,profile:null,path:null,meta:{}};
   if(focusStudent&&students.some(s=>s.id===focusStudent))form.elements.student.value=focusStudent;
   const bundleExcluded=()=>week.filter(([id])=>form.querySelector(`[name="wd${id}"]`).checked).map(([id])=>Number(id));
   const setStart=(s,a)=>{const se=form.elements.memSurah,ae=form.elements.memAyah;if(!se||!ae)return;se.value=String(s);se.dispatchEvent(new Event('change'));ae.value=String(a||1)};
   const methodPosition=()=>({surah:Number(val(form,'memSurah')),ayah:Number(val(form,'memAyah'))||1});
   let autoMajorEpoch=0;
   const clearReviews=()=>{autoMajorEpoch++;container.innerHTML='';reviewIndex=0};
   const addReview=async(defaults={})=>{
     if(container.children.length>=8)throw Error('الحد الأعلى ثماني مراجعات كبرى متزامنة.');
     const i=reviewIndex++,box=document.createElement('fieldset');
     box.className='sl-plan-builder sl-review-builder';box.dataset.idx=String(i);
     const startMode=defaults.startMode||'lesson',auto=!!defaults.auto;
     box.dataset.autoMajor=auto?'1':'0';box.dataset.cycleDays=String(defaults.cycleDays||5);box.dataset.autoStartSurah=String(defaults.autoStartSurah||'');box.dataset.autoStartAyah=String(defaults.autoStartAyah||'');
     box.innerHTML=`<legend>مراجعة كبرى ${container.children.length+1}</legend>
       <div class="form-grid two">
         ${field('اسم المراجعة','review'+i+'Name','text',defaults.name||'المراجعة الكبرى')}
         ${select('ابتداء المراجعة','review'+i+'StartMode',[{id:'lesson',name:'من درسه'},{id:'surah',name:'من سورة محددة'}],startMode)}
         ${select('نطاق المراجعة','review'+i+'RangeMode',[{id:'all',name:'كامل محفوظ الطالب'},{id:'juz',name:'نطاق أجزاء مستقل ومتكرر'}],defaults.rangeMode||'all')}
         <div data-review-range-fields>${select('من الجزء','review'+i+'FromJuz',Array.from({length:30},(_,n)=>({id:String(n+1),name:'الجزء '+(n+1)})),String(defaults.fromJuz||21))}</div>
         <div data-review-range-fields>${select('إلى الجزء','review'+i+'ToJuz',Array.from({length:30},(_,n)=>({id:String(n+1),name:'الجزء '+(n+1)})),String(defaults.toJuz||25))}</div>
         ${select('الوحدة','review'+i+'Unit',majorUnits,defaults.unit||'quarter_hizb')}
         ${field('المقدار اليومي','review'+i+'Amount','number',defaults.amount||1,'min="1" max="45" required')}${select('اتجاه المراجعة','review'+i+'Direction',dirs,defaults.direction||'toward_nas')}
         <div data-review-start-fields>${select('سورة البداية','review'+i+'Surah',[])}</div>
         <div data-review-start-fields>${select('آية البداية','review'+i+'Ayah',[])}</div>
       </div>
       <small class="sl-cycle-note">${auto?'هذا مقدار مقترح يمكن تعديله. تدور المراجعة داخل المحفوظ فقط وتبدأ دورة جديدة عند إتمامه.':'حدد مقدار المراجعة واتجاهها. يستنتج النظام المحفوظ من خطة الحفظ ويكرر الدورة عند نهايتها. يمكن إضافة مراجعات متزامنة باتجاهات مختلفة.'}</small>
       <button type="button" class="button button-soft" data-remove-review>حذف هذه المراجعة</button>`;
     container.append(box);
     await quranPair(box,'review'+i+'Surah','review'+i+'Ayah',{surah:defaults.surah||114,ayah:defaults.ayah||1});
     const mode=box.querySelector('[name="review'+i+'StartMode"]'),unitEl=box.querySelector('[name="review'+i+'Unit"]'),removeBtn=box.querySelector('[data-remove-review]');
     const rangeMode=box.querySelector('[name="review'+i+'RangeMode"]');
     const originalNote=box.querySelector('.sl-cycle-note').textContent;
     const toggle=()=>{const bounded=rangeMode.value==='juz';
       box.querySelectorAll('[data-review-range-fields]').forEach(x=>x.style.display=bounded?'':'none');
       mode.value='lesson';mode.closest('label').style.display='none';
       box.querySelectorAll('[data-review-start-fields]').forEach(x=>x.style.display='none');
       box.querySelector('.sl-cycle-note').textContent=bounded?'يبدأ المسار من أول النطاق نحو الناس أو آخره نحو الفاتحة، ثم يعود تلقائيًا إلى البداية بعد إتمامه. لا يتجاوز حدود الأجزاء المختارة.':originalNote;
       if(bounded)box.dataset.autoMajor='0';
     };
     rangeMode.onchange=toggle;mode.onchange=toggle;toggle();
     box.querySelector('[name="review'+i+'Amount"]').addEventListener('input',()=>{box.dataset.autoMajor='0'});unitEl.addEventListener('change',()=>{box.dataset.autoMajor='0'});box.querySelector('[name="review'+i+'Direction"]').addEventListener('change',()=>{box.dataset.autoMajor='0'});
     removeBtn.onclick=()=>box.remove();
   };
   const autoMajorCycleDays=(code,level)=>code==='bir_alwalidayn'?(Number(level)<=2?4:Number(level)<=5?5:10):5;
   const addAutoMajor=async(code,level)=>{
     const epoch=++autoMajorEpoch;
     const cycleDays=autoMajorCycleDays(code,level),pos=methodPosition();
     const recentUnit=val(form,'recentUnit')||'pages',recentAmount=Number(val(form,'recentAmount'))||1;
     let preview={dailyAmount:1};
     try{
       if(recentUnit!=='lessons')preview=await rpc('preview_auto_major_review',{
         p_lesson_surah:pos.surah,p_lesson_ayah:pos.ayah,
         p_recent_unit:recentUnit,p_recent_amount:recentAmount,p_cycle_days:cycleDays
       });
     }catch{}
     if(epoch!==autoMajorEpoch||!form.isConnected)return;
     // A delayed preview must not append a second automatic major review.
     container.querySelectorAll('.sl-review-builder[data-auto-major="1"]').forEach(x=>x.remove());
     const quarters=Math.max(1,Number(preview?.dailyAmount)||1);
    const recommended=Number(level)>=7&&quarters>=8?{unit:'juz',amount:Math.ceil(quarters/8)}:
      Number(level)>=6&&quarters>=4?{unit:'hizb',amount:Math.ceil(quarters/4)}:
      quarters>=2?{unit:'half_hizb',amount:Math.ceil(quarters/2)}:
      {unit:'quarter_hizb',amount:quarters};
    await addReview({
       name:'المراجعة الكبرى التلقائية',
       unit:recommended.unit,
       amount:recommended.amount,
       direction:'toward_nas',
       startMode:'lesson',
       auto:true,
       cycleDays,
       autoStartSurah:Number(preview?.startSurahNo)||pos.surah,
       autoStartAyah:Number(preview?.startAyahNo)||pos.ayah,
       surah:Number(preview?.startSurahNo)||pos.surah,ayah:Number(preview?.startAyahNo)||pos.ayah
     });
   };
   const applyMethodology=async(useStudentStart=false)=>{
     const code=val(form,'methodology')||'manual',student=students.find(s=>s.id===val(form,'student'));
     const pathWrap=form.querySelector('[data-aqom-path]'),profileWrap=form.querySelector('[data-aqom-profile]'),remedialWrap=form.querySelector('[data-remedial-target]');
     pathWrap.style.display=code==='aqom'?'':'none';profileWrap.style.display=code==='aqom'&&val(form,'aqomPath')!=='preliminary'?'':'none';remedialWrap.style.display=code==='remedial'?'':'none';
     form.elements.memUnit.disabled=false;form.elements.memAmount.disabled=false;form.elements.memDirection.disabled=false;
     recentBox.style.display='';majorSection.style.display='';
     unitOptions(form.elements.memUnit,predefinedMethods.has(code)?memUnits:customMemUnits,predefinedMethods.has(code)?'lines':(form.elements.memUnit.value||'lines'));
     if(useStudentStart&&student){const st=await studentStart(student);if(st)setStart(st.surahNo,st.ayahNo)}
     const pos=methodPosition();
     if(code==='custom'||code==='remedial'){
       const target=val(form,'remedialTarget')||'bir_alwalidayn';
       currentMethod=code==='remedial'
         ?{code,level:null,profile:null,path:null,meta:{source:'خطة علاجية',temporary:true,targetMethodology:target,transitionPolicy:'teacher_readiness'}}
         :{code,level:null,profile:null,path:null,meta:{source:'خطة خاصة',custom:true}};
       methodSummary.innerHTML=code==='remedial'
         ?'<b>الخطة العلاجية:</b> خطة مؤقتة يضبطها المعلم بحسب حاجة الطالب، وهدفها تهيئته للانتقال إلى <b>'+esc(targetMethodLabel(target))+'</b>. تنتهي عند اعتماد جاهزية الطالب للانتقال.'
         :'<b>الخطة الخاصة:</b> خطة فردية لا تتقيد بمنهج البرامج الجاهزة؛ يضبط المعلم مقدار الحفظ والمراجعات وفق مستوى الطالب وقدراته، ويحسب النظام مسارها حتى الختم.';
       methodGuide.textContent=code==='remedial'
         ?'اضبط مقدارًا علاجيًا واقعيًا يناسب الطالب. ويمكن اختيار «سور» ليكون المقرر سورة أو عدة سور يوميًا. يحتفظ النظام بالبرنامج المستهدف لتسهيل الانتقال إليه عند تحقق الجاهزية.'
         :'يمكن ضبط الحفظ بالأسطر أو الصفحات أو الآيات أو السور؛ وعند اختيار «سور» يمكن للطالب حفظ سورة أو عدة سور يوميًا حسب العدد المحدد.';
       return;
     }
     if(code==='bir_alwalidayn'){
       const lv=methodologyLevel(code,null,pos.surah,pos.ayah);if(!lv){methodSummary.innerHTML='<b>خطة حلقات بر الوالدين:</b> موضع البداية الحالي خارج مستويات الخطة المحددة؛ عدّل موضع البداية.';currentMethod={code,level:null,profile:null,path:null,meta:{}};return}
       form.elements.memUnit.value='lines';form.elements.memAmount.value=String(lv.targetLines);form.elements.memDirection.value='toward_fatiha';
       if(Number(lv.id)<=2){
         form.elements.userecent.checked=true;
         form.elements.recentUnit.value='surahs';form.elements.recentAmount.value='3';
         const rh=recentBox.querySelector('.sl-help');if(rh)rh.innerHTML='<b>مراجعة المستويين 1–2:</b> تنطلق من درس الطالب نحو الناس، ويضبط النظام المراجعة الكبرى لتستوعب بقية المحفوظ دون فجوة.';
       }else{
         form.elements.userecent.checked=true;
         form.elements.recentUnit.value='pages';form.elements.recentAmount.value='5';
         const rh=recentBox.querySelector('.sl-help');if(rh)rh.innerHTML='<b>الافتراضي:</b> خمس صفحات مما يلي الدرس الجديد، ثم تبدأ المراجعة الكبرى تلقائيًا من بعدها وتستوفي بقية المحفوظ.';
       }
       clearReviews();
       await addAutoMajor(code,lv.id);
       currentMethod={code,level:String(lv.id),profile:null,path:null,meta:{displayAmount:lv.displayAmount,officialDays:lv.officialDays,review:lv.review||{},source:'خطة حلقات بر الوالدين'}};
       const reviewText=Object.values(lv.review||{}).filter(Boolean).join(' ');
       methodSummary.innerHTML='<b>خطة حلقات بر الوالدين · المستوى '+esc(lv.id)+':</b> مقدار الدرس '+esc(lv.displayAmount)+'؛ المدة المرجعية '+esc(lv.officialDays)+' يومًا. <b>المراجعة الكبرى:</b> يحسب النظام مقدارها تلقائيًا لتغطي جميع المحفوظ بعد المراجعة الصغرى دون فجوة. <b>تعليمات المستوى:</b> '+esc(reviewText);
       methodGuide.textContent='المقدار المرجعي '+lv.displayAmount+'، لكن نهاية كل يوم تكون عند نهاية آية كاملة وفق أقرب عدد أسطر فعلي في مصحف المدينة.';
       return;
     }
     if(code==='aqom'){
       const path=val(form,'aqomPath')||'preliminary';
       if(path==='preliminary'){
         currentMethod={code,level:'preliminary',profile:null,path,meta:{source:'برنامج أقوم',fixedSequence:true}};
         recentBox.style.display=initial.replaceFromPlanId?'':'none';majorSection.style.display=initial.replaceFromPlanId?'':'none';form.elements.userecent.checked=false;clearReviews();
         methodSummary.innerHTML='<b>برنامج أقوم · المرحلة التمهيدية:</b> 48 درسًا تأسيسيًا موزعة على ثلاث مراحل وفق تسلسل أقوم المعتمد. <b>هذا ليس ختم القرآن.</b> '+(initial.replaceFromPlanId?'يمكنك تفعيل المراجعة الصغرى وإنشاء المراجعات الكبرى أو إبقاء كل ركن غير مفعل وفق حاجة الطالب.':'');
         bundleForecast.innerHTML='<b>المرحلة التمهيدية:</b> يحدد النظام تاريخ انتهائها تلقائيًا بحسب أيام الدوام.';
         return;
       }
       let profile=val(form,'aqomProfile')||'excellent';if(path==='path1'&&profile==='weak'){profile='average';form.elements.aqomProfile.value='average'}
       const lv=methodologyLevel(code,path,pos.surah,pos.ayah);if(!lv){methodSummary.innerHTML='<b>برنامج أقوم:</b> موضع البداية لا يقع داخل المستوى المحدد في هذا المسار.';currentMethod={code,level:null,profile,path,meta:{}};return}
       const amount=Number(lv.profiles?.[profile]);if(!amount)throw Error('هذا المستوى غير متاح في المسار المختار.');
       form.elements.memUnit.value='lines';form.elements.memAmount.value=String(amount);form.elements.memDirection.value='toward_fatiha';
       recentBox.style.display='';majorSection.style.display='';form.elements.userecent.checked=true;
       form.elements.recentUnit.value='pages';form.elements.recentAmount.value='5';
       clearReviews();await addAutoMajor(code,lv.id);
       currentMethod={code,level:String(lv.id),profile,path,meta:{source:'برنامج أقوم',path,officialDays:lv.officialDays?.[profile]||null}};
       methodSummary.innerHTML='<b>برنامج أقوم · '+esc(path==='path1'?'المسار الأول':'المسار الثاني')+' · المستوى '+esc(lv.id)+' · '+esc(profileName[profile]||profile)+':</b> '+esc(amount)+' أسطر يوميًا؛ المدة المرجعية '+esc(lv.officialDays?.[profile]||'—')+' يومًا. <b>المراجعة الكبرى:</b> يحدد النظام مقدارها تلقائيًا من بعد المراجعة الصغرى حتى نهاية المحفوظ.';
       methodGuide.textContent='مقدار أقوم يطبّق بالأسطر الفعلية مع عدم تجزئة الآية؛ نهاية الدرس أقرب نهاية آية للمقدار.';
     }
   };
   await quranPair(form,'memSurah','memAyah');
   action(b,b.querySelector('[data-action="add-review"]'),()=>addReview({name:'مراجعة كبرى '+(container.children.length+1),unit:'hizb',amount:1,direction:'toward_nas',surah:1,ayah:1}));
   let bundleForecastToken=0,bundleForecastTimer=null;
   const scheduleBundleForecast=()=>{
     if(bundleForecastTimer)clearTimeout(bundleForecastTimer);
     bundleForecastTimer=setTimeout(()=>{bundleForecastTimer=null;refreshBundleForecast()},450);
   };
   const refreshBundleForecast=async()=>{
     const hasMem=form.querySelector('[name="usemem"]').checked,prelim=val(form,'methodology')==='aqom'&&val(form,'aqomPath')==='preliminary';
     bundleEndWrap.style.display='none';form.querySelector('[name="end"]').required=false;
     if(!hasMem){bundleForecast.innerHTML='تتبع المراجعات خطة الحفظ النشطة، ويتجدد جدولها تلقائيًا دون تاريخ نهاية إلزامي.';return}
     if(prelim){bundleForecast.innerHTML='<b>موعد إتمام المرحلة التمهيدية:</b> 48 يومًا تعليميًا موزعة على ثلاث مراحل؛ لا يُحسب هذا التاريخ ختمًا للقرآن.';return}
     const token=++bundleForecastToken;
     try{
       bundleForecast.innerHTML='<b>جارٍ حساب موعد الختم المتوقع…</b>';
       const surah=Number(val(form,'memSurah')),ayah=Number(val(form,'memAyah'));
       if(!Number.isInteger(surah)||surah<1||surah>114||!Number.isInteger(ayah)||ayah<1){
         bundleForecast.textContent='اختر سورة البداية ورقم الآية الصحيح أولًا.';
         return;
       }
       const startDate=await resolvePlanStart(form);
       if(!startDate){bundleForecast.textContent='اختر تاريخ بدء الخطة أولًا.';return}
       if(token!==bundleForecastToken)return;
       const methodCode=val(form,'methodology')||'bir_alwalidayn';
       const r=predefinedMethods.has(methodCode)
         ?await rpc('preview_methodology_memorization_plan',{p_start_surah:Number(val(form,'memSurah')),p_start_ayah:Number(val(form,'memAyah')),p_methodology_code:methodCode,p_path:methodCode==='aqom'?val(form,'aqomPath'):null,p_profile:methodCode==='aqom'?val(form,'aqomProfile'):null,p_start_date:startDate,p_excluded_weekdays:bundleExcluded()})
         :await rpc('preview_memorization_plan',{p_start_surah:Number(val(form,'memSurah')),p_start_ayah:Number(val(form,'memAyah')),p_unit:val(form,'memUnit'),p_daily_amount:Number(val(form,'memAmount')),p_direction:val(form,'memDirection'),p_start_date:startDate,p_excluded_weekdays:bundleExcluded()});
       if(token!==bundleForecastToken)return;
       const first=r.firstDayActualLines?(' · أول يوم فعليًا '+esc(r.firstDayActualLines)+' أسطر حتى '+esc(r.firstDayTo?.surahName||'')+' '+esc(r.firstDayTo?.ayahNo||'')):'';
       bundleForecast.innerHTML='<b>الختم المتوقع:</b> '+esc(r.projectedEndDate||'—')+' · '+esc(r.teachingDays||0)+' يومًا تعليميًا · إجمالي '+esc(r.totalUnits||0)+' '+esc(unitName[val(form,'memUnit')]||val(form,'memUnit'))+first+'.';
     }catch(e){if(token===bundleForecastToken)bundleForecast.innerHTML='<b>تعذر حساب التوقع:</b> '+esc(e.message)}
   };
   form.elements.student.addEventListener('change',async()=>{await applyMethodology(true);await refreshBundleForecast()});
   form.elements.methodology.addEventListener('change',async()=>{await applyMethodology(true);await refreshBundleForecast()});
   form.elements.aqomPath.addEventListener('change',async()=>{await applyMethodology(false);await refreshBundleForecast()});
   form.elements.aqomProfile.addEventListener('change',async()=>{await applyMethodology(false);await refreshBundleForecast()});
   form.elements.remedialTarget.addEventListener('change',async()=>{await applyMethodology(false);await refreshBundleForecast()});
   form.elements.memSurah.addEventListener('change',()=>setTimeout(async()=>{await applyMethodology(false);scheduleBundleForecast()},0));
   form.elements.memAyah.addEventListener('change',()=>setTimeout(async()=>{await applyMethodology(false);scheduleBundleForecast()},0));
   form.querySelector('[name="usemem"]').addEventListener('change',refreshBundleForecast);
   form.querySelector('[name="memAmount"]').addEventListener('input',scheduleBundleForecast);
   form.elements.recentUnit.addEventListener('change',async()=>{if(val(form,'recentUnit')==='lessons')return;if(predefinedMethods.has(val(form,'methodology'))){await applyMethodology(false)}});
   form.elements.recentAmount.addEventListener('input',()=>setTimeout(async()=>{if(val(form,'recentUnit')!=='lessons'&&predefinedMethods.has(val(form,'methodology'))){await applyMethodology(false)}},180));
   if(initial.studentId&&students.some(s=>s.id===initial.studentId))form.elements.student.value=initial.studentId;
   if(initial.methodology&&methodItems.some(x=>x.id===initial.methodology))form.elements.methodology.value=initial.methodology;
   if(initial.remedialTarget)form.elements.remedialTarget.value=initial.remedialTarget;
   if(initial.replaceFromPlanId){
     const existing=activePlans.find(p=>p.id===initial.replaceFromPlanId);
     if(existing){
       form.elements.start.value=today();
       form.elements.usemem.checked=true;
       const live=activePlans.filter(p=>p.student_id===existing.student_id);
       const recent=live.find(p=>p.type==='recent_review');
       if(recent){form.elements.userecent.checked=true;form.elements.recentUnit.value=recent.unit;form.elements.recentAmount.value=String(recent.daily_amount||2)}
     }
     const submitButton=form.querySelector('button[type="submit"]');
     if(submitButton)submitButton.textContent='اعتماد البرنامج البديل وأركانه مع حفظ السجل السابق';
     form.insertAdjacentHTML('afterbegin','<p class="sl-rule-note"><b>تعديل البرنامج بالكامل:</b> اختر المنهج الجديد والأركان الثلاثة أو أحدها. تتم أرشفة الخطط السابقة دون محو حصائلها فقط بعد إنشاء البديل بنجاح.</p>');
   }
   if(initial.aqomPath&&['preliminary','path1','path2'].includes(initial.aqomPath))form.elements.aqomPath.value=initial.aqomPath;
   if(initial.aqomProfile&&['excellent','average','weak'].includes(initial.aqomProfile))form.elements.aqomProfile.value=initial.aqomProfile;
   const adjustSelectedStudent=()=>{
     if(initial.transitionFromPlanId||initial.replaceFromPlanId)return;
     const id=val(form,'student'),mem=activePlans.find(p=>p.student_id===id&&p.type==='memorization');
     const recent=activePlans.find(p=>p.student_id===id&&p.type==='recent_review');
     if(mem){
       form.elements.usemem.checked=false;
       if(form.elements.end)form.elements.end.value=mem.end_date||today();
     }
     if(recent)form.elements.userecent.checked=false;
     if(mem||recent){
       methodSummary.insertAdjacentHTML('beforeend','<p><b>للطلاب ذوي الخطط النشطة:</b> ألغى النظام اختيار المسارات الموجودة حتى لا تنشئ نسخًا متعارضة. أضف المراجعات الكبرى اللازمة أو عدّل المسار القائم من بطاقته.</p>');
     }
     scheduleBundleForecast();
   };
   form.elements.student.addEventListener('change',()=>setTimeout(adjustSelectedStudent,0));
   await applyMethodology(true);
   if(initial.replaceFromPlanId){
     const previous=activePlans.find(p=>p.id===initial.replaceFromPlanId);
     const oldTracks=activePlans.filter(p=>p.student_id===previous?.student_id);
     const previousRecent=oldTracks.find(p=>p.type==='recent_review');
     if(previousRecent){
       form.elements.userecent.checked=true;
       form.elements.recentUnit.value=previousRecent.unit;
       form.elements.recentAmount.value=String(previousRecent.daily_amount||2);
     }
     // Historical duplicate automatic tracks are not silently recreated on program changes.
     // Keep the most recently configured automatic path per direction/range.
     const autoSeen=new Set();
     const previousMajors=oldTracks.filter(p=>p.type==='review')
       .sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))
       .filter(p=>{
         if(p.name!=='المراجعة الكبرى التلقائية')return true;
         const m=p.methodology_meta||{};
         const key=[p.direction||'toward_nas',m.reviewRangeMode||'all',m.rangeFromJuz||'',m.rangeToJuz||''].join('|');
         if(autoSeen.has(key))return false;
         autoSeen.add(key);return true;
       });
     if(previousMajors.length){
       clearReviews();
       for(const review of previousMajors){
         const meta=review.methodology_meta||{};
         await addReview({
           name:review.name||'المراجعة الكبرى',
           unit:review.unit,
           amount:Number(review.daily_amount)||1,
           direction:review.direction||'toward_nas',
           startMode:'lesson',
           rangeMode:meta.reviewRangeMode==='juz'?'juz':'all',
           fromJuz:Number(meta.rangeFromJuz)||21,
           toJuz:Number(meta.rangeToJuz)||25,
           auto:meta.autoMajor===true,
           surah:Number(review.start_ref?.surahNo)||114,
           ayah:Number(review.start_ref?.ayahNo)||1
         });
       }
     }
   }
   adjustSelectedStudent();setTimeout(refreshBundleForecast,0);
   submit(form,async()=>{
     const student=students.find(s=>s.id===val(form,'student')&&s.circle_id===selectedPlanCircle);if(!student?.teacher_id)throw Error('اختر طالبًا من الحلقة المختارة ومسندًا إلى معلم.');
     const startDate=await resolvePlanStart(form),hasMem=form.querySelector('[name="usemem"]').checked,excluded=bundleExcluded(),code=val(form,'methodology')||'bir_alwalidayn';
     const currentMem=activePlans.find(p=>p.student_id===student.id&&p.type==='memorization');
     const currentRecent=activePlans.find(p=>p.student_id===student.id&&p.type==='recent_review');
     if(hasMem&&currentMem&&!initial.transitionFromPlanId&&!initial.replaceFromPlanId){
       b.closest('dialog').close();focusPlanStudent(student.id);
       msg(root,'للطالب خطة حفظ نشطة؛ افتحنا تعديلها بدل إنشاء خطة حفظ متداخلة.');
       root.querySelector('[data-action="edit-'+activePlans.indexOf(currentMem)+'"]')?.click();
       return;
     }
     if(form.elements.userecent.checked&&currentRecent&&!initial.transitionFromPlanId&&!initial.replaceFromPlanId){
       form.elements.userecent.checked=false;
       msg(b,'للطالب مراجعة صغرى نشطة، لن ننشئ نسخة متداخلة. يمكن تعديلها من بطاقتها.');
     }
     if(!hasMem&&currentMem&&(!val(form,'end')||val(form,'end')<startDate)){
       form.elements.end.value=currentMem.end_date||startDate;
     }
     const isPrelim=code==='aqom'&&val(form,'aqomPath')==='preliminary';
     if(hasMem&&!isPrelim&&predefinedMethods.has(code)&&(!currentRecent||initial.replaceFromPlanId)
       &&recentBox.style.display!=='none'&&!form.elements.userecent.checked){
       throw Error('المراجعة الصغرى ركن أساسي في هذا البرنامج. فعّل المراجعة الصغرى قبل اعتماد الخطة.');
     }
     // Initial creation is committed atomically with its reviews below.

     if(predefinedMethods.has(code)&&!currentMethod.level)throw Error('تعذر تحديد مستوى المنهج من موضع بداية الطالب؛ راجع السورة والآية.');
     const tracks=[];
     if(hasMem)tracks.push({id:crypto.randomUUID(),type:'memorization',unit:val(form,'memUnit'),dailyAmount:Number(val(form,'memAmount')),direction:val(form,'memDirection'),startSurah:Number(val(form,'memSurah')),startAyah:Number(val(form,'memAyah')),methodologyCode:code,methodologyLevel:currentMethod.level,methodologyProfile:currentMethod.profile,methodologyMeta:currentMethod.meta||{}});
     if(recentBox.style.display!=='none'&&form.querySelector('[name="userecent"]').checked)tracks.push({id:crypto.randomUUID(),type:'recent_review',unit:val(form,'recentUnit'),dailyAmount:Number(val(form,'recentAmount'))});
     if(majorSection.style.display!=='none')for(const box of container.querySelectorAll('.sl-review-builder')){
       const i=box.dataset.idx,startMode=val(box,'review'+i+'StartMode')||'lesson',auto=box.dataset.autoMajor==='1';
       const direction=val(box,'review'+i+'Direction')||'toward_nas';
       const bounded=val(box,'review'+i+'RangeMode')==='juz',rangeFromJuz=Number(val(box,'review'+i+'FromJuz')),rangeToJuz=Number(val(box,'review'+i+'ToJuz'));
       if(bounded&&(!(rangeFromJuz>=1&&rangeToJuz<=30)||rangeFromJuz>rangeToJuz))throw Error('راجع أول جزء وآخر جزء في نطاق المراجعة.');
       // يبدأ الاتجاه نحو الناس بعد المراجعة الصغرى، مع عدم إهدار بقية المحفوظ.
       // أما الاتجاه الصاعد فيبدأ من الناس، ويستطيع المعلم توزيع المراجعة بين مسارين متقابلين.
       const startSurah=startMode==='lesson'?(direction==='toward_fatiha'?114:(Number(box.dataset.autoStartSurah)||Number(val(form,'memSurah')))):Number(val(box,'review'+i+'Surah'));
       const startAyah=startMode==='lesson'?(direction==='toward_fatiha'?1:(Number(box.dataset.autoStartAyah)||Number(val(form,'memAyah'))||1)):Number(val(box,'review'+i+'Ayah'));
       tracks.push({
         id:crypto.randomUUID(),type:'review',name:val(box,'review'+i+'Name').trim(),
         unit:val(box,'review'+i+'Unit'),dailyAmount:Number(val(box,'review'+i+'Amount')),
         direction,startSurah,startAyah,
         methodologyMeta:{
           reviewStartMode:bounded?'surah':startMode,
           reviewRangeMode:bounded?'juz':'all',rangeFromJuz:bounded?rangeFromJuz:null,rangeToJuz:bounded?rangeToJuz:null,
           autoMajor:bounded?false:auto,
           cycleDays:Number(box.dataset.cycleDays||5),
           selectedStartSurah:startMode==='surah'?startSurah:null,
           coverageRule:'after_recent_to_end_of_memorized'
         }
       });
     }
     if(!tracks.length)throw Error('اختر مسارًا واحدًا على الأقل.');
     // Never allow duplicate ranges into a single atomic save.
     const reviewSignatures=new Set();
     for(const review of tracks.filter(t=>t.type==='review')){
       const m=review.methodologyMeta||{};
       const signature=[review.unit,review.dailyAmount,review.direction,m.reviewRangeMode||'all',
         m.rangeFromJuz||'',m.rangeToJuz||'',m.reviewStartMode||'lesson',
         m.selectedStartSurah||''].join('|');
       if(reviewSignatures.has(signature))
         throw Error('توجد مراجعتان كبريان متطابقتان في المقدار والاتجاه والنطاق. احذف إحداهما أو غيّر نطاقها.');
       reviewSignatures.add(signature);
     }
     if(initial.replaceFromPlanId){
       if(!hasMem)throw Error('تغيير البرنامج بالكامل يحتاج إلى تحديد ركن الحفظ الجديد.');
       if(!confirm('سيُنشأ البرنامج البديل بأركانه المختارة وتُؤرشف خطط الطالب الحالية مع المحافظة على جميع أيامها وحصائلها السابقة. لن يُعتمد أي تغيير إذا فشل إنشاء البرنامج الجديد. هل تريد المتابعة؟'))return;
       const switched=await rpc('switch_student_program_atomic',{
         p_previous_plan_id:initial.replaceFromPlanId,
         p_student_id:student.id,
         p_teacher_id:student.teacher_id,
         p_start_date:startDate,
         p_excluded_weekdays:excluded,
         p_methodology_code:code,
         p_path:code==='aqom'?val(form,'aqomPath'):null,
         p_profile:code==='aqom'&&val(form,'aqomPath')!=='preliminary'?val(form,'aqomProfile'):null,
         p_tracks:tracks
       });
       b.closest('dialog').close();await load();
       const label=switched.completionScope==='preliminary_stage'?'موعد انتهاء المرحلة التمهيدية':'موعد نهاية مسار الحفظ';
       msg(root,'اعتُمد البرنامج البديل بأركانه المختارة، وحُفظت الخطط السابقة في الأرشيف. '+label+': '+(switched.projectedEndDate||'غير متاح')+'.');
       return;
     }
     if(initial.transitionFromPlanId){
       if(!predefinedMethods.has(code))throw Error('الانتقال من الخطة العلاجية يجب أن يكون إلى خطة حلقات بر الوالدين أو برنامج أقوم.');
       if(!confirm('سيتم إنهاء الخطة العلاجية الحالية وحفظ سجلها ثم إنشاء '+targetMethodLabel(code)+' من موضع الطالب الحالي. هل تريد المتابعة؟'))return;
       await rpc('remove_plan',{p_plan_id:initial.transitionFromPlanId});
     }
     let r;
     if(hasMem){
       r=await rpc('save_student_program_bundle_atomic',{
         p_student_id:student.id,p_teacher_id:student.teacher_id,
         p_start_date:startDate,p_excluded_weekdays:excluded,
         p_methodology_code:code,
         p_path:code==='aqom'?val(form,'aqomPath'):null,
         p_profile:code==='aqom'&&val(form,'aqomPath')!=='preliminary'?val(form,'aqomProfile'):null,
         p_tracks:tracks
       });
     }else{
       r=await rpc('save_plan_bundle',{
         p_student_id:student.id,p_teacher_id:student.teacher_id,p_start_date:startDate,
         p_end_date:null,p_excluded_weekdays:excluded,p_tracks:tracks
       });
     }
     // تُحفظ إعدادات المراجعات الكبرى ضمن save_plan_bundle بمعاملة واحدة
     // ولا تتطلب تصريح UPDATE مباشر على جدول الخطط.
     // save_plan_bundle_whole_ayah performs this sync inside its transaction; never run it twice.
     if(!hasMem)await rpc('sync_student_review_plans',{p_student_id:student.id});
     b.closest('dialog').close();await load();
     const finish=r.projectedEndDate||r.projectedCompletionDate||r.bundleEndDate;
     const createdName=code==='bir_alwalidayn'?'خطة حلقات بر الوالدين':code==='aqom'?'برنامج أقوم':code==='remedial'?'الخطة العلاجية':'الخطة الخاصة';
     msg(root,'تم إنشاء '+createdName+(code==='remedial'?' كخطة مؤقتة حتى جاهزية الطالب للانتقال إلى '+targetMethodLabel(val(form,'remedialTarget'))+'.':(finish?' · الختم المتوقع: '+finish+'.':'')));
   });
 };
 // Make the complex approval the first choice only for a student without any active track.
 // Personal/remedial plans continue through the existing safeguarded bundle dialog.
 const openStudentPlan=async(initial={})=>{
   let approved;
   if(complexId&&navigator.onLine){
     try{approved=await circlePlanDefault(selectedPlanCircle)}catch(error){
       if(!['PGRST202','42883','42501'].includes(error?.code))console.warn('تعذر التحقق من الخطة العامة.',error);
     }
   }
   const eligible=students.filter(s=>s.teacher_id&&!activePlans.some(p=>p.student_id===s.id));
   const chosen=initial.studentId||focusStudent;
   if(!approved?.approved||!eligible.length||(chosen&&!eligible.some(s=>s.id===chosen)))return createBundle(initial);
   const config=approved.approved;
   const b=modal('إعداد خطة الطالب');
   const weekdays=commonDays(['5','6']);
   b.innerHTML='<form><p class="sl-rule-note"><b>الافتراضية: '+esc(config.name)+'</b> · تنطبق عند إنشاء خطة لطالب بلا خطة نشطة.</p>'
     +'<div class="form-grid two">'+select('الطالب','student',students.filter(s=>s.teacher_id).map(s=>({id:s.id,name:s.full_name})),chosen||eligible[0]?.id)
     +field('تاريخ بدء الخطة','start','date',today(),'required')
     +select('سورة البداية','surah',[])+select('آية البداية','ayah',[])
     +(config.boundaries?select('المرحلة الدراسية','stage',complexPlanStages)+select('التقدير','grade',complexPlanGrades):'')
     +'</div><p class="sl-help" data-complex-summary aria-live="polite"></p>'+weekdays
     +'<div class="sl-toolbar"><button class="button button-primary" type="submit">إنشاء بالخطة العامة</button>'
     +button('اختيار خطة خاصة أو علاجية','custom-complex-plan')+'</div></form>';
   const form=b.querySelector('form');
   const submitButton=form.querySelector('button[type="submit"]');
   const output=form.querySelector('[data-complex-summary]');
   let token=0;
   const current=()=>students.find(person=>person.id===val(form,'student'));
   const show=()=>{
     const s=current();
     const active=s&&activePlans.some(p=>p.student_id===s.id);
     const bound=config.boundaries?.[val(form,'stage')]?.[val(form,'grade')];
     submitButton.disabled=!s||active||!!(config.boundaries&&!bound);
     output.textContent=active?'للطالب خطة قائمة. يمكنك اختيار خطة خاصة أو علاجية بدلًا منها مع حفظ سجله.'
       :((config.boundaries&&!bound?'اختر المرحلة والتقدير لتحديد مقدار الحفظ.':
          'الحفظ الجديد: '+complexPlanPlanAmount(bound||config.memorization)+' يوميًا.')+
         ' المراجعة الصغرى: '+complexPlanPlanAmount(config.recent)+'؛ المراجعة الكبرى: '+complexPlanPlanAmount(config.major)+'.');
   };
   const selectStudent=async()=>{
     const tick=++token,person=current();
     if(config.boundaries){form.elements.stage.value=complexPlanStageHint(person?.stage);form.elements.grade.value=''}
     submitButton.disabled=true;
     const position=await studentStart(person);
     if(tick!==token||!form.isConnected)return;
     form.elements.surah.value=position?String(position.surahNo):'';
     form.elements.surah.dispatchEvent(new Event('change'));
     if(position)form.elements.ayah.value=String(position.ayahNo);
     show();
   };
   await quranPair(form);
   form.elements.surah.prepend(new Option('اختر سورة البداية',''));
   form.elements.student.addEventListener('change',()=>selectStudent().catch(e=>msg(b,e.message,true)));
   form.elements.stage?.addEventListener('change',show);form.elements.grade?.addEventListener('change',show);
   await selectStudent();
   action(b,form.querySelector('[data-action="custom-complex-plan"]'),()=>{
     const s=current();
     if(!s)throw Error('اختر الطالب أولًا.');
     const mem=activePlans.find(p=>p.student_id===s.id&&p.type==='memorization');
     b.closest('dialog').close();
     return createBundle({studentId:s.id,methodology:'custom',...(mem?{replaceFromPlanId:mem.id}:{})});
   });
   submit(form,async()=>{
     const s=current();
     if(!s?.teacher_id||activePlans.some(p=>p.student_id===s.id))throw Error('الخطة العامة مخصصة لطالب بلا خطة قائمة.');
     if(config.boundaries&&!(form.elements.stage.value&&form.elements.grade.value))throw Error('اختر المرحلة الدراسية والتقدير.');
     const startSurah=Number(val(form,'surah')),startAyah=Number(val(form,'ayah'));
     if(!startSurah||!startAyah)throw Error('اختر سورة البداية والآية.');
     const excluded=week.filter(([id])=>form.querySelector('[name="wd'+id+'"]').checked).map(([id])=>Number(id));
     if(excluded.length===7)throw Error('لا يمكن اختيار جميع الأيام إجازة.');
     await applyApprovedPlan(approved,{p_student_id:s.id,p_teacher_id:s.teacher_id,
       p_start_date:val(form,'start'),p_excluded_weekdays:excluded,p_start_surah:startSurah,p_start_ayah:startAyah,
       p_stage:form.elements.stage?.value||null,p_grade:form.elements.grade?.value||null});
     b.closest('dialog').close();await load();msg(root,'أُنشئت خطة الطالب وفق الافتراضية المعتمدة.');
   });
 };
 const showExamAlerts=async()=>{
   const target=root.querySelector('.sl-juz-exam-alerts');
   if(!target)return;
   let entries=[];
   try{entries=await rpc('list_juz_exam_alerts',{})}catch(error){target.textContent='تعذر تحميل تنبيهات اختبارات الأجزاء: '+error.message;return}
   if(!entries.length){target.replaceChildren();return}
   const saTime=x=>new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{
     timeZone:'Asia/Riyadh',dateStyle:'medium',timeStyle:'short'
   }).format(new Date(x));
   const saInput=x=>new Date(x).toLocaleString('sv-SE',{timeZone:'Asia/Riyadh',hour12:false}).replace(' ','T').slice(0,16);
   target.innerHTML='<section style="border:1px solid #99c4b4;border-radius:14px;padding:12px;margin:15px 0" dir="rtl">'+
    '<h3>اختبارات الأجزاء المجدولة تلقائيًا</h3>'+
    '<p class="sl-help">يُحدّد الموعد المبدئي بعد يومين من اعتماد إتمام الجزء. يظهر للمعلم والمشرف، ويمكن للمشرف تعديل الموعد عند الحاجة.</p>'+
    entries.map((v,j)=>'<article style="border-top:1px solid #aecabd;padding:9px 0">'+
     '<b>'+esc(v.studentName||'الطالب')+' — الجزء '+esc(v.juzNo)+'</b>'+
     '<p>الموعد: '+esc(saTime(v.scheduledAt))+'</p>'+
     (v.canReschedule?'<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">'+
       '<label>تعديل الموعد بتوقيت السعودية <input type="datetime-local" data-exam-new="'+j+'" value="'+esc(saInput(v.scheduledAt))+'"></label>'+
       '<button type="button" class="button button-soft" data-exam-save="'+j+'">اعتماد الموعد</button></div>':'')+
     '</article>').join('')+'</section>';
   entries.forEach((item,j)=>{
     const btn=target.querySelector('[data-exam-save="'+j+'"]');
     if(btn)action(target,btn,async()=>{
       const value=target.querySelector('[data-exam-new="'+j+'"]').value;
       if(!value)throw Error('اختر تاريخ الاختبار ووقته.');
       if(!confirm('اعتماد تعديل موعد اختبار الجزء '+item.juzNo+' للطالب '+item.studentName+'؟'))return;
       const when=new Date(value+':00+03:00');
       if(!Number.isFinite(when.valueOf()))throw Error('الموعد غير صالح.');
       await rpc('reschedule_auto_juz_exam',{p_schedule_id:item.scheduleId,p_when:when.toISOString()});
       await showExamAlerts();
       msg(root,'تم تعديل موعد اختبار الجزء، وسيظهر الموعد الجديد للمعلم والمشرف.');
     });
   });
 };
 bindScopePicker(planCircles,chosen=>{
   localStorage.setItem(planCircleKey,chosen);
   localStorage.setItem(outcomeCircleKey,chosen);
   plansPage(root).catch(e=>msg(root,e.message,true));
 });
 action(root,root.querySelector('[data-action="new"]'),createSingle);
 bindComplexEditor(complexId);bindCircleEditor();
 action(root,root.querySelector('[data-action="bundle"]'),()=>openStudentPlan());
 action(root,root.querySelector('[data-action="calendar-days"]'),async()=>{
   if(!window.SanabilPlanCalendar)throw Error('تعذر تحميل تقويم الإجازات. حدّث الصفحة ثم أعد المحاولة.');
   await window.SanabilPlanCalendar.open({selectedCircle:selectedPlanCircle});
 });
 await load();await showExamAlerts();
 if(root.dataset.focusStudent&&focusStudent&&!activePlans.some(p=>p.student_id===focusStudent)){
   const date=root.dataset.firstAssignmentDate;
   delete root.dataset.firstAssignmentDate;
   const student=students.find(s=>s.id===focusStudent);
   if(date===today()&&approvedComplexPlan?.approved&&!approvedComplexPlan.approved.boundaries
     &&student?.teacher_id&&Number.isInteger(Number(student.current_ayah))&&Number(student.current_ayah)>0){
     const position=await studentStart(student);
     if(position){
       try{
         await applyApprovedPlan(approvedComplexPlan,{p_student_id:student.id,p_teacher_id:student.teacher_id,
           p_start_date:date,p_excluded_weekdays:[5,6],p_start_surah:position.surahNo,p_start_ayah:position.ayahNo,
           p_stage:null,p_grade:null});
       }catch(error){
         if(error?.code==='23505'){await load();return}
         if(error?.code!=='42501'&&error?.code!=='40001')throw error;
         await openStudentPlan({studentId:focusStudent});return;
       }
       await load();msg(root,'فُعّلت الخطة الافتراضية المعتمدة لهذا الطالب. أعد تحميل الحصيلة لعرض المقرر.');
       return;
     }
   }
   await openStudentPlan({studentId:focusStudent});
 }
}

// Preserve a teacher's chosen circle/date between the attendance and outcomes tabs.
// A fingerprint never assumes an arbitrary circle when multiple assignments exist.
const attendanceFunctionError=async error=>{
 let message=String(error?.message||'تعذر قراءة استجابة خدمة الحضور.');
 const response=error?.context;
 if(response){
  try{
   const body=typeof response.clone==='function'?await response.clone().json():await response.json?.();
   const reason=body?.error||body?.message;
   if(typeof reason==='string'&&reason.trim())message=reason.trim();
   if(body?.code&&/^[A-Z0-9_]{2,16}$/.test(String(body.code)))message+=' (رمز '+body.code+')';
  }catch{}
 }
 if(message==='Edge Function returned a non-2xx status code')
  message='رفض الخادم تسجيل البصمة؛ راجع شرط الوقت ودقة الموقع والنطاق، ثم أعد المحاولة.';
 return message;
};
async function attendancePage(root){
 const [a,l,auth]=await Promise.all([access(),lookups(),sb().auth.getSession()]),manager=a.roles.some(r=>['admin','manager','supervisor'].includes(r)),teacher=a.roles.includes('teacher');
 const accountId=auth?.data?.session?.user?.id||'';
 const key=accountId?'sanabil_attendance_selected_circle_v1:'+accountId:null;
 const dateKey=accountId?'sanabil_attendance_selected_date_v1:'+accountId:null;
 const saved=key?localStorage.getItem(key):'';
 const outcomeChoice=accountId?localStorage.getItem('sanabil_outcome_selected_circle_v1:'+accountId):'';
 const preferred=l.circles.find(c=>c.id===saved)||l.circles.find(c=>c.id===outcomeChoice)||(l.circles.length===1?l.circles[0]:null);
 const initialDate=(dateKey&&sessionStorage.getItem(dateKey))||today();
 root.innerHTML=`<div class="sl-toolbar">${select('الحلقة','circle',l.circles,preferred?.id||'')}${field('التاريخ','date','date',initialDate)}${teacher?button('تسجيل حضوري','in')+button('تسجيل انصرافي','out'):''}${manager?button('إعدادات بصمة الحلقة','fingerprint-settings')+button('اعتماد الغائبين','mark-absent')+button('طلبات البصمة المؤجلة','offline-claims'):''}${button('تحديث','load')}</div><div class="sl-window"></div><div class="sl-data"></div>`;
 const selected=()=>l.circles.find(c=>c.id===val(root,'circle'));
 const rememberSelection=()=>{
  const circle=val(root,'circle'),date=val(root,'date');
  if(key&&circle)localStorage.setItem(key,circle);
  if(dateKey&&date)sessionStorage.setItem(dateKey,date);
 };
 const getWindow=async c=>{
  if(!c?.mosque_id)return null;
  const load=async()=>{const {data,error}=await sb().functions.invoke('sanabil-attendance',{body:{action:'window',mosqueId:c.mosque_id,circleId:c.id}});if(error)throw Error(await attendanceFunctionError(error));if(data?.error)throw Error(data.error);return data.window};
  if(!window.SanabilOffline)return load();
  try{return await window.SanabilOffline.readThrough('fingerprint:window:'+c.id,load)}
  catch(error){if(!navigator.onLine)return null;throw error}
 };
 const minuteNow=()=>{const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Riyadh',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date),get=t=>p.find(x=>x.type===t)?.value||'0';return Number(get('hour'))*60+Number(get('minute'))};
 const tmin=x=>{const [h,m]=String(x||'00:00').split(':').map(Number);return h*60+m};
 const teacherWhatsAppButton=(i,phone)=>`<button type="button" class="button button-soft sl-teacher-whatsapp" data-action="msg-${i}" ${waPhone(phone).length<10?'disabled title="راجع رقم جوال المعلم في بيانات المعلمين أولًا"':''} aria-label="فتح رسالة واتساب للمعلم"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8.5 8.7a7 7 0 0 0 5.4 5.4l1.3-1.1"/></svg><span>واتساب</span></button>`;
 let lastWindow=null,lastAttendance=[];
 const load=async()=>{
  const c=selected(),date=val(root,'date');if(!c||!date){root.querySelector('.sl-window').replaceChildren();root.querySelector('.sl-data').innerHTML='<p>اختر الحلقة والتاريخ.</p>';return}
  rememberSelection();
  const [att,win]=await Promise.all([
   rows('attendance','*',{circle_id:c.id,date_key:date}).catch(e=>{if(!navigator.onLine)return [];throw e}),
   getWindow(c)
  ]);lastWindow=win;lastAttendance=att;
  root.querySelector('.sl-window').innerHTML=win?`<div class="sl-window-grid"><article><small>وقت الفترة المعتمد</small><b>${esc(win.period||c.session_period||'الفترة')} · ${esc(win.prayerStart||win.start)} – ${esc(win.prayerEnd||win.end)}</b><span>تُحسب النافذة يوميًا وفق فترة الحلقة وإحداثيات المسجد المعتمدة.</span></article><article><small>تسجيل الحضور</small><b>${esc(win.checkInOpen||win.start)} – ${esc(win.checkInClose||win.end)}</b><span>الحضور المبكر ${esc(win.earlyArrivalMinutes)} د · نهاية سماح التأخير ${esc(win.lateUntil||'—')} · الغياب ${esc(win.absenceAt||'—')}</span></article><article><small>تسجيل الانصراف</small><b>${esc(win.checkOutOpen||'—')} – ${esc(win.checkOutClose||'—')}</b><span>يسمح بالانصراف المبكر قبل نهاية الفترة بـ ${esc(win.earlyLeaveMinutes)} د · مهلة الإغلاق ${esc(win.checkoutGraceMinutes)} د · النطاق ${esc(win.radiusMeters)}م</span></article></div>`:'';
  const teachers=teachersForCircle(l,c.id),day=new Date(date+'T12:00:00+03:00').getDay(),working=win?.weekdays?.map(Number).includes(day);
  const autoAbsent=working&&(date<today()||(date===today()&&minuteNow()>tmin(win.absenceAt||win.checkInClose||win.start)));
  root.querySelector('.sl-data').innerHTML=table(['المعلم','الحضور','الانصراف','الحالة','ملاحظة','إجراء'],teachers.map((t,i)=>{
    const r=att.find(x=>x.teacher_id===t.id),bits=[];
    if(r?.status==='excused')bits.push('مستأذن');else if(r?.status==='absent')bits.push('غائب');
    else if(r?.check_in_at){bits.push('حاضر');if(Number(r.late_minutes)>0)bits.push('متأخر '+r.late_minutes+' د');if(Number(r.early_arrival_minutes)>0)bits.push('مبكر '+r.early_arrival_minutes+' د');if(Number(r.early_leave_minutes)>0)bits.push('انصرف مبكرًا '+r.early_leave_minutes+' د')}
    else bits.push(autoAbsent?'غائب - غير معتمد':'لم يسجل');
    const noteworthy=r?.status==='excused'||r?.status==='absent'||Number(r?.late_minutes)>0||Number(r?.early_leave_minutes)>0||(autoAbsent&&!r?.check_in_at);
    return[esc(t.full_name),esc(dateText(r?.check_in_at)),esc(dateText(r?.check_out_at)),esc(bits.join(' · ')),esc(r?.excuse_note||'—'),(manager&&!r?.check_in_at?button('مستأذن','exc-'+i)+button('غائب','abs-'+i):'')+(manager&&noteworthy?teacherWhatsAppButton(i,t.phone):'')];
  }));
  if(manager)teachers.forEach((t,i)=>{
   const r=att.find(x=>x.teacher_id===t.id);
   for(const [kind,status] of [['exc','excused'],['abs','absent']]){const btn=root.querySelector(`[data-action="${kind}-${i}"]`);if(btn)action(root,btn,async()=>{const note=prompt(status==='excused'?'سبب الاستئذان:':'سبب الغياب أو الملاحظة:','')||'';await rpc('set_teacher_attendance_override',{p_teacher_id:t.id,p_date:date,p_status:status,p_note:note});await load()})}
   const mb=root.querySelector(`[data-action="msg-${i}"]`);if(mb)action(root,mb,async()=>{
     const kind=r?.status==='excused'?'excused':r?.status==='absent'?'absent':Number(r?.late_minutes)>0?'late':Number(r?.early_leave_minutes)>0?'early':'missing';
     const txt=teacherWhatsappMessage({name:t.full_name,date,kind,circleName:c.name,lateMinutes:Number(r?.late_minutes||0)});
     openWhatsApp(t.phone,txt);
   })
  })
 };
 for(const kind of ['in','out']){const btn=root.querySelector(`[data-action="${kind}"]`);if(btn)action(root,btn,async()=>{const c=selected();if(!c?.mosque_id)throw Error('اختر حلقة مرتبطة بمسجد');if(val(root,'date')!==today())throw Error('البصمة الجغرافية متاحة لليوم الحالي فقط');const p=await bestGeoPosition();
 if(!navigator.onLine){
  if(!window.SanabilOffline)throw Error('الحفظ المحلي غير متاح.');
  await window.SanabilOffline.queue('submit_offline_attendance_claim',{
   p_circle_id:c.id,p_mosque_id:c.mosque_id,
   p_kind:kind==='in'?'checkIn':'checkOut',
   p_captured_at:new Date(p.timestamp||Date.now()).toISOString(),
   p_lat:p.coords.latitude,p_lng:p.coords.longitude,p_accuracy:p.coords.accuracy
  },kind==='in'?'طلب حضور دون اتصال':'طلب انصراف دون اتصال');
  msg(root,'حُفظ موقع ووقت طلب البصمة على الجهاز. سيُرسل تلقائيًا عند عودة الإنترنت للمراجعة، ولا يعتبر حضورًا أو انصرافًا معتمدًا حتى يراجعه المشرف.');
  return;
 }
 const {data,error}=await sb().functions.invoke('sanabil-attendance',{body:{action:kind==='in'?'checkIn':'checkOut',mosqueId:c.mosque_id,circleId:c.id,latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:p.coords.accuracy}});if(error){
  if(networkFailure(error)){
   await window.SanabilOffline.queue('submit_offline_attendance_claim',{
    p_circle_id:c.id,p_mosque_id:c.mosque_id,p_kind:kind==='in'?'checkIn':'checkOut',
    p_captured_at:new Date(p.timestamp||Date.now()).toISOString(),
    p_lat:p.coords.latitude,p_lng:p.coords.longitude,p_accuracy:p.coords.accuracy
   },kind==='in'?'طلب حضور دون اتصال':'طلب انصراف دون اتصال');
   msg(root,'انقطع الاتصال؛ حُفظ طلب البصمة محليًا للمراجعة دون اعتماده كحضور.');return;
  }
  throw Error(await attendanceFunctionError(error))
 }
 if(data?.error)throw Error(data.error);
 const extra=kind==='in'&&data.lateMinutes>0?' (متأخر '+data.lateMinutes+' دقيقة)':kind==='in'&&data.earlyArrivalMinutes>0?' (حضور مبكر '+data.earlyArrivalMinutes+' دقيقة)':'';
 const success=(kind==='in'?'تم تسجيل الحضور':'تم تسجيل الانصراف')+extra+(data.duplicate?'؛ التسجيل موجود مسبقًا.':'');
 msg(root,success);
 try{await load()}catch(refreshError){msg(root,success+' تعذّر تحديث كشف الحلقة فقط؛ اضغط تحديث دون إعادة البصمة. '+(refreshError?.message||''),true)}
 })}
 if(manager){
  action(root,root.querySelector('[data-action="offline-claims"]'),async()=>{
   const c=selected();if(!c)throw Error('اختر الحلقة أولًا');
   const data=await rpcDirect('list_offline_attendance_claims',{p_circle_id:c.id,p_days:45});
   const dialog=document.createElement('dialog');
   dialog.dir='rtl';dialog.style.cssText='border:2px solid #d8bd88;border-radius:15px;background:#073f42;color:#fff;padding:18px;max-width:min(92vw,760px);max-height:82vh;overflow:auto;box-shadow:0 10px 40px #0007';
   const header=document.createElement('h2');header.textContent='طلبات البصمة المرسلة بعد انقطاع الإنترنت';dialog.append(header);
   const info=document.createElement('p');info.textContent='الطلبات أدناه ليست بصمات حضور أو انصراف معتمدة. تحقق من توقيت الالتقاط والموقع قبل اتخاذ قرارك.';dialog.append(info);
   const requests=data?.claims||[];
   if(!requests.length){const p=document.createElement('p');p.textContent='لا توجد طلبات خلال الفترة المحددة.';dialog.append(p)}
   for(const claim of requests){
    const card=document.createElement('section');
    card.style.cssText='margin:12px 0;padding:12px;border:1px solid #d8bd88;border-radius:10px';
    const title=document.createElement('div');title.style.fontWeight='bold';
    title.textContent=(claim.teacher_name||'معلم')+' · '+(claim.action==='checkIn'?'طلب حضور':'طلب انصراف');
    card.append(title);
    const details=document.createElement('p');details.style.fontSize='13px';
    details.textContent='التقاط الجهاز: '+new Date(claim.captured_at).toLocaleString('ar-SA',{timeZone:'Asia/Riyadh'})
      +' | دقة الموقع: '+Math.round(Number(claim.accuracy_m||0))+' متر | الحالة: '+claim.status;
    card.append(details);
    const coords=document.createElement('p');coords.style.fontSize='12px';
    coords.textContent='إحداثيات الالتقاط: '+Number(claim.latitude).toFixed(5)+', '+Number(claim.longitude).toFixed(5);
    card.append(coords);
    if(claim.status==='pending_review'){
     for(const [decision,label] of [['approve','اعتماد بعد التحقق'],['reject','رفض الطلب']]){
      const btn=document.createElement('button');btn.type='button';btn.textContent=label;
      btn.style.cssText='margin:4px;padding:7px 12px;border:1px solid #d8bd88;border-radius:8px;background:'+(decision==='approve'?'#d8bd88':'#a52835')+';color:'+(decision==='approve'?'#073f42':'#fff')+';cursor:pointer';
      btn.onclick=async()=>{
       const question=decision==='approve'?'اعتماد هذه البصمة سيؤثر في سجل حضور المعلم الرسمي. هل تحققت من صحة الموقع والوقت؟':'هل ترغب في رفض هذا الطلب؟';
       if(!confirm(question))return;
       const note=prompt(decision==='approve'?'ملاحظة الاعتماد (اختيارية):':'سبب الرفض (مطلوب):','');
       if(note===null||decision==='reject'&&!note.trim())return;
       btn.disabled=true;
       try{
        await rpcDirect('review_offline_attendance_claim',{p_claim_id:claim.id,p_decision:decision,p_note:note||null});
        dialog.close();dialog.remove();await load();
        msg(root,decision==='approve'?'اعتُمدت البصمة بعد مراجعة المشرف.':'رُفض طلب البصمة مع حفظ القرار.');
       }catch(error){alert(error.message)}finally{btn.disabled=false}
      };card.append(btn);
     }
    }
    dialog.append(card);
   }
   const close=document.createElement('button');close.type='button';close.textContent='إغلاق';
   close.style.cssText='margin-top:12px;padding:7px 14px;border:1px solid #d8bd88;border-radius:8px;background:#d8bd88;color:#073f42';
   close.onclick=()=>dialog.close();dialog.append(close);
   dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   document.body.append(dialog);dialog.showModal();
  });
 }
 if(manager){
  action(root,root.querySelector('[data-action="mark-absent"]'),async()=>{const c=selected(),date=val(root,'date');if(!c)throw Error('اختر الحلقة');if(!lastWindow)await load();const day=new Date(date+'T12:00:00+03:00').getDay(),working=lastWindow?.weekdays?.map(Number).includes(day);if(!working)throw Error('هذا اليوم مستبعد من أيام الدوام.');const due=date<today()||(date===today()&&minuteNow()>tmin(lastWindow.start)+Number(lastWindow.absenceAfterMinutes||60));if(!due)throw Error('لم يحن وقت اعتماد الغياب بعد.');const teachers=teachersForCircle(l,c.id),missing=teachers.filter(t=>!lastAttendance.some(r=>r.teacher_id===t.id));if(!missing.length)throw Error('لا يوجد معلمون بلا سجل حضور.');if(!confirm('اعتماد '+missing.length+' معلم/معلمين غائبين؟'))return;for(const t of missing)await rpc('set_teacher_attendance_override',{p_teacher_id:t.id,p_date:date,p_status:'absent',p_note:'غياب لعدم تسجيل الحضور بعد الوقت المحدد'});await load();msg(root,'تم اعتماد حالات الغياب.')});
  action(root,root.querySelector('[data-action="fingerprint-settings"]'),async()=>{const c=selected();if(!c?.mosque_id)throw Error('اختر حلقة مرتبطة بمسجد');const m=await result(sb().from('mosques').select('*').eq('id',c.mosque_id).single()),cfg=Array.isArray(m.attendance_windows)?m.attendance_windows[0]||{}:{},d=modal('إعدادات بصمة '+m.name),prayers=[{id:'Fajr',name:'الفجر'},{id:'Dhuhr',name:'الظهر'},{id:'Asr',name:'العصر'},{id:'Maghrib',name:'المغرب'},{id:'Isha',name:'العشاء'}];d.innerHTML=`<form><div class="form-grid two">${field('خط العرض','latitude','number',m.latitude,'step="any" required')}${field('خط الطول','longitude','number',m.longitude,'step="any" required')}${field('النطاق بالمتر','radius','number',m.radius_meters||100,'min="20" max="500"')}${select('البداية','startPrayer',prayers,cfg.startPrayer||'Asr')}${select('النهاية','endPrayer',prayers,cfg.endPrayer||'Maghrib')}${field('سماح التأخير','late','number',cfg.lateAllowMinutes??15,'min="0" max="180"')}${field('الحضور المبكر','early','number',cfg.earlyArrivalMinutes??15,'min="0" max="180"')}${field('الانصراف المبكر','leave','number',cfg.earlyLeaveMinutes??15,'min="0" max="180"')}${field('اعتبار الغياب بعد','absent','number',cfg.absenceAfterMinutes??60,'min="0" max="360"')}</div>${weekdayChecks('work',cfg.weekdays||['0','1','2','3','4'])}<button type="button" class="button button-soft" data-action="gps">استخدام موقعي</button><button type="submit" class="button button-primary">حفظ</button></form>`;const form=d.querySelector('form');action(d,d.querySelector('[data-action="gps"]'),async()=>{const p=await bestGeoPosition();form.elements.latitude.value=p.coords.latitude;form.elements.longitude.value=p.coords.longitude});submit(form,async()=>{const workdays=selectedWeekdays(form,'work');if(!workdays.length)throw Error('اختر يوم دوام واحدًا على الأقل');const config={...cfg,action:'both',weekdays:workdays,start:'00:00',end:'23:59',startPrayer:val(form,'startPrayer'),endPrayer:val(form,'endPrayer'),lateAllowMinutes:Number(val(form,'late')),earlyArrivalMinutes:Number(val(form,'early')),earlyLeaveMinutes:Number(val(form,'leave')),absenceAfterMinutes:Number(val(form,'absent')),checkoutGraceMinutes:Number(cfg.checkoutGraceMinutes??120)};await result(sb().from('mosques').update({latitude:Number(val(form,'latitude')),longitude:Number(val(form,'longitude')),radius_meters:Number(val(form,'radius')),attendance_windows:[config],updated_at:new Date().toISOString()}).eq('id',m.id).select('id').single());d.closest('dialog').close();await load();msg(root,'تم حفظ إعدادات البصمة لهذا المجمع.')})})
 }
 const onFilterChange=()=>{
  rememberSelection();
  load().catch(error=>msg(root,error?.message||'تعذر تحديث بيانات الحلقة.',true));
 };
 root.querySelector('[name="circle"]')?.addEventListener('change',onFilterChange);
 root.querySelector('[name="date"]')?.addEventListener('change',onFilterChange);
 action(root,root.querySelector('[data-action="load"]'),load);await load()
}

async function requestPanel(root,options={}){
 const a=await access(),canSchedule=options.canSchedule??a.roles.some(r=>['admin','manager','supervisor'].includes(r));
 const students=options.studentId
   ?await result(sb().from('students').select('id,full_name,org_id,complex_id,circle_id,teacher_id,teacher_name').eq('id',options.studentId).eq('active',true))
   :await rows('students','id,full_name,org_id,complex_id,circle_id,teacher_id,teacher_name',{active:true});
 const examiners=options.examiners??(canSchedule?await rows('examiners','id,full_name,complex_id',{active:true}):[]);
 root.innerHTML=`<form><p class="sl-help">اختر نوع الاختبار ثم حدد المقرر وفق الحقول التي تظهر تحته. لن يُقبل نطاق غير صحيح.</p><div class="form-grid two">${select('الطالب','student',students.map(x=>({id:x.id,name:x.full_name})),options.studentId||'')}${select('مقرر الاختبار','type',[{id:'activation',name:'اختبار تنشيطي'},{id:'placement',name:'اختبار تحديد مستوى'},{id:'juz',name:'اختبار الأجزاء'},{id:'phased',name:'اختبار مرحلي'}],'activation')}${field('المقرر المطلوب (جزء، سورة، نطاق آيات، أو كامل القرآن)','syllabus','text','','required maxlength="220"')}${field('عدد الأسئلة','count','number',3,'min="2" max="15" required')}${field('أسطر السؤال','lines','number',10,'min="5" max="10" required')}</div><fieldset class="sl-exam-destination"><legend>وجهة ترشيح الطالب</legend><label><input type="radio" name="destination" value="snabil" checked> سنابل الوحي — يُرسل إلى مشرف المجمع</label><label><input type="radio" name="destination" value="jadeer" disabled> جدير — الربط المباشر لم يُفعّل بعد</label><small>لن نعرض الطلب على أنه وصل إلى جدير دون تأكيد الاستلام من خادمه.</small></fieldset><button type="submit" class="button button-primary">إرسال الترشيح إلى سنابل الوحي</button></form><div class="sl-requests"></div>`;
 if(options.studentId&&students.some(x=>x.id===options.studentId)){const input=root.querySelector('[name="student"]');if(input){input.value=options.studentId;input.closest('label').hidden=true}}

 const scheduleRequest=async req=>{
  const s=students.find(x=>x.id===req.student_id);if(!s)throw Error('بيانات الطالب غير متاحة.');
  const m=modal('جدولة طلب اختبار - '+s.full_name);
  m.innerHTML=`<form><p><b>المقرر:</b> ${esc(req.syllabus?.label||req.type)} · <b>الأسئلة:</b> ${esc(req.question_count)}</p><div class="form-grid two">${select('المختبر (اختياري إذا سيجريه المشرف)','examiner',examiners.map(x=>({id:x.id,name:x.full_name})))}${field('الموعد بتوقيت السعودية','when','datetime-local','','required')}</div><button type="submit" class="button button-primary">اعتماد الموعد</button></form>`;
  const form=m.querySelector('form');
  submit(form,async()=>{
   const ex=examiners.find(x=>x.id===val(form,'examiner'));if(ex&&ex.complex_id!==s.complex_id)throw Error('المختبر لا يتبع مجمع الطالب.');
   const scheduleId=crypto.randomUUID();
   await result(sb().from('exam_schedules').insert({
    id:scheduleId,request_id:req.id,student_id:s.id,student_name:s.full_name,
    teacher_id:s.teacher_id,teacher_name:s.teacher_name,org_id:s.org_id,complex_id:s.complex_id,circle_id:s.circle_id,
    assigned_examiner_id:ex?.id||null,type:req.type,syllabus_label:req.syllabus?.label||req.type,
    syllabus:{...(req.syllabus||{}),questionCount:req.question_count,linesPerQuestion:req.lines_per_question},
    scheduled_at:new Date(val(form,'when')+':00+03:00').toISOString(),status:'scheduled'
   }).select('id').single());
   await result(sb().from('exam_requests').update({status:'scheduled',updated_at:new Date().toISOString()}).eq('id',req.id).select('id').single());
   m.closest('dialog').close();await refresh();await options.onScheduled?.();msg(root,'تمت جدولة الطلب وربطه بالموعد.');
  })
 };
 const refresh=async()=>{
  const list=await rows('exam_requests','*',options.studentId?{student_id:options.studentId}:{});list.sort((x,y)=>String(y.requested_at).localeCompare(String(x.requested_at)));
  root.querySelector('.sl-requests').innerHTML=table(['الطالب','المقرر','الأسئلة','تاريخ الطلب','الحالة','إجراء'],list.map((r,i)=>[
   esc(students.find(s=>s.id===r.student_id)?.full_name||r.student_id),esc(r.syllabus?.label||r.type),esc(r.question_count),
   esc(dateText(r.requested_at)),esc({pending:'قيد المراجعة',approved:'مقبول',scheduled:'مجدول',rejected:'مرفوض',cancelled:'ملغي'}[r.status]||r.status),
   canSchedule&&['pending','approved'].includes(r.status)?button('جدولة','schedule-'+i):'—'
  ]));
  if(canSchedule)list.forEach((r,i)=>{const btn=root.querySelector(`[data-action="schedule-${i}"]`);if(btn)action(root,btn,()=>scheduleRequest(r))})
 };
 const form=root.querySelector('form');
 if(typeof window.SanabilExamEnhanceForm!=='function')throw Error('لم يُحمّل مكوّن اختيار المقرر. حدّث صفحة سنابل الوحي وأعد فتح الترشيح.');
 await window.SanabilExamEnhanceForm(form);
 submit(form,async()=>{
  const s=students.find(s=>s.id===val(form,'student'));if(!s)throw Error('اختر الطالب');if(!s.teacher_id)throw Error('الطالب غير مسند إلى معلم.');
  if(form.querySelector('[name="destination"]:checked')?.value==='jadeer')throw Error('تعذر الإحالة إلى جدير لأن الربط الآمن لم يفعّل؛ لم يُرسل الطلب.');
  if(typeof form.__v13GetSyllabus!=='function')throw Error('حقول المقرر لم تكتمل؛ أعد فتح نافذة الترشيح.');
  const syllabusData=form.__v13GetSyllabus();
  if(!syllabusData?.label)throw Error('حدد مقرر الاختبار بدقة.');
  await result(sb().from('exam_requests').insert({
   id:crypto.randomUUID(),org_id:s.org_id,complex_id:s.complex_id,circle_id:s.circle_id,teacher_id:s.teacher_id,student_id:s.id,
   type:syllabusData.mode,syllabus:syllabusData,question_count:Number(val(form,'count')),lines_per_question:Number(val(form,'lines')),status:'pending'
  }).select('id').single());
  if(options.studentId){await options.onCreated?.(s);root.closest('dialog')?.close();return}
  form.reset();await refresh();msg(root,'تم تسجيل طلب الاختبار وسيظهر للمشرف مباشرة.');
 });
 await refresh()
}
async function testsPage(root){
 const a=await access(),manage=a.roles.some(r=>['admin','manager','supervisor','examiner'].includes(r)),canSchedule=a.roles.some(r=>['admin','manager','supervisor'].includes(r)),l=await lookups();
 const [students,examiners]=await Promise.all([
  rows('students','id,full_name,teacher_id,teacher_name,circle_id,complex_id,org_id,guardian_phone',{active:true}),
  manage?rows('examiners','id,full_name,complex_id',{active:true}):Promise.resolve([])
 ]);
 root.innerHTML=`<div class="sl-toolbar">${button('طلبات الاختبار','requests')}${canSchedule?button('جدولة مباشرة','new'):''}${select('الحلقة','filterCircle',l.circles,'','جميع الحلقات')}${select('المعلم','filterTeacher',l.teachers.map(t=>({id:t.id,name:t.full_name})),'','جميع المعلمين')}${select('الطالب','filterStudent',students.map(s=>({id:s.id,name:s.full_name})),'','جميع الطلاب')}${field('من','from','date',today().slice(0,7)+'-01')}${field('إلى','to','date',today())}${button('تحديث','reload')}${button('جدول النتائج','excel-results')}${button('تقرير جاهز للطباعة','print-results')}</div><div class="sl-data"></div>`;
 action(root,root.querySelector('[data-action="requests"]'),async()=>{const m=modal('طلبات الاختبار');await requestPanel(m,{canSchedule,examiners,onScheduled:load})});
 const filteredTests=async()=>{
  const from=val(root,'from'),to=val(root,'to'),circle=val(root,'filterCircle');if(!from||!to||from>to)throw Error('تحقق من فترة التقرير');
  let q=sb().from('tests').select('*').gte('performed_at',from+'T00:00:00+03:00').lte('performed_at',to+'T23:59:59.999+03:00').order('performed_at',{ascending:false}).limit(5000);if(circle)q=q.eq('circle_id',circle);const teacher=val(root,'filterTeacher'),student=val(root,'filterStudent');if(teacher)q=q.eq('teacher_id',teacher);if(student)q=q.eq('student_id',student);return result(q)
 };
 const testQuestions=async tests=>{const ids=tests.map(x=>x.id);if(!ids.length)return[];let all=[];for(let i=0;i<ids.length;i+=150){const p=await result(sb().from('exam_questions').select('*').in('test_id',ids.slice(i,i+150)).order('test_id').order('question_no'));all.push(...p)}return all};
 const load=async()=>{
  const from=val(root,'from'),to=val(root,'to'),circle=val(root,'filterCircle'),teacher=val(root,'filterTeacher'),student=val(root,'filterStudent');let q=sb().from('exam_schedules').select('*').gte('scheduled_at',from+'T00:00:00+03:00').lte('scheduled_at',to+'T23:59:59.999+03:00').order('scheduled_at',{ascending:false}).limit(2000);if(circle)q=q.eq('circle_id',circle);if(teacher)q=q.eq('teacher_id',teacher);if(student)q=q.eq('student_id',student);const data=await result(q);
  root.querySelector('.sl-data').innerHTML=table(['الطالب','الموعد','المقرر','الحالة','النتيجة','إجراء'],data.map((d,i)=>[
   esc(d.student_name),esc(dateText(d.scheduled_at)),esc(d.syllabus_label),
   esc({scheduled:'مجدول',confirmed:'مؤكد',in_progress:'جارٍ',completed:'مكتمل',postponed:'مؤجل',no_show:'لم يحضر',cancelled:'ملغي'}[d.status]||d.status),
   esc(d.scores?.total??'—'),
   (manage&&['scheduled','confirmed','in_progress'].includes(d.status)?button('فتح الاختبار','t'+i):'')+(d.status==='completed'&&d.scores?button('مشاركة','share-'+i)+button('تقرير','report-'+i):'—')
  ]));
  data.forEach((d,i)=>{
   const open=root.querySelector(`[data-action="t${i}"]`);if(open)action(root,open,async()=>{await exam(d);await load()});
   const share=root.querySelector(`[data-action="share-${i}"]`);if(share)action(root,share,async()=>{const s=students.find(x=>x.id===d.student_id),portal=s?await guardianLink(s.id):'';const txt=`نتيجة اختبار القرآن — سنابل الوحي\nالطالب: ${d.student_name}\nالمقرر: ${d.syllabus_label||''}\nالحفظ: ${d.scores?.memorization??'—'} / 80\nالتجويد: ${d.scores?.tajweed??'—'} / 20\nالمجموع: ${d.scores?.total??'—'} / 100${portal?'\n\nبوابة ولي الأمر: '+portal:''}`;openWhatsApp(s?.guardian_phone,txt)});
   const rp=root.querySelector(`[data-action="report-${i}"]`);if(rp)action(root,rp,async()=>{const t=await result(sb().from('tests').select('*').eq('schedule_id',d.id).single());excelApi().printTests([t],'نتيجة اختبار الطالب')})
  })
 };
 const exam=async d=>{
  const m=modal('رصد الاختبار: '+d.student_name),request=d.request_id?await result(sb().from('exam_requests').select('question_count').eq('id',d.request_id).single()):null,count=Math.min(15,Number(request?.question_count||d.syllabus?.questionCount||3)),lines=Math.min(10,Math.max(1,Number(d.syllabus?.linesPerQuestion||10))),syllabus=d.syllabus||{},mode=syllabus.mode||d.type||'custom';
  const dist=window.SanabilExamDistribution;
  if(!dist)throw Error('مكون توزيع أسئلة الاختبار لم يُحمّل؛ أعد تحديث الصفحة.');
  const [catalog,boundaries,bank]=await Promise.all([
    quranCatalog(),
    rpc('quran_juz_boundaries',{}),
    rows('question_bank','id,surah_no,ayah_no,juz_no,ayah_index,label,max_lines,end_surah_no,end_ayah_no,verified',{active:true})
  ]);
  // Older scheduled/custom exams may have only a free-text syllabus. Keep the former
  // manual question entry for them; never imply it satisfies new equal-coverage rules.
  const legacyManual=!['full','activation','placement','juz','phased','ayah_range','surah_range'].includes(mode);
  const bins=legacyManual?null:dist.buildBins(bank,syllabus,count,catalog,boundaries);
  const parseModelKeys=keys=>(keys||[]).map(k=>{
    const [s,a]=String(k).split(':').map(Number);
    return bank.find(q=>Number(q.surah_no)===s&&Number(q.ayah_no)===a);
  }).filter(Boolean);
  const reserveModel=qs=>rpc('reserve_exam_model_signature',{
    p_schedule_id:d.id,
    p_questions:qs.map(q=>({surahNo:Number(q.surah_no),ayahNo:Number(q.ayah_no)}))
  });
  const shuffled=xs=>xs.map(x=>({x,k:crypto.getRandomValues(new Uint32Array(1))[0]}))
    .sort((a,b)=>a.k-b.k).map(o=>o.x);
  let chosen=[],modelReservation=null;
  if(!legacyManual)for(let attempt=0;attempt<80;attempt++){
    const candidate=dist.pickModel(bins,shuffled);
    const res=await reserveModel(candidate);
    if(res?.reused){
      const previous=parseModelKeys(res.questionKeys);
      const ordered=bins.map(bin=>previous.find(q=>bin.some(c=>c.id===q.id)));
      if(previous.length!==count||ordered.some(q=>!q)||new Set(ordered.map(q=>q.id)).size!==count)
        throw Error('النموذج المحفوظ لهذا الموعد لا يغطي المقرر بالتساوي؛ يلزم مراجعة النموذج قبل التسميع.');
      chosen=ordered;modelReservation=res;break;
    }
    if(res?.reserved){chosen=candidate;modelReservation=res;break}
  }
  if(!legacyManual&&chosen.length!==count)throw Error('تعذر إنشاء نموذج متوازن وغير مكرر؛ راجع عدد الأسئلة ومحتوى البنك.');
  await rpc('start_exam',{p_schedule_id:d.id});
  m.innerHTML=`<form>${legacyManual?'<p class="sl-rule-note">هذا اختبار قديم محفوظ بوصف نصي فقط؛ حدد مواضع الأسئلة يدويًا من بنك الأسئلة المعتمد. لا يمكن ضمان التوزيع المتساوي قبل تحديد نطاق آيات منظم.</p>':''}<p>خصم الخطأ: درجتان، الشك: درجة، التجويد: ربع درجة لكل سؤال. مقدار السؤال لا يتجاوز ${esc(lines)} أسطر، والأسئلة المنظمة تُسحب تلقائيًا من بنك الأسئلة وفق المقرر.</p><div class="sl-questions"></div>${field('ملحوظات','notes')}<button type="submit" class="button button-primary">حفظ النتيجة النهائية</button></form>`;
  const form=m.querySelector('form'),boxes=[];
  for(let i=0;i<count;i++){
    const bankQ=chosen[i]||null,q=document.createElement('fieldset');
    q.innerHTML=`<legend>السؤال ${i+1}${bankQ?' · من بنك الأسئلة':''}</legend><div class="form-grid three">${select('السورة','surah',[])}${select('الآية','ayah',[])}${field('الأخطاء','errors','number',0,'min="0" max="100" required')}${field('الشكوك','doubts','number',0,'min="0" max="100" required')}${field('أخطاء التجويد','tajweed','number',0,'min="0" max="100" required')}</div><p class="sl-help" data-question-range>${bankQ?'جارٍ ضبط نهاية السؤال من مرجع المصحف…':'حدد موضع السؤال يدويًا.'}</p>`;
    form.querySelector('.sl-questions').append(q);boxes.push(q);
    await quranFields(q,bankQ?{surahNo:Number(bankQ.surah_no),ayahNo:Number(bankQ.ayah_no)}:{});
    if(bankQ){
      q.dataset.bankId=bankQ.id;
      try{const rg=await rpc('quran_question_range',{p_surah_no:Number(bankQ.surah_no),p_ayah_no:Number(bankQ.ayah_no),p_lines:Math.min(lines,Number(bankQ.max_lines||10))}),to=rg?.to||{};q.dataset.endSurah=String(to.surahNo||'');q.dataset.endAyah=String(to.ayahNo||'');q.querySelector('[data-question-range]').innerHTML='<b>النطاق المعتمد:</b> '+esc(bankQ.label||('سورة '+bankQ.surah_no+' آية '+bankQ.ayah_no))+' ← '+esc(to.surahName||to.surah||'')+' '+esc(to.ayahNo||'')+' · '+esc(rg.lineCount||lines)+' أسطر كحد أقصى.'}catch(e){q.querySelector('[data-question-range]').textContent='بداية السؤال من البنك؛ تعذر عرض النهاية الآن ويمكن متابعة الرصد.'}
    }
  }
  submit(form,async()=>{
    const answers=boxes.map(q=>({surahNo:Number(val(q,'surah')),ayahNo:Number(val(q,'ayah')),endSurahNo:Number(q.dataset.endSurah||0)||null,endAyahNo:Number(q.dataset.endAyah||0)||null,bankId:q.dataset.bankId||null,errors:Number(val(q,'errors')),doubts:Number(val(q,'doubts')),tajweed:Number(val(q,'tajweed'))}));
    const submittedKeys=answers.map(q=>String(q.surahNo).padStart(3,'0')+':'+String(q.ayahNo).padStart(3,'0')).sort();
    if(new Set(submittedKeys).size!==answers.length)throw Error('لا يمكن تكرار بداية السؤال داخل النموذج نفسه.');
    const reservation=await rpc('reserve_exam_model_signature',{p_schedule_id:d.id,p_questions:answers.map(q=>({surahNo:q.surahNo,ayahNo:q.ayahNo}))});
    if(!reservation?.reserved)throw Error('هذه التركيبة من الأسئلة استُخدمت سابقًا؛ غيّر سؤالًا واحدًا على الأقل.');
    const lockedKeys=(reservation.questionKeys||[]).map(String).sort();
    if(reservation.reused&&JSON.stringify(lockedKeys)!==JSON.stringify(submittedKeys))throw Error('تم تثبيت نموذج مختلف لهذا الموعد؛ أعد فتح الاختبار لاستعادة الأسئلة المعتمدة.');
    const r=await rpc('complete_exam',{p_schedule_id:d.id,p_answers:answers,p_notes:val(form,'notes')});
    m.innerHTML=`<h3>حُفظت النتيجة</h3><p>الحفظ: ${esc(r.scores.memorization)} / 80 — التجويد: ${esc(r.scores.tajweed)} / 20 — المجموع: ${esc(r.scores.total)} / 100</p><p>رمز الاستعلام: ${esc(r.publicCode||'—')}</p>`;await load()
  })
 };
 if(canSchedule)action(root,root.querySelector('[data-action="new"]'),()=>{const m=modal('جدولة اختبار مباشرة');m.innerHTML=`<form><div class="form-grid two">${select('الطالب','student',students.map(s=>({id:s.id,name:s.full_name})))}${select('المختبر (اختياري إذا سيجريه المشرف)','examiner',examiners.map(s=>({id:s.id,name:s.full_name})))}${field('الموعد بتوقيت السعودية','when','datetime-local','','required')}${select('نوع الاختبار','type',[{id:'custom',name:'مخصص'},{id:'full',name:'كامل القرآن'}],'custom')}${field('المقرر','syllabus','text','','required')}${field('عدد الأسئلة','count','number',3,'min="2" max="10" required')}</div><button type="submit" class="button button-primary">حفظ الموعد</button></form>`;const form=m.querySelector('form');submit(form,async()=>{const s=students.find(x=>x.id===val(form,'student')),ex=examiners.find(x=>x.id===val(form,'examiner'));if(!s)throw Error('اختر الطالب');if(ex&&ex.complex_id!==s.complex_id)throw Error('المختبر لا يتبع مجمع الطالب.');await result(sb().from('exam_schedules').insert({id:crypto.randomUUID(),student_id:s.id,student_name:s.full_name,teacher_id:s.teacher_id,teacher_name:s.teacher_name,org_id:s.org_id,complex_id:s.complex_id,circle_id:s.circle_id,assigned_examiner_id:ex?.id||null,type:val(form,'type'),syllabus_label:val(form,'syllabus'),syllabus:{questionCount:Number(val(form,'count'))},scheduled_at:new Date(val(form,'when')+':00+03:00').toISOString(),status:'scheduled'}).select('id').single());m.closest('dialog').close();await load();msg(root,'حُفظ موعد الاختبار، ويمكن للمشرف إجراء الاختبار مباشرة أو إسناده لمختبر.')})});
 action(root,root.querySelector('[data-action="reload"]'),load);
 action(root,root.querySelector('[data-action="excel-results"]'),async()=>{const tests=await filteredTests();if(!tests.length)throw Error('لا توجد نتائج في الفترة المحددة.');excelApi().exportTests(tests,await testQuestions(tests))});
 action(root,root.querySelector('[data-action="print-results"]'),async()=>{const tests=await filteredTests();if(!tests.length)throw Error('لا توجد نتائج في الفترة المحددة.');excelApi().printTests(tests,'تقرير نتائج الاختبارات')});
 await load()
}
const reportTables={outcomes:{name:'الحصيلة',date:'date_key',head:['التاريخ','الطالب','الحفظ','تقدير الحفظ','المراجعة الصغرى','تقدير القريبة','المراجعة الكبرى','تقدير الكبرى'],map:(r,n)=>[r.date_key,n[r.student_id]||r.student_id,r.new_lesson,r.memorization_rating||'',r.recent_review,r.recent_review_rating||'',r.review,r.review_rating||'']},tests:{name:'الاختبارات',date:'performed_at',head:['التاريخ','الطالب','الحفظ','التجويد','المجموع'],map:r=>[dateText(r.performed_at),r.student_name_snapshot,r.scores?.memorization,r.scores?.tajweed,r.scores?.total]},attendance:{name:'حضور المعلمين',date:'date_key',head:['التاريخ','المعلم','الحضور','الانصراف','التأخر','الحضور المبكر','الانصراف المبكر','الحالة'],map:(r,n,t)=>[r.date_key,t[r.teacher_id]||r.teacher_id,dateText(r.check_in_at),dateText(r.check_out_at),r.late_minutes||0,r.early_arrival_minutes||0,r.early_leave_minutes||0,r.status]},student_attendance:{name:'حضور الطلاب',date:'date_key',head:['التاريخ','الطالب','الحالة','نوع الغياب','الملاحظة'],map:(r,n)=>[r.date_key,n[r.student_id]||r.student_id,attendanceAr[r.status]||r.status,r.status==='absent'?(r.absence_reason==='excused'?'بعذر':r.absence_reason==='unexcused'?'بدون عذر':'غير محدد'):'—',r.note||'']},plans:{name:'الخطط',date:'start_date',head:['الطالب','النوع','البداية','النهاية','المقدار','الحالة'],map:(r,n)=>[n[r.student_id]||r.student_id,r.type==='review'?'مراجعة':'حفظ',r.start_date,r.end_date,r.daily_amount,r.status]}};
async function reportPage(root){const l=await lookups();root.innerHTML=`<div class="sl-toolbar">${select('السجل','kind',Object.entries(reportTables).map(([id,x])=>({id,name:x.name})),'outcomes')}${select('الحلقة','circle',l.circles,'','جميع الحلقات')}${field('من','from','date',today().slice(0,7)+'-01')}${field('إلى','to','date',today())}${field('اسم الطالب','search')}${button('عرض النتائج','load')}${button('تصدير ملف جدول','csv')}${button('تقرير جاهز للطباعة','print')}</div><div class="sl-data"></div>`;let exported=null;action(root,root.querySelector('[data-action="load"]'),async()=>{exported=null;const kind=val(root,'kind'),cfg=reportTables[kind],from=val(root,'from'),to=val(root,'to');if(!cfg||!from||!to||from>to)throw Error('تحقق من الفترة؛ تاريخ النهاية لا يسبق البداية.');let data=[];for(let offset=0;;offset+=500){let q=sb().from(kind).select('*').gte(cfg.date,kind==='tests'?from+'T00:00:00+03:00':from).lte(cfg.date,kind==='tests'?to+'T23:59:59.999+03:00':to).order(cfg.date).order('id').range(offset,offset+499);if(val(root,'circle'))q=q.eq('circle_id',val(root,'circle'));const part=await result(q);data.push(...part);if(part.length<500)break;}const ids=[...new Set(data.map(r=>r.student_id).filter(Boolean))];let students=[];for(let i=0;i<ids.length;i+=100)students.push(...await result(sb().from('students').select('id,full_name').in('id',ids.slice(i,i+100))));const names=Object.fromEntries(students.map(s=>[s.id,s.full_name])),teachers=Object.fromEntries(l.teachers.map(t=>[t.id,t.full_name]));const term=val(root,'search').trim();if(term)data=data.filter(r=>String(names[r.student_id]||r.student_name_snapshot||'').includes(term));const mapped=data.map(r=>cfg.map(r,names,teachers));exported={head:cfg.head,data:mapped,title:cfg.name};root.querySelector('.sl-data').innerHTML=`<p>عدد السجلات: ${mapped.length} — من ${esc(from)} إلى ${esc(to)}</p>`+table(cfg.head,mapped.map(r=>r.map(esc)))});action(root,root.querySelector('[data-action="csv"]'),()=>{if(!exported)throw Error('اعرض النتائج أولًا');excelApi().exportTable(exported.title,exported.head,exported.data,[['عدد السجلات',exported.data.length]])});action(root,root.querySelector('[data-action="print"]'),()=>{if(!exported)throw Error('اعرض النتائج أولًا');excelApi().printTable(exported.title,exported.head,exported.data,[['عدد السجلات',exported.data.length]])})}
async function statisticsPage(root){
 const [l,a]=await Promise.all([lookups(),access()]),canTemplates=(a.roles||[]).some(r=>['admin','manager'].includes(r));
 root.innerHTML=`<div class="sl-toolbar">${select('الحلقة','circle',l.circles,'','جميع الحلقات')}${field('من','from','date',today().slice(0,7)+'-01')}${field('إلى','to','date',today())}${button('تحديث المؤشرات','load')}${button('التقارير التفصيلية','detail')}${button('تصدير الملخص','csv')}${canTemplates?button('قوالب المخرجات والشهادات','output-templates'):''}</div><div class="sl-stats"></div>`;
 let exported=null;
 const rangeRows=async(table,dateCol,from,to,circle)=>{let all=[];for(let offset=0;;offset+=500){let q=sb().from(table).select('*').gte(dateCol,from).lte(dateCol,to).order(dateCol).range(offset,offset+499);if(circle)q=q.eq('circle_id',circle);const part=await result(q);all.push(...part);if(part.length<500)return all}};
 const load=async()=>{
  const from=val(root,'from'),to=val(root,'to'),circle=val(root,'circle');if(!from||!to||from>to)throw Error('تحقق من الفترة المحددة.');
  let sq=sb().from('students').select('*').eq('active',true),tq=sb().from('teachers').select('*').eq('active',true);if(circle){sq=sq.eq('circle_id',circle);tq=tq.eq('circle_id',circle)}
  const [students,teachers,sa,outcomes,ta,tests,days,dayStats]=await Promise.all([
   result(sq),result(tq),rangeRows('student_attendance','date_key',from,to,circle),rangeRows('outcomes','date_key',from,to,circle),rangeRows('attendance','date_key',from,to,circle),rangeRows('tests','performed_at',from+'T00:00:00+03:00',to+'T23:59:59.999+03:00',circle),rangeRows('plan_days','date_key',from,to,circle),
   rpc('get_day_type_statistics_guarded',{p_from:from,p_to:to,p_circle_id:circle||null})
  ]);
  const attended=sa.filter(x=>['present','late'].includes(x.status)).length,studentRate=sa.length?Math.round(attended/sa.length*100):0;
  const outcomeRate=outcomeTrackRate(outcomes);
  const testScores=tests.map(x=>Number(x.scores?.total)).filter(Number.isFinite),testAvg=testScores.length?Math.round(testScores.reduce((a,b)=>a+b,0)/testScores.length*10)/10:0;
  const due=days.filter(x=>x.date_key<=to),completed=due.filter(x=>x.status==='completed').length,planRate=due.length?Math.round(completed/due.length*100):0;
  const teacherLate=ta.filter(x=>Number(x.late_minutes)>0).length,teacherExcused=ta.filter(x=>x.status==='excused').length,teacherAbsent=ta.filter(x=>x.status==='absent').length;
  const totals=dayStats?.totals||{};
  const cards=[['أيام الإجازة',totals.holidays||0],['أيام الاختبار',totals.tests||0],
    ['أيام غير محتسبة',totals.unaccounted||0],
    ['غياب بعذر',totals.excused_absences||0],['غياب بدون عذر',totals.unexcused_absences||0],
    ['غياب لم يحدد سببه',totals.unspecified_absences||0],
    ['الطلاب النشطون',students.length],['المعلمون النشطون',teachers.length],['حضور الطلاب',studentRate+'%'],['إنجاز الحصيلة',outcomeRate+'%'],['إنجاز أيام الخطط',planRate+'%'],['متوسط الاختبارات',testAvg],['تأخر المعلمين',teacherLate],['استئذان/غياب المعلمين',teacherExcused+' / '+teacherAbsent]];
  const circles=(circle?l.circles.filter(x=>x.id===circle):l.circles).map(cx=>{
   const ss=students.filter(x=>x.circle_id===cx.id),aa=sa.filter(x=>x.circle_id===cx.id),oo=outcomes.filter(x=>x.circle_id===cx.id),dd=days.filter(x=>x.circle_id===cx.id&&x.date_key<=to),tt=tests.filter(x=>x.circle_id===cx.id);
   const ar=aa.length?Math.round(aa.filter(x=>['present','late'].includes(x.status)).length/aa.length*100):0,or=outcomeTrackRate(oo),pr=dd.length?Math.round(dd.filter(x=>x.status==='completed').length/dd.length*100):0,ts=tt.map(x=>Number(x.scores?.total)).filter(Number.isFinite),avg=ts.length?Math.round(ts.reduce((a,b)=>a+b,0)/ts.length*10)/10:0;
   return[cx.name,ss.length,ar+'%',or+'%',pr+'%',avg]
  });
  exported={head:['الحلقة','الطلاب','الحضور','إنجاز الحصيلة','إنجاز الخطط','متوسط الاختبارات'],data:circles,title:'إحصاءات سنابل الوحي'};
  const dayStatsRows=(dayStats.students||[]).filter(x=>Number(x.holidays||0)+Number(x.tests||0)+Number(x.unaccounted||0)+Number(x.excused_absences||0)+Number(x.unexcused_absences||0)>0);
  const dayStatsTable=table(['الطالب','إجازة','اختبار','غير محتسب','غياب بعذر','غياب بدون عذر'],
    dayStatsRows.map(x=>[x.full_name,x.holidays,x.tests,x.unaccounted,x.excused_absences,x.unexcused_absences].map(esc)));
  root.querySelector('.sl-stats').innerHTML=`<div class="stats-grid">${cards.map(([k,v])=>`<article class="stat-card"><span>${esc(k)}</span><b>${esc(v)}</b></article>`).join('')}</div>
    <h2>تفاصيل تصنيف الأيام والغياب حسب الطالب</h2><div class="sl-day-stats-detail">${dayStatsRows.length?dayStatsTable:'<p class="sl-message">لا توجد أيام مستثناة أو حالات غياب مصنفة في هذه الفترة.</p>'}</div>
    <h2>مقارنة الحلقات</h2>${table(exported.head,circles.map(r=>r.map(esc)))}<p>الفترة: ${esc(from)} إلى ${esc(to)}. المؤشرات مبنية على السجلات الفعلية ضمن صلاحيات الحساب.</p>`;
 };
 action(root,root.querySelector('[data-action="load"]'),load);
 action(root,root.querySelector('[data-action="detail"]'),async()=>{const b=modal('التقارير التفصيلية');await reportPage(b)});
 action(root,root.querySelector('[data-action="csv"]'),()=>{if(!exported)throw Error('حدّث المؤشرات أولًا');excelApi().exportTable(exported.title,exported.head,exported.data,[['عدد الحلقات',exported.data.length]])});
 if(canTemplates)action(root,root.querySelector('[data-action="output-templates"]'),()=>window.SanabilSupervision?.openTemplates?.(root));
 await load()
}

const warmNoorBook=()=>{try{if('serviceWorker' in navigator)navigator.serviceWorker.ready.then(r=>r.active?.postMessage({type:'CACHE_NOOR_BAYAN'})).catch(()=>{})}catch{}};
const noorLessonUrl=l=>'/noor-bayan.html?v=20261227-scope1&page='+encodeURIComponent(l?.pageFrom||3)+(l?.pageTo&&l.pageTo!==l.pageFrom?'&to='+encodeURIComponent(l.pageTo):'')+'&title='+encodeURIComponent(l?.title||'درس نور البيان');
const talaqqinPracticeUrl=row=>{const l=row?.lesson||{};return '/talaqqin-practice.html?v=20261227-scope1&lesson='+encodeURIComponent(l.lessonNo||row?.currentLessonNo||1)+'&unit='+encodeURIComponent(l.unitNo||'')+'&title='+encodeURIComponent(l.title||'درس نور البيان')+(l.pageFrom?'&page='+encodeURIComponent(l.pageFrom):'')};
const openTalaqqinFrame=(title,url,row,index)=>{
 const overlay=document.createElement('div');
 overlay.className='sl-lesson-overlay';
 overlay.setAttribute('role','dialog');
 overlay.setAttribute('aria-modal','true');
 const student=row?.fullName||'',cardIndex=Number.isInteger(index)?index:null,frameUrl=url+(url.includes('?')?'&':'?')+'embed=1';
 overlay.innerHTML='<section class="sl-lesson-panel"><header class="sl-lesson-toolbar"><div class="sl-lesson-title"><b>'+esc(title||'درس نور البيان')+'</b>'+(student?'<small>الطالب: '+esc(student)+'</small>':'')+'</div><div class="sl-lesson-actions"><button type="button" class="button button-soft" data-fullscreen-lesson>عرض بكامل الصفحة</button><button type="button" class="button button-primary" data-close-lesson>إنهاء المعاينة</button></div></header><div class="sl-lesson-frame-body"><iframe title="'+esc(title||'درس نور البيان')+'" loading="eager"></iframe></div></section>';
 const prevOverflow=document.documentElement.style.overflow;
 document.documentElement.style.overflow='hidden';
 document.body.append(overlay);
 const returnToCard=()=>{
   document.documentElement.style.overflow=prevOverflow;
   const card=cardIndex!==null?document.querySelector('[data-tl-card="'+cardIndex+'"]'):null;
   if(card)setTimeout(()=>card.scrollIntoView({block:'center',behavior:'smooth'}),60);
 };
 let onKey=null,onFrameMessage=null;
 const close=()=>{if(!overlay.isConnected)return;if(onKey)document.removeEventListener('keydown',onKey);if(onFrameMessage)window.removeEventListener('message',onFrameMessage);overlay.remove();returnToCard()};
 const fullBtn=overlay.querySelector('[data-fullscreen-lesson]');
 const setFullscreen=on=>{overlay.classList.toggle('is-fullscreen',on);fullBtn.textContent=on?'تصغير المعاينة':'عرض بكامل الصفحة'};
 fullBtn.onclick=()=>setFullscreen(!overlay.classList.contains('is-fullscreen'));
 overlay.querySelector('[data-close-lesson]').onclick=close;
 overlay.addEventListener('click',e=>{if(e.target===overlay&&!overlay.classList.contains('is-fullscreen'))close()});
 onKey=e=>{if(e.key==='Escape'){e.preventDefault();close()}};
 document.addEventListener('keydown',onKey);
 const frame=overlay.querySelector('iframe');
 onFrameMessage=e=>{
   if(e.origin!==location.origin||e.source!==frame.contentWindow||e.data?.type!=='sanabil-noor-page')return;
   const b=overlay.querySelector('.sl-lesson-title b');
   if(b)b.textContent='معاينة الدرس · '+(e.data.title||'نور البيان');
 };
 window.addEventListener('message',onFrameMessage);
 requestAnimationFrame(()=>requestAnimationFrame(()=>{frame.src=frameUrl}));
 return overlay;
};
const openTalaqqinLesson=(l,row,index)=>{
 if(!l)return;
 warmNoorBook();
 if(l.pageFrom)return openTalaqqinFrame('معاينة الدرس · '+(l.title||'نور البيان'),noorLessonUrl(l),row,index);
 window.open('https://quran.ksu.edu.sa/','_blank','noopener,noreferrer');
};
const openTalaqqinPractice=(row,index)=>{
 warmNoorBook();
 const l=row?.lesson||{};
 return openTalaqqinFrame('التدريب التفاعلي · '+(l.title||'نور البيان'),talaqqinPracticeUrl(row),row,index);
};
const talaqqinLessons=async()=>{const rows=await result(sb().from('talaqqin_lessons').select('*').eq('active',true).order('lesson_no'));return rows.sort((a,b)=>talaqqinRank(a.lesson_no)-talaqqinRank(b.lesson_no));};
const showTalaqqinCurriculum=async()=>{warmNoorBook();
 const lessons=await talaqqinLessons(),b=modal('منهج حلقات التلقين · نور البيان');
 b.innerHTML='<p>الخطة ذات 50 أسبوعًا هي المسار المرجعي، وليست قيدًا على جميع الطلاب. يحدد المعلم موضع البداية والمدة الشخصية، ويمكنه إضافة درس خاص عند الحاجة.</p>'+
 table(['#','الوحدة','الأسابيع المرجعية','الدرس','صفحات نور البيان'],lessons.map((x,i)=>[
   esc(i+1),esc(x.unit_name),esc(x.unit_week_start===x.unit_week_end?x.unit_week_start:(x.unit_week_start+'–'+x.unit_week_end)),
   esc(x.lesson_title),esc(x.book_page_from?(x.book_page_from+(x.book_page_to!==x.book_page_from?'–'+x.book_page_to:'')):'القراءة من المصحف')
 ]));
};
const placeTalaqqinStudent=async(root,row,refresh)=>{
 const lessons=await talaqqinLessons(),b=modal('تحديد موضع الطالب · '+row.fullName);
 const options=lessons.map(x=>({id:String(x.lesson_no),name:'الوحدة '+x.unit_no+' — '+x.unit_name+' — '+x.lesson_title+(x.book_page_from?' · ص '+x.book_page_from+(x.book_page_to!==x.book_page_from?'–'+x.book_page_to:''):'')}));
 b.innerHTML='<form><p>اختر الدرس الذي وصل إليه الطالب فعليًا. هذا لا يحذف سجلاته السابقة، ويمكن تعديل الموضع لاحقًا عند الحاجة.</p><div class="form-grid two">'+
   select('الدرس الحالي','lesson_no',options,String(row.currentLessonNo||1))+
   field('ملاحظة تحديد المستوى','placement_note','text',row.placementNote||'')+
   '</div><button type="submit" class="button button-primary">اعتماد موضع البداية</button></form>';
 submit(b.querySelector('form'),async()=>{
   await rpc('set_talaqqin_placement',{p_student_id:row.studentId,p_lesson_no:Number(val(b,'lesson_no')),p_note:val(b,'placement_note')||null});
   b.closest('dialog').close();msg(root,'تم تحديد موضع الطالب في منهج التلقين.');
   if(refresh)await refresh();else await dashboard(root);
 });
};
const paceTalaqqinStudent=async(root,row,refresh)=>{
 const pacing=row.pacing||{},units=Array.isArray(pacing.units)?pacing.units:[],b=modal('الخطة الشخصية · '+row.fullName);
 const body=units.map(u=>'<tr><td>'+esc(u.unitNo+'. '+u.unitName)+'</td><td>'+esc(u.baselineWeeks)+' أسابيع</td><td><input type="number" name="weeks_'+u.unitNo+'" min="1" max="52" value="'+esc(u.plannedWeeks)+'" required style="width:95px"></td><td><input name="note_'+u.unitNo+'" value="'+esc(u.note||'')+'" placeholder="مثلاً: يحتاج تكرارًا أكثر"></td></tr>').join('');
 b.innerHTML='<form><p>المدة المرجعية للمنهج 50 أسبوعًا، وليست حدًا أدنى أو أقصى. يمكن تقصير أي وحدة من أسبوعين إلى أسبوع أو زيادتها إلى ثلاثة أسابيع أو أكثر حسب مستوى الطالب، وقد تتجاوز الخطة خمسين أسبوعًا. تمديد الدرس اليومي مستقل ويُضبط بالأيام من الحصيلة.</p>'+
   '<div class="table-wrap" role="region" aria-label="جدول بيانات قابل للتمرير أفقيًا" tabindex="0"><table><thead><tr><th>الوحدة</th><th>المرجعي</th><th>مدة الطالب</th><th>ملاحظة</th></tr></thead><tbody>'+body+'</tbody></table></div>'+
   '<div class="stats-grid" style="margin-top:12px"><article class="stat-card"><span>إجمالي الخطة الشخصية</span><b class="tl-total">'+esc(pacing.totalWeeks||50)+'</b><small>أسبوعًا</small></article><article class="stat-card"><span>الخطة المرجعية</span><b>50</b><small>أسبوعًا</small></article><article class="stat-card"><span>تمديدات دروس بعينها</span><b>'+esc(pacing.extraLessonWeeks||0)+'</b><small>أسبوعًا</small></article></div>'+
   '<label>ملاحظة عامة على خطة الطالب<textarea name="plan_note" rows="3" style="width:100%">'+esc(row.planNote||'')+'</textarea></label>'+
   '<button type="submit" class="button button-primary">حفظ الخطة الشخصية</button></form>';
 const form=b.querySelector('form'),extraLessonWeeks=Number(pacing.extraLessonWeeks||0),total=()=>{const n=units.reduce((s,u)=>s+(Number(form.elements['weeks_'+u.unitNo]?.value)||0),0)+extraLessonWeeks;const el=b.querySelector('.tl-total');if(el)el.textContent=n};
 units.forEach(u=>form.elements['weeks_'+u.unitNo]?.addEventListener('input',total));total();
 submit(form,async()=>{
   const payload=units.map(u=>({unitNo:u.unitNo,weeks:Number(form.elements['weeks_'+u.unitNo].value),note:form.elements['note_'+u.unitNo].value.trim()||null}));
   const r=await rpc('save_talaqqin_pacing',{p_student_id:row.studentId,p_units:payload,p_plan_note:form.elements.plan_note.value.trim()||null});
   b.closest('dialog').close();msg(root,'تم حفظ الخطة الشخصية للطالب بمدة '+r.totalWeeks+' أسبوعًا.');
   if(refresh)await refresh();else await dashboard(root);
 });
};
const extendTalaqqinLessonDays=async(root,row,refresh)=>{
 if(!row.placementSet||row.completed||row.lessonSource==='custom')
   throw Error('يمكن تمديد الدرس الأصلي الحالي فقط بعد تحديد موضع الطالب.');
 const l=row.lesson||{},previous=row.lessonDailyHoldUntil||null;
 const b=modal('تمديد الدرس بالأيام · '+row.fullName);
 b.innerHTML='<form><p><b>'+esc(l.title||'الدرس الحالي')+'</b></p>'+
  '<p>يمكن إبقاء الطالب في الدرس نفسه يومًا إضافيًا أو حتى سبعة أيام، ثم تمديده مجددًا كلما احتاج إلى تدريب أكثر؛ مثل تعلم حرف واحد يوميًا من حروف الوحدة. لا يغيّر ذلك مدة الخطة الأسبوعية.</p>'+
  (previous?'<p class="sl-help">المدة الإضافية المسجلة لهذا الدرس: '+esc(row.lessonDailyExtraDays||0)+' يومًا، ونهاية التمديد الحالية: '+esc(previous)+'. أي تمديد جديد يُضاف إلى نهاية المدة الحالية إذا لم تنتهِ.</p>':'')+
  '<label>عدد الأيام الإضافية<select name="extra_days" required>'+
  [1,2,3,4,5,6,7].map(n=>'<option value="'+n+'">'+n+' '+(n===1?'يوم':n===2?'يومان':'أيام')+'</option>').join('')+
  '</select></label>'+
  field('سبب التمديد / ملاحظة','note','text','','maxlength="500"')+
  '<p class="sl-help">لن ينتقل الطالب للدرس التالي قبل انتهاء فترة التمديد، حتى لو حصل على تقدير الإتقان. وبعدها ينتقل عندما يُسجل تقدير الإتقان التالي. لا تتغير الحصائل السابقة.</p>'+
  '<div class="sl-card-actions"><button type="submit" class="button button-primary">إضافة الأيام للدرس</button>'+
  (previous?'<button type="button" class="button button-soft" data-cancel-day-extension>إلغاء تمديد الأيام</button>':'')+'</div></form>';
 submit(b.querySelector('form'),async()=>{
   const days=Number(val(b,'extra_days'));
   if(!Number.isInteger(days)||days<1||days>7)throw Error('حدد من يوم واحد إلى سبعة أيام.');
   const r=await rpc('extend_talaqqin_lesson_days',{
     p_student_id:row.studentId,p_lesson_no:Number(row.currentLessonNo),
     p_add_days:days,p_note:val(b,'note')||null
   });
   if(!r?.ok)throw Error('لم يؤكد الخادم حفظ التمديد.');
   b.closest('dialog').close();
   msg(root,'أُضيف '+days+' يوم/أيام لدرس '+row.fullName+'، وتاريخ نهاية التمديد '+r.holdUntil+'.');
   if(refresh)await refresh();else await dashboard(root);
 });
 const cancel=b.querySelector('[data-cancel-day-extension]');
 if(cancel)action(b,cancel,async()=>{
   if(!confirm('هل تريد إلغاء تمديد الأيام لهذا الدرس؟ سيُسمح بالانتقال عند تحقق الإتقان.'))return;
   const r=await rpc('extend_talaqqin_lesson_days',{
     p_student_id:row.studentId,p_lesson_no:Number(row.currentLessonNo),
     p_add_days:0,p_note:null
   });
   if(!r?.ok)throw Error('لم يؤكد الخادم إلغاء التمديد.');
   b.closest('dialog').close();msg(root,'أُلغي تمديد الأيام للدرس الحالي.');
   if(refresh)await refresh();else await dashboard(root);
 });
};
 const extendTalaqqinLesson=async(root,row,refresh)=>{
 if(!row.placementSet)throw Error('حدد موضع الطالب أولًا.');
 if(row.lessonSource==='custom')throw Error('مدة الدرس الخاص تضبط من بيانات الدرس الخاص نفسه.');
 const l=row.lesson||{},b=modal('تمديد هذا الدرس · '+row.fullName);
 b.innerHTML='<form><p><b>'+esc(l.title||'الدرس الحالي')+'</b></p><p>استخدم هذا الخيار إذا كان هذا الدرس وحده يحتاج وقتًا إضافيًا، مع بقاء بقية الوحدات والدروس على مددها المخططة.</p>'+
   '<div class="form-grid two">'+field('أسابيع إضافية لهذا الدرس','extra_weeks','number',row.lessonExtraWeeks||0,'min="0" max="52" required')+
   field('سبب التمديد / ملاحظة','note','text',row.lessonExtensionNote||'')+'</div>'+
   '<p class="sl-help">ضع صفرًا لإلغاء التمديد الخاص بهذا الدرس.</p><button type="submit" class="button button-primary">حفظ تمديد الدرس</button></form>';
 submit(b.querySelector('form'),async()=>{
   const r=await rpc('set_talaqqin_lesson_extension',{p_student_id:row.studentId,p_lesson_no:Number(row.currentLessonNo),p_extra_weeks:Number(val(b,'extra_weeks')||0),p_note:val(b,'note')||null});
   b.closest('dialog').close();msg(root,r.extraWeeks?'تم تمديد هذا الدرس وحده '+r.extraWeeks+' أسبوع/أسابيع إضافية.':'تم إلغاء تمديد هذا الدرس.');
   if(refresh)await refresh();else await dashboard(root);
 });
};
const addCustomTalaqqinLesson=async(root,row,refresh)=>{
 if(!row.placementSet)throw Error('حدد موضع الطالب أولًا.');
 if(row.activeCustomLesson)throw Error('لدى الطالب درس خاص نشط بالفعل؛ أتمه أو ألغِه أولًا.');
 const l=row.lesson||{},b=modal('إضافة درس خاص · '+row.fullName);
 b.innerHTML='<form><p>الدرس الخاص يخص هذا الطالب فقط. يمكن استخدامه لتقسيم درس صعب، أو إضافة تدريب علاجي، أو إبطاء المسار دون تغيير خطة بقية الطلاب.</p><div class="form-grid two">'+
   field('عنوان الدرس الخاص','title','text','','required')+
   field('المهارة المستهدفة','skill','text',l.skill||'')+
   field('صفحة نور البيان من','page_from','number',l.pageFrom||'','min="1" max="98"')+
   field('إلى صفحة','page_to','number',l.pageTo||l.pageFrom||'','min="1" max="98"')+
   field('المدة المخططة بالأسابيع','planned_weeks','number',1,'min="1" max="52" required')+
   field('رابط شرح/صوت اختياري','media_url','url','')+
   '</div><label>بعد إتقان الدرس الخاص<select name="after_pass_action"><option value="stay">العودة إلى الدرس الأصلي نفسه</option><option value="advance">اعتباره بديلًا عن الدرس الحالي والانتقال للدرس التالي</option></select></label>'+
   '<label>ملاحظات<textarea name="notes" rows="3" style="width:100%"></textarea></label><button type="submit" class="button button-primary">إضافة الدرس الخاص الآن</button></form>';
 submit(b.querySelector('form'),async()=>{
   const pf=val(b,'page_from'),pt=val(b,'page_to');
   await rpc('add_talaqqin_custom_lesson',{
     p_student_id:row.studentId,p_title:val(b,'title').trim(),p_skill:val(b,'skill')||null,
     p_page_from:pf?Number(pf):null,p_page_to:pt?Number(pt):null,
     p_planned_weeks:Number(val(b,'planned_weeks')||1),p_media_url:val(b,'media_url')||null,
     p_notes:b.querySelector('[name="notes"]').value.trim()||null,p_after_pass_action:val(b,'after_pass_action')||'stay'
   });
   b.closest('dialog').close();msg(root,'تم تعيين الدرس الخاص لهذا الطالب فقط.');
   if(refresh)await refresh();else await dashboard(root);
 });
};
const cancelCustomTalaqqinLesson=async(root,row,refresh)=>{
 if(!row.activeCustomLesson)return;
 if(!confirm('إلغاء الدرس الخاص والعودة إلى الدرس الأصلي للطالب؟'))return;
 await rpc('cancel_talaqqin_custom_lesson',{p_student_id:row.studentId});
 msg(root,'تم إلغاء الدرس الخاص والعودة إلى المسار الأصلي.');
 if(refresh)await refresh();else await dashboard(root);
};
async function dashboard(root){
 const a=await access(),rolesNow=a.roles||[],isAdmin=rolesNow.includes('admin'),isSupervisor=rolesNow.some(r=>['manager','supervisor'].includes(r));
 const quick=isAdmin?[['إدارة اليوم','dashboard','ملخص التشغيل'],['الزيارات الإشرافية','supervision','الدورات والجدولة والتقييم'],['الطلاب والمعلمون','students','السجلات والإسناد'],['الخطط التعليمية','plans','دليل المناهج وأنواع الخطط'],['التقارير','reports','المؤشرات والتصدير'],['الإعدادات','settings','المجمعات والحسابات']]:isSupervisor?[['إدارة مجمعي','students','إضافة المعلمين والحلقات والمساجد واستيعاب الطلاب'],['دليل الخطط التعليمية','plans','استعراض المناهج قبل إنشاء الحلقات'],['الزيارات الإشرافية','supervision','الدورات والجدولة والتقييم'],['متابعة الحصيلة','outcomes','مراجعة جلسات الحلقات'],['حضور المعلمين','attendance','البصمة والتأخر والغياب'],['التقارير','reports','مؤشرات الأداء']]:rolesNow.includes('teacher')?[['ابدأ جلسة الحلقة','outcomes','تحضير وحصيلة اليوم'],['خطط الطلاب','plans','المقررات والتوزيع'],['زياراتي الإشرافية','supervision','المواعيد والنتائج وخطط التحسين'],['الاختبارات','tests','طلب اختبار ومتابعة النتيجة']]:rolesNow.includes('staff')?[['حسابي الإداري','dashboard','حساب مقيد بالمجمع دون صلاحيات إشرافية']]:[['الاختبارات','tests','إدارة الاختبارات']];
 const profileGreeting=String(a.profile?.display_name||'').trim();
 const greetingName=profileGreeting&&!profileGreeting.includes('@')?profileGreeting:'بك';
 root.innerHTML=`<section class="sl-session-head sl-dashboard-welcome"><div><span class="sl-kicker">لوحة العمل</span><h2>أهلًا ${esc(greetingName)}</h2><p>${esc(today())} — أهم ما تحتاجه الآن ضمن صلاحيات حسابك.</p></div></section><div class="sl-toolbar sl-dashboard-actions"><button type="button" class="button button-primary sl-install-cta" data-action="install-pwa">⬇ تثبيت تطبيق سنابل الوحي</button>${button(document.documentElement.dataset.sanabilTheme==='dark'?'☀️ الوضع الفاتح':'🌙 الوضع الليلي','toggle-theme')}</div>${a.requires_scope_assignment?'<p role="alert">الحساب يحتاج إسنادًا إلى مجمع أو حلقة قبل ظهور البيانات.</p>':''}<div class="sl-quick-grid">${quick.map(([label,key,sub])=>`<button type="button" class="sl-quick-action" data-go="${key}"><b>${esc(label)}</b><span>${esc(sub)}</span></button>`).join('')}</div><details class="sl-dashboard-metrics"><summary><span aria-hidden="true">📊</span> المؤشرات والتقارير التفصيلية <small>اضغط للعرض عند الحاجة</small></summary><div class="sl-dashboard-metrics-content"><p class="sl-help">ستُحمّل الإحصائيات عند فتح هذا القسم لتبقى إجراءاتك اليومية أسرع.</p></div></details>`;
 if(isAdmin||isSupervisor){
  const toolbar=root.querySelector('.sl-dashboard-actions');
  const scoreButton=document.createElement('button');scoreButton.type='button';
  scoreButton.className='button button-soft';scoreButton.dataset.action='score-policy';
  scoreButton.textContent='⚙️ لائحة التقدير والنقاط';
  toolbar.append(scoreButton);
  scoreButton.addEventListener('click',()=>window.SanabilScoreConfig?.open?.());
  const planButton=document.createElement('button');planButton.type='button';
  planButton.className='button button-soft';planButton.dataset.action='teacher-plan-permission';
  planButton.textContent='⚙️ صلاحية تعديل المقرر';toolbar.append(planButton);
  planButton.addEventListener('click',()=>window.SanabilTeacherPlanPermissions?.open?.());
  const counterButton=document.createElement('button');
  counterButton.type='button';counterButton.className='button button-soft';counterButton.textContent='عرض عدّادات التسميع';
  toolbar.append(counterButton);counterButton.addEventListener('click',()=>window.SanabilCounterVisibility?.open?.());
 }
 await window.SanabilComplexStaff?.decorateDashboard?.(root,a);
 root.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>navigateView(b.dataset.go)));
 // Lightweight, non-blocking alert for teachers and supervisors.
 if(rolesNow.some(r=>['teacher','admin','manager','supervisor'].includes(r))){
   rpc('list_juz_exam_alerts',{}).then(items=>{
     if(!Array.isArray(items)||!items.length||!root.isConnected)return;
     const box=document.createElement('section');
     box.className='sl-message';box.setAttribute('role','status');
     box.style.cssText='margin:12px 0;border:1px solid #9fc8b6;border-radius:12px;direction:rtl';
     box.innerHTML='<b>اختبارات الأجزاء القادمة ('+items.length+')</b>'+
       '<p>'+items.slice(0,3).map(x=>esc(x.studentName||'الطالب')+' — الجزء '+esc(x.juzNo)).join('، ')+'</p>'+
       '<button type="button" class="button button-soft">عرض المواعيد</button>';
     box.querySelector('button').onclick=()=>navigateView('plans');
     root.querySelector('.sl-dashboard-actions')?.insertAdjacentElement('afterend',box);
   }).catch(()=>{});
 }

 const installButton=root.querySelector('[data-action="install-pwa"]');
 if(window.SanabilInstaller?.bind)window.SanabilInstaller.bind(installButton);
 else if(installButton){
  // Progressive fallback: an unavailable helper must not erase the install CTA.
  installButton.hidden=false;
  installButton.addEventListener('click',()=>alert('لتثبيت تطبيق سنابل الوحي: افتح قائمة Chrome أو Edge ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». في Safari استخدم المشاركة ← إضافة إلى الشاشة الرئيسية.'));
 }
 const themeButton=root.querySelector('[data-action="toggle-theme"]');
 if(themeButton)action(root,themeButton,()=>{
   const dark=document.documentElement.dataset.sanabilTheme!=='dark';
   applySanabilTheme(dark);
   themeButton.textContent=dark?'☀️ الوضع الفاتح':'🌙 الوضع الليلي';
 });
 let metricsRequested=false;
 const metrics=root.querySelector('.sl-dashboard-metrics');
 metrics.addEventListener('toggle',async()=>{
   if(!metrics.open||metricsRequested)return;
   metricsRequested=true;
   const panel=metrics.querySelector('.sl-dashboard-metrics-content');
   panel.innerHTML='<p class="sl-help" role="status">جارٍ تحميل الإحصائيات والتقارير…</p>';
   try{await dashboardDetails(panel,a)}
   catch(e){metricsRequested=false;panel.innerHTML='<p class="sl-message" role="alert">'+esc(e?.message||'تعذر تحميل المؤشرات. أغلق القسم وافتحه مجددًا.')+'</p>'}
 });
  // Teachers enter today's outcomes only on their dedicated page.
  // Eagerly loading 27+ student cards from the home screen delayed dashboard
  // rendering and leaked classroom floating navigation into the main menu.
  // The «ابدأ جلسة الحلقة» quick action above is the intentional entry point.


 await window.SanabilSupervision?.decorateDashboard?.(root,a);
 window.SanabilLiveOps?.mountDashboard?.(root,a);
 if(a.roles?.includes('teacher')){
  const user=(await sb().auth.getSession()).data?.session?.user?.id;
  if(user)await window.SanabilTeacherFastPath?.mountDashboard?.({
   root,access:a,user,loadCircles:()=>lookups(),navigate:navigateView,server:sb(),
   loadModes:teacherViewModes,renderGeneral:outcomesPage
  });
 }
 window.SanabilHonor?.mountDashboard?.(root);
}
async function dashboardDetails(root,a){
 const rolesNow=a.roles||[],isAdmin=rolesNow.includes('admin'),isOrgManager=rolesNow.includes('manager'),isSupervisor=rolesNow.some(r=>['manager','supervisor'].includes(r)),canAnnounce=isAdmin||isSupervisor;
 const count=async(table,filters={})=>{let q=sb().from(table).select('id',{count:'exact',head:true});for(const [k,v]of Object.entries(filters))q=q.eq(k,v);const r=await q;if(r.error)throw Error(r.error.message);return r.count||0};
 const [studentsN,teachersN,teacherAttendanceN,quranToday,talaqqinToday,pendingExamN,activePlansN]=await Promise.all([
    count('students',{active:true}),count('teachers',{active:true}),count('attendance',{date_key:today()}),
    result(sb().from('outcomes').select('student_id').eq('date_key',today())),
    result(sb().from('talaqqin_assessments').select('student_id').eq('assessed_on',today())),
    count('exam_requests',{status:'pending'}),count('plans',{status:'active'})
  ]);
  const outcomesN=new Set([...quranToday,...talaqqinToday].map(x=>x.student_id)).size;
 const cards=[['الطلاب النشطون',studentsN],['المعلمون النشطون',teachersN],['بصمات المعلمين اليوم',teacherAttendanceN],['الحصائل المرصودة اليوم',outcomesN],['طلبات الاختبار المعلقة',pendingExamN],['الخطط النشطة',activePlansN]],alerts=[];
 if(isAdmin){const u=await adminCall('list'),unassigned=(u.users||[]).filter(x=>x.active&&!x.memberships?.some(m=>m.active)),unconfirmed=(u.users||[]).filter(x=>x.active&&!x.email_confirmed);const [cx,ci,mo]=await Promise.all([count('complexes',{active:true}),count('circles',{active:true}),count('mosques',{active:true})]);alerts.push(`الهيكل الحالي: ${cx} مجمع، ${mo} مسجد/موقع بصمة، ${ci} حلقة.`);if(unassigned.length)alerts.push(`يوجد ${unassigned.length} حساب نشط بلا إسناد صلاحية.`);if(unconfirmed.length)alerts.push(`يوجد ${unconfirmed.length} حساب يحتاج تأكيد البريد.`)}
 if(isSupervisor){const att=await rows('attendance','teacher_id,status,late_minutes,check_in_at',{date_key:today()}),late=att.filter(x=>Number(x.late_minutes)>0).length,abs=att.filter(x=>x.status==='absent').length,exc=att.filter(x=>x.status==='excused').length;if(late)alerts.push(`معلمون متأخرون اليوم: ${late}.`);if(abs)alerts.push(`غياب معلمين معتمد اليوم: ${abs}.`);if(exc)alerts.push(`استئذان معلمين اليوم: ${exc}.`);if(pendingExamN)alerts.push(`طلبات اختبار تنتظر الجدولة: ${pendingExamN}.`)}
 if(rolesNow.includes('teacher')){const st=await rows('students','id',{active:true}),done=new Set([...quranToday,...talaqqinToday].map(x=>x.student_id)),remaining=st.filter(x=>!done.has(x.id)).length;if(remaining)alerts.push(`بقيت حصيلة ${remaining} طالب/طلاب لهذا اليوم.`);if(!remaining&&st.length)alerts.push('اكتملت حصيلة طلابك لليوم.')}
 const since=new Date(Date.now()-13*86400000).toISOString().slice(0,10),[recent,studentNames,announcements]=await Promise.all([
  result(sb().from('outcomes').select('student_id,memorization_rating,recent_review_rating,review_rating,recitation_metrics,date_key').gte('date_key',since).order('date_key',{ascending:false}).limit(5000)),
  rows('students','id,full_name',{active:true}),
  result(sb().from('announcements').select('*').eq('active',true).lte('starts_on',today()).or('ends_on.is.null,ends_on.gte.'+today()).order('starts_on',{ascending:false}).limit(30))
 ]),names=new Map(studentNames.map(x=>[x.id,x.full_name])),risk=new Map;
 for(const o of recent){const r=risk.get(o.student_id)||{fails:0,details:0};r.fails+=outcomeFailCount(o);r.details+=metricTotal(o.recitation_metrics);risk.set(o.student_id,r)}
 const risky=[...risk].filter(([,r])=>r.fails>=2||r.details>=5).map(([id,r])=>({name:names.get(id)||id,...r})).sort((x,y)=>(y.fails*10+y.details)-(x.fails*10+x.details)).slice(0,10);
 if(risky.length)alerts.push(`طلاب يحتاجون متابعة خلال آخر 14 يومًا: ${risky.length}.`);

 const fromWeek=new Date(new Date(today()+'T12:00:00Z').getTime()-6*86400000).toISOString().slice(0,10);
 let charts='',trendBuckets=[];
 if(isSupervisor||isAdmin){
   const [attRows,planRows]=await Promise.all([
     result(sb().from('student_attendance').select('date_key,status')
       .gte('date_key',fromWeek).lte('date_key',today()).limit(5000)),
     result(sb().from('plan_days').select('date_key,status,student_id')
       .gte('date_key',fromWeek).lte('date_key',today()).limit(5000))
   ]);
   const buckets=Array.from({length:7},(_,i)=>{
     const day=new Date(new Date(fromWeek+'T12:00:00Z').getTime()+i*86400000).toISOString().slice(0,10);
     const ar=attRows.filter(x=>x.date_key===day),pr=planRows.filter(x=>x.date_key===day);
     return {date:day,attendance:ar.length?Math.round(ar.filter(x=>['present','late'].includes(x.status)).length/ar.length*100):null,
       completion:pr.length?Math.round(pr.filter(x=>x.status==='completed').length/pr.length*100):null,
       attendanceCount:ar.length,planCount:pr.length};
   });
   trendBuckets=buckets;
   const chart=(label,key)=>'<article class="sl-trend-card"><b>'+esc(label)+'</b>'+
      '<div class="sl-trend-bars">'+buckets.map(x=>
        '<button type="button" class="sl-trend-col" data-trend-day="'+esc(x.date)+'" data-trend-type="'+esc(key)+'" aria-label="'+esc(label+' · '+x.date)+'"><strong>'+esc(x[key]===null?'—':x[key]+'%')+'</strong>'+
        '<div class="sl-trend-track"><span style="height:'+(x[key]===null?0:x[key])+'%"></span></div>'+
        '<small>'+esc(x.date.slice(5))+'</small></button>').join('')+'</div></article>';
   const behindIds=[...new Set(planRows.filter(x=>x.date_key<today()&&x.status!=='completed').map(x=>x.student_id))];
   charts='<section class="sl-tasks"><h3>لوحة المؤشرات الأسبوعية</h3>'+
     '<div class="sl-trend-grid">'+chart('الحضور من سجلات التحضير','attendance')+
     chart('إنجاز أيام الخطط المجدولة','completion')+'</div>'+
     '<p class="sl-help" data-trend-info role="status">انقر على أي يوم لمعرفة عدد السجلات الذي بُنيت عليه النسبة. الأيام بلا سجلات تظهر بشرطة ولا تُعامل كغياب.</p>'+
     (behindIds.length?'<h4>طلاب تأخر تنفيذ مقرراتهم خلال الأسبوع</h4><p>'+
       behindIds.slice(0,16).map(id=>esc(names.get(id)||id)).join(' · ')+
       (behindIds.length>16?' · وآخرون':'')+'</p>':'<p>لا توجد مقررات متأخرة ضمن الأيام المعروضة.</p>')+
     '</section>';
 }
 root.innerHTML=`<div class="stats-grid">${cards.map(([k,v])=>`<article class="stat-card"><span>${esc(k)}</span><b>${esc(v)}</b></article>`).join('')}</div>${charts}${announcements.length?'<section class="sl-tasks"><h3>الإعلانات والمناسبات</h3>'+announcements.map(x=>'<article class="sl-announcement"><b>'+esc(x.title)+'</b><p>'+esc(x.body)+'</p><small>'+esc(x.starts_on)+(x.ends_on?' — '+esc(x.ends_on):'')+'</small></article>').join('')+'</section>':''}<section class="sl-tasks"><h3>ما يحتاج الانتباه</h3>${alerts.length?'<ul>'+alerts.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p>لا توجد تنبيهات تشغيلية ظاهرة الآن.</p>'}</section>${risky.length?'<section class="sl-tasks"><h3>متابعة تعليمية مقترحة</h3>'+table(['الطالب','عدم الإنجاز','أخطاء/شك/تجويد'],risky.map(x=>[esc(x.name),esc(x.fails),esc(x.details)]))+'<p>يظهر الطالب هنا عند تكرر «لم يحفظ/لم يسمع» مرتين أو وصول تفاصيل الأخطاء والتردد والتجويد إلى 5 فأكثر خلال آخر 14 يومًا.</p></section>':''}<div class="sl-toolbar">${canAnnounce?button('إضافة إعلان / مناسبة','announce'):''}${isAdmin?button('إدارة المستخدمين','users'):''}</div><p>آخر تحديث: ${esc(new Date().toLocaleTimeString('ar-SA',{timeZone:'Asia/Riyadh'}))}</p>`;


 root.querySelectorAll('[data-trend-day]').forEach(button=>button.addEventListener('click',()=>{
   const day=trendBuckets.find(x=>x.date===button.dataset.trendDay),key=button.dataset.trendType;
   const info=root.querySelector('[data-trend-info]');if(!day||!info)return;
   info.textContent=(key==='attendance'?'الحضور':'إنجاز الخطط')+' بتاريخ '+day.date+
      ': '+(day[key]===null?'لا توجد سجلات':day[key]+'%')+
      ' · عدد السجلات: '+(key==='attendance'?day.attendanceCount:day.planCount);
 }));
  if(isAdmin)action(root,root.querySelector('[data-action="users"]'),()=>window.SanabilComplexStaff?.open?.());
 if(canAnnounce)action(root,root.querySelector('[data-action="announce"]'),async()=>{
  const l=await lookups(),m=modal('إضافة إعلان أو مناسبة');
  m.innerHTML=`<form><div class="form-grid two">${field('العنوان','title','text','','required')}${select('المجمع (فارغ = كل المؤسسة)','complex_id',l.complexes)}${select('الحلقة (اختياري)','circle_id',l.circles)}${field('يبدأ في','starts_on','date',today(),'required')}${field('ينتهي في','ends_on','date','')}</div><label>نص الإعلان<textarea name="body" rows="5" required style="width:100%"></textarea></label><button class="button button-primary" type="submit">نشر الإعلان</button></form>`;
  const form=m.querySelector('form'),cx=form.querySelector('[name="complex_id"]'),ci=form.querySelector('[name="circle_id"]');const fillCircles=()=>{ci.innerHTML='<option value="">كل حلقات المجمع</option>'+l.circles.filter(x=>!cx.value||x.complex_id===cx.value).map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')};cx.onchange=fillCircles;fillCircles();
  submit(form,async()=>{const complex=val(form,'complex_id')||null,circle=val(form,'circle_id')||null;if(rolesNow.includes('supervisor')&&!isAdmin&&!isOrgManager&&!complex)throw Error('المشرف ينشر الإعلان داخل مجمعه؛ اختر المجمع.');if(circle&&!complex)throw Error('اختر المجمع قبل الحلقة.');const ends=val(form,'ends_on')||null;if(ends&&ends<val(form,'starts_on'))throw Error('تاريخ النهاية لا يسبق البداية.');await result(sb().from('announcements').insert({org_id:a.org_id,complex_id:complex,circle_id:circle,title:val(form,'title').trim(),body:form.elements.body.value.trim(),starts_on:val(form,'starts_on'),ends_on:ends,active:true}).select('id').single());m.closest('dialog').close();await dashboard(root.closest('.sl-dashboard-metrics')?.parentElement||root)})
 })
}
async function settingsPage(root){
 const a=await access();if(!a.roles.includes('admin'))throw Error('هذه الصفحة لمدير النظام');
 root.innerHTML=`<div class="sl-toolbar">${button('إدارة المستخدمين','users')}${button('قياس مؤشرات الأداء','performance')}${button('استيراد وتصدير ملفات الجداول','bulk-excel')}${button('إضافة مجمع','add-complex')}${button('إضافة مسجد وموقع بصمة','add-mosque')}${button('إضافة حلقة','add-circle')}</div><div class="sl-settings"></div><div class="sl-structure"></div>`;
 window.SanabilComplexStaff?.decorateSettings?.(root);
 root.addEventListener('change',async e=>{
  const input=e.target.closest('[data-teacher-view]');if(!input)return;
  input.disabled=true;
  try{await result(sb().from('complex_teacher_views').upsert({complex_id:input.dataset.teacherView,mode:input.value}).select('complex_id').single());msg(root,'تم حفظ طريقة العرض للمجمع. تطبق عند فتح جلسة المعلم.');}
  catch(error){msg(root,error.message,true);await load()}
  finally{input.disabled=false}
 });
 action(root,root.querySelector('[data-action="performance"]'),async()=>{
  if(window.SanabilPerformanceCenter?.open)return window.SanabilPerformanceCenter.open();
  const b=modal('اختبار سرعة الاستجابة المباشر');
  b.innerHTML='<p role="status">جارٍ تجهيز الاختبار…</p>';
  try{
   const l=await lookups();if(!b.isConnected)return;
   b.innerHTML='<p>طلبات جديدة إلى الخادم من جهازك دون النسخ المحلية. الاختبار السريع ثلاث محاولات لكل عملية، والموسع 20 محاولة للجلسة. لا تُغيَّر درجات أو حصائل أو حضور الطلاب.</p><label>الحلقة<select name="probeCircle">'+l.circles.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+'</select></label><label>التاريخ<input type="date" name="probeDate" value="'+esc(today())+'"></label><button type="button" class="button" data-retest>إعادة الاختبار السريع</button><button type="button" class="button button-primary" data-deep>بدء الاختبار الموسع (20 محاولة)</button><p data-progress role="status" aria-live="polite"></p><div data-results></div><section class="sl-performance-deep"><h3>الاختبار الموسع — 20 محاولة</h3><p>قياس مباشر من الجهاز الحالي: جلب بيانات الجلسة وتجهيز قائمة تشخيصية، ومحاكاة التنقل بين بطاقات الطلاب، وكتابة تجريبية تُلغى بالكامل. لا تختبر هذه الكتابة حفظ الحصيلة الفعلي أو ترحيل الخطط.</p><p data-deep-progress role="status" aria-live="polite">اضغط بدء الاختبار الموسع. لتقييم الجوال والكمبيوتر نفذ الاختبار من كل جهاز على حدة.</p><div data-deep-results></div><button type="button" class="button" data-deep-copy disabled>نسخ نتائج الاختبار الموسع</button></section><section class="sl-performance-real"><h3>قياسات الاستخدام الفعلي للمعلم (20 إجراء لكل عملية)</h3><p>هذه قياسات حقيقية عند فتح جلسة الحلقة وانتقال المعلم بين بطاقات الطلاب وعند حفظ حصيلة مؤكدة من الخادم. لا ينفذ الاختبار أي حفظ تلقائي، ولا يحتسب حفظًا ينتظر المزامنة أو تعذر تأكيده.</p><div data-real-results></div><div class="sl-toolbar"><button type="button" class="button" data-real-refresh>تحديث القياسات الفعلية</button><button type="button" class="button" data-real-copy>نسخ تقرير الاستخدام الفعلي</button><button type="button" class="button button-soft" data-real-reset>بدء قياس جديد (مسح القياسات فقط)</button></div><p class="sl-help">لجمع البيانات، افتح الجلسة من صفحة الحصيلة، واستخدم زري الطالب السابق/التالي، ثم احفظ الحصائل المعتادة فقط. 20 عملية حفظ حقيقية تحتاج العمل اليومي الفعلي ولا تُنشأ بيانات طلاب للتجربة.</p></section><div data-session-times></div>';
   const ar=window.SanabilArabicUI;
    const rerun=b.querySelector('[data-retest]'),select=b.querySelector('[name="probeCircle"]'),dateInput=b.querySelector('[name="probeDate"]');
   const uid=(await sb().auth.getSession()).data?.session?.user?.id;
   if(uid){const previous=localStorage.getItem('sanabil_outcome_selected_circle_v1:'+uid);if(l.circles.some(c=>c.id===previous))select.value=previous}
   let controller,deepController,lastDeep=null;
   b.closest('dialog').addEventListener('close',()=>{controller?.abort();deepController?.abort()},{once:true});
   const run=async()=>{
    if(!navigator.onLine){b.querySelector('[data-progress]').textContent='يتطلب الاختبار اتصالًا بالإنترنت.';return}
    controller=new AbortController();rerun.disabled=select.disabled=dateInput.disabled=true;
    const args={p_circle_id:select.value,p_date:dateInput.value};
    const probe=(name)=>signal=>result(sb().rpc(name,name==='my_access'?{}:args).abortSignal(signal));
    const tasks=[{name:'التحقق من الصلاحيات',run:probe('my_access')}];
    if(select.value&&dateInput.value)tasks.push(
     {name:'صلاحية فتح الجلسة',run:probe('circle_session_access')},
     {name:'نوع اليوم التعليمي',run:probe('get_day_types_guarded')},
     {name:'مقررات الحلقة',run:probe('get_daily_assignments')},
     {name:'طلبات الاستئذان',run:probe('get_guardian_excuses_for_circle_guarded')},
     {name:'أسباب الغياب',run:signal=>result(sb().from('student_attendance').select('student_id,absence_reason').eq('circle_id',args.p_circle_id).eq('date_key',args.p_date).abortSignal(signal))});
    try{await window.SanabilPerformance.runProbes(tasks,{signal:controller.signal,onUpdate:(data,done,total)=>{
     if(!b.isConnected)return;
     b.querySelector('[data-progress]').textContent=(done===total?'اكتمل الاختبار':'جارٍ الاختبار')+' — '+done+' / '+total;
     b.querySelector('[data-results]').innerHTML=table(['العملية','ناجحة','أخطاء','المتوسط (ث)','الأبطأ (ث)','أقل من ثانيتين'],data.map(x=>[esc(x.name),x.count,x.errors,x.mean===null?'—':(x.mean/1000).toFixed(2),x.max===null?'—':(x.max/1000).toFixed(2),x.count?x.under2s+'%':'—']));
    }});}catch(e){if(b.isConnected)b.querySelector('[data-progress]').textContent='تعذر إكمال الاختبار: '+e.message}
    finally{rerun.disabled=select.disabled=dateInput.disabled=false}
   };
   const deepButton=b.querySelector('[data-deep]'),copyButton=b.querySelector('[data-deep-copy]');
   const fmt=ms=>ms===null||!Number.isFinite(ms)?'—':(ms/1000).toFixed(2);
   const formatDeep=data=>{
    const rows=[
     ['فتح بيانات الجلسة + قائمة تشخيصية',data.metrics.open],
     ['التنقل المحلي بين البطاقات (محاكاة)',data.metrics.switch],
     ['كتابة اختبارية تُلغى (ليست حفظ حصيلة)',data.metrics.write]
    ];
    const complete=data.rounds===20&&!data.cancelled;
    const passing=complete&&data.metrics.open.count===20&&data.metrics.open.errors===0&&data.metrics.open.p95<2000;
    const verdict=!complete?'اختبار غير مكتمل':passing?'حقق هدف زمن استجابة ٩٥٪ من المحاولات أقل من ثانيتين في تحميل البيانات التشخيصية':'لم يتحقق الهدف أو لم تكتمل المحاولات الناجحة';
    return '<h4>'+esc(verdict)+'</h4>'+
     table(['العملية','ناجحة','أخطاء','المتوسط (ث)','زمن ٩٥٪ من المحاولات (ث)','الأبطأ (ث)','أقل من ثانيتين'],rows.map(([name,m])=>[
      esc(name),m.count,m.errors,fmt(m.mean),fmt(m.p95),fmt(m.max),m.under2s===null?'—':m.under2s+'%'
     ]))+
     (data.lastError?'<p role="alert">آخر خطأ: '+esc(ar?.error(data.lastError)||data.lastError)+'</p>':'')+
     (data.readOnly?'<p>تنبيه: جلسة الحلقة للقراءة فقط في التاريخ المختار؛ اختبار الكتابة التشخيصية لا يمثل صلاحية حفظ الحصيلة.</p>':'')+
     '<p>القياسات من المتصفح والجهاز الحالي فقط. لا يمكن تعميم نتيجتها على جميع الأجهزة أو الشبكات، ولا تشمل زمن الرسم الكامل للحصيلة.</p>';
   };
   deepButton.onclick=async()=>{
    if(!window.SanabilDeepPerformance){
     try{await window.SanabilLazy?.loadDeepPerformance?.()}catch(e){
      b.querySelector('[data-deep-progress]').textContent=e?.message||'تعذر تنزيل وحدة الاختبار الموسع.';return
     }
     if(!window.SanabilDeepPerformance){
      b.querySelector('[data-deep-progress]').textContent='وحدة الاختبار الموسع غير محملة؛ أعد المحاولة.';return
     }
    }
    if(!select.value||!dateInput.value){b.querySelector('[data-deep-progress]').textContent='اختر الحلقة والتاريخ.';return}
    if(deepController&&!deepController.signal.aborted)return;
    deepController=new AbortController();lastDeep=null;
    deepButton.disabled=rerun.disabled=select.disabled=dateInput.disabled=copyButton.disabled=true;
    b.querySelector('[data-deep-results]').replaceChildren();
    b.querySelector('[data-deep-progress]').textContent='جارٍ تشغيل اختبار 20 محاولة. لا تغلق الصفحة حتى يكتمل.';
    try{
     lastDeep=await window.SanabilDeepPerformance.run({
      circleId:select.value,date:dateInput.value,signal:deepController.signal,
      onUpdate:progress=>{
       if(!b.isConnected)return;
       b.querySelector('[data-deep-progress]').textContent='جارٍ الاختبار الموسع — '+progress.rounds+' / '+progress.total;
       if(progress.rounds===20||progress.rounds%5===0)b.querySelector('[data-deep-results]').innerHTML=formatDeep(progress);
      }
     });
     if(b.isConnected){
      b.querySelector('[data-deep-progress]').textContent=lastDeep.cancelled?'أُلغي الاختبار':'اكتمل الاختبار الموسع — '+lastDeep.rounds+' / 20';
      b.querySelector('[data-deep-results]').innerHTML=formatDeep(lastDeep);
      copyButton.disabled=lastDeep.rounds===0;
     }
    }catch(error){if(b.isConnected)b.querySelector('[data-deep-progress]').textContent='تعذر الاختبار الموسع: '+(error.message||error)}
    finally{deepController=null;if(b.isConnected)deepButton.disabled=rerun.disabled=select.disabled=dateInput.disabled=false}
   };
   const metricForCopy=x=>({
    'عدد القياسات الناجحة':x?.count||0,'عدد الأخطاء':x?.errors||0,
    'المتوسط بالمللي ثانية':x?.mean??null,'زمن ٩٥٪ من المحاولات بالمللي ثانية':x?.p95??null,
    'أطول مدة بالمللي ثانية':x?.max??null,'النسبة خلال ثانيتين':x?.under2s??null
   });
   copyButton.onclick=async()=>{
    if(!lastDeep)return;
    const compact={
     'تاريخ الاختبار':new Date(lastDeep.endedAt).toLocaleString('ar-SA',{timeZone:'Asia/Riyadh'}),
     'نوع الجهاز':lastDeep.client?.platform||'غير محدد',
     'شبكة الاتصال':ar?.network(lastDeep.client?.network)||'غير محددة',
     'عدد جولات الاختبار':lastDeep.rounds,
     'الهدف':'استجابة ٩٥٪ من محاولات تحميل بيانات الجلسة في أقل من ثانيتين',
     'القياسات':{'فتح بيانات الجلسة':metricForCopy(lastDeep.metrics.open),
      'التنقل التجريبي':metricForCopy(lastDeep.metrics.switch),
      'الكتابة التشخيصية الملغاة':metricForCopy(lastDeep.metrics.write)},
     'آخر خطأ':ar?.error(lastDeep.lastError)||lastDeep.lastError,
     'ملاحظات':lastDeep.notes
    };
    await navigator.clipboard.writeText(JSON.stringify(compact,null,2));
    b.querySelector('[data-deep-progress]').textContent='نُسخت نتائج القياس بالعربية دون بيانات الطلاب.';
   };
   const prior=window.SanabilPerformance.summary().filter(x=>['action:load','session:absences','session:permission','session:data','session:render','session:next-day'].includes(x.name));
   b.querySelector('[data-session-times]').innerHTML='<h3>قياسات الفتح الفعلي السابقة في هذه الجلسة</h3>'+table(['العملية','محاولات ناجحة','زمن ٩٥٪ من المحاولات (ث)'],prior.map(x=>[({'action:load':'فتح البيانات والعرض كاملًا','session:absences':'جلب أسباب الغياب','session:permission':'انتظار صلاحية الجلسة','session:data':'انتظار جميع بيانات الجلسة','session:render':'تجهيز بطاقات الطلاب','session:next-day':'البحث عن اليوم التالي (في الخلفية)'})[x.name],x.count,x.p95===null?'—':(x.p95/1000).toFixed(2)]))+'<p>هذه قياسات الاستخدام السابق، منفصلة عن الاختبار المباشر أعلاه. لا يكفي عدد قليل من المحاولات للحكم على تحقيق هدف الثانيتين.</p>';
   const realNames={
    open:'فتح الجلسة حتى ظهور البطاقات على الشاشة',
    switch:'التنقل الفعلي إلى بطاقة الطالب',
    save_student:'حفظ حصيلة طالب وتأكيدها',
    save_student_access:'منح صلاحية الحفظ (طلب مباشر)',
    save_student_write:'حفظ الحصيلة داخل قاعدة البيانات',
    save_student_verify:'التحقق من الحصيلة المعادة من الخادم',
    save_all:'حفظ حصيلة الحلقة كاملة وتأكيدها',
    save_talaqqin:'حفظ حصيلة التلقين وتأكيدها'
   };
   const actualNode=b.querySelector('[data-real-results]');
   const renderActual=()=>{
    if(!b.isConnected)return;
    const entries=window.SanabilPerformance?.actualSummary?.()||[];
    const total=entries.reduce((sum,row)=>sum+row.count,0);
    const rows=entries.map(row=>{
     const verdict=row.count<20?'بحاجة إلى '+(20-row.count)+' عملية أخرى':row.p95<2000?'اجتاز الهدف':'تجاوز هدف الثانيتين';
     return [esc(realNames[row.kind]||row.kind),row.count,fmt(row.mean),fmt(row.p95),fmt(row.max),
      row.under2s===null?'—':row.under2s+'%',esc(verdict)];
    });
    actualNode.innerHTML=(total?'<p>هذه النتائج من إجراءات حقيقية على هذا الجهاز، لا من المحاكاة.</p>':'<p>لم تُسجّل إجراءات فعلية بعد على هذا الجهاز. ابدأ من صفحة الحصيلة.</p>')+
     table(['العملية','محاولات','المتوسط (ث)','زمن ٩٥٪ من المحاولات (ث)','الأبطأ (ث)','أقل من ثانيتين','الحالة'],rows);
   };
   b.querySelector('[data-real-refresh]').onclick=renderActual;
   b.querySelector('[data-real-reset]').onclick=()=>{
    if(!confirm('سيُمسح سجل قياسات الأداء الموجود على هذا الجهاز فقط، ولن تتغير بيانات الطلاب أو الحصائل. متابعة؟'))return;
    window.SanabilPerformance?.clearActual?.();
    renderActual();
   };
   b.querySelector('[data-real-copy]').onclick=async()=>{
    const rows=window.SanabilPerformance?.actualSummary?.()||[];
    const body={
      'وقت القياس':new Date().toLocaleString('ar-SA',{timeZone:'Asia/Riyadh'}),
      'نوع الجهاز':/Android|iPhone|iPad/i.test(navigator.userAgent)?'جوال أو تابلت':'كمبيوتر',
      'نوع الشبكة':ar?.network(navigator.connection?.effectiveType)||'غير محدد',
      'مصدر البيانات':'قياسات استخدام المعلم الفعلية',
      'الهدف':'زمن استجابة ٩٥٪ من المحاولات أقل من ثانيتين',
      'القياسات':rows.map(x=>({
        'اسم العملية':realNames[x.kind]||'عملية أخرى','عدد المحاولات':x.count,
        'المتوسط بالمللي ثانية':x.mean,'زمن ٩٥٪ من المحاولات بالمللي ثانية':x.p95,
        'أطول زمن بالمللي ثانية':x.max,'نسبة المحاولات خلال ثانيتين':x.under2s
      })),
      'ملاحظات':'الحفظ محسوب بعد التأكيد من الخادم. لا تُدرج أسماء الطلاب أو التقديرات.'
     };
    try{await navigator.clipboard.writeText(JSON.stringify(body,null,2));
     b.querySelector('[data-progress]').textContent='تم نسخ تقرير الاستخدام الفعلي دون بيانات الطلاب.'}
    catch{b.querySelector('[data-progress]').textContent='تعذر النسخ من المتصفح؛ استخدم لقطة شاشة للجدول.'}
   };
   const actualListener=()=>renderActual();
   window.addEventListener('sanabil-real-performance-updated',actualListener);
   b.closest('dialog').addEventListener('close',()=>window.removeEventListener('sanabil-real-performance-updated',actualListener),{once:true});
   renderActual();
   rerun.onclick=run;await run();
  }catch(e){b.textContent='تعذر تجهيز الاختبار: '+e.message}
 });

 action(root,root.querySelector('[data-action="users"]'),()=>window.SanabilComplexStaff?.open?.());
 const bulkPanel=async()=>{
  const b=modal('الاستيراد والتصدير الجماعي عبر Excel');let parsed=null;
  b.innerHTML=`<p>قالب واحد متعدد الأوراق للمجمعات والمساجد والحلقات والمعلمين والطلاب. يتم التحقق أولًا ثم يحفظ الخادم الدفعة كاملة أو يلغيها كاملة عند وجود خطأ.</p><div class="sl-toolbar">${button('تحميل قالب فارغ','template')}${button('تصدير البيانات الحالية','export-master')}</div><label>اختر ملف Excel بعد تعبئته<input type="file" name="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label><div class="sl-import-preview"><p>لم يتم اختيار ملف بعد.</p></div><button type="button" class="button button-primary" data-action="import" disabled>استيراد البيانات المعاينة</button><p>ملاحظة: ورقة المعلمين تنشئ سجلات المعلمين التشغيلية؛ حسابات الدخول وكلمات المرور تبقى من «إدارة المستخدمين» حفاظًا على أمان الحسابات.</p>`;
  action(b,b.querySelector('[data-action="template"]'),()=>excelApi().template());
  action(b,b.querySelector('[data-action="export-master"]'),async()=>{const [complexes,mosques,circles,teachers,students]=await Promise.all([rows('complexes'),rows('mosques'),rows('circles'),rows('teachers'),rows('students')]);await excelApi().exportMaster({complexes,mosques,circles,teachers,students})});
  const input=b.querySelector('[name="file"]'),preview=b.querySelector('.sl-import-preview'),go=b.querySelector('[data-action="import"]');
  input.addEventListener('change',async()=>{go.disabled=true;parsed=null;try{const file=input.files?.[0];if(!file)throw Error('اختر ملف Excel');parsed=await excelApi().parse(file);const v=parsed.validation,labels={complexes:'المجمعات',mosques:'المساجد',circles:'الحلقات',teachers:'المعلمون',students:'الطلاب'};preview.innerHTML=`<div class="stats-grid">${Object.entries(v.counts).map(([k,n])=>`<article class="stat-card"><span>${esc(labels[k]||k)}</span><b>${esc(n)}</b></article>`).join('')}</div>${v.errors.length?'<h3>أخطاء تمنع الاستيراد</h3><ul>'+v.errors.slice(0,50).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}${v.warnings.length?'<h3>تنبيهات</h3><ul>'+v.warnings.slice(0,50).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}${!v.errors.length?'<p>المعاينة سليمة ويمكن تنفيذ الاستيراد.</p>':''}`;go.disabled=!!v.errors.length}catch(e){preview.innerHTML='<p role="alert">'+esc(e.message)+'</p>'}});
  action(b,go,async()=>{if(!parsed||parsed.validation.errors.length)throw Error('أصلح أخطاء الملف أولًا.');if(!confirm('تنفيذ الاستيراد الآن؟ سيتم تحديث السجلات المتطابقة ونقل الطالب مع تاريخه إذا تغيرت حلقته.'))return;const payload=JSON.parse(JSON.stringify(parsed.payload,(k,v)=>k==='__row'?undefined:v)),r=await rpc('bulk_import_master_data',{p_org_id:a.org_id,p_payload:payload});lookupPromise=null;preview.innerHTML=`<h3>تم الاستيراد بنجاح</h3><p>المجمعات: ${esc(r.complexes)} — المساجد: ${esc(r.mosques)} — الحلقات: ${esc(r.circles)} — المعلمون: ${esc(r.teachers)} — الطلاب: ${esc(r.students)} — الطلاب المنقولون: ${esc(r.movedStudents)}</p>`;go.disabled=true;await load()})
 };
 action(root,root.querySelector('[data-action="bulk-excel"]'),bulkPanel);
 let selectedSettingsCircleComplex='';
 const load=async()=>{
  const [items,complexes,mosques,circles]=await Promise.all([rows('settings','*',{org_id:a.org_id}),rows('complexes','*'),rows('mosques','*'),rows('circles','*')]);
  const s=items.find(x=>x.id===a.org_id+'_settings'),v=s?.values||{},box=root.querySelector('.sl-settings');
  box.innerHTML=`<h2>إعدادات عامة</h2><form><div class="form-grid two">${field('اسم المنصة','platformName','text',v.platformName||'سنابل الوحي')}${field('أيام السماح بتعديل الحصيلة','outcomesEditDays','number',v.outcomesEditDays??7,'min="0" max="365" required')}</div><button type="submit" class="button button-primary">حفظ الإعدادات العامة</button></form>`;
  submit(box.querySelector('form'),async()=>{const values={...v,platformName:val(box,'platformName'),outcomesEditDays:Number(val(box,'outcomesEditDays')),timezone:'Asia/Riyadh'};await result(sb().from('settings').upsert({id:s?.id||a.org_id+'_settings',org_id:a.org_id,values}).select('id').single());msg(box,'تم حفظ الإعدادات العامة.')});
  const modes=await teacherViewModes();
  const area=root.querySelector('.sl-structure');
  area.innerHTML=`<h2>المجمعات</h2>${table(['المجمع','الحالة','عرض المعلم'],complexes.map(x=>[esc(x.name),esc(x.active?'نشط':'موقف'),'<select data-teacher-view="'+esc(x.id)+'" aria-label="طريقة عرض المعلم">'+[['both','المساران معًا'],['general','المسار العام فقط'],['fast','المسار السريع فقط']].map(([id,label])=>'<option value="'+id+'" '+((modes.find(m=>m.complex_id===x.id)?.mode||'both')===id?'selected':'')+'>'+label+'</option>').join('')+'</select>']))}<h2>المساجد ومواقع البصمة</h2>${table(['المسجد','المجمع','الإحداثيات','النطاق','إعدادات الحضور','إجراء'],mosques.map((m,i)=>{const cfg=Array.isArray(m.attendance_windows)?m.attendance_windows[0]||{}:{};return[esc(m.name),esc(complexes.find(x=>x.id===m.complex_id)?.name||m.complex_id),esc(m.latitude+', '+m.longitude),esc(m.radius_meters+'م'),esc((cfg.startPrayer||'Asr')+' → '+(cfg.endPrayer||'Maghrib')+' · تأخير '+(cfg.lateAllowMinutes??15)+'د'),button('تعديل','mosque-'+i)]}))}
   <h2>الحلقات</h2><label style="display:block;margin:12px 0">المجمع المعروض
   <select data-settings-circle-complex style="display:block;width:100%;padding:10px" aria-label="تصفية الحلقات حسب المجمع"></select></label>
   <p class="sl-help">تعرض المنصة حلقات مجمع واحد أولًا لمنع الالتباس؛ اختر «كل المجمعات» للعرض الشامل المرتب حسب المجمع.</p>
   <div data-settings-circle-results></div>`;
  mosques.forEach((m,i)=>action(area,area.querySelector(`[data-action="mosque-${i}"]`),()=>editMosque(m,complexes)));
  const circleGroups=complexes.filter(c=>circles.some(x=>x.complex_id===c.id));
  if(!circleGroups.some(c=>c.id===selectedSettingsCircleComplex)&&selectedSettingsCircleComplex!=='all'){
    selectedSettingsCircleComplex=circleGroups[0]?.id||'all';
  }
  const picker=area.querySelector('[data-settings-circle-complex]');
  picker.innerHTML=circleGroups.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+
   '<option value="all">كل المجمعات</option>';
  picker.value=selectedSettingsCircleComplex;
  const displayCircles=()=>{
    selectedSettingsCircleComplex=picker.value;
    const target=area.querySelector('[data-settings-circle-results]');
    const shown=selectedSettingsCircleComplex==='all'?circleGroups:circleGroups.filter(c=>c.id===selectedSettingsCircleComplex);
    target.innerHTML=shown.map(g=>{
      const list=circles.map((x,i)=>({x,i})).filter(item=>item.x.complex_id===g.id);
      return '<section style="margin:12px 0 22px"><h3>'+esc(g.name)+' — '+list.length+' حلقة</h3>'+
       table(['الحلقة','النوع','المجمع','المسجد','الحالة','إجراء'],list.map(({x,i})=>[
         esc(x.name)+'<small style="display:block;opacity:.7">'+esc(g.name)+'</small>',
         esc(x.circle_type||'—'),esc(g.name),
         esc(mosques.find(m=>m.id===x.mosque_id)?.name||x.mosque_id),
         esc(x.active?'نشطة':'موقفة'),button('تعديل','circle-'+i)
       ]))+'</section>';
    }).join('')||'<p>لا توجد حلقات في المجمع المختار.</p>';
    circles.forEach((x,i)=>action(target,target.querySelector(`[data-action="circle-${i}"]`),()=>editCircle(x,complexes,mosques)));
  };
  picker.onchange=displayCircles;
  displayCircles();
 };
 const editMosque=(m,complexes)=>{
  const b=modal(m?'تعديل المسجد وموقع البصمة':'إضافة مسجد وموقع بصمة');
  const stored=Array.isArray(m?.attendance_windows)?m.attendance_windows.filter(x=>x&&typeof x==='object'):[];
  const cfg=stored.find(x=>x.kind==='config'&&!x.period)||stored.find(x=>!x.dateKey&&!x.period)||stored.find(x=>x.kind==='config')||stored[0]||{};
  const prayers=[{id:'Fajr',name:'الفجر'},{id:'Dhuhr',name:'الظهر'},{id:'Asr',name:'العصر'},{id:'Maghrib',name:'المغرب'},{id:'Isha',name:'العشاء'}];
  b.innerHTML=`<form><div class="form-grid two">${select('المجمع','complex_id',complexes,m?.complex_id)}${field('اسم المسجد','name','text',m?.name||'','required')}${field('خط العرض','latitude','number',m?.latitude||'','step="any" required')}${field('خط الطول','longitude','number',m?.longitude||'','step="any" required')}${field('نطاق البصمة بالمتر','radius','number',m?.radius_meters||100,'min="20" max="500" required')}${select('بداية الدوام الافتراضية','startPrayer',prayers,cfg.startPrayer||'Asr')}${select('نهاية الدوام الافتراضية','endPrayer',prayers,cfg.endPrayer||'Maghrib')}${field('سماح التأخير بالدقائق','late','number',cfg.lateAllowMinutes??15,'min="0" max="180"')}${field('حد الحضور المبكر بالدقائق','early','number',cfg.earlyArrivalMinutes??15,'min="0" max="180"')}${field('سماح الانصراف المبكر بالدقائق','leave','number',cfg.earlyLeaveMinutes??15,'min="0" max="180"')}${field('يعد غائبًا بعد بداية الدوام بـ','absent','number',cfg.absenceAfterMinutes??60,'min="0" max="360"')}${field('مهلة الانصراف بعد نهاية الدوام','grace','number',cfg.checkoutGraceMinutes??120,'min="0" max="360"')}</div>${weekdayChecks('work',cfg.weekdays||['0','1','2','3','4'])}<p class="sl-help">هذا إعداد افتراضي للمسجد فقط. إعداد كل فترة على حدة متاح من صفحة «الحضور والبصمة» دون حذف إعدادات الفترات الأخرى.</p><button type="button" class="button button-soft" data-action="gps">استخدام موقعي الحالي</button><button type="submit" class="button button-primary">حفظ المسجد والموقع</button></form>`;
  const form=b.querySelector('form');
  action(b,b.querySelector('[data-action="gps"]'),async()=>{const p=await bestGeoPosition();form.elements.latitude.value=p.coords.latitude;form.elements.longitude.value=p.coords.longitude});
  submit(form,async()=>{
    const workdays=selectedWeekdays(form,'work');if(!workdays.length)throw Error('اختر يوم دوام واحدًا على الأقل');
    const config={kind:'config',period:null,action:'both',weekdays:workdays,startPrayer:val(form,'startPrayer'),endPrayer:val(form,'endPrayer'),durationMinutes:0,lateAllowMinutes:Number(val(form,'late')),earlyArrivalMinutes:Number(val(form,'early')),earlyLeaveMinutes:Number(val(form,'leave')),absenceAfterMinutes:Number(val(form,'absent')),checkoutGraceMinutes:Number(val(form,'grace'))};
    const preserved=stored.filter(x=>!(x.kind==='config'&&!x.period)&&!(!x.dateKey&&!x.period&&x.kind!=='runtime'));
    const row={org_id:a.org_id,complex_id:val(form,'complex_id'),name:val(form,'name'),latitude:Number(val(form,'latitude')),longitude:Number(val(form,'longitude')),radius_meters:Number(val(form,'radius')),attendance_windows:[...preserved,config].slice(-100),timezone:'Asia/Riyadh',active:true,updated_at:new Date().toISOString()};
    if(m)await result(sb().from('mosques').update(row).eq('id',m.id).select('id').single());else await result(sb().from('mosques').insert({id:'mosque-'+crypto.randomUUID(),...row}).select('id').single());
    lookupPromise=null;b.closest('dialog').close();await load();msg(root,'تم حفظ المسجد وموقعه دون المساس بإعدادات البصمة الخاصة بكل فترة.')
  })
 };
 const editCircle=(x,complexes,mosques)=>{
  const b=modal(x?'تعديل الحلقة: '+x.name+' — '+(complexes.find(c=>c.id===x.complex_id)?.name||'المجمع غير محدد'):'إضافة حلقة'),
    circleTypes=[{id:'حلقة حفظ',name:'حلقة حفظ'},{id:'حلقات التلقين',name:'حلقات التلقين'},{id:'حلقة إجازة',name:'حلقة إجازة'},{id:'حلقة تصحيح التلاوة فقط',name:'حلقة تصحيح التلاوة فقط'}],
    periods=[{id:'الفجر',name:'الفجر'},{id:'الظهر',name:'الظهر'},{id:'العصر',name:'العصر'},{id:'المغرب',name:'المغرب'},{id:'العشاء',name:'العشاء'},{id:'وقت مرن (عن بعد)',name:'وقت مرن (عن بعد)'}];
  b.innerHTML=`<form><div class="form-grid two">${select('المجمع','complex_id',complexes,x?.complex_id)}${select('المسجد','mosque_id',mosques.map(m=>({id:m.id,name:m.name})),x?.mosque_id)}${field('اسم الحلقة','name','text',x?.name||'','required')}${select('نوع الحلقة','circle_type',circleTypes,x?.circle_type||'حلقة حفظ')}${select('الفترة','session_period',periods,x?.session_period||'العصر')}<label>نشطة<input name="active" type="checkbox" ${x?.active===false?'':'checked'}></label></div><p class="sl-help">الفترة مرتبطة بضوابط جلسة الحصيلة وبإعدادات بصمة مستقلة لكل فترة. الاسم المعتمد لحلقات تعليم القراءة والتهجي هو «حلقات التلقين».</p><button type="submit" class="button button-primary">حفظ الحلقة</button></form>`;
  const form=b.querySelector('form');
  if(x){form.elements.complex_id.disabled=true;form.elements.complex_id.title='لا يمكن نقل حلقة قائمة إلى مجمع آخر من تعديل بياناتها، حفاظًا على سجلات الطلاب.';}
  submit(form,async()=>{
    if(x&&val(form,'complex_id')!==x.complex_id)throw Error('لا يمكن تغيير مجمع الحلقة من هذه النافذة.');
    const mosque=mosques.find(m=>m.id===val(form,'mosque_id'));if(!mosque||mosque.complex_id!==val(form,'complex_id'))throw Error('اختر مسجدًا تابعًا للمجمع نفسه');
    const row={org_id:a.org_id,complex_id:val(form,'complex_id'),mosque_id:mosque.id,name:val(form,'name'),circle_type:val(form,'circle_type'),session_period:val(form,'session_period')||null,active:form.elements.active.checked,updated_at:new Date().toISOString()};
    if(x){if(!confirm('تأكيد حفظ تعديلات الحلقة «'+x.name+'» في مجمع «'+(complexes.find(c=>c.id===x.complex_id)?.name||x.complex_id)+'»؟'))return;
      await result(sb().from('circles').update(row).eq('id',x.id).eq('complex_id',x.complex_id).select('id').single());
    }else await result(sb().from('circles').insert({id:'circle-'+crypto.randomUUID(),...row}).select('id').single());
    lookupPromise=null;b.closest('dialog').close();await load();msg(root,'تم حفظ الحلقة وفترتها.')
  })
 };
 action(root,root.querySelector('[data-action="add-complex"]'),async()=>{const b=modal('إضافة مجمع');b.innerHTML=`<form>${field('اسم المجمع','name','text','','required')}<button type="submit" class="button button-primary">إنشاء المجمع</button></form>`;const form=b.querySelector('form');submit(form,async()=>{await result(sb().from('complexes').insert({id:'complex-'+crypto.randomUUID(),org_id:a.org_id,name:val(form,'name'),active:true}).select('id').single());lookupPromise=null;b.closest('dialog').close();await load();msg(root,'تم إنشاء المجمع، ويمكن الآن إضافة مسجد وحلقات وحسابات له.')})});
 action(root,root.querySelector('[data-action="add-mosque"]'),async()=>{const complexes=await rows('complexes','*',{active:true});editMosque(null,complexes)});
 action(root,root.querySelector('[data-action="add-circle"]'),async()=>{const [complexes,mosques]=await Promise.all([rows('complexes','*',{active:true}),rows('mosques','*',{active:true})]);editCircle(null,complexes,mosques)});
 await load()
}
async function mount(root,view){root.classList.add('sl-live');root.dataset.build='20261022-v13.8.57';root.innerHTML=`<h1>${esc(titles[view]||'سنابل الوحي')}</h1><div class="sl-content"><p>جارٍ التحميل…</p></div>`;const b=root.querySelector('.sl-content');try{await access();b.innerHTML='';window.SanabilVoice?.showLauncher?.();const render={dashboard,students:studentsPage,outcomes:outcomesPage,plans:plansPage,attendance:attendancePage,tests:testsPage,supervision:window.SanabilSupervision?.page,inquiries:reportPage,reports:statisticsPage,settings:settingsPage}[view];if(!render)throw Error('الصفحة غير متاحة');await measure('page:'+view,()=>render(b))}catch(e){msg(b,e.message,true)}}
window.SanabilLive={mount,readAccess:access,usersPanel:()=>window.SanabilComplexStaff?.open?.()};window.dispatchEvent(new Event("sanabil-live-ready"));
window.addEventListener('sanabil-session-changed',()=>{lookupPromise=null;surahsPromise=null;accessCached=null;accessAt=0;accessPending=null;accessGeneration++});
const style=document.createElement('style');style.textContent=`.sl-live{background:white;border:1px solid #dde5df;border-radius:20px;padding:24px;min-height:300px}.sl-toolbar{display:flex;flex-wrap:wrap;align-items:end;gap:12px;margin:15px 0}.sl-live label,.sl-dialog label{display:grid;gap:8px;font-weight:600}.sl-live input,.sl-live select,.sl-dialog input,.sl-dialog select{font:inherit;max-width:100%;min-width:0;padding:10px;border:1px solid #bdccc3;border-radius:8px;background:white}.sl-live table,.sl-dialog table{width:100%;border-collapse:collapse}.sl-live th,.sl-live td,.sl-dialog td,.sl-dialog th{padding:12px;text-align:right;border-bottom:1px solid #e2e9e5}.sl-dialog{direction:rtl;width:min(900px,94vw);max-height:90vh;border:0;border-radius:18px;padding:24px;color:#183c33}.sl-dialog::backdrop{background:#002c2580}.sl-dialog header{display:flex;align-items:center;justify-content:space-between;gap:16px}.sl-dialog fieldset{border:1px solid #ddd;border-radius:12px;margin:12px 0}.sl-live .button,.sl-dialog .button{margin:3px}.sl-message{padding:12px;background:#f3f7f4;border-radius:8px}.sl-tasks{margin:18px 0;padding:16px;border:1px solid #dde5df;border-radius:16px;background:#fbfdfc}.sl-announcement{padding:12px 0;border-bottom:1px solid #e2e9e5}.sl-announcement:last-child{border-bottom:0}.sl-announcement b{color:#00808A}.sl-announcement small{color:#63766e}.sl-import-preview{margin:14px 0}.sl-import-warning{margin:12px 0;padding:14px 16px;border:1px solid #e2c56f;background:#fff8df;color:#6b5313;border-radius:12px;font-weight:600}.sl-dialog .form-grid,.sl-live .form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:18px 0}.sl-live .table-wrap{overflow:auto}.sl-data input{width:100%;box-sizing:border-box}.sl-live .stats-grid{grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:650px){.sl-dialog .form-grid,.sl-live .form-grid{grid-template-columns:1fr}.sl-live{padding:14px}.sl-live .stats-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media print{.topbar,.tabs,.mobile-nav,.sl-toolbar,button,.more-sheet{display:none!important}.app-content,.sl-live{margin:0!important;padding:0!important;border:0}.table-wrap{overflow:visible!important}thead{display:table-header-group}tr{break-inside:avoid}body{background:white!important}}`;document.head.append(style);

 const talaqqinStyle=document.createElement('style');
 talaqqinStyle.textContent='.sl-tl-outcome{margin-top:14px;padding:15px;border:1px solid #D8BD88;border-radius:14px;background:#FCFBF6}.sl-tl-outcome h4{margin:0 0 12px;color:#063B34}.sl-tl-outcome textarea{width:100%;box-sizing:border-box}.sl-tl-card-preview{text-align:center;max-height:55vh;overflow:auto;background:#F8F5EE;border-radius:12px;padding:8px}.sl-tl-card-preview img{width:min(100%,470px);height:auto}.sl-dialog textarea[readonly]{width:100%;box-sizing:border-box;padding:12px;border:1px solid #CBD5CE;border-radius:10px;line-height:1.8;background:#F8FAF8}';

 talaqqinStyle.textContent+='.sl-tl-outcome{margin-top:14px!important;padding:12px 0!important;border:0!important;border-top:1px solid #e0e8e2!important;border-radius:0!important;background:transparent!important}.sl-tl-outcome-heading{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:10px}.sl-tl-outcome-heading b{font-size:1rem;color:#063B34}.sl-tl-outcome-heading small{font-size:.8rem;color:#61766d}.sl-tl-grade-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:10px 0 12px}.sl-tl-grade{min-height:44px;margin:0!important;padding:8px!important;border:1px solid #c9dcd4!important;border-radius:10px!important;background:#f5faf8!important;color:#144f43!important;font-weight:700!important;font-size:.88rem!important;line-height:1.5;white-space:normal}.sl-tl-grade.active{background:#006c5a!important;border-color:#006c5a!important;color:#fff!important;box-shadow:0 0 0 2px #d8bd88}.sl-tl-grade:disabled:not(.active){opacity:.52}.sl-tl-notes{font-size:.9rem}.sl-tl-notes textarea{max-height:130px;min-height:64px;padding:9px;border:1px solid #cbd9d1;border-radius:10px;background:#fff}.sl-tl-primary-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px}.sl-tl-primary-actions .button{margin:0;min-height:44px;white-space:normal}.sl-tl-tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}.sl-tl-tools button{min-height:42px;margin:0}.sl-tl-more{margin-top:9px;color:#397568;font-size:.85rem}.sl-tl-more summary{cursor:pointer;padding:7px 0}.sl-plan-type-tabs{display:flex;gap:12px;flex-wrap:wrap;margin:12px 0 18px}.sl-plan-type-tabs button{flex:1 1 155px}.sl-live [hidden],.sl-dialog [hidden]{display:none!important}@media(max-width:650px){.sl-tl-grade-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.sl-tl-grade{font-size:.85rem!important}.sl-tl-primary-actions{gap:8px}.sl-tl-primary-actions .button{font-size:.88rem}}';


 const simpleDailyRangeStyle=document.createElement('style');
 simpleDailyRangeStyle.textContent='.sl-quran-track .sl-track-head{align-items:start;gap:12px}.sl-lesson-summary{flex:1;min-width:180px;display:flex;flex-direction:column;gap:6px}.sl-lesson-summary>b{color:#063b34;font-size:1rem}.sl-lesson-range{display:block;color:#294c42;font-size:.95rem;line-height:1.8}.sl-inline-lesson-editor{width:100%;margin:12px 0 14px;padding:14px;border:1px solid #bdd4c9;border-radius:12px;background:#f7fbf8;box-sizing:border-box}.sl-inline-range-grid{display:grid;grid-template-columns:minmax(130px,1.5fr) minmax(75px,.65fr) minmax(130px,1.5fr) minmax(75px,.65fr);gap:9px;align-items:end}.sl-inline-range-grid label{margin:0;gap:6px;font-size:.82rem;color:#2b554b}.sl-inline-range-grid select,.sl-inline-range-grid input{box-sizing:border-box;width:100%;min-width:0;margin:0;padding:8px!important;border-radius:8px!important}.sl-inline-range-message{font-size:.85rem;line-height:1.7;min-height:1.4em;margin:9px 0;color:#48695c}.sl-inline-range-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-start}.sl-inline-range-actions .button{margin:0;min-height:42px}.sl-quran-track .sl-lesson-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.sl-quran-track .sl-lesson-tools button{margin:0!important}.sl-inline-lesson-editor[hidden],.sl-lesson-range[hidden]{display:none!important}@media(max-width:690px){.sl-quran-track .sl-track-head{flex-wrap:wrap}.sl-quran-track .sl-lesson-tools{width:100%}.sl-inline-range-grid{grid-template-columns:minmax(0,1.7fr) minmax(0,.8fr);gap:10px}.sl-inline-lesson-editor{padding:10px}.sl-quran-track .sl-lesson-tools .button{flex:1}}';
 document.head.append(simpleDailyRangeStyle);

 const searchStyle=document.createElement('style');
 searchStyle.textContent='.sl-outcome-student-search{position:sticky;top:8px;z-index:6;margin:14px 0;padding:12px 14px;border:1px solid #c7ddd3;background:#f8fcf9;border-radius:14px;box-shadow:0 3px 12px #063b3410;direction:rtl}.sl-outcome-student-search label{display:block;margin-bottom:6px;font-weight:700;color:#063b34}.sl-outcome-search-controls{display:flex;align-items:center;gap:9px}.sl-outcome-search-controls input{flex:1;min-width:0;width:100%;min-height:43px;padding:9px 12px!important;background:#fff!important;font-size:1rem}.sl-outcome-search-controls button{flex:none;min-height:42px;padding-inline:15px!important}.sl-outcome-student-search small{display:block;margin-top:6px;color:#507368;font-size:.8rem}.sl-student-grid>.sl-student-card[hidden]{display:none!important}@media(max-width:650px){.sl-outcome-student-search{top:4px;padding:10px;margin:10px 0}.sl-outcome-search-controls{gap:6px}.sl-outcome-search-controls button{padding-inline:10px!important}}';
 document.head.append(searchStyle);

 const dayTypeStyle=document.createElement('style');
 dayTypeStyle.textContent='.sl-day-kind-toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 14px;margin:12px 0;border:1px solid #cdded5;border-radius:14px;background:#f8fbf8;direction:rtl}.sl-day-kind-toolbar>div:first-child{flex:1;min-width:190px}.sl-day-kind-toolbar b{display:block;color:#063b34;font-size:1rem}.sl-day-kind-toolbar small{display:block;margin-top:3px;color:#607971}.sl-day-kind-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.sl-day-kind-actions select{min-width:160px;flex:1;padding:9px!important}.sl-day-kind-actions button{margin:0!important;min-height:43px}.sl-day-kind-toolbar>p{margin:0;width:100%;font-size:.84rem;color:#a02737}.sl-student-day-kind{margin:0 0 10px;max-width:300px}.sl-student-day-kind label{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.81rem;color:#55736a}.sl-student-day-kind select{font-size:.83rem;max-width:200px;min-height:39px;padding:5px 9px!important;background:#f7fbf8!important}.sl-day-kind-notice{margin:12px 0;background:#f1f7f4;color:#235647;border-radius:10px;padding:13px;font-size:.9rem}.sl-absence-reason{display:block;margin:10px 0;color:#8b401f;font-weight:600}.sl-absence-reason select{width:100%;min-height:42px}.sl-day-stats-detail{overflow:auto;max-height:500px}.sl-day-stats-detail table{min-width:570px}.sl-live [hidden]{display:none!important}@media(max-width:650px){.sl-day-kind-toolbar{padding:10px}.sl-day-kind-actions{width:100%}.sl-day-kind-actions select{flex:1}.sl-student-day-kind{max-width:100%}}';
 document.head.append(dayTypeStyle);


 document.head.append(talaqqinStyle);
})();

