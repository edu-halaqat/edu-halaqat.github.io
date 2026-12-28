const fs=require('node:fs'), vm=require('node:vm'), a=require('node:assert/strict');
const js=fs.readFileSync('sanabil-live-v12.js','utf8');
const h=vm.runInNewContext(js.slice(js.indexOf('function resolvePlanStudentTeacher'),js.indexOf('async function plansPage('))+';resolvePlanStudentTeacher');
const scope={circles:[{id:'circle',complex_id:'site',org_id:'org'}],teachers:[
{id:'primary',user_id:'main',complex_id:'site',org_id:'org',active:true,circle_id:'circle'},
{id:'secondary',user_id:'actor',complex_id:'site',org_id:'org',active:true,circle_id:'elsewhere'},
{id:'inactive',user_id:'inactive-user',complex_id:'site',org_id:'org',active:false,circle_id:'circle'},
{id:'external',user_id:'external-user',complex_id:'other',org_id:'other',active:true,circle_id:'circle'}
],circleTeachers:[{circle_id:'circle',teacher_id:'primary',is_primary:true},{circle_id:'circle',teacher_id:'secondary',active:true},{circle_id:'circle',teacher_id:'external',active:true}]};
const s={id:'student',circle_id:'circle',teacher_id:'primary'};
a.equal(h(s,scope,'actor',true).teacher_id,'secondary');
a.equal(h(s,scope,'main',true).teacher_id,'primary');
a.equal(h(s,scope,'inactive-user',true),s);
a.equal(h(s,scope,'external-user',true),s);
a.equal(h(s,scope,'supervisor',false).teacher_id,'primary');
a.equal(h({...s,teacher_id:null},scope,'actor',true).teacher_id,'secondary');
a.equal(s.teacher_id,'primary','No saved roster mutation');
const page=js.slice(js.indexOf('async function plansPage('));
a.match(page,/\.map\(s=>resolvePlanStudentTeacher\(s,scope,actorId,teacherOnly\)\)/);
a.match(page,/p_teacher_id:student.teacher_id/);
console.log('PASS: teacher plan entry resolver preserves owner, uses active secondary assignment, refuses inactive and cross-scope fallback');
