-- 35_error_log_all_apps.sql
--
-- ONE ERROR LOG FOR THE THREE APPS (owner, 2026-12-15). public.app_error_log (31_app_error_log.sql) now says WHICH APP an error is from (column app: intranet / ess / ims), and ESS and IMS can write to it.
-- ESS and IMS log in as restricted roles (ess_app, ims_app) that cannot touch public.app_error_log. They get ONE function only, error_intake.log_error: it adds an error or counts one more of the same, and nothing else,
-- so an app that is broken into cannot read, change or empty the log. The function runs with the owner's rights (SECURITY DEFINER) and a fixed search_path. Read the log with   npm run errors   in the intranet.
-- Run this once in the Supabase SQL editor, as the owner. Safe to run more than once. (The intranet also adds the app column by itself on first use; the function and the grants are only made here.)

ALTER TABLE public.app_error_log ADD COLUMN IF NOT EXISTS app text NOT NULL DEFAULT 'intranet';
CREATE INDEX IF NOT EXISTS app_error_log_app_idx ON public.app_error_log (app, source, last_seen DESC);

CREATE SCHEMA IF NOT EXISTS error_intake;

CREATE OR REPLACE FUNCTION error_intake.log_error(
  p_app text, p_fingerprint text, p_source text, p_message text, p_stack text, p_page text, p_agent text, p_severity text, p_note text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_app NOT IN ('ess', 'ims') OR p_source NOT IN ('browser', 'server') OR coalesce(p_fingerprint, '') !~ '^[0-9a-f]{40}$' THEN
    RAISE EXCEPTION 'error_intake: not accepted';
  END IF;
  -- a flood of invented errors makes at most 1,500 rows per app and source before the daily clean-up; an error already in the log is still counted
  IF NOT EXISTS (SELECT 1 FROM public.app_error_log WHERE fingerprint = p_fingerprint)
     AND (SELECT count(*) FROM public.app_error_log WHERE app = p_app AND source = p_source) >= 1500 THEN
    RETURN;
  END IF;
  INSERT INTO public.app_error_log (fingerprint, app, source, message, stack, page, agent, severity, note, triaged_by)
  VALUES (
    p_fingerprint, p_app, p_source, left(coalesce(p_message, ''), 1000), left(p_stack, 3000), left(p_page, 200), left(p_agent, 160),
    CASE WHEN p_severity IN ('serious', 'minor', 'noise') THEN p_severity ELSE 'unrated' END,
    CASE WHEN p_severity IN ('serious', 'minor', 'noise') THEN left(p_note, 300) END,
    CASE WHEN p_severity IN ('serious', 'minor', 'noise') THEN 'rule' END
  )
  ON CONFLICT (fingerprint) DO UPDATE SET
    occurrences = public.app_error_log.occurrences + 1,
    last_seen = now(),
    status = CASE WHEN public.app_error_log.status = 'resolved' THEN 'new' ELSE public.app_error_log.status END,
    alerted_at = CASE WHEN public.app_error_log.status = 'resolved' THEN NULL ELSE public.app_error_log.alerted_at END;
END;
$$;

REVOKE ALL ON SCHEMA error_intake FROM PUBLIC;
REVOKE ALL ON FUNCTION error_intake.log_error(text, text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT USAGE ON SCHEMA error_intake TO ims_app, ess_app;
GRANT EXECUTE ON FUNCTION error_intake.log_error(text, text, text, text, text, text, text, text, text) TO ims_app, ess_app;

-- Rollback: DROP FUNCTION error_intake.log_error(text, text, text, text, text, text, text, text, text); DROP SCHEMA error_intake; (the app column can stay.)
