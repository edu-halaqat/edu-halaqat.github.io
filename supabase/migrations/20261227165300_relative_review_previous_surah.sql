begin;
create function private.previous_surah_review_pages(p_student text,p_day date,p_amount integer)
returns table(start_index integer,end_index integer,actual_amount integer,segments jsonb)
language sql stable security invoker set search_path='' as $fn$
with m as (
 select id,direction,start_date,start_ref from public.plans
 where student_id=p_student and type='memorization' and status='active' and start_date<=p_day
 order by updated_at desc,id limit 1
), old as (
 select m.*,coalesce(d.carry_from,d.target_from,m.start_ref) as ref
 from m left join public.plan_days d on d.plan_id=m.id and d.student_id=p_student and d.date_key=p_day
 where exists (
  select 1 from public.plan_days h join public.plans hp on hp.id=h.plan_id
  where h.student_id=p_student and hp.student_id=p_student and hp.type='memorization'
  and h.date_key<p_day and h.status='completed' and h.completed_amount>0)
), pp as (
 select a.page_no,min(a.ayah_index) lo,max(a.ayah_index) hi
 from old cross join public.quran_ayahs a
 where (old.ref->>'surahNo') ~ '^[0-9]{1,3}$'
 and a.surah_no=(old.ref->>'surahNo')::integer + case when old.direction='toward_fatiha' then 1 else -1 end
 group by a.page_no
 order by a.page_no desc
 limit greatest(0,least(coalesce(p_amount,0),604))
), chosen as (
 select min(lo) lo,max(hi) hi,count(*)::integer qty from pp having count(*)>0
)
select lo,hi,qty,private.quran_range_segments(lo,hi) from chosen;
$fn$;
revoke all on function private.previous_surah_review_pages(text,date,integer) from public,anon,authenticated;

-- Keep the released calculation for all non-page units, including completed lessons.
-- Replace only the output of the pages branch at the shared planning entry point.
do $patch$
declare f text;
begin
 select pg_get_functiondef('private.memorized_recent_window(text,date,public.plan_unit,integer)'::regprocedure) into f;
 if strpos(f,'HAVING p_unit::text<>''lessons''')=0 or
    strpos(f,'private.previous_recitation_lessons')=0 then
  raise exception 'The released prior lesson planner is required';
 end if;
 f:=replace(f,'HAVING p_unit::text<>''lessons''','HAVING p_unit::text not in (''lessons'',''pages'')');
 f:=replace(f,'WHERE p_unit::text=''lessons'';',
 'WHERE p_unit::text=''lessons''
 UNION ALL SELECT * FROM private.previous_surah_review_pages(p_student,p_date,p_amount) WHERE p_unit::text=''pages'';');
 if strpos(f,'FROM private.previous_surah_review_pages')=0 then
  raise exception 'Unexpected reviewed planner definition';
 end if;
 execute f;
end;
$patch$;
commit;
