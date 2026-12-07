// scripts/load-md-portraits.ts
//
// Puts the cleaned portraits of the heads of DSP into the database (public.md_portrait, made by src/lib/nl2sql/sql/33_md_portrait.sql, which the owner runs first). It uses the same database as the application (.env.local).
//
//   npm run load:md-portraits               load (or replace) every portrait from db-seed/md-portraits/<id>.webp, with the head's name and dates from src/tools/dsphistory/heads.ts
//   npm run load:md-portraits -- check      change nothing: say whether every head has its portrait in the database and whether each is exactly the file in db-seed (SHA-256)
//
// It never deletes a row. A file that is missing for a head is reported and skipped; the others are still loaded.
// The pictures in db-seed/ are NOT in git (the folder is ignored): the database is where they are kept; keep a copy of that folder with the original photographs (Desktop/MDs of DSP).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { sniffImage } from "dsp-shared/profilePicture";
import { HEADS, numberOf } from "../src/tools/dsphistory/heads";
import { createPortraitStore, sha256Of, type PortraitQuery } from "../src/lib/mdPortraits/store";

const DIR = join(process.cwd(), "db-seed", "md-portraits");
const checkOnly = process.argv.slice(2).includes("check");

async function main() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) { console.log("No DATABASE_URL: run it as   npm run load:md-portraits   (it reads .env.local)"); process.exit(1); }
  const client = new Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false } });
  await client.connect();
  const query: PortraitQuery = async (sql, params) => (await client.query(sql, params as never[])).rows;
  try {
    const store = createPortraitStore(query);
    let kept: Awaited<ReturnType<typeof store.summary>>;
    try { kept = await store.summary(); } catch {
      console.log("The table public.md_portrait is not there yet. Run src/lib/nl2sql/sql/33_md_portrait.sql in the Supabase SQL editor first, then run this again.");
      process.exitCode = 1; return;
    }
    const inDb = new Map(kept.map((k) => [k.id, k]));
    let done = 0, bad = 0;
    for (const h of HEADS) {
      const file = join(DIR, `${h.id}.webp`);
      if (!existsSync(file)) { console.log(`MISSING  ${h.id}: no file ${file}`); bad++; continue; }
      const bytes = new Uint8Array(readFileSync(file));
      const kind = sniffImage(bytes);
      if (!kind) { console.log(`REFUSED  ${h.id}: not a WebP/JPEG/PNG picture of at most 200 KB`); bad++; continue; }
      const sha = sha256Of(bytes);
      if (checkOnly) {
        const row = inDb.get(h.id);
        if (!row) { console.log(`NOT IN DATABASE  ${h.id}`); bad++; } else if (row.sha256 !== sha) { console.log(`DIFFERENT  ${h.id}: the database holds another picture than db-seed`); bad++; } else done++;
        continue;
      }
      await store.save({ id: h.id, position: numberOf(HEADS, h.id), name: h.name, from: h.from, to: h.to, mime: kind.mime, bytes });
      done++;
    }
    const extra = kept.filter((k) => !HEADS.some((h) => h.id === k.id)).map((k) => k.id);
    if (extra.length) console.log(`Note: the database also holds portraits the card does not list (left untouched): ${extra.join(", ")}`);
    console.log(checkOnly ? `${done} of ${HEADS.length} portraits in the database are exactly the files in db-seed${bad ? `; ${bad} need attention` : ""}.` : `${done} of ${HEADS.length} portraits loaded into public.md_portrait${bad ? `; ${bad} skipped (see above)` : ""}. Check:  npm run load:md-portraits -- check`);
    if (bad) process.exitCode = 1;
  } finally {
    await client.end();
  }
}
void main();
