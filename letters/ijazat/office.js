'use strict';
(() => {
const $=id=>document.getElementById(id);
const FORMAT='birr-ijaza-private-v1', STORE='birr-ijaza-vault', MAX_ROWS=60;
const ids=['32','33','43','40','36','23','26','28','25','30','31','39','24','11','13','06'];
const state={templates:new Map(),rows:[],busy:false,nextPreview:0,db:null,hasPack:false};
const num=s=>String(s??'').replace(/[٠-٩۰-۹]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.includes(c)?c.charCodeAt(0)-0x660:c.charCodeAt(0)-0x6f0)).trim();
const safeName=n=>{const v=String(n??'').normalize('NFC').replace(/\s+/gu,' ').trim();if(v.length<3||v.length>140||/[\p{Cc}\p{Cf}<>]/u.test(v)||!/^\p{L}[\p{L}\p{M} .’'-]+$/u.test(v))throw Error('اسم المجاز غير صالح.');return v;};
const dateFmt=new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn',{year:'numeric',month:'2-digit',day:'2-digit',weekday:'long',timeZone:'Asia/Riyadh'});
const gregFmt=new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Riyadh'});
const datestr=(dt,f)=>{const p=Object.fromEntries(f.formatToParts(dt).map(x=>[x.type,x.value]));return {txt:[p.day,p.month,p.year].join('-'),day:p.weekday}};
const iso=dt=>dt.toISOString().slice(0,10);
function getDate(x,excel1904=false){let s=num(x),dt;
 if (/^\d{5}(?:\.0+)?$/.test(s)) {const n=Number(s);dt=new Date((excel1904?Date.UTC(1904,0,1):Date.UTC(1899,11,30))+n*86400000);s=iso(dt)}
 else if (/^\d{4}-\d{1,2}-\d{1,2}(?:T00:00:00(?:\.0+)?(?:Z)?)?$/.test(s)){const [y,m,d]=s.split('T')[0].split('-');s=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')}
 else if (/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(s)){const [d,m,y]=s.split(/[/-]/);s=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0')}
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s) || s<'1938-01-01'||s>'2076-11-01')throw Error('أدخل تاريخًا ميلاديًا صحيحًا (YYYY-MM-DD).');
 dt=new Date(s+'T12:00:00Z'); if(!Number.isFinite(dt.valueOf())||iso(dt)!==s)throw Error('التاريخ الميلادي غير موجود في التقويم.');
 if(dateFmt.resolvedOptions().calendar!=='islamic-umalqura')throw Error('هذا المتصفح لا يدعم تقويم أم القرى.');
 const h=datestr(dt,dateFmt),m=datestr(dt,gregFmt);
 return {iso:s,day:h.day,hijri:h.txt,greg:m.txt};
}
function calendarDate(){
 if($('calendar').value!=='h')return getDate($('date').value);
 const query=num($('hijri-date').value).match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
 if(!query)throw Error('أدخل التاريخ الهجري بصيغة يوم-شهر-سنة.');
 const target=+query[3]*10000 + +query[2]*100 + +query[1];
 let low=Date.UTC(1938,0,1)/86400000, high=Date.UTC(2076,10,1)/86400000;
 while(low<=high){
  const mid=Math.floor((low+high)/2), dt=new Date(mid*86400000+43200000);
  const parts=Object.fromEntries(dateFmt.formatToParts(dt).map(p=>[p.type,p.value]));
  const current=+parts.year*10000 + +parts.month*100 + +parts.day;
  if(current===target)return getDate(iso(dt));
  if(current<target)low=mid+1;else high=mid-1;
 }
 throw Error('التاريخ المدخل غير موجود في تقويم أم القرى.');
}
function status(msg,error=false){$('status').textContent=msg;$('status').classList.toggle('error',error)}
function mk(tag,text='',cls=''){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e}
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
function openDB(){return new Promise((ok,no)=>{const r=indexedDB.open(STORE,1);r.onupgradeneeded=()=>r.result.createObjectStore('private');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function vault(action,bytes){if(!state.db)state.db=await openDB();const tx=state.db.transaction('private',action==='get'?'readonly':'readwrite'),s=tx.objectStore('private');const done=new Promise((ok,no)=>{tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});const val=req(action==='get'?s.get('pack'):action==='put'?s.put(bytes,'pack'):s.delete('pack'));const [result]=await Promise.all([val,done]);return result;}
function inspectZip(buf,maxBytes,maxFiles){const v=new DataView(buf);if(v.byteLength<22)throw Error('الملف ليس بصيغة ZIP صالحة.');
 let p=v.byteLength-22;while(p>=Math.max(0,v.byteLength-65557) && v.getUint32(p,true)!==0x06054b50)p--;
 if(p<Math.max(0,v.byteLength-65557)||v.getUint16(p+4,true)!==0||v.getUint16(p+6,true)!==0)throw Error('ملف ZIP غير صالح.');
 const count=v.getUint16(p+10,true),end=v.getUint32(p+12,true)+v.getUint32(p+16,true);let c=v.getUint32(p+16,true),tot=0;
 if(count>maxFiles||end>p)throw Error('الملف يحتوي عناصر أكثر من الحد المسموح به.');
 for(let i=0;i<count;i++){
  if(c+46>end||v.getUint32(c,true)!==0x02014b50||v.getUint16(c+8,true)&1)throw Error('تعذر قراءة محتويات الملف.');
  const u=v.getUint32(c+24,true);tot+=u;
  if(tot>maxBytes)throw Error('محتويات الملف أكبر من الحد المسموح به.');
  c+=46+v.getUint16(c+28,true)+v.getUint16(c+30,true)+v.getUint16(c+32,true);
 }
 if(c!==end)throw Error('بيانات الملف غير متسقة.');
}
async function loadPack(bytes){inspectZip(bytes,32*1024*1024,64);const zip=await JSZip.loadAsync(bytes);
 const meta=JSON.parse(await zip.file('templates.json').async('string'));
 if(meta.format!==FORMAT||!Array.isArray(meta.templates)||meta.templates.length!==16)throw Error('هذه ليست حزمة إجازات مكتب الحلقات.');
 const next=new Map();
 try{
  for(const t of meta.templates){
   if(!ids.includes(t.id)||next.has(t.id)||typeof t.label!=='string'||t.label.length>170||t.background!=='pages/'+t.id+'.png'||!Array.isArray(t.paragraphs)||t.paragraphs.length>25)throw Error('بيانات أحد القوالب غير صالحة.');
   let names=0;
   for(const p of t.paragraphs){
    if(!Array.isArray(p.runs)||p.runs.length>1200||!Number.isFinite(p.size)||p.size<9||p.size>16||!Number.isFinite(p.leading)||p.leading<1||p.leading>2||typeof p.center!=='boolean')throw Error('تنسيق أحد القوالب غير صالح.');
    for(const q of p.runs){
     if(!Array.isArray(q)||typeof q[0]!=='string'||q[0].length>9500||!['normal','gold','name'].includes(q[1]))throw Error('نص أحد القوالب غير صالح.');
     if(q[1]==='name')names++;
    }
   }
   if(names!==1)throw Error('قالب أحد الطلاب لا يحتوي خانة اسم واحدة.');
   const data=await zip.file(t.background).async('uint8array');
   if(data.length<30||data[0]!==137||data[1]!==80||data[2]!==78||data[3]!==71)throw Error('صورة القالب غير صالحة.');
   const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
   if(view.getUint32(16)>2500||view.getUint32(20)>3500)throw Error('أبعاد صورة القالب غير صالحة.');
   next.set(t.id,{...t,blocked:t.id==='11'||t.blocked===true,url:URL.createObjectURL(new Blob([data],{type:'image/png'}))});
  }
 }catch(e){for(const t of next.values())URL.revokeObjectURL(t.url);throw e;}
 return next;
}
function emptyBatch(){state.rows=[];$('batch-errors').hidden=true;$('batch-errors').replaceChildren();$('batch-result').textContent='';$('batch-table-wrap').hidden=true;$('batch-table').replaceChildren();$('batch-preview').disabled=true;$('batch-export').disabled=true;}
function setPack(p){for(const t of state.templates.values())URL.revokeObjectURL(t.url);state.templates=p;state.hasPack=p.size===16;const sel=$('template');sel.replaceChildren(new Option('اختر الإجازة',''));
 for(const t of p.values()){const n=new Option(t.label+(t.blocked?' (للمراجعة)':''),t.id);sel.append(n)}
 for(const key of ['sample','sheet'])$(key).disabled=!state.hasPack;
 $('forget').hidden=!state.hasPack;emptyBatch();clearPreview();syncSingle();
}
function download(blob,name){const u=URL.createObjectURL(blob),a=mk('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),20000)}
function validateRecord(id,name,when,excel1904){const key=num(id).replace(/^0+(?=\d)/,'').padStart(2,'0');const t=state.templates.get(key);
 if(!t)throw Error('رمز الإجازة غير موجود.');if(t.blocked)throw Error('القالب رقم '+key+' يحتاج إلى حسم اختلاف الرواية قبل الإصدار.');
 return {t,student:safeName(name),date:getDate(when,excel1904)};
}
function clearPreview(){state.nextPreview++;$('preview').replaceChildren(mk('p','ستظهر الإجازة هنا قبل التصدير.'))}
function displayDate(date,unit){
 const group=mk('span','','rtl-date');group.dir='rtl';
 date.split('-').forEach((part,i)=>{
  if(i)group.append(mk('span','-'));
  const digits=mk('bdi',part);digits.dir='ltr';group.append(digits);
 });
 group.append(mk('span',unit));return group
}
function syncSingle(){const result=$('date-result');result.replaceChildren();try{const d=calendarDate();result.append(d.day+' · ',displayDate(d.hijri,'هـ'),' · ',displayDate(d.greg,'م'))}catch{}try{single();$('export-single').disabled=state.busy}catch{$('export-single').disabled=true}}
function single(){return validateRecord($('template').value,$('student').value,calendarDate().iso)}
function paper(r){
 const root=mk('div','','certificate'),bg=mk('img'),body=mk('div','','certificate-body'),foot=mk('div','','certificate-footer');
 bg.alt='';bg.src=r.t.url;root.append(bg,body,foot);
 body.style.direction='rtl';
 for(const para of r.t.paragraphs){
  const p=mk('p','',para.center?'center':'');
  p.style.fontSize=para.size+'px';p.style.lineHeight=para.leading;
  for(const [s,k] of para.runs){if(k==='normal'){p.append(document.createTextNode(s));continue;}const span=mk('span',k==='name'?r.student:s,'gold');if(k==='name')span.classList.add('recipient');p.append(span)}
  body.append(p)
 }
 foot.append(document.createTextNode('تمت الختمة في حلقات: '),mk('span','بر الوالدين','gold'),document.createTextNode(' التابعة لفرع جمعية تعلم للقرآن الكريم وعلومه بالمدينة المنورة يوم: '+r.date.day+' بتاريخ: '));
 for(const [date,unit] of [[r.date.hijri,'هـ'],[r.date.greg,'م']]){
  if(unit==='م')foot.append(document.createTextNode(' الموافق: '));
  const stampDate=displayDate(date,unit);stampDate.classList.add('gold');foot.append(stampDate)
 }
 foot.append(document.createTextNode('.'));
 return root
}
function fitBody(body,paragraphs){
 // The approved reference ends just above the endorsements, which start at y=630.
 const target=611, end=()=>body.offsetTop+body.offsetHeight;
 const draw=(scale,extra)=>[...body.children].forEach((p,i)=>{
   const spec=paragraphs[i], size=Math.min(18,spec.size*scale);
   p.style.fontSize=size.toFixed(3)+'px';
   p.style.lineHeight=(Math.max(1.14,spec.leading)+extra).toFixed(3);
   p.style.marginBottom=i===0?'3px':i===paragraphs.length-3?'7px':'2px';
   const name=p.querySelector('.recipient');
   if(name)name.style.fontSize=(size*Math.min(1,(spec.nameSize??spec.size)/spec.size)).toFixed(3)+'px';
 });
 const largest=(lo,hi,paint)=>{
   paint(lo);if(end()>target)return lo;
   for(let i=0;i<12;i++){const mid=(lo+hi)/2;paint(mid);if(end()<=target)lo=mid;else hi=mid}
   return lo
 };
 const scale=largest(.76,1.30,s=>draw(s,.06));
 const extra=largest(.06,.42,e=>draw(scale,e));
 draw(scale,extra);
 if(end()>target)throw Error('لم يتسع نص الإجازة في الصفحة.');
}
async function makeCanvas(r,scale=2){const stage=mk('div','','render-stage'),root=paper(r);stage.append(root);document.body.append(stage);
 try{
  await document.fonts.load('12px Yamama','الحمد لله رب العالمين');
  await root.querySelector('img').decode();
  const b=root.querySelector('.certificate-body');
  fitBody(b,r.t.paragraphs);
  return await html2canvas(root,{scale,backgroundColor:'#ffffff',logging:false,imageTimeout:8000,removeContainer:true,windowWidth:1000,windowHeight:1000})
 }finally{stage.remove()}
}
async function preview(r){const token=++state.nextPreview;const c=await makeCanvas(r,1.3);if(token!==state.nextPreview)return;
 const img=mk('img');img.src=c.toDataURL();img.alt='معاينة إجازة '+r.student;$('preview').replaceChildren(img);
}
const NAMES=['رمز الإجازة','اسم المجاز','التاريخ الميلادي'];
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const xml=(s)=>{if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error('ملف إكسل غير آمن.');const p=new DOMParser().parseFromString(s,'application/xml');if(p.querySelector('parsererror'))throw Error('تعذر قراءة ملف إكسل.');return p};
const els=(el,name)=>[...el.getElementsByTagNameNS('*',name)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
async function readSheet(f){
 if(f.size>8*1024*1024)throw Error('الحد الأقصى لملف إكسل ٨ ميغابايت.');
 const bytes=await f.arrayBuffer();inspectZip(bytes,32*1024*1024,250);const zip=await JSZip.loadAsync(bytes);
 const read=async n=>{const z=zip.file(n);return z?xml(await z.async('string')):null};
 const book=await read('xl/workbook.xml'),rels=await read('xl/_rels/workbook.xml.rels');
 if(!book||!rels)throw Error('الملف ليس مصنف Excel بصيغة XLSX.');
 const r=els(book,'sheet')[0];if(!r)throw Error('لا توجد ورقة طلاب في المصنف.');
 const rid=r.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||r.getAttribute('r:id');
 const rel=els(rels,'Relationship').find(x=>x.getAttribute('Id')===rid);
 const p=rel?.getAttribute('Target')?.replace(/^\//,'');if(!p||rel.getAttribute('TargetMode')==='External'||!/^(?:xl\/)?worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(p))throw Error('مسار ورقة إكسل غير صالح.');
 const sheet=await read(p.startsWith('xl/')?p:'xl/'+p),ss=await read('xl/sharedStrings.xml');
 if(!sheet)throw Error('لم تُقرأ ورقة الطلاب.');
 const strings=ss?els(ss,'si').map(si=>els(si,'t').map(x=>x.textContent).join('')):[];
 const rows=els(sheet,'row');if(rows.length>500)throw Error('احذف الصفوف غير المستخدمة ثم أعد رفع الملف.');
 const parse=row=>Object.fromEntries(els(row,'c').map(c=>{
  const i=c.getAttribute('r')?.match(/^[A-Z]+/)?.[0]; const t=c.getAttribute('t'),v=els(c,'v')[0]?.textContent??'';
  return [i,{formula:els(c,'f').length>0,value:t==='s'?strings[Number(v)]??'':t==='inlineStr'?els(c,'t').map(x=>x.textContent).join(''):v}]
 }));
 const h=rows.findIndex(row=>Object.values(parse(row)).some(x=>x.value.trim()!==''));
 if(h<0)throw Error('ملف الطلاب فارغ.');
 const header=parse(rows[h]),columns=NAMES.map(n=>Object.keys(header).find(k=>header[k].value.trim()===n));
 if(columns.some(k=>!k))throw Error('الأعمدة المطلوبة: '+NAMES.join('، ')+'. استخدم النموذج المرفق.');
 const excel1904=['1','true'].includes(els(book,'workbookPr')[0]?.getAttribute('date1904'));
 const result=[],errors=[],seen=new Set();
 for(const row of rows.slice(h+1)){
  const parsed=parse(row),cells=columns.map(k=>parsed[k]??{value:''});
  if(cells.every(c=>!c.formula&&!c.value.trim()))continue;
  const line=row.getAttribute('r')||rows.indexOf(row)+1;
  try{
   if(cells.some(x=>x.formula))throw Error('لا تُقبل الصيغ في الأعمدة المطلوبة. الصق القيم فقط.');
   const record=validateRecord(...cells.map(x=>x.value),excel1904);
   const key=[record.t.id,record.student,record.date.iso].join('\u001f');
   if(seen.has(key))throw Error('هذا الصف مكرر.');
   seen.add(key);result.push(record);
  }catch(e){errors.push('الصف '+line+': '+e.message)}
 }
 if(result.length+errors.length>MAX_ROWS)throw Error('الحد الأقصى '+MAX_ROWS+' إجازة في الدفعة الواحدة.');
 if(!result.length&&!errors.length)throw Error('لم تُدرج بيانات الطلاب تحت العناوين.');
 return {result,errors}
}
function xmlSheet(rows,widths){
 const ref='ABCDEFGHIJKLMNOPQRSTUVWXYZ';const cells=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>'<c r="'+ref[j]+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>').join('')+'</row>').join('');
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0" rightToLeft="1"/></sheetViews><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+cells+'</sheetData></worksheet>'
}
async function sheetTemplate(){
 const z=new JSZip(),R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',P='http://schemas.openxmlformats.org/package/2006/relationships';
 z.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
 z.file('_rels/.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="'+P+'"><Relationship Id="rId1" Type="'+R+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+R+'/worksheet" Target="worksheets/sheet2.xml"/></Relationships>');
 z.file('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+R+'"><sheets><sheet name="الطلاب" sheetId="1" r:id="rId1"/><sheet name="دليل الرموز" sheetId="2" r:id="rId2"/></sheets></workbook>');
 z.file('xl/worksheets/sheet1.xml',xmlSheet([NAMES],[17,38,23]));
 z.file('xl/worksheets/sheet2.xml',xmlSheet([['رمز الإجازة','الإجازة','حالة الإصدار'],...[...state.templates.values()].map(t=>[t.id,t.label,t.blocked?'موقوف للمراجعة':'متاح'])],[17,54,26]));
 download(await z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'نموذج دفعة الإجازات.xlsx')
}
async function exportPdf(rows){if(state.busy||!rows.length)return;
 state.busy=true; syncSingle();$('batch-export').disabled=true;
 try{
  const pdf=new window.jspdf.jsPDF({unit:'pt',format:[595,842],compress:true});
  for(let i=0;i<rows.length;i++){
   status('جارٍ تجهيز الإجازة '+(i+1)+' من '+rows.length+'…');
   const c=await makeCanvas(rows[i],2);
   if(i)pdf.addPage([595,842]);
   pdf.addImage(c.toDataURL('image/jpeg',.94),'JPEG',0,0,595,842);c.width=0;c.height=0;
  }
  const label=rows.length===1?'إجازة - '+rows[0].student:'إجازات بر الوالدين - '+rows.length+' وثيقة';
  download(pdf.output('blob'),label+'.pdf');status('تم تجهيز '+rows.length+' إجازة للتنزيل.');
 }catch(e){status(e.message||'تعذر التصدير.',true)}
 finally{state.busy=false;syncSingle();$('batch-export').disabled=!state.rows.length;}
}
$('pack').addEventListener('change',async e=>{
 const f=e.target.files[0];e.target.value='';if(!f||state.busy)return;
 status('جارٍ التحقق من الحزمة الخاصة…');
 try{
  if(f.size>24*1024*1024)throw Error('الحزمة أكبر من الحد المسموح.');
  const bytes=await f.arrayBuffer(),pack=await loadPack(bytes);let saved=true;
  try{await vault('put',bytes)}catch{saved=false}
  setPack(pack);status(saved?'تمت إضافة القوالب الستة عشر إلى هذا المتصفح.':'فُتحت القوالب لهذه الجلسة فقط لتعذر حفظ الخزانة.');
 }catch(err){status(err.message||'تعذر فتح الحزمة.',true)}
});
$('forget').addEventListener('click',async ()=>{if(state.busy||!confirm('تزيل حزمة القوالب والتصديقات من هذا المتصفح؟'))return;try{await vault('delete');setPack(new Map());status('أزيلت الحزمة من الجهاز.')}catch{status('تعذّر حذف الحزمة.',true)}});
$('calendar').addEventListener('change',()=>{
 const h=$('calendar').value==='h';$('greg-field').hidden=h;$('hijri-field').hidden=!h;
 $('date').required=!h;$('hijri-date').required=h;syncSingle();
});
for(const id of ['template','student','date','hijri-date'])$(id).addEventListener('input',syncSingle);
$('single').addEventListener('submit',async e=>{e.preventDefault();try{await preview(single())}catch(err){status(err.message,true)}});
$('export-single').addEventListener('click',()=>{try{exportPdf([single()])}catch(err){status(err.message,true)}});
$('sample').addEventListener('click',()=>sheetTemplate().catch(e=>status(e.message,true)));
$('sheet').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f||state.busy)return;emptyBatch();status('أتحقق من صفوف إكسل قبل الإصدار…');
 try{const {result,errors}=await readSheet(f);
  $('batch-errors').replaceChildren(...errors.map(s=>mk('li',s)));$('batch-errors').hidden=!errors.length;
  if(errors.length){$('batch-result').textContent='لم يُصدّر شيء؛ صحّح الصفوف المحددة وأعد رفع الملف.';status('تعذّر اعتماد الدفعة بسبب '+errors.length+' صف غير صالح.',true);return;}
  state.rows=result;$('batch-result').textContent='دفعة جاهزة: '+result.length+' إجازة.';
  $('batch-table-wrap').hidden=false;
  $('batch-table').replaceChildren(...result.map(r=>{const row=mk('tr');row.append(mk('td',r.student),mk('td',r.t.label),mk('td',r.date.day+' '+r.date.hijri+'هـ · '+r.date.greg+'م'));return row}));
  $('batch-preview').disabled=false;$('batch-export').disabled=false;
  status('راجعت صفوف الدفعة. يمكنك معاينة البيانات أو تصديرها.');
  if($('auto-export').checked)await exportPdf(result.slice());
 }catch(err){status(err.message,true)}
});
$('batch-preview').addEventListener('click',()=>{if(state.rows.length)preview(state.rows[0]).catch(e=>status(e.message,true))});
$('batch-export').addEventListener('click',()=>exportPdf(state.rows.slice()));
$('date').value=new Intl.DateTimeFormat('sv-SE-u-ca-gregory',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
syncSingle();
vault('get').then(async b=>{if(b){setPack(await loadPack(b));status('قوالب الإجازات محفوظة في هذا الجهاز.')}else status('استورد حزمة القوالب الخاصة لبدء الإصدار.')}).catch(()=>status('استورد الحزمة للاستخدام في هذه الجلسة.'));
})();
