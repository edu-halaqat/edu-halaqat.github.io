-- Apply only after compatible teacher client deployed and verified.
BEGIN;
DO $$ BEGIN IF (SELECT count(*) FROM public.talaqqin_lessons WHERE active) <> 34 OR EXISTS(SELECT 1 FROM public.talaqqin_lessons WHERE lesson_no BETWEEN 35 AND 38) THEN RAISE EXCEPTION 'Unexpected curriculum baseline'; END IF; END $$;
CREATE OR REPLACE FUNCTION private.talaqqin_curriculum_rank(n integer) RETURNS integer LANGUAGE sql IMMUTABLE STRICT SET search_path TO '' AS $$ SELECT array_position(ARRAY[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,35,22,23,24,25,26,27,28,29,30,36,37,38,31,32,33,34]::integer[],n) $$; REVOKE ALL ON FUNCTION private.talaqqin_curriculum_rank(integer) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.save_talaqqin_assessment(p_student_id text, p_rating text, p_notes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid:=(select auth.uid());
  s public.students%rowtype;
  st public.talaqqin_student_state%rowtype;
  c public.circles%rowtype;
  l public.talaqqin_lessons%rowtype;
  cl public.talaqqin_custom_lessons%rowtype;
  v_passed boolean;
  v_next integer;
  v_is_custom boolean:=false;
begin
  if v_actor is null or not private.active_user() then
    raise exception 'يلزم تسجيل الدخول بحساب نشط.' using errcode='42501';
  end if;
  if p_rating not in('ممتاز','جيد جدًا','جيد','يحتاج إعادة','لم يتقن','لم يسمع') then
    raise exception 'التقدير غير معتمد.';
  end if;

  select * into s from public.students where id=p_student_id and active for update;
  if not found then raise exception 'الطالب غير موجود أو غير نشط.'; end if;
  select * into c from public.circles where id=s.circle_id and active;
  if not found or c.circle_type<>'حلقات التلقين' then raise exception 'الطالب ليس مسندًا إلى حلقة تلقين.'; end if;
  if not private.can_access(s.org_id,s.complex_id,s.circle_id,array['admin','manager','supervisor','teacher']::public.app_role[]) then
    raise exception 'لا تملك صلاحية تقييم هذا الطالب.' using errcode='42501';
  end if;

  select * into st from public.talaqqin_student_state where student_id=s.id and active for update;
  if not found or not st.placement_set then raise exception 'حدد موضع بداية الطالب أولًا.'; end if;
  if st.completed then raise exception 'الطالب أنهى منهج حلقات التلقين.'; end if;
  select * into l from public.talaqqin_lessons where lesson_no=st.current_lesson_no and active;
  if not found then raise exception 'تعذر العثور على الدرس الحالي.'; end if;

  if st.current_custom_lesson_id is not null then
    select * into cl from public.talaqqin_custom_lessons
    where id=st.current_custom_lesson_id and status='active';
    if found then v_is_custom:=true; end if;
  end if;

  v_passed:=p_rating in('ممتاز','جيد جدًا','جيد');

  insert into public.talaqqin_assessments(
    student_id,org_id,complex_id,circle_id,lesson_no,custom_lesson_id,rating,passed,notes,actor_uid
  ) values(
    s.id,s.org_id,s.complex_id,s.circle_id,l.lesson_no,
    case when v_is_custom then cl.id else null end,
    p_rating,v_passed,nullif(trim(p_notes),''),v_actor
  );

  if v_passed and v_is_custom then
    update public.talaqqin_custom_lessons
    set status='completed',completed_at=now()
    where id=cl.id;

    if cl.after_pass_action='advance' then
      select lesson_no into v_next from public.talaqqin_lessons where active and private.talaqqin_curriculum_rank(lesson_no)>private.talaqqin_curriculum_rank(l.lesson_no) order by private.talaqqin_curriculum_rank(lesson_no) limit 1;
      if v_next is null then
        update public.talaqqin_student_state
        set current_custom_lesson_id=null,completed=true,completed_at=now(),
            updated_at=now(),updated_by=v_actor
        where student_id=s.id;
      else
        update public.talaqqin_student_state
        set current_custom_lesson_id=null,current_lesson_no=v_next,completed=false,completed_at=null,
            lesson_started_on=(now() at time zone 'Asia/Riyadh')::date,updated_at=now(),updated_by=v_actor
        where student_id=s.id;
      end if;
    else
      update public.talaqqin_student_state
      set current_custom_lesson_id=null,lesson_started_on=(now() at time zone 'Asia/Riyadh')::date,
          updated_at=now(),updated_by=v_actor
      where student_id=s.id;
    end if;

  elsif v_passed then
    -- A mastery rating is recorded, but the course does not advance before the
    -- additional practice days end. The teacher may extend again in 1–7 day steps.
    if exists (
      select 1 from public.talaqqin_lesson_day_extensions e
      where e.student_id=s.id and e.lesson_no=l.lesson_no
        and e.lesson_started_on=st.lesson_started_on
        and e.hold_until>(now() at time zone 'Asia/Riyadh')::date
    ) then
      update public.talaqqin_student_state
      set updated_at=now(),updated_by=v_actor where student_id=s.id;
    else
      select lesson_no into v_next from public.talaqqin_lessons where active and private.talaqqin_curriculum_rank(lesson_no)>private.talaqqin_curriculum_rank(l.lesson_no) order by private.talaqqin_curriculum_rank(lesson_no) limit 1;
      if v_next is null then
        update public.talaqqin_student_state
        set completed=true,completed_at=now(),updated_at=now(),updated_by=v_actor
        where student_id=s.id;
      else
        update public.talaqqin_student_state
        set current_lesson_no=v_next,completed=false,completed_at=null,
            lesson_started_on=(now() at time zone 'Asia/Riyadh')::date,updated_at=now(),updated_by=v_actor
        where student_id=s.id;
      end if;
    end if;
  else
    update public.talaqqin_student_state
    set updated_at=now(),updated_by=v_actor
    where student_id=s.id;
  end if;

  select * into st from public.talaqqin_student_state where student_id=s.id;
  return jsonb_build_object(
    'ok',true,'studentId',s.id,'passed',v_passed,'wasCustom',v_is_custom,
    'assessedLessonNo',l.lesson_no,'rating',p_rating,
    'completed',st.completed,'currentLessonNo',st.current_lesson_no,
    'customLessonId',st.current_custom_lesson_id
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.update_talaqqin_assessment_guarded(p_assessment_id uuid, p_rating text, p_notes text DEFAULT NULL::text, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid := (select auth.uid());
  v_student_id text;
  v_student public.students%rowtype;
  v_assessment public.talaqqin_assessments%rowtype;
  v_state public.talaqqin_student_state%rowtype;
  v_new_passed boolean;
  v_next integer;
  v_has_later boolean;
  v_progress text := 'unchanged';
  v_notes text := nullif(trim(p_notes),'');
begin
  if v_actor is null or not private.active_user() then
    raise exception 'يلزم الدخول بحساب نشط.' using errcode='42501';
  end if;
  if p_rating not in('ممتاز','جيد جدًا','جيد','يحتاج إعادة','لم يتقن','لم يسمع') then
    raise exception 'التقدير غير معتمد.';
  end if;
  select student_id into v_student_id from public.talaqqin_assessments where id=p_assessment_id;
  if v_student_id is null then raise exception 'لم يُعثر على الحصيلة المطلوب تعديلها.'; end if;
  select * into v_student from public.students where id=v_student_id and active for update;
  if not found then raise exception 'الطالب غير نشط أو غير موجود.'; end if;
  if not private.can_access(v_student.org_id,v_student.complex_id,v_student.circle_id,
    array['admin','manager','supervisor','teacher']::public.app_role[]) then
    raise exception 'ليس لديك صلاحية تعديل حصيلة هذا الطالب.' using errcode='42501';
  end if;
  if not exists(select 1 from public.circles c
    where c.id=v_student.circle_id and c.active and c.circle_type='حلقات التلقين') then
    raise exception 'الطالب ليس في حلقة تلقين نشطة.';
  end if;
  select * into v_assessment from public.talaqqin_assessments
    where id=p_assessment_id and student_id=v_student_id for update;
  if not found then raise exception 'سجل الحصيلة غير متاح.'; end if;
  -- Prevent one teacher from accidentally overwriting a concurrent correction.
  if p_expected_updated_at is not null
     and v_assessment.updated_at is distinct from p_expected_updated_at then
    raise exception 'تم تعديل الحصيلة من جهاز آخر؛ حدِّث السجل وراجع التقدير قبل حفظه مجددًا.';
  end if;
  v_new_passed := p_rating in ('ممتاز','جيد جدًا','جيد');
  if v_assessment.rating is not distinct from p_rating
     and v_assessment.notes is not distinct from v_notes then
    return jsonb_build_object('ok',true,'updated',false,'assessmentId',v_assessment.id,
      'rating',v_assessment.rating,'assessedOn',v_assessment.assessed_on,
      'updatedAt',v_assessment.updated_at,'progressAction','unchanged');
  end if;

  select exists(
    select 1 from public.talaqqin_assessments next_a
    where next_a.student_id=v_student_id
      and (next_a.created_at,next_a.id)>(v_assessment.created_at,v_assessment.id)
  ) into v_has_later;
  select * into v_state from public.talaqqin_student_state
    where student_id=v_student_id and active for update;

  if v_assessment.passed is distinct from v_new_passed then
    if v_assessment.custom_lesson_id is not null or v_has_later then
      -- Do not silently undo newer lessons or resurrect completed custom lessons.
      v_progress := 'preserved';
    elsif found and v_state.placement_set then
      select lesson_no into v_next from public.talaqqin_lessons where active and private.talaqqin_curriculum_rank(lesson_no)>private.talaqqin_curriculum_rank(v_assessment.lesson_no) order by private.talaqqin_curriculum_rank(lesson_no) limit 1;
      if v_assessment.passed and not v_new_passed
         and v_state.current_custom_lesson_id is null
         and ((v_next is null and v_state.completed and v_state.current_lesson_no=v_assessment.lesson_no)
           or (v_next is not null and not v_state.completed and v_state.current_lesson_no=v_next)) then
        update public.talaqqin_student_state
          set current_lesson_no=v_assessment.lesson_no,completed=false,completed_at=null,
              lesson_started_on=(timezone('Asia/Riyadh',now()))::date,
              updated_at=now(),updated_by=v_actor
          where student_id=v_student_id;
        v_progress := 'reverted';
      elsif not v_assessment.passed and v_new_passed
         and not v_state.completed and v_state.current_custom_lesson_id is null
         and v_state.current_lesson_no=v_assessment.lesson_no
         and not exists(
           select 1 from public.talaqqin_lesson_day_extensions e
           where e.student_id=v_student_id and e.lesson_no=v_assessment.lesson_no
            and e.lesson_started_on=v_state.lesson_started_on
            and e.hold_until>(now() at time zone 'Asia/Riyadh')::date
         ) then
        update public.talaqqin_student_state
          set current_lesson_no=coalesce(v_next,v_assessment.lesson_no),
              completed=(v_next is null),
              completed_at=case when v_next is null then now() else null end,
              lesson_started_on=(timezone('Asia/Riyadh',now()))::date,
              updated_at=now(),updated_by=v_actor
          where student_id=v_student_id;
        v_progress := 'advanced';
      else
        v_progress := 'preserved';
      end if;
    else
      v_progress := 'preserved';
    end if;
  end if;

  update public.talaqqin_assessments
    set rating=p_rating,passed=v_new_passed,notes=v_notes,updated_at=now(),updated_by=v_actor
    where id=v_assessment.id;

  insert into private.talaqqin_assessment_edit_audit(
    assessment_id,student_id,lesson_no,assessed_on,old_rating,new_rating,
    old_notes,new_notes,old_passed,new_passed,progress_action,actor_uid
  ) values (
    v_assessment.id,v_student_id,v_assessment.lesson_no,v_assessment.assessed_on,
    v_assessment.rating,p_rating,v_assessment.notes,v_notes,
    v_assessment.passed,v_new_passed,v_progress,v_actor
  );
  return jsonb_build_object('ok',true,'updated',true,'assessmentId',v_assessment.id,
    'rating',p_rating,'assessedOn',v_assessment.assessed_on,
    'updatedAt',(select updated_at from public.talaqqin_assessments where id=v_assessment.id),
    'progressAction',v_progress);
end;
$function$;
CREATE OR REPLACE FUNCTION public.correct_talaqqin_assessment_lesson_guarded(p_assessment_id uuid, p_new_lesson_no integer, p_expected_updated_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_actor uuid := (SELECT auth.uid());
 v_a public.talaqqin_assessments%rowtype;
 v_s public.students%rowtype;
 v_state public.talaqqin_student_state%rowtype;
 v_next integer;
BEGIN
 IF v_actor IS NULL OR NOT private.active_user() THEN
   RAISE EXCEPTION 'يلزم الدخول بحساب نشط.' USING ERRCODE='42501';
 END IF;
 SELECT * INTO v_a FROM public.talaqqin_assessments
   WHERE id=p_assessment_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'سجل الحصيلة غير موجود.'; END IF;
 SELECT * INTO v_s FROM public.students WHERE id=v_a.student_id AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'الطالب غير نشط.'; END IF;
 IF NOT private.can_access(v_s.org_id,v_s.complex_id,v_s.circle_id,
   ARRAY['admin','manager','supervisor','teacher']::public.app_role[]) THEN
   RAISE EXCEPTION 'لا تملك صلاحية تعديل درس الحصيلة.' USING ERRCODE='42501';
 END IF;
 IF p_expected_updated_at IS NULL OR v_a.updated_at IS DISTINCT FROM p_expected_updated_at THEN
   RAISE EXCEPTION 'تغيرت الحصيلة على جهاز آخر؛ حدّث الصفحة قبل التصحيح.';
 END IF;
 IF v_a.custom_lesson_id IS NOT NULL THEN
   RAISE EXCEPTION 'الدرس الخاص يحتاج مراجعة منفصلة ولا يمكن تحويله تلقائيًا.';
 END IF;
 SELECT * INTO v_state FROM public.talaqqin_student_state
   WHERE student_id=v_s.id AND active FOR UPDATE;
 IF NOT FOUND OR NOT v_state.placement_set OR v_state.current_custom_lesson_id IS NOT NULL THEN
   RAISE EXCEPTION 'موضع الطالب الحالي غير متاح للتصحيح.';
 END IF;
 IF v_state.current_lesson_no IS DISTINCT FROM p_new_lesson_no OR
    private.talaqqin_curriculum_rank(p_new_lesson_no) >= private.talaqqin_curriculum_rank(v_a.lesson_no) THEN
   RAISE EXCEPTION 'أعد تحميل الطالب؛ لا يتطابق الدرس المطلوب مع موضعه السابق.';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.talaqqin_lessons WHERE lesson_no=p_new_lesson_no AND active) THEN
   RAISE EXCEPTION 'درس التصحيح غير موجود في المنهج.';
 END IF;
 IF EXISTS (SELECT 1 FROM public.talaqqin_assessments a
    WHERE a.student_id=v_s.id AND a.assessed_on=v_a.assessed_on
      AND a.lesson_no=p_new_lesson_no AND a.id<>v_a.id) THEN
   RAISE EXCEPTION 'توجد حصيلة للدرس المطلوب في اليوم نفسه.';
 END IF;
 IF EXISTS (SELECT 1 FROM public.talaqqin_assessments a
    WHERE a.student_id=v_s.id AND a.assessed_on>v_a.assessed_on) THEN
   RAISE EXCEPTION 'توجد حصائل أحدث؛ راجع تقدم الطالب قبل تصحيح درس سابق.';
 END IF;
 UPDATE public.talaqqin_assessments
   SET lesson_no=p_new_lesson_no,updated_at=now(),updated_by=v_actor
   WHERE id=v_a.id;
 IF v_a.passed THEN
   SELECT lesson_no INTO v_next FROM public.talaqqin_lessons WHERE active AND private.talaqqin_curriculum_rank(lesson_no)>private.talaqqin_curriculum_rank(p_new_lesson_no) ORDER BY private.talaqqin_curriculum_rank(lesson_no) LIMIT 1;
   UPDATE public.talaqqin_student_state SET
     current_lesson_no=coalesce(v_next,p_new_lesson_no),
     completed=(v_next IS NULL),
     completed_at=CASE WHEN v_next IS NULL THEN now() ELSE NULL END,
     lesson_started_on=(timezone('Asia/Riyadh',now()))::date,
     updated_at=now(),updated_by=v_actor
   WHERE student_id=v_s.id;
 END IF;
 INSERT INTO public.audit_logs(org_id,action,actor_uid,entity_table,entity_id,details)
 VALUES(v_s.org_id,'talaqqin.assessment_lesson_corrected',v_actor,
  'talaqqin_assessments',v_a.id::text,
  jsonb_build_object('studentId',v_s.id,'assessmentDate',v_a.assessed_on,
   'previousLessonNo',v_a.lesson_no,'correctedLessonNo',p_new_lesson_no,
   'rating',v_a.rating,'passed',v_a.passed));
 RETURN jsonb_build_object('ok',true,'lessonNo',p_new_lesson_no,
    'assessmentId',v_a.id,'progressAction',CASE WHEN v_a.passed THEN 'advanced' ELSE 'unchanged' END);
END $function$;
UPDATE public.talaqqin_lessons SET book_page_to=27,updated_at=now() WHERE lesson_no=21 AND book_page_from=25 AND book_page_to=28;
UPDATE public.talaqqin_lessons SET book_page_to=63,updated_at=now() WHERE lesson_no=30 AND book_page_from=63 AND book_page_to=66;
UPDATE public.talaqqin_lessons SET book_page_from=76,book_page_to=77,media_url=regexp_replace(media_url,'page=[0-9]+','page=76'),updated_at=now() WHERE lesson_no IN (31,32,33);
INSERT INTO public.talaqqin_lessons(lesson_no,unit_no,unit_name,unit_week_start,unit_week_end,lesson_title,skill,book_page_from,book_page_to,media_url,media_label,active) VALUES
(35,6,'المد',22,28,'مد الألف الصغيرة','نطق الألف الصغيرة وإشباعها حركتين',28,28,'/talaqqin-practice.html?v=20261209-noor1&lesson=35&unit=6&title=%D9%85%D8%AF%20%D8%A7%D9%84%D8%A3%D9%84%D9%81%20%D8%A7%D9%84%D8%B5%D8%BA%D9%8A%D8%B1%D8%A9&page=28','تدريب تفاعلي داخل سنابل الوحي بلا موسيقى',true),
(36,9,'الشدة',43,49,'الشدة مع الفتحة','نطق الحرف المشدد المفتوح وتطبيق المد بالألف',63,66,'/talaqqin-practice.html?v=20261209-noor1&lesson=36&unit=9&title=%D8%A7%D9%84%D8%B4%D8%AF%D8%A9%20%D9%85%D8%B9%20%D8%A7%D9%84%D9%81%D8%AA%D8%AD%D8%A9&page=63','تدريب تفاعلي داخل سنابل الوحي بلا موسيقى',true),
(37,9,'الشدة',43,49,'الشدة مع الكسرة','نطق الحرف المشدد المكسور وتطبيق المد بالياء',67,70,'/talaqqin-practice.html?v=20261209-noor1&lesson=37&unit=9&title=%D8%A7%D9%84%D8%B4%D8%AF%D8%A9%20%D9%85%D8%B9%20%D8%A7%D9%84%D9%83%D8%B3%D8%B1%D8%A9&page=67','تدريب تفاعلي داخل سنابل الوحي بلا موسيقى',true),
(38,9,'الشدة',43,49,'الشدة مع الضمة','نطق الحرف المشدد المضموم وتطبيق المد بالواو',71,75,'/talaqqin-practice.html?v=20261209-noor1&lesson=38&unit=9&title=%D8%A7%D9%84%D8%B4%D8%AF%D8%A9%20%D9%85%D8%B9%20%D8%A7%D9%84%D8%B6%D9%85%D8%A9&page=71','تدريب تفاعلي داخل سنابل الوحي بلا موسيقى',true);
UPDATE public.talaqqin_lessons SET lesson_title='الحروف مع الفتح: أ – ذ',book_page_from=4,book_page_to=4,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D8%AD%D8%B1%D9%88%D9%81%20%D9%85%D8%B9%20%D8%A7%D9%84%D9%81%D8%AA%D8%AD%3A%20%D8%A3%20%E2%80%93%20%D8%B0'),'page=[0-9]+','page=4'),updated_at=now() WHERE lesson_no=8;
UPDATE public.talaqqin_lessons SET lesson_title='الحروف مع الفتح: ر – ع',book_page_from=5,book_page_to=5,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D8%AD%D8%B1%D9%88%D9%81%20%D9%85%D8%B9%20%D8%A7%D9%84%D9%81%D8%AA%D8%AD%3A%20%D8%B1%20%E2%80%93%20%D8%B9'),'page=[0-9]+','page=5'),updated_at=now() WHERE lesson_no=9;
UPDATE public.talaqqin_lessons SET lesson_title='الحروف مع الفتح: غ – ي',book_page_from=6,book_page_to=6,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D8%AD%D8%B1%D9%88%D9%81%20%D9%85%D8%B9%20%D8%A7%D9%84%D9%81%D8%AA%D8%AD%3A%20%D8%BA%20%E2%80%93%20%D9%8A'),'page=[0-9]+','page=6'),updated_at=now() WHERE lesson_no=10;
UPDATE public.talaqqin_lessons SET lesson_title='مواضع الحروف',book_page_from=7,book_page_to=7,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D9%85%D9%88%D8%A7%D8%B6%D8%B9%20%D8%A7%D9%84%D8%AD%D8%B1%D9%88%D9%81'),'page=[0-9]+','page=7'),updated_at=now() WHERE lesson_no=11;
UPDATE public.talaqqin_lessons SET lesson_title='الحروف المتشابهة والفتح في الكلمة',book_page_from=8,book_page_to=10,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D8%AD%D8%B1%D9%88%D9%81%20%D8%A7%D9%84%D9%85%D8%AA%D8%B4%D8%A7%D8%A8%D9%87%D8%A9%20%D9%88%D8%A7%D9%84%D9%81%D8%AA%D8%AD%20%D9%81%D9%8A%20%D8%A7%D9%84%D9%83%D9%84%D9%85%D8%A9'),'page=[0-9]+','page=8'),updated_at=now() WHERE lesson_no=12;
UPDATE public.talaqqin_lessons SET lesson_title='الفتح: قراءة الكلمات',book_page_from=11,book_page_to=12,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D9%81%D8%AA%D8%AD%3A%20%D9%82%D8%B1%D8%A7%D8%A1%D8%A9%20%D8%A7%D9%84%D9%83%D9%84%D9%85%D8%A7%D8%AA'),'page=[0-9]+','page=11'),updated_at=now() WHERE lesson_no=13;
UPDATE public.talaqqin_lessons SET lesson_title='الفتح في كلمتين وثلاث',book_page_from=13,book_page_to=13,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D9%81%D8%AA%D8%AD%20%D9%81%D9%8A%20%D9%83%D9%84%D9%85%D8%AA%D9%8A%D9%86%20%D9%88%D8%AB%D9%84%D8%A7%D8%AB'),'page=[0-9]+','page=13'),updated_at=now() WHERE lesson_no=14;
UPDATE public.talaqqin_lessons SET lesson_title='الكسر: الحروف والتدريب المقطعي',book_page_from=14,book_page_to=15,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D9%83%D8%B3%D8%B1%3A%20%D8%A7%D9%84%D8%AD%D8%B1%D9%88%D9%81%20%D9%88%D8%A7%D9%84%D8%AA%D8%AF%D8%B1%D9%8A%D8%A8%20%D8%A7%D9%84%D9%85%D9%82%D8%B7%D8%B9%D9%8A'),'page=[0-9]+','page=14'),updated_at=now() WHERE lesson_no=15;
UPDATE public.talaqqin_lessons SET lesson_title='الكسر: قراءة الكلمات',book_page_from=16,book_page_to=17,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D9%83%D8%B3%D8%B1%3A%20%D9%82%D8%B1%D8%A7%D8%A1%D8%A9%20%D8%A7%D9%84%D9%83%D9%84%D9%85%D8%A7%D8%AA'),'page=[0-9]+','page=16'),updated_at=now() WHERE lesson_no=16;
UPDATE public.talaqqin_lessons SET lesson_title='الكسر في كلمتين وثلاث',book_page_from=18,book_page_to=18,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D9%83%D8%B3%D8%B1%20%D9%81%D9%8A%20%D9%83%D9%84%D9%85%D8%AA%D9%8A%D9%86%20%D9%88%D8%AB%D9%84%D8%A7%D8%AB'),'page=[0-9]+','page=18'),updated_at=now() WHERE lesson_no=17;
UPDATE public.talaqqin_lessons SET lesson_title='الضم: الحروف والتدريب المقطعي',book_page_from=19,book_page_to=20,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D8%B6%D9%85%3A%20%D8%A7%D9%84%D8%AD%D8%B1%D9%88%D9%81%20%D9%88%D8%A7%D9%84%D8%AA%D8%AF%D8%B1%D9%8A%D8%A8%20%D8%A7%D9%84%D9%85%D9%82%D8%B7%D8%B9%D9%8A'),'page=[0-9]+','page=19'),updated_at=now() WHERE lesson_no=18;
UPDATE public.talaqqin_lessons SET lesson_title='الضم: قراءة الكلمات',book_page_from=21,book_page_to=22,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D8%B6%D9%85%3A%20%D9%82%D8%B1%D8%A7%D8%A1%D8%A9%20%D8%A7%D9%84%D9%83%D9%84%D9%85%D8%A7%D8%AA'),'page=[0-9]+','page=21'),updated_at=now() WHERE lesson_no=19;
UPDATE public.talaqqin_lessons SET lesson_title='مراجعة الحركات الثلاث',book_page_from=23,book_page_to=24,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D9%85%D8%B1%D8%A7%D8%AC%D8%B9%D8%A9%20%D8%A7%D9%84%D8%AD%D8%B1%D9%83%D8%A7%D8%AA%20%D8%A7%D9%84%D8%AB%D9%84%D8%A7%D8%AB'),'page=[0-9]+','page=23'),updated_at=now() WHERE lesson_no=20;
UPDATE public.talaqqin_lessons SET lesson_title='مد الواو الصغيرة ومراجعة المدود',book_page_from=36,book_page_to=39,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D9%85%D8%AF%20%D8%A7%D9%84%D9%88%D8%A7%D9%88%20%D8%A7%D9%84%D8%B5%D8%BA%D9%8A%D8%B1%D8%A9%20%D9%88%D9%85%D8%B1%D8%A7%D8%AC%D8%B9%D8%A9%20%D8%A7%D9%84%D9%85%D8%AF%D9%88%D8%AF'),'page=[0-9]+','page=36'),updated_at=now() WHERE lesson_no=25;
UPDATE public.talaqqin_lessons SET lesson_title='السكون وتطبيقاته في الرسم الإملائي',book_page_from=40,book_page_to=50,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D8%B3%D9%83%D9%88%D9%86%20%D9%88%D8%AA%D8%B7%D8%A8%D9%8A%D9%82%D8%A7%D8%AA%D9%87%20%D9%81%D9%8A%20%D8%A7%D9%84%D8%B1%D8%B3%D9%85%20%D8%A7%D9%84%D8%A5%D9%85%D9%84%D8%A7%D8%A6%D9%8A'),'page=[0-9]+','page=40'),updated_at=now() WHERE lesson_no=26;
UPDATE public.talaqqin_lessons SET lesson_title='تنوين الضم ومراجعة التنوين',book_page_from=57,book_page_to=62,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%AA%D9%86%D9%88%D9%8A%D9%86%20%D8%A7%D9%84%D8%B6%D9%85%20%D9%88%D9%85%D8%B1%D8%A7%D8%AC%D8%B9%D8%A9%20%D8%A7%D9%84%D8%AA%D9%86%D9%88%D9%8A%D9%86'),'page=[0-9]+','page=57'),updated_at=now() WHERE lesson_no=29;
UPDATE public.talaqqin_lessons SET lesson_title='الشدة مع الضمة ومراجعة الشدة',book_page_from=71,book_page_to=75,media_url=regexp_replace(regexp_replace(media_url,'title=[^&]*','title=%D8%A7%D9%84%D8%B4%D8%AF%D8%A9%20%D9%85%D8%B9%20%D8%A7%D9%84%D8%B6%D9%85%D8%A9%20%D9%88%D9%85%D8%B1%D8%A7%D8%AC%D8%B9%D8%A9%20%D8%A7%D9%84%D8%B4%D8%AF%D8%A9'),'page=[0-9]+','page=71'),updated_at=now() WHERE lesson_no=38;
COMMIT;

