-- 36_pax_default_admins.sql
--
-- EVERY IMS ADMIN AND SUPER ADMIN MAY CHANGE THE PAX DIRECTORY BY DEFAULT; THE HOD CAN WITHDRAW IT FROM ANYONE (owner's decision, 2026-12-22).
-- Who is an IMS admin or super admin is not written here: the PAX editor asks ims.employee_role(ticket), the same answer IMS itself uses when the person signs in ('admin' or 'sys_admin'), so a person who leaves the IMS lists loses this right by himself.
-- The only thing this file adds is the memory of a WITHDRAWAL: one small table. A line with restored_at empty means "the HOD withdrew this person's right"; giving it back sets restored_at (the line stays as history).
-- The IMS project reads the table (three columns, read only) to know whether to show the person a button on a card of the PAX directory check or only the information.
-- Run once, by hand, as the schema owner (postgres), in the Supabase SQL editor (the whole file at once). Safe to run twice. Until it is run, the PAX editor works as before (the HOD and the executives the HOD authorised), and IMS shows no button to anyone.

BEGIN;

CREATE TABLE IF NOT EXISTS public.facility_default_withdrawn (
  id                  integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  facility            text        NOT NULL CHECK (facility ~ '^[a-z][a-z_]{1,30}$'),   -- 'pax' now
  ticket_no           text        NOT NULL CHECK (ticket_no ~ '^[1-9][0-9]{5}$'),
  name                text        NOT NULL,
  withdrawn_by_ticket text        NOT NULL,
  withdrawn_by_name   text        NOT NULL,
  withdrawn_at        timestamptz NOT NULL DEFAULT now(),
  restored_at         timestamptz,
  restored_by_ticket  text,
  restored_by_name    text,
  CHECK ((restored_at IS NULL) = (restored_by_ticket IS NULL))
);
-- One ACTIVE withdrawal per person and tool: a given-back one stays as history, and the right can be withdrawn again later
CREATE UNIQUE INDEX IF NOT EXISTS facility_default_withdrawn_one_active ON public.facility_default_withdrawn (facility, ticket_no) WHERE restored_at IS NULL;

-- Nobody but the application's own connection can touch it, like the other facility tables
ALTER TABLE public.facility_default_withdrawn ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.facility_default_withdrawn FROM anon, authenticated;

-- The narrow, read-only door for the IMS login (the same kind as the PAX directory's, IMS sql/postgres/09): three columns, one SELECT policy
DO $door$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ims_app') THEN
    GRANT USAGE ON SCHEMA public TO ims_app;
    GRANT SELECT (facility, ticket_no, restored_at) ON public.facility_default_withdrawn TO ims_app;
    DROP POLICY IF EXISTS ims_app_read ON public.facility_default_withdrawn;
    CREATE POLICY ims_app_read ON public.facility_default_withdrawn FOR SELECT TO ims_app USING (true);
  END IF;
END
$door$;

COMMIT;

-- Check (read-only): the table exists and is empty at first (nobody has had the right withdrawn), and ims.employee_role answers for a known IMS admin.
SELECT count(*) AS withdrawn_now FROM public.facility_default_withdrawn WHERE restored_at IS NULL;
SELECT ims.employee_role('498301') AS role_of_a_super_admin;

-- Rollback:
-- DROP POLICY ims_app_read ON public.facility_default_withdrawn;  DROP TABLE public.facility_default_withdrawn;
