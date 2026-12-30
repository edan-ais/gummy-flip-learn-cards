-- Study sets build on the server, so closing the app no longer kills them.
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron;
ALTER TABLE public.study_builds
  ADD COLUMN IF NOT EXISTS dispatch_token uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS phase text NOT NULL DEFAULT 'queued',
  ADD COLUMN IF NOT EXISTS expected_seconds integer NOT NULL DEFAULT 120,
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dispatched_at timestamptz,
  ADD COLUMN IF NOT EXISTS heartbeat_at timestamptz,
  ADD COLUMN IF NOT EXISTS finished_at timestamptz;
CREATE OR REPLACE FUNCTION public.dispatch_study_build(_build uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b study_builds;
BEGIN
UPDATE study_builds SET dispatched_at=now() WHERE id=_build AND status='running' RETURNING * INTO b;
IF NOT FOUND THEN RETURN; END IF;
PERFORM net.http_post(url:='https://studylamb.com/api/study-build', body:=jsonb_build_object('build',b.id,'token',b.dispatch_token), headers:='{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds:=600000);
END $$;
CREATE OR REPLACE FUNCTION public.take_study_build(_build uuid,_token uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
UPDATE study_builds SET heartbeat_at=now(),attempts=attempts+1 WHERE id=_build AND dispatch_token=_token AND status='running' AND attempts<3 AND (heartbeat_at IS NULL OR heartbeat_at<now()-interval '60 seconds');
RETURN FOUND;
END $$;
-- Every minute: restart a build whose worker went quiet; after 3 tries or 20 minutes, give up and refund.
CREATE OR REPLACE FUNCTION public.watch_study_builds() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b study_builds;
BEGIN
FOR b IN SELECT * FROM study_builds WHERE status='running' AND COALESCE(heartbeat_at,dispatched_at,created_at)<now()-interval '75 seconds' FOR UPDATE SKIP LOCKED LOOP
IF b.attempts>=3 OR b.created_at<now()-interval '20 minutes' THEN
PERFORM fail_study_build(b.id,'Lamby could not finish this one, so your BrainBucks were returned. Tap Try again.');
ELSIF b.heartbeat_at IS NOT NULL OR b.dispatched_at IS NULL OR b.dispatched_at<now()-interval '5 minutes' THEN
PERFORM dispatch_study_build(b.id);
END IF;
END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_study_build(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.take_study_build(uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.watch_study_builds() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_study_build(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.take_study_build(uuid,uuid) TO service_role;
SELECT cron.schedule('watch-study-builds','* * * * *','SELECT public.watch_study_builds()');
