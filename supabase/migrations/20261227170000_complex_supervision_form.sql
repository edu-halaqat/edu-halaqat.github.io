BEGIN;
CREATE TABLE IF NOT EXISTS public.complex_supervision_forms (
 complex_id text PRIMARY KEY REFERENCES public.complexes(id),
 org_id text NOT NULL,
 rubric jsonb NOT NULL,
 revision bigint NOT NULL DEFAULT 1,
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.complex_supervision_forms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.complex_supervision_forms FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.assert_manage_supervision_form(p_complex_id text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE c public.complexes%ROWTYPE;
BEGIN
 SELECT * INTO c FROM public.complexes WHERE id=p_complex_id AND active;
 IF NOT FOUND OR (SELECT auth.uid()) IS NULL OR NOT COALESCE(private.active_user(),false)
    OR NOT COALESCE(private.can_manage_complex_plan_default(c.org_id,c.id),false) THEN
   RAISE EXCEPTION 'لا تملك صلاحية إدارة استمارة هذه الجهة.' USING ERRCODE='42501';
 END IF;
 RETURN c.org_id;
END $$;
REVOKE ALL ON FUNCTION private.assert_manage_supervision_form(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_complex_supervision_form(p_complex_id text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE scope_org text; f public.complex_supervision_forms%ROWTYPE;
BEGIN
 scope_org:=private.assert_manage_supervision_form(p_complex_id);
 SELECT * INTO f FROM public.complex_supervision_forms WHERE complex_id=p_complex_id AND org_id=scope_org;
 RETURN jsonb_build_object('rubric',f.rubric,'revision',COALESCE(f.revision,0));
END $$;
REVOKE ALL ON FUNCTION public.get_complex_supervision_form(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_complex_supervision_form(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.read_visit_rubric(p_visit_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $$
DECLARE v public.supervision_visits%ROWTYPE; result jsonb;
BEGIN
 SELECT * INTO v FROM public.supervision_visits WHERE id=p_visit_id;
 IF NOT FOUND OR (SELECT auth.uid()) IS NULL OR NOT COALESCE(private.active_user(),false)
   OR NOT COALESCE(private.can_access(v.org_id,v.complex_id,v.circle_id,
     ARRAY['admin','manager','supervisor']::public.app_role[]),false) THEN
  RAISE EXCEPTION 'لا تملك صلاحية عرض استمارة هذه الزيارة.' USING ERRCODE='42501';
 END IF;
 SELECT rubric INTO result FROM public.complex_supervision_forms WHERE complex_id=v.complex_id AND org_id=v.org_id;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.read_visit_rubric(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.read_visit_rubric(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_complex_supervision_form(p_complex_id text,p_rubric jsonb,p_revision bigint)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE scope_org text; result bigint; i integer; v jsonb; k text;
BEGIN
 scope_org:=private.assert_manage_supervision_form(p_complex_id);
 IF jsonb_typeof(p_rubric) IS DISTINCT FROM 'array' OR pg_column_size(p_rubric)>28000 THEN
   RAISE EXCEPTION 'صيغة الاستمارة غير صالحة.' USING ERRCODE='22023';
 END IF;
 IF jsonb_array_length(p_rubric)<>18 THEN
   RAISE EXCEPTION 'أدخل ١٨ بندًا للتقويم.' USING ERRCODE='22023';
 END IF;
 FOR i IN 0..17 LOOP
   v:=p_rubric->i;
   IF jsonb_typeof(v) IS DISTINCT FROM 'object' OR v->>'id' IS DISTINCT FROM ('t'||lpad((i+1)::text,2,'0')) THEN
     RAISE EXCEPTION 'ترقيم البنود غير صالح.' USING ERRCODE='22023';
   END IF;
   FOREACH k IN ARRAY ARRAY['section','skill','indicator'] LOOP
     IF jsonb_typeof(v->k) IS DISTINCT FROM 'string' OR length(btrim(v->>k)) NOT BETWEEN 1 AND 400 THEN
       RAISE EXCEPTION 'أدخل نصًا صالحًا لجميع حقول البند.' USING ERRCODE='22023';
     END IF;
   END LOOP;
 END LOOP;
 IF p_revision=0 THEN
   INSERT INTO public.complex_supervision_forms(complex_id,org_id,rubric,updated_by)
   VALUES(p_complex_id,scope_org,p_rubric,(SELECT auth.uid()))
   ON CONFLICT(complex_id) DO NOTHING RETURNING revision INTO result;
 ELSE
   UPDATE public.complex_supervision_forms
      SET rubric=p_rubric, revision=revision+1, updated_at=now(), updated_by=(SELECT auth.uid())
    WHERE complex_id=p_complex_id AND org_id=scope_org AND revision=p_revision RETURNING revision INTO result;
 END IF;
 IF result IS NULL THEN
   RAISE EXCEPTION 'حُدّثت الاستمارة في جلسة أخرى. أعد فتحها قبل الحفظ.' USING ERRCODE='40001';
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.save_complex_supervision_form(text,jsonb,bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_complex_supervision_form(text,jsonb,bigint) TO authenticated;
COMMIT;
