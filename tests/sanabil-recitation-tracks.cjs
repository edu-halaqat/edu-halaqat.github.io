'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const live=fs.readFileSync('sanabil-live-v12.js','utf8'),quick=fs.readFileSync('sanabil-quick-outcomes.js','utf8');
const index=fs.readFileSync('index.html','utf8');
const body=live.slice(live.indexOf('const recitationTrackDefaults='),live.indexOf('async function openRecitationTrackEditor'));
const ctx={
 metricEmpty:()=>({errors:0,doubts:0,tajweed:0}),
 normalizedMetrics:x=>JSON.parse(JSON.stringify(x))
};
const {settings,mask,metrics}=vm.runInNewContext(body+';({settings:recitationTrackSettings,mask:applyRecitationTracks,metrics:recitationOutcomeMetrics})',ctx);
const plan={planId:'x'}, student={memorization:plan,recentReview:{...plan,unit:'lessons'},reviews:[{planName:'ورد ١'},{planName:'ورد ٢'}]};
const all=mask(student,null);assert.equal(all.memorization.trackLabel,'الحفظ الجديد');assert.equal(all.reviews.length,2);
const cfg={memorization:{label:'الدرس',enabled:false}, recentReview:{label:'جنب الدرس',enabled:true},review:{label:'المراجعة',enabled:true}};
const item=mask(student,cfg);
assert.equal(item.memorization,null);assert.equal(student.memorization.planId,'x','source data not overwritten');
assert.equal(item.recentReview.trackLabel,'جنب الدرس');assert.equal(item.recentReview.unit,'lessons');
assert.equal(item.reviews[0].planName,'المراجعة · ورد ١');
assert.equal(settings().review.enabled,true,'legacy days preserve all recitation tracks');
assert.equal(metrics(item,{memorization:{errors:9},recentReview:{errors:2},review:{},reviewPlans:{}}).memorization.errors,0);
assert.equal(metrics(item,{memorization:{errors:9},recentReview:{errors:2},review:{},reviewPlans:{}}).recentReview.errors,2);
assert(quick.includes('student.recentReview.trackLabel'));assert(quick.includes('student.memorization.trackLabel'));
assert(live.includes("role=>['admin','manager','supervisor'].includes(role)"));
assert(live.includes("rpcDirect('set_circle_recitation_tracks_guarded'"));
assert(live.includes("activeKind(s.studentId)==='study'?applyRecitationTracks"));
assert(live.includes("{id:'lessons',name:'درس (آخر الدروس المكتملة)'}"));
assert(index.includes('20261223-complex-plan2-arkan2'),'installed apps receive the revision');
const files=fs.readdirSync('supabase/migrations').filter(f=>f.endsWith('daily_recitation_tracks_and_prior_lessons.sql'));
assert.equal(files.length,1);const sql=fs.readFileSync('supabase/migrations/'+files[0],'utf8');
assert(sql.includes("and d.date_key<p_date and d.status='completed'"));
assert(sql.includes("check (unit::text <> 'lessons' or type = 'recent_review')"));
assert(sql.includes("case when v_plan.unit::text='lessons' then 1 else 60 end"),'lesson forecast remains bounded');
assert(sql.includes('pg_advisory_xact_lock_shared')&&sql.includes('pg_advisory_xact_lock('),'setting and outcome writes are serialized');
console.log('PASS: daily names, disabled tracks and metrics, separate tests, bounded prior lessons, role and cache wiring');
