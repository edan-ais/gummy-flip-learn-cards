ALTER TABLE public.materials ADD COLUMN organized_hash text;
ALTER TABLE public.personal_notes ADD COLUMN organized_hash text;
UPDATE public.materials m SET organized_hash=md5(m.extracted_text) FROM public.exams e WHERE e.id=m.exam_id AND e.status='ready' AND m.extracted_text<>'' AND (EXISTS(SELECT 1 FROM public.cards c WHERE c.exam_id=e.id) OR EXISTS(SELECT 1 FROM public.sections s WHERE s.exam_id=e.id));
UPDATE public.personal_notes n SET organized_hash=md5(n.body) FROM public.exams e WHERE e.id=n.exam_id AND e.status='ready' AND (EXISTS(SELECT 1 FROM public.cards c WHERE c.exam_id=e.id) OR EXISTS(SELECT 1 FROM public.sections s WHERE s.exam_id=e.id));
CREATE TABLE public.study_builds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE, owner_id uuid NOT NULL, status text NOT NULL DEFAULT 'running' CHECK(status IN ('running','completed','failed')), inputs jsonb NOT NULL, charges jsonb NOT NULL DEFAULT '{}'::jsonb, cost integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.study_builds TO authenticated;
GRANT ALL ON public.study_builds TO service_role;
ALTER TABLE public.study_builds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read study builds" ON public.study_builds FOR SELECT TO authenticated USING(owner_id=auth.uid());
CREATE UNIQUE INDEX study_builds_one_running ON public.study_builds(exam_id) WHERE status='running';
CREATE INDEX study_builds_owner ON public.study_builds(owner_id);
CREATE INDEX study_builds_exam ON public.study_builds(exam_id);
CREATE OR REPLACE FUNCTION public.study_build_inputs(_exam uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
IF NOT EXISTS(SELECT 1 FROM exams WHERE id=_exam AND owner_id=auth.uid() AND NOT is_sample) THEN RAISE EXCEPTION 'Exam not found'; END IF;
IF EXISTS(SELECT 1 FROM materials WHERE exam_id=_exam AND mime='text/x-studylamb-script') THEN RAISE EXCEPTION 'Edit your script from Home to preserve its exact words.'; END IF;
SELECT jsonb_build_object('materials',COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.created_at,m.id) FROM materials m WHERE m.exam_id=_exam AND (m.organized_hash IS DISTINCT FROM md5(m.extracted_text))), '[]'::jsonb), 'notes',COALESCE((SELECT jsonb_agg(to_jsonb(n) ORDER BY n.created_at,n.id) FROM personal_notes n WHERE n.exam_id=_exam AND n.user_id=auth.uid() AND n.organized_hash IS DISTINCT FROM md5(n.body) AND btrim(n.body)<>''),'[]'::jsonb),'context', COALESCE((SELECT jsonb_agg(jsonb_build_object('name',m.name,'mime',m.mime,'text',m.extracted_text) ORDER BY m.created_at,m.id) FROM materials m WHERE m.exam_id=_exam AND m.organized_hash=md5(m.extracted_text) AND m.extracted_text<>''),'[]'::jsonb)) INTO result;
RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.study_build_inputs(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.study_build_inputs(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.claim_study_build(_exam uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE snapshot jsonb; bid uuid;
BEGIN
PERFORM 1 FROM exams WHERE id=_exam AND owner_id=auth.uid() FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Exam not found'; END IF;
IF EXISTS(SELECT 1 FROM study_builds WHERE exam_id=_exam AND status='running') THEN RETURN jsonb_build_object('busy',true); END IF;
snapshot:=study_build_inputs(_exam);
IF jsonb_array_length(snapshot->'materials')+jsonb_array_length(snapshot->'notes')=0 THEN RETURN jsonb_build_object('empty',true); END IF;
INSERT INTO study_builds(exam_id,owner_id,inputs) VALUES(_exam,auth.uid(),snapshot) RETURNING id INTO bid;
UPDATE exams SET status='processing',error=NULL WHERE id=_exam;
RETURN jsonb_build_object('id',bid,'inputs',snapshot);
END $$;
REVOKE ALL ON FUNCTION public.claim_study_build(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.claim_study_build(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.charge_study_build(_build uuid,_step text,_cost integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b study_builds;
BEGIN
SELECT * INTO b FROM study_builds WHERE id=_build AND owner_id=auth.uid() FOR UPDATE;
IF NOT FOUND OR b.status<>'running' THEN RAISE EXCEPTION 'Build not active'; END IF;
IF b.charges ? _step THEN RETURN; END IF;
IF _cost<0 THEN RAISE EXCEPTION 'Invalid cost'; END IF;
IF _cost>0 THEN PERFORM spend_gems(_cost,'Build study set ('||_step||')'); END IF;
UPDATE study_builds SET cost=cost+_cost,charges=charges||jsonb_build_object(_step,_cost) WHERE id=_build;
END $$;
REVOKE ALL ON FUNCTION public.charge_study_build(uuid,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.charge_study_build(uuid,text,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.finish_study_build(_build uuid,_sections jsonb,_texts jsonb) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b study_builds; s jsonb; c jsonb; m jsonb; n jsonb; sid uuid; sp integer; cp integer; qp integer; pp integer; added integer:=0;
BEGIN
SELECT * INTO b FROM study_builds WHERE id=_build FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Build not found'; END IF;
IF b.status='completed' THEN RETURN 0; END IF;
IF b.status<>'running' THEN RAISE EXCEPTION 'Build not active'; END IF;
PERFORM 1 FROM exams WHERE id=b.exam_id AND owner_id=b.owner_id FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Exam not found'; END IF;
IF NOT b.charges ? 'reading' OR NOT b.charges ? 'organizing' THEN RAISE EXCEPTION 'Build has not been charged'; END IF;
FOR m IN SELECT value FROM jsonb_array_elements(b.inputs->'materials') LOOP
PERFORM 1 FROM materials WHERE id=(m->>'id')::uuid AND exam_id=b.exam_id AND extracted_text=m->>'extracted_text' AND storage_path IS NOT DISTINCT FROM (m->>'storage_path') FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Materials changed during the build. Try again.'; END IF;
IF NOT _texts ? (m->>'id') THEN RAISE EXCEPTION 'Missing material text'; END IF;
END LOOP;
FOR n IN SELECT value FROM jsonb_array_elements(b.inputs->'notes') LOOP
PERFORM 1 FROM personal_notes WHERE id=(n->>'id')::uuid AND exam_id=b.exam_id AND body=n->>'body' FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Notes changed during the build. Try again.'; END IF;
END LOOP;
IF jsonb_array_length(_sections)=0 THEN RAISE EXCEPTION 'No study content'; END IF;
SELECT COALESCE(max(position)+1,0) INTO sp FROM sections WHERE exam_id=b.exam_id;
SELECT COALESCE(max(position)+1,0) INTO cp FROM cards WHERE exam_id=b.exam_id;
SELECT COALESCE(max(position)+1,0) INTO qp FROM questions WHERE exam_id=b.exam_id;
SELECT COALESCE(max(position)+1,0) INTO pp FROM podcasts WHERE exam_id=b.exam_id;
FOR s IN SELECT value FROM jsonb_array_elements(_sections) LOOP
INSERT INTO sections(exam_id,position,title,summary) VALUES(b.exam_id,sp,s->>'title',s->>'summary') RETURNING id INTO sid;
FOR c IN SELECT value FROM jsonb_array_elements(s->'cards') LOOP
INSERT INTO cards(exam_id,section_id,position,q,a) VALUES(b.exam_id,sid,cp,c->>'q',c->>'a'); cp:=cp+1; added:=added+1;
END LOOP;
FOR c IN SELECT value FROM jsonb_array_elements(s->'questions') LOOP
INSERT INTO questions(exam_id,section_id,position,q,a) VALUES(b.exam_id,sid,qp,c->>'q',c->>'a'); qp:=qp+1;
END LOOP;
INSERT INTO podcasts(exam_id,section_id,position,title,detail) VALUES(b.exam_id,sid,pp,s->>'title',s->>'summary'); sp:=sp+1; pp:=pp+1;
END LOOP;
FOR m IN SELECT value FROM jsonb_array_elements(b.inputs->'materials') LOOP
UPDATE materials SET extracted_text=_texts->>(m->>'id'),organized_hash=md5(_texts->>(m->>'id')) WHERE id=(m->>'id')::uuid;
END LOOP;
FOR n IN SELECT value FROM jsonb_array_elements(b.inputs->'notes') LOOP
UPDATE personal_notes SET organized_hash=md5(n->>'body') WHERE id=(n->>'id')::uuid;
END LOOP;
UPDATE study_builds SET status='completed' WHERE id=_build;
UPDATE exams SET status='ready',error=NULL WHERE id=b.exam_id;
RETURN added;
END $$;
REVOKE ALL ON FUNCTION public.finish_study_build(uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_study_build(uuid,jsonb,jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.fail_study_build(_build uuid,_error text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b study_builds;
BEGIN
SELECT * INTO b FROM study_builds WHERE id=_build FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Build not found'; END IF;
IF b.status='completed' THEN RETURN false; END IF;
IF b.status='failed' THEN RETURN true; END IF;
IF b.cost>0 THEN PERFORM credit_gems(b.owner_id,b.cost,'Refund: Build study set','build:'||b.id::text); END IF;
UPDATE study_builds SET status='failed' WHERE id=b.id;
UPDATE exams SET status=CASE WHEN EXISTS(SELECT 1 FROM cards WHERE exam_id=b.exam_id) THEN 'ready' ELSE 'failed' END,error=_error WHERE id=b.exam_id;
RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.fail_study_build(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.fail_study_build(uuid,text) TO service_role;