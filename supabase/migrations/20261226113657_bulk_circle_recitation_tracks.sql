-- Bulk recitation settings reuse the existing per-circle validation and grading lock.
create function public.get_recitation_track_targets_guarded(p_circle_id text)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare anchor public.circles%rowtype;
  targets jsonb;
  all_allowed boolean;
begin
 if (select auth.uid()) is null or not coalesce(private.active_user(),false) then
   raise exception 'يلزم تسجيل الدخول بحساب نشط.' using errcode='42501';
 end if;
 select * into anchor from public.circles where id=p_circle_id and active;
 if not found or not coalesce(private.can_access(anchor.org_id,anchor.complex_id,anchor.id,
    array['admin','manager','supervisor']::public.app_role[]),false) then
   raise exception 'لا تملك صلاحية تعديل أركان التسميع لهذه الحلقة.' using errcode='42501';
 end if;
 select
   coalesce(jsonb_agg(jsonb_build_object('id',q.id,'name',q.name) order by q.name,q.id) filter(where q.allowed),'[]'::jsonb),
   coalesce(bool_and(q.allowed),false)
 into targets,all_allowed
 from (
    select c.id,c.name,coalesce(private.can_access(c.org_id,c.complex_id,c.id,
      array['admin','manager','supervisor']::public.app_role[]),false) as allowed
    from public.circles c where c.active and c.org_id=anchor.org_id and c.complex_id=anchor.complex_id
 ) q;
 return jsonb_build_object('circles',targets,'allAllowed',all_allowed);
end;$f$;
revoke all on function public.get_recitation_track_targets_guarded(text) from public,anon,authenticated;
grant execute on function public.get_recitation_track_targets_guarded(text) to authenticated;

create function public.set_circle_recitation_tracks_bulk_guarded(
 p_circle_id text,p_date date,p_tracks jsonb,p_scope text,p_circle_ids text[],p_names_only boolean
) returns jsonb language plpgsql security definer set search_path='' as $f$
declare scope_info jsonb;
  authorized_ids text[];
  target_ids text[];
  target_id text;
  current_tracks jsonb;
  next_tracks jsonb;
  final_tracks jsonb;
  item text;
begin
 -- This check is also performed by the existing setter for every target.
 scope_info:=public.get_recitation_track_targets_guarded(p_circle_id);
 if p_date is null or p_date<(now() at time zone 'Asia/Riyadh')::date then
    raise exception 'يمكن تعديل أركان اليوم أو الأيام المقبلة فقط.';
 end if;
 if p_names_only is null or jsonb_typeof(p_tracks) is distinct from 'object' or
    (p_tracks - array['memorization','recentReview','review']) <> '{}'::jsonb then
    raise exception 'أركان التسميع غير صالحة.';
 end if;
 select array_agg(q.value->>'id' order by q.value->>'id') into authorized_ids
 from jsonb_array_elements(scope_info->'circles') q;
 if p_scope='all' then
    if not coalesce((scope_info->>'allAllowed')::boolean,false) then
      raise exception 'لا تملك صلاحية التعميم على كل حلقات هذا المجمع.' using errcode='42501';
    end if;
    target_ids:=authorized_ids;
 elsif p_scope='selected' then
    if p_circle_ids is null or cardinality(p_circle_ids)=0 or array_position(p_circle_ids,null) is not null then
      raise exception 'اختر حلقة واحدة على الأقل.';
    end if;
    if not coalesce(authorized_ids @> p_circle_ids,false) then
      raise exception 'تتضمن القائمة حلقة غير نشطة أو خارج نطاق هذا المجمع أو صلاحيتك.' using errcode='42501';
    end if;
    select array_agg(distinct id order by id) into target_ids from unnest(p_circle_ids) u(id);
 else
    raise exception 'نطاق التعميم غير صالح.';
 end if;
 if coalesce(cardinality(target_ids),0)=0 then raise exception 'لا توجد حلقات متاحة للتعميم.'; end if;
 -- Ordered locks serialize check/read/write with grading and other bulk requests.
 foreach target_id in array target_ids loop
    perform pg_advisory_xact_lock(hashtextextended('sanabil-recitation:'||target_id||':'||p_date::text,0));
 end loop;
 foreach target_id in array target_ids loop
    next_tracks:=p_tracks;
    if p_names_only then
      current_tracks:=private.recitation_tracks_for(target_id,p_date);
      foreach item in array array['memorization','recentReview','review'] loop
        if jsonb_typeof(next_tracks->item) is distinct from 'object' then
          raise exception 'أسماء أركان التسميع غير صالحة.';
        end if;
        next_tracks:=jsonb_set(next_tracks,array[item,'enabled'],current_tracks->item->'enabled');
      end loop;
    end if;
    -- Any out-of-scope target, malformed label, or change after grading aborts the whole operation.
    final_tracks:=public.set_circle_recitation_tracks_guarded(target_id,p_date,next_tracks);
 end loop;
 return jsonb_build_object('appliedCount',cardinality(target_ids));
end;$f$;
revoke all on function public.set_circle_recitation_tracks_bulk_guarded(text,date,jsonb,text,text[],boolean) from public,anon,authenticated;
grant execute on function public.set_circle_recitation_tracks_bulk_guarded(text,date,jsonb,text,text[],boolean) to authenticated;
notify pgrst,'reload schema';
