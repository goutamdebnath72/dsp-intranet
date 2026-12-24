// src/lib/imsAccess/admin/restrictedDb.ts
//
// THE TOOL'S OWN DATABASE SIGN-IN. The rest of the intranet connects as `postgres`, the owner of everything: a bug or an injection anywhere in it could rewrite the IMS roster. This tool therefore writes with a sign-in that can do only its own
// work (src/lib/nl2sql/sql/34_ims_access_role.sql: it can read and add to ims.cit_roster, never delete from it, and touch only its own rows of the facility tables).
//   IMS_ACCESS_DATABASE_URL set   -> its own small pool (2 connections), as that sign-in
//   not set, development          -> the ordinary connection, with a warning once (so a developer's machine works before the sign-in is made)
//   not set, production           -> REFUSED (the tool says it is not set up securely); it never falls back to the owner's sign-in in production.

import { Pool } from "pg";
import type { DataSource } from "typeorm";
import type { FacilityDb, QueryFn } from "@/lib/facility/types";
import { isProductionPhase } from "@/lib/security/changePassword";

export class NotSecurelySetUp extends Error {
  constructor() { super("IMS_ACCESS_DATABASE_URL is not set: in production this tool does not run with the owner's database sign-in."); this.name = "NotSecurelySetUp"; }
}

/** Encrypted always (except to this machine). With IMS_ACCESS_DATABASE_CA (the provider's certificate authority, as text) the server's certificate is CHECKED; without it the connection is encrypted but the server is not verified, which I say plainly in the setup file. */
function sslOf(url: string, ca: string | undefined) {
  if (/localhost|127\.0\.0\.1/.test(url)) return undefined;
  return ca?.trim() ? { ca: ca.trim(), rejectUnauthorized: true } : { rejectUnauthorized: false };
}

let pool: Pool | null = null;
let warned = false;

export function imsAccessDb(ds: DataSource, env: { IMS_ACCESS_DATABASE_URL?: string; IMS_ACCESS_DATABASE_CA?: string; NODE_ENV?: string; APP_PHASE?: string } = process.env): FacilityDb {
  const url = (env.IMS_ACCESS_DATABASE_URL ?? "").trim();
  if (!url) {
    if (env.NODE_ENV === "production" || isProductionPhase(env.APP_PHASE)) throw new NotSecurelySetUp();
    if (!warned) { warned = true; console.warn("[ims-access] IMS_ACCESS_DATABASE_URL is not set: using the ordinary database sign-in (development only)."); }
    return {
      run: (fn) => ds.transaction(async (m) => fn(async (sql, params) => m.query(sql, params as never[]))),
      cacheKey: ds,
    };
  }
  pool ??= new Pool({ connectionString: url, max: 2, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 5_000, ssl: sslOf(url, env.IMS_ACCESS_DATABASE_CA) });
  const p = pool;
  return {
    cacheKey: p,
    async run<T>(fn: (q: QueryFn) => Promise<T>): Promise<T> {
      const client = await p.connect();
      try {
        await client.query("BEGIN");
        const out = await fn(async (sql, params) => (await client.query(sql, params as never[])).rows);
        await client.query("COMMIT");
        return out;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw e;
      } finally {
        client.release();
      }
    },
  };
}
