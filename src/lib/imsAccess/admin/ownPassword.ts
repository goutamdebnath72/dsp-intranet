// src/lib/imsAccess/admin/ownPassword.ts
//
// "Type your password to confirm this change": the signed-in person's OWN intranet password, checked exactly like at sign-in (bcrypt against public."user".password), so a session cookie left open or stolen cannot change who administers IMS.
// Five wrong tries in 15 minutes lock the person's key for the rest of the window (the same failure lock as the sign-in), and an unknown ticket costs the same time as a real check. The password is never kept or logged.

import bcrypt from "bcryptjs";
import type { DataSource } from "typeorm";
import { createFailureLock } from "dsp-shared/rateLimit";

const lock = createFailureLock({ max: 5, windowMs: 15 * 60_000 });
// A real bcrypt hash of a password nobody has (made once, when this file is first loaded).
const DUMMY = bcrypt.hashSync("no-one-has-this-password", 10);

export async function checkOwnPassword(ds: DataSource, ticket: string, password: string): Promise<{ ok: boolean; locked?: boolean }> {
  const key = `ims-access:${ticket}`;
  if (!lock.blocked(key).ok) return { ok: false, locked: true };
  if (!password || password.length > 128) return { ok: false };
  const rows = (await ds.query(`SELECT password FROM public."user" WHERE "ticketNo" = $1 LIMIT 1`, [ticket])) as Array<{ password: string | null }>;
  const hash = rows[0]?.password;
  const ok = hash ? await bcrypt.compare(password, hash).catch(() => false) : (await bcrypt.compare(password, DUMMY).catch(() => false), false);
  if (!ok) lock.fail(key); else lock.reset(key);
  return { ok };
}
