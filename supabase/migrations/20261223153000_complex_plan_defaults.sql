BEGIN;

CREATE TABLE IF NOT EXISTS public.complex_plan_defaults (
  complex_id text PRIMARY KEY REFERENCES public.complexes(id),
  org_id text NOT NULL,
  draft jsonb NOT NULL CHECK (jsonb_typeof(draft) = 'object'),
  require_reviews boolean NOT NULL DEFAULT false,
  require_boundaries boolean NOT NULL DEFAULT false,
  revision bigint NOT NULL DEFAULT 1,
  approved jsonb CHECK (jsonb_typeof(approved) = 'object'),
  approved_revision bigint,
  approved_by uuid,
  approved_at timestamptz,
  edited_by uuid,
  edited_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.complex_plan_defaults ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.complex_plan_defaults FROM PUBLIC, anon, authenticated;

-- An individual circle supervisor is not a complex-level administrator.
CREATE OR REPLACE FUNCTION private.can_manage_complex_plan_default(p_org_id text,p_complex_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
 SELECT EXISTS(
  SELECT FROM public.memberships m
  WHERE m.user_id=(SELECT auth.uid()) AND m.active
    AND (m.role='admin' OR (
      m.org_id=p_org_id AND m.circle_id IS NULL AND (
       (m.role='manager' AND (m.complex_id IS NULL OR m.complex_id=p_complex_id))
       OR (m.role='supervisor' AND m.complex_id=p_complex_id)
      )
    ))
 );
$$;
REVOKE ALL ON FUNCTION private.can_manage_complex_plan_default(text,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.get_complex_plan_default(p_complex_id text, p_manage boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.complexes%ROWTYPE;
        state public.complex_plan_defaults%ROWTYPE;
        manage boolean;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT COALESCE(private.active_user(), false) THEN
    RAISE EXCEPTION 'يلزم تسجيل الدخول بحساب نشط.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO c FROM public.complexes WHERE id=p_complex_id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'لا تملك صلاحية الوصول إلى خطة هذا المجمع.' USING ERRCODE='42501'; END IF;
  manage := private.can_manage_complex_plan_default(c.org_id,c.id);
  IF NOT manage AND (p_manage OR NOT EXISTS(
    SELECT FROM public.memberships m
    WHERE m.user_id=(SELECT auth.uid()) AND m.active AND m.org_id=c.org_id AND m.complex_id=c.id
     AND m.role IN ('teacher','supervisor')
  )) THEN
    RAISE EXCEPTION 'لا تملك صلاحية الوصول إلى خطة هذا المجمع.' USING ERRCODE='42501';
  END IF;
  SELECT * INTO state FROM public.complex_plan_defaults WHERE complex_id=c.id AND org_id=c.org_id;
  RETURN jsonb_build_object('complexId',c.id,'canManage',manage,'approved',CASE WHEN manage AND p_manage THEN state.approved ELSE state.approved - 'memorizationPolicy' - 'reviewPolicy' END,'approvedRevision',state.approved_revision)
     || CASE WHEN manage AND p_manage THEN jsonb_build_object('draft',state.draft,'revision',COALESCE(state.revision,0),'requireReviews',COALESCE(state.require_reviews,false))
             ELSE '{}'::jsonb END;
END $$;
REVOKE ALL ON FUNCTION public.get_complex_plan_default(text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_complex_plan_default(text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION private.validate_complex_plan_template(p_draft jsonb, p_approve boolean, p_require_reviews boolean, p_require_boundaries boolean)
RETURNS void LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE k text; t jsonb; units text[]; stage text; grade text; bound jsonb;
BEGIN
 IF p_draft IS NULL OR jsonb_typeof(p_draft) IS DISTINCT FROM 'object'
    OR pg_column_size(p_draft)>16000 OR jsonb_typeof(p_draft->'name') IS DISTINCT FROM 'string'
    OR char_length(btrim(p_draft->>'name')) NOT BETWEEN 1 AND 120
    OR (p_draft ? 'memorizationPolicy' AND jsonb_typeof(p_draft->'memorizationPolicy') IS DISTINCT FROM 'string')
    OR (p_draft ? 'reviewPolicy' AND jsonb_typeof(p_draft->'reviewPolicy') IS DISTINCT FROM 'string')
 THEN RAISE EXCEPTION 'اسم الخطة أو صياغة الملاحظات غير صالحة.' USING ERRCODE='22023'; END IF;
 IF p_draft ? 'boundaries' THEN
   FOREACH stage IN ARRAY ARRAY['secondary','middle','primary_upper','foundations'] LOOP
     FOREACH grade IN ARRAY ARRAY['excellent','very_good','good'] LOOP
       bound:=p_draft->'boundaries'->stage->grade;
       IF jsonb_typeof(bound) IS DISTINCT FROM 'object'
          OR NOT COALESCE(bound->>'unit' IN ('pages','lines'),false)
          OR jsonb_typeof(bound->'amount') IS DISTINCT FROM 'number'
          OR NOT COALESCE(bound->>'amount' ~ '^[0-9]{1,2}$',false)
       THEN RAISE EXCEPTION 'حدود الحفظ للمرحلة والتقدير غير مكتملة.' USING ERRCODE='22023'; END IF;
       IF (bound->>'amount')::integer NOT BETWEEN 1 AND 45 THEN
         RAISE EXCEPTION 'حد الحفظ من ١ إلى ٤٥.' USING ERRCODE='22023';
       END IF;
     END LOOP;
   END LOOP;
 ELSIF p_require_boundaries THEN
   RAISE EXCEPTION 'حافظ على حدود الحفظ حسب المرحلة والتقدير في خطة المجمع.' USING ERRCODE='22023';
 END IF;
 FOREACH k IN ARRAY ARRAY['memorization','recent','major'] LOOP
   t:=p_draft->k;
   IF t IS NULL OR t='null'::jsonb THEN
     IF p_approve AND (k='memorization' OR p_require_reviews) THEN RAISE EXCEPTION 'استكمل مقادير الأركان المطلوبة قبل الاعتماد.' USING ERRCODE='22023'; END IF;
     CONTINUE;
   END IF;
   IF k='memorization' AND p_draft ? 'boundaries' THEN
     IF jsonb_typeof(t) IS DISTINCT FROM 'object'
        OR NOT COALESCE(t->>'direction' IN ('toward_nas','toward_fatiha'),false) THEN
       RAISE EXCEPTION 'حدد اتجاه الحفظ.' USING ERRCODE='22023';
     END IF;
     CONTINUE;
   END IF;
   units:=CASE k WHEN 'memorization' THEN ARRAY['lines','pages','ayahs','surahs']
          WHEN 'recent' THEN ARRAY['pages','ayahs','surahs']
          ELSE ARRAY['pages','ayahs','surahs','juz','hizb','half_hizb','quarter_hizb'] END;
   IF jsonb_typeof(t) IS DISTINCT FROM 'object'
      OR NOT COALESCE(t->>'unit'=ANY(units),false)
      OR jsonb_typeof(t->'amount') IS DISTINCT FROM 'number'
      OR NOT COALESCE(t->>'amount' ~ '^[0-9]{1,2}$',false)
   THEN RAISE EXCEPTION 'الوحدة أو المقدار اليومي غير صالح.' USING ERRCODE='22023'; END IF;
   IF (t->>'amount')::integer NOT BETWEEN 1 AND 45 THEN
     RAISE EXCEPTION 'المقدار اليومي من ١ إلى ٤٥.' USING ERRCODE='22023';
   END IF;
   IF k<>'recent' AND NOT COALESCE(t->>'direction' IN ('toward_nas','toward_fatiha'),false) THEN
     RAISE EXCEPTION 'حدد اتجاه الحفظ والمراجعة الكبرى.' USING ERRCODE='22023';
   END IF;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION private.validate_complex_plan_template(jsonb,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.set_complex_plan_default(
 p_complex_id text,p_expected_revision bigint,p_action text,p_draft jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.complexes%ROWTYPE;
        state public.complex_plan_defaults%ROWTYPE;
        actor uuid := (SELECT auth.uid());
BEGIN
 IF actor IS NULL OR NOT COALESCE(private.active_user(),false) THEN
   RAISE EXCEPTION 'يلزم تسجيل الدخول بحساب نشط.' USING ERRCODE='42501';
 END IF;
 SELECT * INTO c FROM public.complexes WHERE id=p_complex_id AND active;
 IF NOT FOUND OR NOT private.can_manage_complex_plan_default(c.org_id,c.id)
 THEN RAISE EXCEPTION 'تعديل الخطة العامة لمشرف المجمع والإدارة فقط.' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('draft','approve','disable') OR p_expected_revision IS NULL THEN
   RAISE EXCEPTION 'الإجراء أو إصدار الخطة غير صالح.' USING ERRCODE='22023';
 END IF;
 -- A transaction-scoped lock also serializes first-time simultaneous saves.
 PERFORM pg_advisory_xact_lock(hashtextextended('sanabil:complex-plan:' || c.id, 0));
 SELECT * INTO state FROM public.complex_plan_defaults WHERE complex_id=c.id AND org_id=c.org_id;
 IF COALESCE(state.revision,0) <> p_expected_revision THEN
   RAISE EXCEPTION 'عُدّلت الخطة في جلسة أخرى. افتحها مجددًا قبل الحفظ.' USING ERRCODE='40001';
 END IF;
 IF p_action='disable' THEN
   UPDATE public.complex_plan_defaults SET approved=NULL,approved_revision=NULL,
     approved_by=NULL,approved_at=NULL,revision=revision+1,edited_by=actor,edited_at=now()
     WHERE complex_id=c.id AND org_id=c.org_id;
 ELSE
   PERFORM private.validate_complex_plan_template(p_draft,p_action='approve',COALESCE(state.require_reviews,false),COALESCE(state.require_boundaries,false));
   INSERT INTO public.complex_plan_defaults(complex_id,org_id,draft,revision,edited_by,
      approved,approved_revision,approved_by,approved_at)
   VALUES(c.id,c.org_id,p_draft,1,actor,
      CASE WHEN p_action='approve' THEN p_draft END,
      CASE WHEN p_action='approve' THEN 1 END,
      CASE WHEN p_action='approve' THEN actor END,
      CASE WHEN p_action='approve' THEN now() END)
   ON CONFLICT (complex_id) DO UPDATE
     SET draft=EXCLUDED.draft,revision=complex_plan_defaults.revision+1,
        edited_by=actor,edited_at=now(),
        approved=CASE WHEN p_action='approve' THEN EXCLUDED.draft ELSE complex_plan_defaults.approved END,
        approved_revision=CASE WHEN p_action='approve' THEN complex_plan_defaults.revision+1 ELSE complex_plan_defaults.approved_revision END,
        approved_by=CASE WHEN p_action='approve' THEN actor ELSE complex_plan_defaults.approved_by END,
        approved_at=CASE WHEN p_action='approve' THEN now() ELSE complex_plan_defaults.approved_at END
   WHERE complex_plan_defaults.org_id=c.org_id;
 END IF;
 INSERT INTO public.audit_logs(org_id,action,actor_uid,entity_table,entity_id,details)
 VALUES(c.org_id,'complex.plan_default.'||p_action,actor,'complex_plan_defaults',c.id,
   jsonb_build_object('previousRevision',p_expected_revision,'revision',p_expected_revision+1));
 RETURN public.get_complex_plan_default(c.id,true);
END $$;
REVOKE ALL ON FUNCTION public.set_complex_plan_default(text,bigint,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_complex_plan_default(text,bigint,text,jsonb) TO authenticated;

-- Lazy, explicit creation of one student's bundle from the approved settings.
-- New plan days are generated only by the existing guarded bundle function.
CREATE OR REPLACE FUNCTION public.apply_complex_plan_default(
  p_student_id text, p_teacher_id text, p_start_date date,
  p_excluded_weekdays smallint[], p_start_surah integer, p_start_ayah integer,
  p_approved_revision bigint, p_stage text DEFAULT NULL, p_grade text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.students%ROWTYPE;
        d public.complex_plan_defaults%ROWTYPE;
        cfg jsonb;
        tracks jsonb;
        t jsonb;
        bound jsonb;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT COALESCE(private.active_user(),false) THEN
    RAISE EXCEPTION 'يلزم تسجيل الدخول بحساب نشط.' USING ERRCODE='42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('sanabil-student-plans:' || p_student_id,0));
  SELECT * INTO s FROM public.students WHERE id=p_student_id AND active FOR UPDATE;
  IF NOT FOUND OR NOT (
    COALESCE(private.can_access(s.org_id,s.complex_id,s.circle_id,ARRAY['admin','manager','supervisor']::public.app_role[]),false)
    OR (COALESCE(private.can_teacher_edit_daily_plan(s.org_id,s.complex_id,s.circle_id),false)
        AND COALESCE(p_teacher_id=private.current_teacher_id_for_circle(s.org_id,s.complex_id,s.circle_id),false))
  ) THEN RAISE EXCEPTION 'لا تملك صلاحية إعداد خطة لهذا الطالب.' USING ERRCODE='42501'; END IF;
  IF EXISTS(SELECT 1 FROM public.plans WHERE student_id=s.id AND status='active') THEN
    RAISE EXCEPTION 'للطالب خطة قائمة. استخدم المسار المخصص لتعديل برنامجه مع حفظ سجله.' USING ERRCODE='23505';
  END IF;
  SELECT defaults.* INTO d FROM public.complex_plan_defaults defaults
    JOIN public.complexes c ON c.id=defaults.complex_id AND c.org_id=defaults.org_id AND c.active
    WHERE defaults.complex_id=s.complex_id AND defaults.org_id=s.org_id
    FOR SHARE OF defaults;
  IF NOT FOUND OR d.approved IS NULL OR p_approved_revision IS DISTINCT FROM d.approved_revision THEN
    RAISE EXCEPTION 'تغيّرت الخطة العامة أو لم تعد معتمدة. أعد فتح نموذج الطالب.' USING ERRCODE='40001';
  END IF;
  cfg:=d.approved;
  t:=cfg->'memorization';
  IF cfg ? 'boundaries' THEN
    IF NOT COALESCE(p_stage IN ('secondary','middle','primary_upper','foundations'),false)
       OR NOT COALESCE(p_grade IN ('excellent','very_good','good'),false) THEN
      RAISE EXCEPTION 'حدد المرحلة الدراسية والتقدير لتطبيق حدود الحفظ.' USING ERRCODE='22023';
    END IF;
    bound:=cfg->'boundaries'->p_stage->p_grade;
    t:=t||bound;
  END IF;
  tracks:=jsonb_build_array(jsonb_build_object(
    'id',gen_random_uuid(),'type','memorization','unit',t->'unit','dailyAmount',t->'amount',
    'direction',t->'direction','startSurah',p_start_surah,'startAyah',p_start_ayah,
    'methodologyCode','custom','methodologyMeta',jsonb_build_object(
      'source','complex_default','name',cfg->'name','complexDefaultRevision',d.approved_revision,'grade',p_grade,'stage',p_stage
    )
  ));
  t:=cfg->'recent';
  IF jsonb_typeof(t)='object' THEN
    tracks:=tracks||jsonb_build_array(jsonb_build_object(
      'id',gen_random_uuid(),'type','recent_review','unit',t->'unit','dailyAmount',t->'amount'));
  END IF;
  t:=cfg->'major';
  IF jsonb_typeof(t)='object' THEN
    tracks:=tracks||jsonb_build_array(jsonb_build_object(
      'id',gen_random_uuid(),'type','review','name','المراجعة الكبرى',
      'unit',t->'unit','dailyAmount',t->'amount','direction',t->'direction',
      'startSurah',CASE WHEN t->>'direction'='toward_fatiha' THEN 114 ELSE p_start_surah END,
      'startAyah',CASE WHEN t->>'direction'='toward_fatiha' THEN 1 ELSE p_start_ayah END,
      'methodologyMeta',jsonb_build_object('reviewStartMode','lesson','reviewRangeMode','all',
        'autoMajor',false,'coverageRule','after_recent_to_end_of_memorized')
    ));
  END IF;
  RETURN public.save_student_program_bundle_atomic(
    s.id,p_teacher_id,p_start_date,p_excluded_weekdays,'custom'::text,NULL::text,NULL::text,tracks
  );
END $$;
REVOKE ALL ON FUNCTION public.apply_complex_plan_default(text,text,date,smallint[],integer,integer,bigint,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.apply_complex_plan_default(text,text,date,smallint[],integer,integer,bigint,text,text) TO authenticated;

COMMIT;
