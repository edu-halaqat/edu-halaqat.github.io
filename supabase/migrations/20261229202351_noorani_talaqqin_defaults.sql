begin;
create table private.noorani_complex_plans (
 complex_id text primary key references public.complexes(id),
 org_id text not null,
 lines_good integer not null check(lines_good between 1 and 50),
 lines_very_good integer not null check(lines_very_good between lines_good and 50),
 lines_excellent integer not null check(lines_excellent between lines_very_good and 50),
 pages_middle integer not null check(pages_middle between 1 and 50),
 pages_final integer not null check(pages_final between 1 and 50),
 revision bigint not null default 1, updated_by uuid not null
);
alter table private.noorani_complex_plans enable row level security;
revoke all on private.noorani_complex_plans from public,anon,authenticated;

create function private.noorani_complex_plan(p_complex text)
returns jsonb language sql stable set search_path='' as $f$
select coalesce(
 (select jsonb_build_object('good',lines_good,'very_good',lines_very_good,'excellent',lines_excellent,
 'middle',pages_middle,'final',pages_final,'revision',-p.revision,'source','complex')
 from private.noorani_complex_plans p join public.complexes c on (c.id,c.org_id)=(p.complex_id,p.org_id)
 where p.complex_id=p_complex and c.active),
 '{"good":1,"very_good":2,"excellent":4,"middle":5,"final":7,"revision":0,"source":"general"}'::jsonb);
$f$;
revoke all on function private.noorani_complex_plan(text) from public,anon,authenticated;

create or replace function private.noorani_plan(p_circle text)
returns jsonb language sql stable set search_path='' as $f$
select coalesce(
 (select jsonb_build_object('good',lines_good,'very_good',lines_very_good,'excellent',lines_excellent,
  'middle',pages_middle,'final',pages_final,'revision',revision,'source','circle')
  from private.noorani_circle_plans where circle_id=p_circle),
 private.noorani_complex_plan((select complex_id from public.circles where id=p_circle)));
$f$;

create function public.get_noorani_complex_plan(p_circle text)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare sc record;
begin
 select * into sc from private.noorani_scope(p_circle);
 if not sc.staff or not coalesce(private.can_manage_complex_plan_default(sc.org_id,sc.complex_id),false) then
  raise exception 'تعميم الخطة على المجمع من صلاحية مشرف المجمع.' using errcode='42501';
 end if;
 return private.noorani_complex_plan(sc.complex_id);
end;$f$;

create function public.save_noorani_complex_plan(p_circle text,p_revision bigint,p_good integer,p_very_good integer,
 p_excellent integer,p_middle integer,p_final integer)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare sc record; n bigint;
begin
 perform public.get_noorani_complex_plan(p_circle);
 select * into sc from private.noorani_scope(p_circle);
 if not coalesce(p_good between 1 and 50 and p_very_good between p_good and 50 and p_excellent between p_very_good and 50
   and p_middle between 1 and 50 and p_final between 1 and 50,false) then
  raise exception 'راجع مقادير الأسطر والصفحات.' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('sanabil-noorani-complex:'||sc.complex_id,0));
 if p_revision=0 then
  insert into private.noorani_complex_plans(complex_id,org_id,lines_good,lines_very_good,lines_excellent,pages_middle,pages_final,updated_by)
   values(sc.complex_id,sc.org_id,p_good,p_very_good,p_excellent,p_middle,p_final,(select auth.uid()))
   on conflict do nothing returning revision into n;
 else
  update private.noorani_complex_plans set lines_good=p_good,lines_very_good=p_very_good,lines_excellent=p_excellent,
   pages_middle=p_middle,pages_final=p_final,revision=revision+1,updated_by=(select auth.uid())
   where (complex_id,org_id,revision)=(sc.complex_id,sc.org_id,-p_revision) returning revision into n;
 end if;
 if n is null then raise exception 'تغيرت خطة المجمع. أعد فتحها قبل الحفظ.' using errcode='40001'; end if;
 return private.noorani_complex_plan(sc.complex_id);
end;$f$;

create function public.reset_noorani_circle_plan(p_circle text,p_revision bigint)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare sc record;
begin
 select * into sc from private.noorani_scope(p_circle);
 perform pg_advisory_xact_lock(hashtextextended('sanabil-noorani-circle:'||p_circle,0));
 delete from private.noorani_circle_plans where circle_id=p_circle and revision=p_revision;
 if not found then raise exception 'تغيرت خطة الحلقة. أعد فتحها.' using errcode='40001'; end if;
 return private.noorani_plan(p_circle);
end;$f$;

alter table private.noorani_student_positions
 add column lines_override integer check(lines_override between 1 and 50),
 add column review_mode text check(review_mode is null or review_mode in ('lessons','pages')),
 add column review_amount integer check(review_amount between 0 and 50),
 add constraint noorani_review_pair check ((review_mode is null)=(review_amount is null));

create function public.save_noorani_student_settings(p_circle text,p_student text,p_level text,p_lesson integer,
 p_revision bigint,p_lines integer,p_review_unit text,p_review_count integer)
returns bigint language plpgsql security definer set search_path='' as $f$
declare n bigint;
begin
 if (p_lines is not null and p_lines not between 1 and 50) or
    ((p_review_unit is null)<>(p_review_count is null)) or
    (p_review_unit is not null and p_review_unit not in ('lessons','pages')) or
    (p_review_count is not null and p_review_count not between 0 and 50) then
  raise exception 'المقدار أو وحدة المراجعة الخاصة غير صالحة.' using errcode='22023';
 end if;
 n:=public.save_noorani_position(p_circle,p_student,p_level,p_lesson,p_revision);
 update private.noorani_student_positions set lines_override=p_lines,review_mode=p_review_unit,review_amount=p_review_count
  where (circle_id,student_id,revision)=(p_circle,p_student,n);
 return n;
end;$f$;

-- Preserve all current endpoint signatures used by previously installed PWAs.
do $patch$
declare f text; patched text;
begin
 f:=pg_get_functiondef('public.get_noorani_workspace(text,date)'::regprocedure);
 patched:=replace(f,'''revision'',coalesce(p.revision,0),''daily''',
 '''revision'',coalesce(p.revision,0),''linesOverride'',p.lines_override,''reviewMode'',p.review_mode,''reviewAmount'',p.review_amount,''daily''');
 if f=patched then raise exception 'Noorani roster patch anchor missing'; end if;
 execute patched;
 f:=pg_get_functiondef('public.save_noorani_circle_plan(text,bigint,integer,integer,integer,integer,integer)'::regprocedure);
 patched:=replace(f,' if p_revision=0 then',
 $txt$ perform pg_advisory_xact_lock(hashtextextended('sanabil-noorani-circle:'||p_circle,0));
 perform pg_advisory_xact_lock_shared(hashtextextended('sanabil-noorani-complex:'||(select complex_id from public.circles where id=p_circle),0));
 if p_revision<=0 then
  if p_revision is distinct from (private.noorani_plan(p_circle)->>'revision')::bigint then
   raise exception 'تغيرت الخطة الموروثة. أعد فتحها.' using errcode='40001';
  end if;$txt$);
 if f=patched then raise exception 'Noorani circle write patch anchor missing'; end if;
 execute patched;
 f:=pg_get_functiondef('public.save_noorani_recitation(text,text,date,integer,integer,text,integer,text,bigint,bigint,bigint)'::regprocedure);
 patched:=replace(f,'  planned:=(cfg->>pos.level)::integer;',
 '  planned:=coalesce(pos.lines_override,(cfg->>pos.level)::integer);');
 patched:=replace(patched,'  perform 1 from private.noorani_circle_plans where circle_id=p_circle for share;',
 $txt$  perform pg_advisory_xact_lock_shared(hashtextextended('sanabil-noorani-circle:'||p_circle,0));
  perform pg_advisory_xact_lock_shared(hashtextextended('sanabil-noorani-complex:'||(select complex_id from public.circles where id=p_circle),0));$txt$);
 if f=patched then raise exception 'Noorani recitation patch anchor missing'; end if;
 execute patched;
end;
$patch$;

revoke all on function public.get_noorani_complex_plan(text),
 public.save_noorani_complex_plan(text,bigint,integer,integer,integer,integer,integer),
 public.reset_noorani_circle_plan(text,bigint),public.save_noorani_student_settings(text,text,text,integer,bigint,integer,text,integer)
 from public,anon,authenticated;
grant execute on function public.get_noorani_complex_plan(text),
 public.save_noorani_complex_plan(text,bigint,integer,integer,integer,integer,integer),
 public.reset_noorani_circle_plan(text,bigint),public.save_noorani_student_settings(text,text,text,integer,bigint,integer,text,integer)
 to authenticated;
notify pgrst,'reload schema';
commit;
