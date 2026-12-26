-- 34_ims_access_role.sql
--
-- THE IMS ACCESS MANAGER GETS ITS OWN, SMALL DATABASE SIGN-IN (owner asked for the best protection, 2026-12-12).
-- Today every tool of the intranet connects as `postgres`, the owner of everything. If a bug or an injection anywhere in the intranet were ever used, it could rewrite the list of who administers IMS. With this file the tool that changes that list
-- uses a login that can do ONLY what it needs:
--   ims.cit_roster            read, add a line, change a line; it can NEVER delete one (and nobody can, by accident: a rule of the table itself, below, refuses every DELETE, TRUNCATE and change of a ticket number)
--   public."user"             read four columns only: ticket, name, designation, department id  (no password, no mobile, no e-mail)
--   public.departments        read id and name
--   public.facility_delegate  read, add, change, but only its OWN rows (facility = 'ims_access')
--   public.facility_audit     read and add, but only its OWN rows; the history stays append only (its trigger refuses every change and delete, for everybody)
--   nothing else: no other table of the intranet, no other schema.
-- Run once, by hand, as the schema owner (postgres), AFTER sql 17 (the facility tables) and the IMS project's sql/postgres/13 and 16. Safe to run twice.
--
-- THEN, by hand (I never write a password in a file):
--   1. In the Supabase SQL editor:   ALTER ROLE ims_access_app PASSWORD '<a long random password>';
--   2. Put its connection string in the host's environment (and in .env.local for development) as IMS_ACCESS_DATABASE_URL. On Supabase's pooler the user name is  ims_access_app.<project-ref>  (the same project-ref as in DATABASE_URL), e.g.
--        postgresql://ims_access_app.<project-ref>:<password>@<same pooler host and port as DATABASE_URL>/postgres
--   3. Optional, stronger: IMS_ACCESS_DATABASE_CA = the provider's certificate authority text, so the connection also CHECKS the server's certificate (without it the link is encrypted but the server is not verified).
--   In production (APP_PHASE=production) the tool refuses to run without IMS_ACCESS_DATABASE_URL.
--
-- NOTE: the IMS project's sql/postgres/13_cit_role_roster.sql DELETEs stale lines when it is run again; after this file it would be refused by the rule below. To run it deliberately:
--   ALTER TABLE ims.cit_roster DISABLE TRIGGER cit_roster_no_delete;  ... run 13 ...  ALTER TABLE ims.cit_roster ENABLE TRIGGER cit_roster_no_delete;

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ims_access_app') THEN
    CREATE ROLE ims_access_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA ims, public TO ims_access_app;

-- the IMS list: no DELETE for this login
REVOKE ALL ON ims.cit_roster FROM ims_access_app;
GRANT SELECT, INSERT, UPDATE ON ims.cit_roster TO ims_access_app;

-- the people directory: only what the tool shows
REVOKE ALL ON public."user" FROM ims_access_app;
GRANT SELECT ("ticketNo", name, designation, "departmentId") ON public."user" TO ims_access_app;
REVOKE ALL ON public.departments FROM ims_access_app;
GRANT SELECT (id, name) ON public.departments TO ims_access_app;

-- the shared facility tables: only this tool's rows (both tables have row level security on and, until now, no policy at all)
REVOKE ALL ON public.facility_delegate, public.facility_audit FROM ims_access_app;
GRANT SELECT, INSERT, UPDATE ON public.facility_delegate TO ims_access_app;
GRANT SELECT, INSERT ON public.facility_audit TO ims_access_app;

DROP POLICY IF EXISTS ims_access_app_delegate ON public.facility_delegate;
CREATE POLICY ims_access_app_delegate ON public.facility_delegate FOR ALL TO ims_access_app
  USING (facility = 'ims_access') WITH CHECK (facility = 'ims_access');
DROP POLICY IF EXISTS ims_access_app_audit_read ON public.facility_audit;
CREATE POLICY ims_access_app_audit_read ON public.facility_audit FOR SELECT TO ims_access_app USING (facility = 'ims_access');
DROP POLICY IF EXISTS ims_access_app_audit_add ON public.facility_audit;
CREATE POLICY ims_access_app_audit_add ON public.facility_audit FOR INSERT TO ims_access_app WITH CHECK (facility = 'ims_access');

-- the rule of the table itself: a line of ims.cit_roster is never deleted and never given to another ticket (IMS needs the line to show who took calls in the past)
CREATE OR REPLACE FUNCTION ims.cit_roster_protect() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.ticket_no IS DISTINCT FROM OLD.ticket_no THEN
      RAISE EXCEPTION 'ims.cit_roster: the ticket number of a line cannot be changed';
    END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'ims.cit_roster: a line is never deleted; withdraw it (withdrawn_at) instead';
END
$f$;
DROP TRIGGER IF EXISTS cit_roster_no_delete ON ims.cit_roster;
CREATE TRIGGER cit_roster_no_delete BEFORE DELETE OR TRUNCATE ON ims.cit_roster FOR EACH STATEMENT EXECUTE FUNCTION ims.cit_roster_protect();
DROP TRIGGER IF EXISTS cit_roster_keep_ticket ON ims.cit_roster;
CREATE TRIGGER cit_roster_keep_ticket BEFORE UPDATE ON ims.cit_roster FOR EACH ROW EXECUTE FUNCTION ims.cit_roster_protect();

COMMIT;

-- Check (read-only): the login's privileges, expect:  cit_roster SELECT/INSERT/UPDATE and NO DELETE;  user/departments SELECT on the listed columns only.
SELECT table_schema || '.' || table_name AS table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges
  FROM information_schema.role_table_grants WHERE grantee = 'ims_access_app' GROUP BY 1 ORDER BY 1;

-- Rollback (back to the owner's login for this tool: unset IMS_ACCESS_DATABASE_URL in development; in production the tool will not run without it):
-- BEGIN;
-- DROP TRIGGER IF EXISTS cit_roster_no_delete ON ims.cit_roster; DROP TRIGGER IF EXISTS cit_roster_keep_ticket ON ims.cit_roster; DROP FUNCTION IF EXISTS ims.cit_roster_protect();
-- DROP POLICY IF EXISTS ims_access_app_delegate ON public.facility_delegate; DROP POLICY IF EXISTS ims_access_app_audit_read ON public.facility_audit; DROP POLICY IF EXISTS ims_access_app_audit_add ON public.facility_audit;
-- REVOKE ALL ON ims.cit_roster, public."user", public.departments, public.facility_delegate, public.facility_audit FROM ims_access_app;
-- REVOKE USAGE ON SCHEMA ims, public FROM ims_access_app;
-- DROP ROLE ims_access_app;
-- COMMIT;
