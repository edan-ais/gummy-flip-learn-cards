CREATE OR REPLACE FUNCTION public.charge_study_build(_build uuid,_step text,_cost integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE b study_builds; prior_sub text;
BEGIN
SELECT * INTO b FROM study_builds WHERE id=_build FOR UPDATE;
IF NOT FOUND OR b.status<>'running' THEN RAISE EXCEPTION 'Build not active'; END IF;
IF b.charges ? _step THEN RETURN; END IF;
IF _cost<0 THEN RAISE EXCEPTION 'Invalid cost'; END IF;
IF _cost>0 THEN
prior_sub:=current_setting('request.jwt.claim.sub',true);
PERFORM set_config('request.jwt.claim.sub',b.owner_id::text,true);
PERFORM spend_gems(_cost,'Build study set ('||_step||')');
PERFORM set_config('request.jwt.claim.sub',COALESCE(prior_sub,''),true);
END IF;
UPDATE study_builds SET cost=cost+_cost,charges=charges||jsonb_build_object(_step,_cost) WHERE id=_build;
END $$;
REVOKE ALL ON FUNCTION public.charge_study_build(uuid,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.charge_study_build(uuid,text,integer) TO service_role;