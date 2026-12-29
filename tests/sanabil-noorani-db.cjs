'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{PGlite}=require('@electric-sql/pglite');
const source=fs.readdirSync('supabase/migrations').find(x=>x.endsWith('_noorani_curriculum.sql'));
const teacher='11111111-1111-1111-1111-111111111111',second='22222222-2222-2222-2222-222222222222',manager='33333333-3333-3333-3333-333333333333';
(async()=>{
const db=new PGlite();
await db.exec(`
create role anon; create role authenticated; create schema private; create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('noor.actor',true),'')::uuid$$;
create type public.app_role as enum ('admin','manager','supervisor','teacher');
create table public.complexes(id text primary key,org_id text,active boolean);
insert into public.complexes values('m','o',true),('m2','o2',true);
create table public.circles(id text primary key,org_id text,complex_id text,name text,circle_type text,active boolean);
create table public.students(id text primary key,org_id text,complex_id text,circle_id text,teacher_id text,full_name text,active boolean);
insert into public.circles values('n','o','m','حلقة النورانية الأولى','حلقة حفظ',true),('n3','o','m','النورانية الثالثة','حلقة حفظ',true),('n2','o2','m2','حلقة النورانية الثانية','حلقة حفظ',true),('q','o','m','حلقة التلقين','حلقات التلقين',true);
insert into public.students values('s','o','m','n','t','طالب أول',true),('peer','o','m','n','other-t','طالب زميل',true),('z','o2','m2','n2','other-t','طالب خارجي',true);
create function private.active_user() returns boolean language sql stable as $$select (select auth.uid()) is not null$$;
create function private.can_access(text,text,text,public.app_role[]) returns boolean language sql stable as $$
 select (auth.uid()='${teacher}'::uuid and $1='o' and 'teacher'::public.app_role=any($4))
 or (auth.uid()='${second}'::uuid and $1='o2' and 'teacher'::public.app_role=any($4))
 or (auth.uid()='${manager}'::uuid and $1='o' and 'supervisor'::public.app_role=any($4))
$$;
create function private.current_teacher_id_for_circle(text,text,text) returns text language sql stable as $$
 select case when auth.uid()='${teacher}'::uuid and $3 in ('n','q') then 't' when auth.uid()='${second}'::uuid and $3='n2' then 'other-t' end
$$;
create function private.can_manage_complex_plan_default(text,text) returns boolean language sql stable as $$
select auth.uid()='${manager}'::uuid and $1='o' and $2='m' $$;
create function public.circle_session_access(text,date) returns jsonb language sql stable as $$
 select jsonb_build_object('allowed',$2=current_date)
$$;`);
await db.exec(fs.readFileSync('supabase/migrations/'+source,'utf8'));
const q=async (sql,params=[])=>Object.values((await db.query(sql,params)).rows[0]||{})[0];
const actor=async a=>{await db.exec('reset role');await db.query("select set_config('noor.actor',$1,false)",[a]);await db.exec('set role authenticated')};
const workspace=async(c='n')=>q("select public.get_noorani_workspace($1,current_date)",[c]);
await actor(teacher);
let w=await workspace();
assert.deepEqual(w.plan,{good:1,very_good:2,excellent:4,middle:5,final:7,revision:0});
assert.deepEqual(w.students.map(x=>x.id),['s']);
await assert.rejects(workspace('n2'),{code:'42501'});await assert.rejects(workspace('q'),{code:'42501'});
await assert.rejects(q("select public.save_noorani_position('n','peer','good',3,0)"),{code:'42501'});
await assert.rejects(q("select public.save_noorani_position('n','s','good',17,0)"),{code:'22023'});
assert.equal(Number(await q("select public.save_noorani_position('n','s','excellent',10,0)")),1);
await assert.rejects(q("select public.save_noorani_recitation('n','s',current_date,10,4,'lessons',10,'good',0,0,1)"),{code:'22023'});
await assert.rejects(q("select public.save_noorani_recitation('n','s',current_date-1,10,4,'pages',7,'good',0,0,1)"),{code:'42501'});
assert.equal(Number(await q("select public.save_noorani_recitation('n','s',current_date,10,4,'pages',7,'good',0,0,1)")),1);
assert.deepEqual((await workspace()).students[0].daily,{lesson:10,target:4,lines:4,unit:'pages',count:7,rating:'good',revision:1});
assert.equal((await q("select public.save_noorani_circle_plan('n',0,1,2,6,4,8)")).revision,1);
await assert.rejects(q("select public.save_noorani_circle_plan('n',0,1,2,6,4,8)"),{code:'40001'});
await q("select public.save_noorani_position('n','s','very_good',11,1)");
await q("select public.save_noorani_recitation('n','s',current_date,10,3,'lessons',2,'very_good',1,1,2)");
w=await workspace();assert.equal(w.students[0].lesson,11);assert.equal(w.students[0].daily.target,4);assert.equal(w.students[0].daily.unit,'lessons');assert.equal(w.students[0].daily.count,2);
await assert.rejects(q("select public.save_noorani_recitation('n','s',current_date,10,3,'lessons',2,'very_good',1,1,2)"),{code:'40001'});
await assert.rejects(q("select * from private.noorani_daily_recitation"),{code:'42501'});
await actor(second);assert.equal((await workspace('n2')).plan.excellent,4);await assert.rejects(workspace('n'),{code:'42501'});
await actor(manager);assert.equal((await workspace()).students.length,2);
const upgrade=fs.readdirSync('supabase/migrations').find(x=>x.endsWith('_noorani_talaqqin_defaults.sql'));
await db.exec('reset role');await db.exec(fs.readFileSync('supabase/migrations/'+upgrade,'utf8'));
await actor(manager);
assert.equal((await q("select public.get_noorani_complex_plan('n')")).source,'general');
const newPlan=await q("select public.save_noorani_complex_plan('n',0,2,3,6,5,9)");
assert.equal(newPlan.revision,-1);
assert.equal((await workspace('n3')).plan.source,'complex');
assert.equal((await workspace()).plan.source,'circle'); // old circle plan wins.
await actor(teacher);
await assert.rejects(q("select public.get_noorani_complex_plan('n')"),{code:'42501'});
assert.equal((await q("select public.reset_noorani_circle_plan('n',1)")).source,'complex');
const custom=await q("select public.save_noorani_circle_plan('n',-1,2,4,8,6,9)");
assert.equal(custom.source,'circle');
await assert.rejects(workspace('n3'),{code:'42501'});
await q("select public.save_noorani_student_settings('n','s','good',15,2,11,'lessons',3)");
const student=(await workspace()).students[0];
assert.equal(student.linesOverride,11);assert.equal(student.reviewAmount,3);assert.equal(student.lesson,15);
assert.equal(student.daily.target,4); // old recitation stays intact.
await assert.rejects(q("select public.save_noorani_student_settings('n','peer','good',6,0,3,'pages',2)"),{code:'42501'});
await actor(second);assert.equal((await workspace('n2')).plan.source,'general');
await db.exec('reset role; set role anon');
await assert.rejects(workspace('n'),{code:'42501'});
await db.close();console.log('PASS: Noorani database defaults, teacher and supervisor scope, other-circle isolation, persistence, invalid inputs, revisions, date locks, inheritance and student overrides.');
})().catch(e=>{console.error(e);process.exitCode=1});
