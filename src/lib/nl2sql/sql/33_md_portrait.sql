-- 33_md_portrait.sql
--
-- THE PORTRAITS OF THE PLANT'S HEADS (src/lib/mdPortraits/, the DSP story card, tab "Heads of DSP"): the framed portraits of the 29 Managing Directors / Chief Executives from 1956, photographed in the Managing Director's
-- conference room and cleaned for the card. They are a record the plant cannot get again, so each picture is a ROW of this table (about 20-50 KB), not a file in the web folder:
--   * nobody can fetch it by an address; the application serves it to SIGNED-IN people only, to a page that shows it (/api/md-portrait/<id>);
--   * the database's own backups hold it (Supabase: daily backups; take a manual one before any bulk change);
--   * the application never deletes a row, and the table itself refuses a DELETE (the trigger below) unless the same transaction says on purpose:   SET LOCAL md.allow_delete = 'on';
--   * each row carries the SHA-256 fingerprint of its picture, so that  npm run load:md-portraits -- check  can prove the stored pictures are exactly the ones that were loaded.
-- The name and the dates are kept beside the picture, so that the table alone is the complete record of who is in which picture.
--
-- Closed to the browser (row level security on; nothing granted to anon or authenticated). Safe to run more than once. Run it in the Supabase SQL editor (the whole file at once), then load the pictures:
--   npm run load:md-portraits

CREATE TABLE IF NOT EXISTS public.md_portrait (
  id           varchar(40)  PRIMARY KEY,                       -- the key used by the card (src/tools/dsphistory/heads.ts)
  position     integer      NOT NULL CHECK (position >= 1),         -- 1 = the first head; the order in which they took charge
  name         varchar(120) NOT NULL,
  tenure_from  date         NOT NULL,
  tenure_to    date,                                            -- empty for the head now in charge
  mime         varchar(40)  NOT NULL CHECK (mime IN ('image/webp', 'image/jpeg', 'image/png')),
  bytes        bytea        NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 524288),
  bytes_len    integer      NOT NULL CHECK (bytes_len = octet_length(bytes)),
  sha256       char(64)     NOT NULL,
  loaded_at    timestamptz  NOT NULL DEFAULT now()
);

ALTER TABLE public.md_portrait ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.md_portrait FROM anon, authenticated;

-- A portrait is never deleted by accident.
CREATE OR REPLACE FUNCTION public.md_portrait_keep() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('md.allow_delete', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'md_portrait rows are kept. To delete one on purpose, run SET LOCAL md.allow_delete = ''on'' in the same transaction.';
  END IF;
  RETURN OLD;
END
$$;
DROP TRIGGER IF EXISTS md_portrait_keep ON public.md_portrait;
CREATE TRIGGER md_portrait_keep BEFORE DELETE ON public.md_portrait FOR EACH ROW EXECUTE FUNCTION public.md_portrait_keep();

SELECT count(*) AS portraits_saved FROM public.md_portrait;
