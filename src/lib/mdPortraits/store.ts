// src/lib/mdPortraits/store.ts
//
// THE PORTRAITS OF THE PLANT'S HEADS, IN THE DATABASE (public.md_portrait, sql/33_md_portrait.sql). They are an irreplaceable record of the plant, so the pictures themselves are rows of the database (a few tens of KB each, 29 in all) and not files
// in the web folder: nobody can fetch a file by its address, the database's own backups cover them, and a row is never deleted by the application (the table refuses a DELETE, see the sql file).
// This store only reads and writes; WHO may read is the route's work (route.ts), the loading is scripts/load-md-portraits.ts.
// Portability note (Oracle later): the SQL is Postgres (ON CONFLICT, bytea, date); only this file changes then (BLOB, MERGE).

import { createHash } from "node:crypto";
import { rowsOf } from "dsp-shared/queryRows";

/** Any way to run one SQL statement with $1, $2 ... parameters (TypeORM's DataSource.query, or a pg client). */
export type PortraitQuery = (sql: string, params?: unknown[]) => Promise<unknown>;

export const PORTRAIT_TABLE = "public.md_portrait";

export interface PortraitFile { mime: string; bytes: Uint8Array; sha256: string }
export interface PortraitRecord { id: string; position: number; name: string; from: string; to: string | null; mime: string; bytes: Uint8Array }
export interface PortraitSummary { id: string; position: number; sha256: string; length: number }

export const sha256Of = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

export function createPortraitStore(query: PortraitQuery, table: string = PORTRAIT_TABLE) {
  return {
    /** One portrait with its fingerprint, or null when it is not there. */
    async get(id: string): Promise<PortraitFile | null> {
      const row = rowsOf(await query(`SELECT mime, bytes, sha256 FROM ${table} WHERE id = $1`, [id]))[0] as { mime: unknown; bytes: unknown; sha256: unknown } | undefined;
      return row ? { mime: String(row.mime), bytes: row.bytes as Uint8Array, sha256: String(row.sha256) } : null;
    },
    /** Puts or replaces one portrait (never deletes anything). The fingerprint is written with it, so that a later check can tell a picture was changed. */
    async save(r: PortraitRecord): Promise<void> {
      await query(
        `INSERT INTO ${table} (id, position, name, tenure_from, tenure_to, mime, bytes, bytes_len, sha256, loaded_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
         ON CONFLICT (id) DO UPDATE SET position = EXCLUDED.position, name = EXCLUDED.name, tenure_from = EXCLUDED.tenure_from, tenure_to = EXCLUDED.tenure_to,
           mime = EXCLUDED.mime, bytes = EXCLUDED.bytes, bytes_len = EXCLUDED.bytes_len, sha256 = EXCLUDED.sha256, loaded_at = now()`,
        [r.id, r.position, r.name, r.from, r.to, r.mime, Buffer.from(r.bytes), r.bytes.length, sha256Of(r.bytes)],
      );
    },
    /** What is kept, without the pictures: for the check that follows a loading. */
    async summary(): Promise<PortraitSummary[]> {
      return (rowsOf(await query(`SELECT id, position, sha256, bytes_len FROM ${table} ORDER BY position`)) as Array<Record<string, unknown>>).map((r) => ({ id: String(r.id), position: Number(r.position), sha256: String(r.sha256), length: Number(r.bytes_len) }));
    },
  };
}
