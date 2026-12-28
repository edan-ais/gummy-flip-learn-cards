ALTER TABLE public.materials ADD COLUMN read_path text;
ALTER TABLE public.materials ADD COLUMN pdf_pages jsonb;
ALTER POLICY "Owners read study builds" ON public.study_builds USING(owner_id=(select auth.uid()));