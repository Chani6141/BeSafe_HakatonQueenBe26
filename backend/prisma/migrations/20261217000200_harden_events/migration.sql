BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, public;

-- Leave unrelated tables and the backend owner alone. Local PostgreSQL
-- installations need not define the two Supabase API roles.
REVOKE ALL PRIVILEGES ON TABLE public.rules, public.rules_version,
  public.flag_events, public.flag_event_rules FROM PUBLIC;
DO $$
DECLARE api_role text;
BEGIN
  FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.rules, public.rules_version,
      public.flag_events, public.flag_event_rules FROM %I', api_role);
  END LOOP;
END $$;

ALTER TABLE public.flag_event_rules ADD COLUMN "matchOrder" integer;
-- Older links did not record the original order. Reconstruct the best
-- available ranking once, then always use the incoming array index.
WITH ranked AS (
  SELECT l."eventId", l."ruleId",
    row_number() OVER (PARTITION BY l."eventId"
      ORDER BY r.severity DESC, r."sortOrder", r."ruleId" COLLATE "C") - 1 AS pos
  FROM public.flag_event_rules l JOIN public.rules r USING ("ruleId")
)
UPDATE public.flag_event_rules l SET "matchOrder" = ranked.pos
FROM ranked WHERE l."eventId" = ranked."eventId" AND l."ruleId" = ranked."ruleId";
ALTER TABLE public.flag_event_rules
  ALTER COLUMN "matchOrder" SET NOT NULL,
  ADD CONSTRAINT valid_match_order CHECK ("matchOrder" BETWEEN 0 AND 49);
CREATE UNIQUE INDEX "flag_event_rules_eventId_matchOrder_key"
  ON public.flag_event_rules ("eventId", "matchOrder");

CREATE FUNCTION public.protect_rules_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'Cannot remove the rules version counter' USING ERRCODE = '23514';
END $$;
CREATE TRIGGER preserve_version BEFORE DELETE OR TRUNCATE ON public.rules_version
  FOR EACH STATEMENT EXECUTE FUNCTION public.protect_rules_version();

CREATE OR REPLACE FUNCTION public.bump_rules_version() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  -- Serialize rule writes on the singleton before checking the active set.
  UPDATE public.rules_version SET "rulesVersion" = "rulesVersion" + 1 WHERE id = 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Missing rules version counter' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM public.rules WHERE active OFFSET 50) THEN
    RAISE EXCEPTION 'More than 50 active rules' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.bump_rules_version(), public.protect_rules_version() FROM PUBLIC;
COMMIT;
