CREATE TABLE public.practice_runs (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  exam_id uuid NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, exam_id)
);
CREATE INDEX practice_runs_exam_id_idx ON public.practice_runs (exam_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.practice_runs TO authenticated;
GRANT ALL ON public.practice_runs TO service_role;
ALTER TABLE public.practice_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students read their own practice test" ON public.practice_runs FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Students save their own practice test" ON public.practice_runs FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Students update their own practice test" ON public.practice_runs FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Students remove their own practice test" ON public.practice_runs FOR DELETE TO authenticated USING (auth.uid() = user_id);