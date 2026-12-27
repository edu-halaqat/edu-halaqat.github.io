const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {PGlite}=require(process.env.PGLITE_PACKAGE||'@electric-sql/pglite');
(async()=>{
 const db=new PGlite();
 await db.exec(`
 create schema private;
 create role anon;
 create role authenticated;
 create type public.plan_unit as enum ('pages','ayahs','surahs','lessons');
 create table public.plans(id text,student_id text,type text,status text,direction text,start_date date,start_ref jsonb,updated_at timestamp);
 create table public.plan_days(plan_id text,student_id text,date_key date,carry_from jsonb,target_from jsonb,status text,completed_amount integer);
 create table public.quran_ayahs(surah_no integer,page_no integer,ayah_index integer);
 create function private.quran_range_segments(integer,integer) returns jsonb language sql as 'select jsonb_build_array($1,$2);';
 create function private.previous_recitation_lessons(text,date,integer) returns table(start_index integer,end_index integer,actual_amount integer,segments jsonb) language sql as 'select 11,12,1,''[]''::jsonb;';
 create function private.memorized_recent_window(p_student text,p_date date,p_unit public.plan_unit,p_amount integer) returns table(start_index integer,end_index integer,actual_amount integer,segments jsonb) language sql as $body$
 SELECT min(g),max(g),count(*)::integer,'[]'::jsonb FROM generate_series(20,21) g HAVING p_unit::text<>'lessons'
 UNION ALL SELECT * FROM private.previous_recitation_lessons(p_student,p_date,p_amount) WHERE p_unit::text='lessons';
 $body$;
 insert into public.quran_ayahs values(2,8,20),(2,8,21),(2,9,22),(2,10,23),(3,10,30),(4,11,40),(4,12,41),(4,13,42),(4,14,43),(4,15,44),(4,16,45),(5,16,50);
 insert into public.plans values('a','old','memorization','active','toward_nas','2026-12-03','{"surahNo":2}',now()),('b','reverse','memorization','active','toward_fatiha','2026-12-03','{"surahNo":3}',now()),('c','new','memorization','active','toward_nas','2026-12-23','{"surahNo":3}',now());
 insert into public.plan_days values ('a','old','2026-12-23',null,'{"surahNo":3}','planned',0),('a','old','2026-12-21',null,'{"surahNo":2}','completed',1),('b','reverse','2026-12-22',null,'{"surahNo":4}','completed',1);
 `);
 await db.exec(fs.readFileSync(path.join(__dirname,'../supabase/migrations/20261227165300_relative_review_previous_surah.sql'),'utf8'));
 const actual = async(student, unit, n, date='2026-12-23')=>(await db.query('select start_index,end_index,actual_amount from private.memorized_recent_window($1,$2,$3,$4)',[student,date,unit,n])).rows.map(x=>Object.values(x));
 assert.deepEqual(await actual('old','pages',5),[[20,23,3]]);
 assert.deepEqual(await actual('old','pages',2),[[22,23,2]]);
 assert.deepEqual(await actual('reverse','pages',5),[[41,45,5]]);
 assert.deepEqual(await actual('new','pages',5),[]);
 assert.deepEqual(await actual('new','pages',5,'2026-12-24'),[]);
 assert.deepEqual(await actual('old','lessons',5),[[11,12,1]]);
 assert.deepEqual(await actual('old','ayahs',5),[[20,21,2]]);
 assert.deepEqual(await actual('other','pages',5),[]);
 const denied=await db.query("select has_function_privilege('authenticated','private.previous_surah_review_pages(text,date,integer)','EXECUTE') allowed");
 assert.equal(denied.rows[0].allowed,false);
 await db.close();
 console.log('PASS: 9 course-window cases on the planner entry point, including no direct authenticated helper access.');
})().catch(e=>{console.error(e);process.exitCode=1});
