-- A distinct recitation unit. Existing plan calculations keep their current units.
alter type public.plan_unit add value if not exists 'lessons';
alter table public.plans add constraint sanabil_lessons_only_recent_review
  check (unit::text <> 'lessons' or type = 'recent_review') not valid;

create table private.circle_recitation_day (
  circle_id text not null references public.circles(id) on delete cascade,
  date_key date not null,
  tracks jsonb not null,
  updated_by uuid not null,
  updated_at timestamptz not null default now(),
  primary key (circle_id,date_key)
);
alter table private.circle_recitation_day enable row level security;
revoke all on table private.circle_recitation_day from public, anon, authenticated;

create function private.recitation_tracks_for(p_circle_id text,p_date date)
returns jsonb language sql stable set search_path='' as $f$
select coalesce((select tracks from private.circle_recitation_day where circle_id=p_circle_id and date_key=p_date),
 '{"memorization":{"enabled":true,"label":"الحفظ الجديد"},"recentReview":{"enabled":true,"label":"المراجعة الصغرى"},"review":{"enabled":true,"label":"المراجعة الكبرى"}}'::jsonb);
$f$;
revoke all on function private.recitation_tracks_for(text,date) from public,anon,authenticated;

create function public.set_circle_recitation_tracks_guarded(p_circle_id text,p_date date,p_tracks jsonb)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare c public.circles%rowtype; k text; item jsonb; label text; before_tracks jsonb;
  next_tracks jsonb:='{}'; actor uuid:=(select auth.uid()); changes_enabled boolean:=false;
begin
 if actor is null or not coalesce(private.active_user(),false) then
    raise exception 'يلزم تسجيل الدخول بحساب نشط.' using errcode='42501';
 end if;
 select * into c from public.circles where id=p_circle_id and active;
 if not found or not coalesce(private.can_access(c.org_id,c.complex_id,c.id,
    array['admin','manager','supervisor']::public.app_role[]),false) then
    raise exception 'لا تملك صلاحية تعديل أركان التسميع لهذه الحلقة.' using errcode='42501';
 end if;
 if p_date is null or p_date<(now() at time zone 'Asia/Riyadh')::date then
    raise exception 'يمكن تعديل أركان اليوم أو الأيام المقبلة فقط.';
 end if;
 if jsonb_typeof(p_tracks) is distinct from 'object' or
    (p_tracks - array['memorization','recentReview','review']) <> '{}'::jsonb then
    raise exception 'أركان التسميع غير صالحة.';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('sanabil-recitation:'||p_circle_id||':'||p_date::text,0));
 before_tracks:=private.recitation_tracks_for(c.id,p_date);
 foreach k in array array['memorization','recentReview','review'] loop
   item:=p_tracks->k; label:=btrim(item->>'label');
   if jsonb_typeof(item) is distinct from 'object'
     or jsonb_typeof(item->'enabled') is distinct from 'boolean'
     or jsonb_typeof(item->'label') is distinct from 'string'
     or coalesce(char_length(label),0) not between 1 and 48 or label ~ '[[:cntrl:]]' then
     raise exception 'حدد حالة كل ركن واكتب له اسمًا بين حرف واحد و٤٨ حرفًا.';
   end if;
   changes_enabled:=changes_enabled or ((item->'enabled') is distinct from (before_tracks->k->'enabled'));
   next_tracks:=next_tracks||jsonb_build_object(k,jsonb_build_object('enabled',item->'enabled','label',label));
 end loop;
 if changes_enabled and exists(select 1 from public.outcomes o
      where o.circle_id=c.id and o.date_key=p_date) then
   raise exception 'رُصدت حصيلة في هذه الحلقة لهذا اليوم. يمكن تغيير الأسماء، أما التفعيل فيضبط قبل بدء الرصد.';
 end if;
 insert into private.circle_recitation_day(circle_id,date_key,tracks,updated_by)
 values(c.id,p_date,next_tracks,actor)
 on conflict(circle_id,date_key) do update set tracks=excluded.tracks, updated_by=excluded.updated_by, updated_at=now();
 return next_tracks;
end;$f$;
revoke all on function public.set_circle_recitation_tracks_guarded(text,date,jsonb) from public,anon,authenticated;
grant execute on function public.set_circle_recitation_tracks_guarded(text,date,jsonb) to authenticated;

create function private.previous_recitation_lessons(p_student text,p_date date,p_limit integer)
returns table(start_index integer,end_index integer,actual_amount integer,segments jsonb)
language sql stable set search_path='' as $f$
with picked as (
  select distinct on (d.date_key) d.id,d.date_key,d.target_from,d.target_to,d.carry_from,d.segments
  from public.plan_days d join public.plans p on p.id=d.plan_id
  where d.student_id=p_student and p.student_id=p_student and p.type='memorization'
    and p.status in ('active','completed','cancelled')
    and d.date_key<p_date and d.status='completed' and d.completed_amount>0
    and d.rating in ('ممتاز','جيد جدًا','جيد')
    and d.target_from is not null and d.target_to is not null
  order by d.date_key desc,d.updated_at desc nulls last,d.id desc limit greatest(1,least(coalesce(p_limit,1),45))
), bounds as (
  select d.*,
    coalesce(nullif((coalesce(d.carry_from,d.target_from))->>'ayahIndex','')::integer,a.ayah_index) aidx,
    coalesce(nullif(d.target_to->>'ayahIndex','')::integer,b.ayah_index) bidx
  from picked d
  left join public.quran_ayahs a on a.surah_no=(coalesce(d.carry_from,d.target_from)->>'surahNo')::integer
    and a.ayah_no=(coalesce(d.carry_from,d.target_from)->>'ayahNo')::integer
  left join public.quran_ayahs b on b.surah_no=(d.target_to->>'surahNo')::integer and b.ayah_no=(d.target_to->>'ayahNo')::integer
), valid as (
 select * from bounds where aidx is not null and bidx is not null
)
select min(least(aidx,bidx)),max(greatest(aidx,bidx)),count(*)::integer,
 coalesce((select jsonb_agg(s.value order by v.date_key,v.id,s.ordinality)
  from valid v cross join lateral jsonb_array_elements(
    case when v.carry_from is null and jsonb_typeof(v.segments)='array' and v.segments<>'[]'::jsonb then v.segments
     else private.quran_range_segments(v.aidx,v.bidx) end
  ) with ordinality s(value,ordinality)),'[]'::jsonb)
from valid;
$f$;
revoke all on function private.previous_recitation_lessons(text,date,integer) from public,anon,authenticated;

-- Apply checked, narrowly anchored changes to the live planner and guarded save path.
do $patch$
declare f text; entry record;
begin
 for entry in select * from (values
 ('public.get_day_types_guarded(text,date)', $a$ return jsonb_build_object($a$,
  $b$ return jsonb_build_object('recitationTracks',private.recitation_tracks_for(p_circle_id,p_date),$b$),
 ('private.memorized_recent_window(text,date,public.plan_unit,integer)', $a$p_unit) a$a$,
  $b$(case when p_unit::text='lessons' then 'ayahs'::public.plan_unit else p_unit end)) a$b$),
 ('private.memorized_recent_window(text,date,public.plan_unit,integer)', $a$CROSS JOIN private.memorized_review_ranges(p_student,p_date) r WHERE$a$,
  $b$CROSS JOIN private.memorized_review_ranges(p_student,p_date) r WHERE p_unit::text<>'lessons' AND$b$),
 ('private.memorized_recent_window(text,date,public.plan_unit,integer)', $a$FROM chosen;$a$,
  $b$FROM chosen HAVING p_unit::text<>'lessons'
UNION ALL SELECT * FROM private.previous_recitation_lessons(p_student,p_date,p_amount) WHERE p_unit::text='lessons';$b$),
 ('private.rebuild_recent_review_plan(text)', $a$not in('pages','ayahs','surahs')$a$, $b$not in('pages','ayahs','surahs','lessons')$b$),
 ('private.rebuild_recent_review_plan(text)',
  $a$least(v_plan.end_date,(now() AT TIME ZONE 'Asia/Riyadh')::date+60),interval '1 day') g$a$,
  $b$least(v_plan.end_date,(now() AT TIME ZONE 'Asia/Riyadh')::date+
       case when v_plan.unit::text='lessons' then 1 else 60 end),interval '1 day') g$b$),
 ('private.sync_recent_review_plan(text,text,date)', $a$  if v_recent.unit::text not in$a$,
  $b$  if v_recent.unit::text='lessons' then return private.rebuild_recent_review_plan(v_recent.id); end if;
  if v_recent.unit::text not in$b$),
 ('public.save_recent_review_plan(text,text,text,public.plan_unit,integer,date,date,smallint[],text)',
  $a$not in('pages','ayahs','surahs') then raise exception 'المراجعة الصغرى تكون بالصفحات أو الآيات أو السور فقط.'$a$,
  $b$not in('pages','ayahs','surahs','lessons') then raise exception 'اختر الصفحات أو الآيات أو السور أو الدروس للمراجعة الصغرى.'$b$),
 ('public.save_recent_review_plan(text,text,text,public.plan_unit,integer,date,date,smallint[],text)',
  $a$  select * into v_existing from public.plans where id=v_plan_id for update;$a$,
  $b$  select * into v_existing from public.plans where id=v_plan_id for update;
  if v_existing.id is not null and (v_existing.student_id,v_existing.org_id,v_existing.complex_id)
      is distinct from (v_student.id,v_student.org_id,v_student.complex_id) then
    raise exception 'هذه الخطة لا تخص الطالب ضمن النطاق المحدد.' using errcode='42501';
  end if;$b$),
 ('public.save_plan_bundle(text,text,date,date,smallint[],jsonb)',
  $a$v_type='recent_review' and coalesce(v_track->>'unit','') not in('pages','ayahs','surahs')$a$,
  $b$v_type='recent_review' and coalesce(v_track->>'unit','') not in('pages','ayahs','surahs','lessons')$b$),
 ('private.validate_complex_plan_template(jsonb,boolean,boolean,boolean)',
  $a$WHEN 'recent' THEN ARRAY['pages','ayahs','surahs']$a$,
  $b$WHEN 'recent' THEN ARRAY['pages','ayahs','surahs','lessons']$b$),
 ('public.get_daily_assignments(text,date)',
  $a$and not exists(select 1 from public.plan_days d where d.plan_id=p.id and d.date_key=p_date)$a$,
  $b$and not exists(select 1 from public.plan_days d where d.plan_id=p.id and d.date_key=p_date)
      and (p.unit::text<>'lessons' or exists(
        select 1 from public.plan_days prior join public.plans mp on mp.id=prior.plan_id
        where prior.student_id=s.id and mp.student_id=s.id and mp.type='memorization'
          and prior.date_key<p_date and prior.status='completed' and prior.completed_amount>0
          and prior.rating in ('ممتاز','جيد جدًا','جيد')))$b$),
 ('public.save_daily_outcomes_v2(date,jsonb)', $a$  v_need_review_sync boolean;$a$,
  $b$  v_need_review_sync boolean;
  v_arkan jsonb;$b$),
 ('public.save_daily_outcomes_v2(date,jsonb)', $a$    v_mem_rating:=nullif$a$,
  $b$    perform pg_advisory_xact_lock_shared(hashtextextended('sanabil-recitation:'||v_student.circle_id||':'||p_date::text,0));
    v_arkan:=private.recitation_tracks_for(v_student.circle_id,p_date);
    if (v_arkan#>>'{memorization,enabled}'='false' and nullif(v_ratings->>'memorization','') is not null)
      or (v_arkan#>>'{recentReview,enabled}'='false' and nullif(v_ratings->>'recentReview','') is not null)
      or (v_arkan#>>'{review,enabled}'='false' and (v_review_plan_ratings<>'{}'::jsonb or nullif(v_ratings->>'review','') is not null)) then
      raise exception 'تغيّرت أركان التسميع. أعد فتح الجلسة قبل الحفظ؛ لم تُعتمد الحصيلة القديمة.';
    end if;
    if v_arkan#>>'{memorization,enabled}'='false' then v_ratings:=v_ratings-'memorization';v_metrics:=v_metrics-'memorization';end if;
    if v_arkan#>>'{recentReview,enabled}'='false' then v_ratings:=v_ratings-'recentReview';v_metrics:=v_metrics-'recentReview';end if;
    if v_arkan#>>'{review,enabled}'='false' then v_ratings:=v_ratings-'review';v_review_plan_ratings:='{}';v_metrics:=v_metrics-array['review','reviewPlans'];end if;
    v_mem_rating:=nullif$b$),
 ('public.save_daily_outcomes_v2(date,jsonb)',
  $a$where pd.student_id=v_student.id and pd.date_key=p_date and p.type in('memorization','recent_review','review')$a$,
  $b$where pd.student_id=v_student.id and pd.date_key=p_date and p.type in('memorization','recent_review','review')
        and (v_arkan->(case p.type when 'recent_review' then 'recentReview' else p.type end)->>'enabled') is distinct from 'false'$b$)
 ) p(sig,old_text,new_text)
 loop
   if entry.old_text=entry.new_text then continue; end if;
   select replace(pg_get_functiondef(entry.sig::regprocedure),chr(13),'') into f;
   if strpos(f,entry.old_text)=0 or length(f)-length(replace(f,entry.old_text,''))<>length(entry.old_text) then
     raise exception 'Unexpected body shape for % (anchor %).',entry.sig,left(entry.old_text,75);
   end if;
   execute replace(f,entry.old_text,entry.new_text);
 end loop;
end;$patch$;
notify pgrst,'reload schema';
