ALTER POLICY "Students read their own practice test" ON public.practice_runs USING ((select auth.uid()) = user_id);
ALTER POLICY "Students save their own practice test" ON public.practice_runs WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "Students update their own practice test" ON public.practice_runs USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER POLICY "Students remove their own practice test" ON public.practice_runs USING ((select auth.uid()) = user_id);