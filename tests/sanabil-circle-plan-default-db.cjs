'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{PGlite}=require('@electric-sql/pglite');
const m=fs.readdirSync('supabase/migrations').find(x=>x.endsWith('_circle_plan_defaults.sql'));
const manager='11111111-1111-1111-1111-111111111111';
const teacher='22222222-2222-2222-2222-222222222222';
const other='33333333-3333-3333-3333-333333333333';
const supervisor='44444444-4444-4444-4444-444444444444';
(async()=>{
const db=new PGlite();
await db.exec(`
create role anon;create role authenticated;create schema private;create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('plan.actor',true),'')::uuid$$;
create type public.app_role as enum('admin','manager','supervisor','teacher');
create table public.complexes(id text primary key,org_id text,active boolean);
create table public.circles(id text primary key,org_id text,complex_id text,name text,active boolean,circle_type text);
create table public.students(id text primary key,org_id text,complex_id text,circle_id text,active boolean);
create table public.plans(id text,student_id text,status text);
create table public.audit_logs(org_id text,action text,actor_uid uuid,entity_table text,entity_id text,details jsonb);
create table public.memberships(user_id uuid,active boolean,role public.app_role,org_id text,complex_id text,circle_id text);
insert into public.complexes values('a','o',true),('b','p',true);
insert into public.circles values
 ('c','o','a','حلقة القرآن',true,'حلقة حفظ'),
 ('d','o','a','حلقة ثانية',true,'حلقة حفظ'),
 ('z','p','b','حلقة خارجية',true,'حلقة حفظ'),
 ('t','o','a','نور البيان',true,'حلقات التلقين'),
 ('n','o','a','حلقة النورانية الأولى',true,'حلقة حفظ');
insert into public.students values('s','o','a','c',true),('active','o','a','c',true),('s2','o','a','d',true),('q','p','b','z',true),('n2','o','a','n',true);
insert into public.plans values('existing','active','active');
insert into public.memberships values('${manager}',true,'manager','o',null,null),
 ('${teacher}',true,'teacher','o','a','c'),('${other}',true,'teacher','p','b','z'),('${supervisor}',true,'supervisor','o','a','c');
create function private.active_user() returns boolean language sql stable as $$select auth.uid() is not null$$;
create function private.can_access(p_org text,p_complex text,p_circle text,p_roles public.app_role[]) returns boolean language sql stable as $$
 SELECT EXISTS(SELECT FROM public.memberships m WHERE m.user_id=auth.uid() AND m.active AND m.role=any(p_roles) AND m.org_id=p_org AND
  (m.complex_id IS NULL OR m.complex_id=p_complex) AND (m.circle_id IS NULL OR m.circle_id=p_circle))
$$;
create function private.current_teacher_id_for_circle(text,text,text) returns text language sql stable as $$
 SELECT case when private.can_access($1,$2,$3,array['teacher']::public.app_role[]) then 'teacher-'||$3 end
$$;
create function private.can_teacher_edit_daily_plan(text,text,text) returns boolean language sql stable as $$
 SELECT private.current_teacher_id_for_circle($1,$2,$3) IS NOT NULL
$$;
create function public.save_student_program_bundle_atomic(text,text,date,smallint[],text,text,text,jsonb) returns jsonb language sql as $$select $8$$;
`);
await db.exec(fs.readFileSync('supabase/migrations/20261223153000_complex_plan_defaults.sql','utf8'));
await db.exec(fs.readFileSync('supabase/migrations/'+m,'utf8'));
const q=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0]||{})[0];
const actor=async who=>{await db.exec('reset role');await db.query("select set_config('plan.actor',$1,false)",[who]);await db.exec('set role authenticated')};
const config=(name,amount)=>JSON.stringify({name,memorization:{unit:'lines',amount,direction:'toward_nas'},recent:null,major:null,reviewPolicy:'confidential'});
const read=(circle,manage=false)=>q('select public.get_circle_plan_default($1,$2)',[circle,manage]);
const apply=(s,rev,scope,teacherId='teacher-c')=>q("select public.apply_circle_plan_default($1,$2,current_date,'{5,6}',1,1,$3,null,null,$4)",[s,teacherId,rev,scope]);
await actor(manager);
await q("select public.set_complex_plan_default('a',0,'approve',$1)",[config('خطة المجمع',4)]);
assert.equal((await read('c')).scopeToken,'complex:a');
assert.equal((await read('c',true)).inherits,'خطة المجمع');
assert.equal((await read('c')).approved.reviewPolicy,undefined);
await assert.rejects(read('t'),{code:'42501'});
await assert.rejects(read('n'),{code:'42501'});
await actor(supervisor);
await assert.rejects(q("select public.set_complex_plan_default('a',1,'approve',$1)",[config('محظور',4)]),{code:'42501'});
await assert.rejects(read('d'),{code:'42501'});
await q("select public.set_circle_plan_default('c',0,'approve',$1)",[config('خطة الحلقة',2)]);
await q("select public.set_circle_plan_default('c',1,'draft',$1)",[config('مسودة جديدة',5)]);
assert.equal((await read('c')).scopeToken,'circle:c');
assert.equal((await read('c')).approved.name,'خطة الحلقة');
assert.equal((await read('c',true)).draft.name,'مسودة جديدة');
await assert.rejects(q("select public.set_circle_plan_default('c',0,'approve',$1)",[config('قديم',3)]),{code:'40001'});
await actor(teacher);
await assert.rejects(read('c',true),{code:'42501'});
await assert.rejects(read('z'),{code:'42501'});
await assert.rejects(q("select public.set_circle_plan_default('c',2,'approve',$1)",[config('محظور',3)]),{code:'42501'});
assert.equal((await apply('s',1,'circle:c'))[0].dailyAmount,2);
assert.equal((await apply('s',1,'circle:c'))[0].methodologyMeta.source,'circle_default');
await assert.rejects(apply('s',1,'complex:a'),{code:'40001'});
await assert.rejects(apply('active',1,'circle:c'),{code:'23505'});
await assert.rejects(apply('s',1,'circle:c','teacher-z'),{code:'42501'});
await assert.rejects(q("select public.apply_complex_plan_default('s','teacher-c',current_date,'{5,6}',1,1,1,null,null)"),{code:'40001'});
await actor(manager);
assert.equal((await read('d')).scopeToken,'complex:a');
assert.equal((await apply('s2',1,'complex:a','teacher-d'))[0].dailyAmount,4);
await q("select public.set_circle_plan_default('c',2,'disable',null)");
assert.equal((await read('c')).scopeToken,'complex:a');
assert.equal((await read('c')).approved.memorization.amount,4);
await db.exec('reset role;set role anon');
await assert.rejects(read('c'),{code:'42501'});
await db.close();
console.log('PASS: circle precedence, complex fallback, independent revisions, legacy bypass blocked, teacher/manager scope, Quran-only and active-plan protection');
})().catch(e=>{console.error(e);process.exitCode=1});
