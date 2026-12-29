begin;
create table private.noorani_circle_plans (
 circle_id text primary key references public.circles(id),
 lines_good integer not null check(lines_good between 1 and 50),
 lines_very_good integer not null check(lines_very_good between 1 and 50),
 lines_excellent integer not null check(lines_excellent between 1 and 50),
 pages_middle integer not null check(pages_middle between 1 and 50),
 pages_final integer not null check(pages_final between 1 and 50),
 revision bigint not null default 1, updated_by uuid not null
);
create table private.noorani_student_positions (
 student_id text not null references public.students(id),
 circle_id text not null references public.circles(id),
 level text not null check(level in ('good','very_good','excellent')),
 lesson integer not null check(lesson between 1 and 16),
 revision bigint not null default 1, updated_by uuid not null,
 primary key (circle_id,student_id)
);
create table private.noorani_daily_recitation (
 circle_id text not null references public.circles(id),
 student_id text not null references public.students(id),
 date_key date not null,
 lesson integer not null check(lesson between 1 and 16),
 target_lines integer not null check(target_lines between 1 and 50),
 actual_lines integer not null check(actual_lines between 0 and 50),
 review_unit text not null check(review_unit in ('lessons','pages')),
 review_count integer not null check(review_count between 0 and 50),
 rating text not null check(rating in ('excellent','very_good','good','repeat')),
 revision bigint not null default 1, updated_by uuid not null, updated_at timestamptz not null default now(),
 primary key (circle_id,date_key,student_id),
 check(review_unit<>'lessons' or review_count<lesson)
);
alter table private.noorani_circle_plans enable row level security;
alter table private.noorani_student_positions enable row level security;
alter table private.noorani_daily_recitation enable row level security;
revoke all on private.noorani_circle_plans,private.noorani_student_positions,private.noorani_daily_recitation from public,anon,authenticated;

create function private.noorani_scope(p_circle text)
returns table(org_id text,complex_id text,staff boolean,teacher_id text)
language plpgsql stable security definer set search_path='' as $f$
declare c public.circles%rowtype; actor_staff boolean; actor_teacher text;
begin
 if (select auth.uid()) is null or not coalesce(private.active_user(),false) then
   raise exception 'يلزم تسجيل الدخول بحساب نشط.' using errcode='42501';
 end if;
 select * into c from public.circles where id=p_circle and active
  and (coalesce(name,'')||' '||coalesce(circle_type::text,'')) ~ 'النوراني[ةه]';
 if not found then raise exception 'هذه ليست حلقة نورانية نشطة.' using errcode='42501'; end if;
 actor_staff:=coalesce(private.can_access(c.org_id,c.complex_id,c.id,array['admin','manager','supervisor']::public.app_role[]),false);
 if private.can_access(c.org_id,c.complex_id,c.id,array['teacher']::public.app_role[]) then
  actor_teacher:=private.current_teacher_id_for_circle(c.org_id,c.complex_id,c.id);
 end if;
 if not actor_staff and actor_teacher is null then
   raise exception 'لا تملك صلاحية الوصول إلى هذه الحلقة.' using errcode='42501';
 end if;
 return query select c.org_id,c.complex_id,actor_staff,actor_teacher;
end;$f$;
revoke all on function private.noorani_scope(text) from public,anon,authenticated;

create function private.noorani_plan(p_circle text)
returns jsonb language sql stable set search_path='' as $f$
select coalesce(
 (select jsonb_build_object('good',lines_good,'very_good',lines_very_good,'excellent',lines_excellent,
   'middle',pages_middle,'final',pages_final,'revision',revision)
  from private.noorani_circle_plans where circle_id=p_circle),
 '{"good":1,"very_good":2,"excellent":4,"middle":5,"final":7,"revision":0}'::jsonb);
$f$;
revoke all on function private.noorani_plan(text) from public,anon,authenticated;

create function public.get_noorani_workspace(p_circle text,p_date date default null)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare sc record; roster jsonb; allowed boolean:=false;
begin
 select * into sc from private.noorani_scope(p_circle);
 if p_date is not null then
  allowed:=coalesce((public.circle_session_access(p_circle,p_date)->>'allowed')::boolean,false);
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.full_name,'level',p.level,'lesson',p.lesson,
  'revision',coalesce(p.revision,0),'daily',case when d.student_id is null then null else
   jsonb_build_object('lesson',d.lesson,'target',d.target_lines,'lines',d.actual_lines,'unit',d.review_unit,'count',d.review_count,
     'rating',d.rating,'revision',d.revision) end) order by s.full_name,s.id),'[]'::jsonb) into roster
 from public.students s
 left join private.noorani_student_positions p on p.circle_id=s.circle_id and p.student_id=s.id
 left join private.noorani_daily_recitation d on d.circle_id=s.circle_id and d.student_id=s.id and d.date_key=p_date
 where s.active and (s.org_id,s.complex_id,s.circle_id)=(sc.org_id,sc.complex_id,p_circle)
  and (sc.staff or s.teacher_id=sc.teacher_id);
 return jsonb_build_object('plan',private.noorani_plan(p_circle),'students',roster,'allowed',allowed);
end;$f$;

create function public.save_noorani_circle_plan(p_circle text,p_revision bigint,p_good integer,p_very_good integer,
 p_excellent integer,p_middle integer,p_final integer)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare n bigint;
begin
 perform private.noorani_scope(p_circle);
 if not coalesce(p_good between 1 and 50 and p_very_good between p_good and 50 and p_excellent between p_very_good and 50
                 and p_middle between 1 and 50 and p_final between 1 and 50,false) then
  raise exception 'راجع المقادير: الأعداد بين ١ و٥٠، والأسطر لا تنقص عند الانتقال إلى مستوى أعلى.' using errcode='22023';
 end if;
 if p_revision=0 then
  insert into private.noorani_circle_plans(circle_id,lines_good,lines_very_good,lines_excellent,pages_middle,pages_final,updated_by)
   values(p_circle,p_good,p_very_good,p_excellent,p_middle,p_final,(select auth.uid()))
   on conflict do nothing returning revision into n;
 else
  update private.noorani_circle_plans set lines_good=p_good,lines_very_good=p_very_good,lines_excellent=p_excellent,
    pages_middle=p_middle,pages_final=p_final,revision=revision+1,updated_by=(select auth.uid())
   where circle_id=p_circle and revision=p_revision returning revision into n;
 end if;
 if n is null then raise exception 'تغيّرت الخطة في جلسة أخرى. أعد فتحها قبل الحفظ.' using errcode='40001'; end if;
 return private.noorani_plan(p_circle);
end;$f$;

create function private.noorani_check_student(p_circle text,p_student text)
returns void language plpgsql security definer set search_path='' as $f$
declare sc record; st public.students%rowtype;
begin
 select * into sc from private.noorani_scope(p_circle);
 select * into st from public.students where id=p_student for share;
 if not found or st.active is distinct from true or
    (st.org_id,st.complex_id,st.circle_id) is distinct from (sc.org_id,sc.complex_id,p_circle)
    or (not sc.staff and st.teacher_id is distinct from sc.teacher_id) then
  raise exception 'هذا الطالب خارج إسناد حسابك.' using errcode='42501';
 end if;
end;$f$;
revoke all on function private.noorani_check_student(text,text) from public,anon,authenticated;

create function public.save_noorani_position(p_circle text,p_student text,p_level text,p_lesson integer,p_revision bigint)
returns bigint language plpgsql security definer set search_path='' as $f$
declare n bigint;
begin
 perform private.noorani_check_student(p_circle,p_student);
 if not coalesce(p_lesson between 1 and 16 and p_level in ('good','very_good','excellent'),false) then
  raise exception 'اختر المستوى ودرسًا من ١ إلى ١٦.' using errcode='22023';
 end if;
 if p_revision=0 then
  insert into private.noorani_student_positions(circle_id,student_id,level,lesson,updated_by)
    values(p_circle,p_student,p_level,p_lesson,(select auth.uid())) on conflict do nothing returning revision into n;
 else
  update private.noorani_student_positions set level=p_level,lesson=p_lesson,revision=revision+1,updated_by=(select auth.uid())
   where (circle_id,student_id,revision)=(p_circle,p_student,p_revision) returning revision into n;
 end if;
 if n is null then raise exception 'تغير موضع الطالب في جلسة أخرى. حدّث القائمة.' using errcode='40001'; end if;
 return n;
end;$f$;

create function public.save_noorani_recitation(p_circle text,p_student text,p_date date,p_lesson integer,
 p_lines integer,p_unit text,p_count integer,p_rating text,p_revision bigint,p_plan_revision bigint,p_position_revision bigint)
returns bigint language plpgsql security definer set search_path='' as $f$
declare pos private.noorani_student_positions%rowtype; n bigint; planned integer; cfg jsonb;
begin
 perform private.noorani_check_student(p_circle,p_student);
 if p_date is null or p_date>(now() at time zone 'Asia/Riyadh')::date or
   not coalesce((public.circle_session_access(p_circle,p_date)->>'allowed')::boolean,false) then
  raise exception 'جلسة هذه الحلقة مقفلة لهذا التاريخ.' using errcode='42501';
 end if;
 select * into pos from private.noorani_student_positions
  where circle_id=p_circle and student_id=p_student for share;
 if not found then raise exception 'حدد مستوى الطالب وموضعه أولًا.'; end if;
 if p_revision=0 then
  perform 1 from private.noorani_circle_plans where circle_id=p_circle for share;
  cfg:=private.noorani_plan(p_circle);
  if p_position_revision is distinct from pos.revision or p_lesson is distinct from pos.lesson or
     p_plan_revision is distinct from (cfg->>'revision')::bigint then
    raise exception 'تغير المقرر. أعد فتح جلسة النورانية.' using errcode='40001';
  end if;
  planned:=(cfg->>pos.level)::integer;
 end if;
 if not coalesce(p_lesson between 1 and 16 and p_lines between 0 and 50 and p_count between 0 and 50
   and (p_unit='pages' and (p_lesson>1 or p_count=0) or p_unit='lessons' and p_count<p_lesson)
   and p_rating in ('excellent','very_good','good','repeat'),false) then
  raise exception 'تحقق من الأسطر والتقدير والمراجعة. لا يمكن مراجعة درس لم يسبق الدرس الحالي.' using errcode='22023';
 end if;
 if p_revision=0 then
  insert into private.noorani_daily_recitation(circle_id,student_id,date_key,lesson,target_lines,actual_lines,review_unit,review_count,rating,updated_by)
   values(p_circle,p_student,p_date,p_lesson,planned,p_lines,p_unit,p_count,p_rating,(select auth.uid()))
   on conflict do nothing returning revision into n;
 else
  update private.noorani_daily_recitation set actual_lines=p_lines,review_unit=p_unit,review_count=p_count,
   rating=p_rating,revision=revision+1,updated_by=(select auth.uid()),updated_at=now()
   where (circle_id,date_key,student_id,lesson,revision)=(p_circle,p_date,p_student,p_lesson,p_revision) returning revision into n;
 end if;
 if n is null then raise exception 'تغيّرت الحصيلة في جلسة أخرى. أعد فتحها قبل الحفظ.' using errcode='40001'; end if;
 return n;
end;$f$;

revoke all on function public.get_noorani_workspace(text,date),
 public.save_noorani_circle_plan(text,bigint,integer,integer,integer,integer,integer),
 public.save_noorani_position(text,text,text,integer,bigint),
 public.save_noorani_recitation(text,text,date,integer,integer,text,integer,text,bigint,bigint,bigint)
 from public,anon,authenticated;
grant execute on function public.get_noorani_workspace(text,date),
 public.save_noorani_circle_plan(text,bigint,integer,integer,integer,integer,integer),
 public.save_noorani_position(text,text,text,integer,bigint),
 public.save_noorani_recitation(text,text,date,integer,integer,text,integer,text,bigint,bigint,bigint)
 to authenticated;
notify pgrst,'reload schema';
commit;
