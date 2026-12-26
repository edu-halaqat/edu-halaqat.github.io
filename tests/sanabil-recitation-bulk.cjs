'use strict';
const {JSDOM}=require('jsdom'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync('sanabil-live-v12.js','utf8');
const editor=source.slice(source.indexOf('async function openRecitationTrackEditor('),source.indexOf('async function outcomesPage('));
async function run(){
 const window=new JSDOM('<!doctype html><main></main><dialog><div></div></dialog>',{runScripts:'outside-only'}).window;
 const document=window.document,calls=[],root=document.querySelector('main'),panel=document.querySelector('dialog div');
 const types={memorization:{label:'الحفظ',enabled:true},recentReview:{label:'الصغرى',enabled:false},review:{label:'الكبرى',enabled:true}};
 const targets={allAllowed:true,circles:[{id:'a',name:'الأولى'},{id:'b',name:'الثانية'}]};
 Object.assign(window,{
  recitationTrackDefaults:types,recitationTrackSettings:(x)=>x||types,
  rpcDirect:async(name,args)=>{calls.push([name,args]);return name==='get_day_types_guarded'?{recitationTracks:types}:name==='get_recitation_track_targets_guarded'?targets:{appliedCount:2};},
  rpc:async()=>null,modal:()=>panel,esc:String,
  select:(label,name,opts,value)=>'<label>'+label+'<select name="'+name+'">'+opts.map(x=>'<option value="'+x.id+'" '+(value===x.id?'selected':'')+'>'+x.name+'</option>').join('')+'</select></label>',
  field:(label,k,type,value,extra)=>'<label>'+label+'<input name="'+k+'" value="'+value+'" '+extra+'></label>',
  val:(form,key)=>form.elements[key].value,
  msg:(r,text)=>{r.textContent=text;},submit:(f,fn)=>{f.invoke=fn;}
 });
 document.querySelector('dialog').close=()=>{};
 window.eval(editor+'\nwindow.openEditor=openRecitationTrackEditor');
 await window.openEditor(root,'a','2027-01-02');
 const f=panel.querySelector('form');
 assert.equal(f.elements.scope.value,'single');
 await f.invoke();assert.equal(calls.at(-1)[0],'set_circle_recitation_tracks_guarded');
 f.elements.scope.value='all';f.elements.scope.dispatchEvent(new window.Event('change'));
 assert.equal(f.querySelector('[data-track-mode]').hidden,false);
 assert.equal(f.elements.bulkMode.value,'names');assert.equal(f.querySelector('[data-track-activation]').hidden,true);
 f.elements.recentReviewLabel.value='جنب الدرس';
 await f.invoke();
 const [rpc,args]=calls.at(-1);assert.equal(rpc,'set_circle_recitation_tracks_bulk_guarded');
 assert.equal(args.p_scope,'all');assert.equal(args.p_names_only,true);assert.equal(args.p_tracks.recentReview.label,'جنب الدرس');
 assert.match(root.textContent,/2/);
 f.elements.scope.value='selected';f.elements.scope.dispatchEvent(new window.Event('change'));
 f.querySelector('[value="a"][name="targetCircle"]').checked=false;
 await assert.rejects(()=>f.invoke(),/اختر حلقة واحدة/);
 f.querySelector('[value="b"][name="targetCircle"]').checked=true;
 f.elements.bulkMode.value='full';f.elements.bulkMode.dispatchEvent(new window.Event('change'));
 assert.equal(f.querySelector('[data-track-activation]').hidden,false);
 await f.invoke();assert.equal(calls.at(-1)[1].p_names_only,false);
 assert.equal(JSON.stringify(calls.at(-1)[1].p_circle_ids),'["b"]');
 targets.allAllowed=false;await window.openEditor(root,'a','2027-01-02');
 assert(!panel.querySelector('[name="scope"] option[value="all"]'));
 window.close();console.log('PASS: single, whole complex and selected editor modes; names-only default and guarded scope.');
}
run().catch(err=>{console.error(err);process.exitCode=1});
