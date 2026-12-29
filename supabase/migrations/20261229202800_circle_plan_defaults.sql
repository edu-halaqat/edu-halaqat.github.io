BEGIN;
CREATE TABLE public.circle_plan_defaults (
 circle_id text PRIMARY KEY REFERENCES public.circles(id),
 org_id text NOT NULL,
 complex_id text NOT NULL REFERENCES public.complexes(id),
 draft jsonb NOT NULL CHECK(jsonb_typeof(draft)='object'),
 revision bigint NOT NULL DEFAULT 1,
 approved jsonb CHECK(jsonb_typeof(approved)='object'),
 approved_revision bigint,
 edited_by uuid NOT NULL,
 edited_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.circle_plan_defaults ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.circle_plan_defaults FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.quran_default_circle(p_circle_id text)
RETURNS public.circles LANGUAGE plpgsql STABLE SET search_path TO '' AS $$
DECLARE c public.circles%ROWTYPE;
BEGIN
 SELECT ci.* INTO c FROM public.circles ci
 JOIN public.complexes co ON co.id=ci.complex_id AND co.org_id=ci.org_id AND co.active
 WHERE ci.id=p_circle_id AND ci.active
   AND ci.circle_type::text IS DISTINCT FROM 'حلقات التلقين'
   AND coalesce(ci.name,'') !~ 'النوراني[ةه]';
 IF NOT FOUND THEN
   RAISE EXCEPTION 'اختر حلقة قرآن نشطة تابعة للمجمع.' USING ERRCODE='42501';
 END IF;
 RETURN c;
END $$;
REVOKE ALL ON FUNCTION private.quran_default_circle(text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.get_circle_plan_default(p_circle_id text,p_manage boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.circles%ROWTYPE;
 state public.circle_plan_defaults%ROWTYPE;
 manage boolean;
 cfg jsonb;
 rev bigint;
 source text;
BEGIN
 IF (SELECT auth.uid()) IS NULL OR NOT COALESCE(private.active_user(),false) THEN
   RAISE EXCEPTION 'يلزم تسجيل الدخول بحساب نشط.' USING ERRCODE='42501';
 END IF;
 c:=private.quran_default_circle(p_circle_id);
 manage:=COALESCE(private.can_access(c.org_id,c.complex_id,c.id,ARRAY['admin','manager','supervisor']::public.app_role[]),false);
 IF NOT manage AND (COALESCE(p_manage,false)
   OR NOT COALESCE(private.can_access(c.org_id,c.complex_id,c.id,ARRAY['teacher']::public.app_role[]),false)
   OR private.current_teacher_id_for_circle(c.org_id,c.complex_id,c.id) IS NULL) THEN
    RAISE EXCEPTION 'لا تملك صلاحية الوصول إلى خطة هذه الحلقة.' USING ERRCODE='42501';
 END IF;
 SELECT * INTO state FROM public.circle_plan_defaults
 WHERE circle_id=c.id AND org_id=c.org_id AND complex_id=c.complex_id;
 cfg:=state.approved;
 rev:=state.approved_revision;
 IF cfg IS NOT NULL THEN
  source:='circle:'||c.id;
 ELSE
  SELECT d.approved,d.approved_revision INTO cfg,rev
  FROM public.complex_plan_defaults d WHERE d.complex_id=c.complex_id AND d.org_id=c.org_id;
  IF cfg IS NOT NULL THEN source:='complex:'||c.complex_id; END IF;
 END IF;
 IF p_manage AND manage THEN
  RETURN jsonb_build_object('circleId',c.id,'canManage',true,'draft',state.draft,
    'approved',state.approved,'approvedRevision',state.approved_revision,'revision',COALESCE(state.revision,0),
    'inherits',CASE WHEN state.approved IS NULL THEN cfg->>'name' END);
 END IF;
 RETURN jsonb_build_object('circleId',c.id,'canManage',manage,'approved',cfg - 'memorizationPolicy' - 'reviewPolicy',
     'approvedRevision',rev,'scopeToken',source);
END $$;
REVOKE ALL ON FUNCTION public.get_circle_plan_default(text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_circle_plan_default(text,boolean) TO authenticated;

CREATE FUNCTION public.set_circle_plan_default(p_circle_id text,p_expected_revision bigint,p_action text,p_draft jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.circles%ROWTYPE; state public.circle_plan_defaults%ROWTYPE; actor uuid:=(SELECT auth.uid());
BEGIN
 IF actor IS NULL OR NOT COALESCE(private.active_user(),false) THEN
    RAISE EXCEPTION 'يلزم تسجيل الدخول بحساب نشط.' USING ERRCODE='42501';
 END IF;
 c:=private.quran_default_circle(p_circle_id);
 IF NOT COALESCE(private.can_access(c.org_id,c.complex_id,c.id,ARRAY['admin','manager','supervisor']::public.app_role[]),false) THEN
    RAISE EXCEPTION 'تعديل افتراضي الحلقة للمشرف المسند أو الإدارة فقط.' USING ERRCODE='42501';
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('draft','approve','disable') OR p_expected_revision IS NULL THEN
    RAISE EXCEPTION 'الإجراء أو إصدار الخطة غير صالح.' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('sanabil:circle-plan:'||c.id,0));
 SELECT * INTO state FROM public.circle_plan_defaults WHERE circle_id=c.id;
 IF FOUND AND (state.org_id,state.complex_id) IS DISTINCT FROM (c.org_id,c.complex_id) THEN
    RAISE EXCEPTION 'نُقلت الحلقة إلى مجمع آخر؛ يلزم تدقيق الخطة السابقة أولًا.' USING ERRCODE='42501';
 END IF;
 IF COALESCE(state.revision,0)<>p_expected_revision THEN
    RAISE EXCEPTION 'عُدلت الخطة في جلسة أخرى. افتحها مجددًا قبل الحفظ.' USING ERRCODE='40001';
 END IF;
 IF p_action='disable' THEN
   IF state.approved IS NULL THEN RETURN public.get_circle_plan_default(c.id,true); END IF;
   UPDATE public.circle_plan_defaults SET approved=NULL,approved_revision=NULL,
      revision=revision+1,edited_by=actor,edited_at=now()
    WHERE circle_id=c.id AND org_id=c.org_id AND complex_id=c.complex_id;
 ELSE
   PERFORM private.validate_complex_plan_template(p_draft,p_action='approve',false,false);
   INSERT INTO public.circle_plan_defaults(circle_id,org_id,complex_id,draft,revision,edited_by,approved,approved_revision)
   VALUES(c.id,c.org_id,c.complex_id,p_draft,1,actor,
          CASE WHEN p_action='approve' THEN p_draft END,CASE WHEN p_action='approve' THEN 1 END)
   ON CONFLICT(circle_id) DO UPDATE SET draft=EXCLUDED.draft,revision=circle_plan_defaults.revision+1,edited_by=actor,edited_at=now(),
       approved=CASE WHEN p_action='approve' THEN EXCLUDED.draft ELSE circle_plan_defaults.approved END,
       approved_revision=CASE WHEN p_action='approve' THEN circle_plan_defaults.revision+1 ELSE circle_plan_defaults.approved_revision END
   WHERE circle_plan_defaults.org_id=c.org_id AND circle_plan_defaults.complex_id=c.complex_id;
 END IF;
 INSERT INTO public.audit_logs(org_id,action,actor_uid,entity_table,entity_id,details)
 VALUES(c.org_id,'circle.plan_default.'||p_action,actor,'circle_plan_defaults',c.id,
        jsonb_build_object('previousRevision',p_expected_revision,'revision',p_expected_revision+1));
 RETURN public.get_circle_plan_default(c.id,true);
END $$;
REVOKE ALL ON FUNCTION public.set_circle_plan_default(text,bigint,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_circle_plan_default(text,bigint,text,jsonb) TO authenticated;

CREATE FUNCTION private.apply_effective_plan_default(
  p_student_id text, p_teacher_id text, p_start_date date,
  p_excluded_weekdays smallint[], p_start_surah integer, p_start_ayah integer,
  p_approved_revision bigint, p_stage text, p_grade text, p_scope_token text, p_legacy boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE s public.students%ROWTYPE;
        c public.circles%ROWTYPE;
        v_revision bigint;
        v_scope text;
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
  c:=private.quran_default_circle(s.circle_id);
  IF (s.org_id,s.complex_id) IS DISTINCT FROM (c.org_id,c.complex_id) THEN
    RAISE EXCEPTION 'بيانات الحلقة والطالب لا تتوافق.' USING ERRCODE='42501';
  END IF;
  -- Serialize activation with the circle override and complex fallback changes.
  PERFORM pg_advisory_xact_lock_shared(hashtextextended('sanabil:circle-plan:' || c.id,0));
  PERFORM pg_advisory_xact_lock_shared(hashtextextended('sanabil:complex-plan:' || c.complex_id,0));
  SELECT d.approved,d.approved_revision INTO cfg,v_revision FROM public.circle_plan_defaults d
    WHERE d.circle_id=c.id AND d.org_id=c.org_id AND d.complex_id=c.complex_id AND d.approved IS NOT NULL;
  IF FOUND THEN
    v_scope:='circle:'||c.id;
  ELSE
    SELECT d.approved,d.approved_revision INTO cfg,v_revision FROM public.complex_plan_defaults d
      WHERE d.complex_id=c.complex_id AND d.org_id=c.org_id;
    v_scope:='complex:'||c.complex_id;
  END IF;
  IF cfg IS NULL OR p_approved_revision IS DISTINCT FROM v_revision
     OR (p_legacy AND v_scope IS DISTINCT FROM 'complex:'||c.complex_id)
     OR (NOT p_legacy AND p_scope_token IS DISTINCT FROM v_scope) THEN
    RAISE EXCEPTION 'تغيّرت الافتراضية أو نطاقها. أعد فتح نموذج الطالب.' USING ERRCODE='40001';
  END IF;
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
      'source',CASE WHEN v_scope='circle:'||c.id THEN 'circle_default' ELSE 'complex_default' END,
      'name',cfg->'name','complexDefaultRevision',v_revision,'defaultScope',v_scope,'grade',p_grade,'stage',p_stage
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

REVOKE ALL ON FUNCTION private.apply_effective_plan_default(text,text,date,smallint[],integer,integer,bigint,text,text,text,boolean) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.apply_circle_plan_default(
 p_student_id text,p_teacher_id text,p_start_date date,p_excluded_weekdays smallint[],
 p_start_surah integer,p_start_ayah integer,p_approved_revision bigint,p_stage text,p_grade text,p_scope_token text
) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
 SELECT private.apply_effective_plan_default(p_student_id,p_teacher_id,p_start_date,p_excluded_weekdays,
   p_start_surah,p_start_ayah,p_approved_revision,p_stage,p_grade,p_scope_token,false);
$$;
REVOKE ALL ON FUNCTION public.apply_circle_plan_default(text,text,date,smallint[],integer,integer,bigint,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_circle_plan_default(text,text,date,smallint[],integer,integer,bigint,text,text,text) TO authenticated;

-- Older cached clients can still use a complex default, but never bypass a circle override.
CREATE OR REPLACE FUNCTION public.apply_complex_plan_default(
 p_student_id text,p_teacher_id text,p_start_date date,p_excluded_weekdays smallint[],
 p_start_surah integer,p_start_ayah integer,p_approved_revision bigint,p_stage text DEFAULT NULL,p_grade text DEFAULT NULL
) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path TO '' AS $$
 SELECT private.apply_effective_plan_default(p_student_id,p_teacher_id,p_start_date,p_excluded_weekdays,
   p_start_surah,p_start_ayah,p_approved_revision,p_stage,p_grade,NULL,true);
$$;
REVOKE ALL ON FUNCTION public.apply_complex_plan_default(text,text,date,smallint[],integer,integer,bigint,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apply_complex_plan_default(text,text,date,smallint[],integer,integer,bigint,text,text) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
