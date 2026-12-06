// src/lib/pax/admin/rows.ts
//
// TypeORM's UPDATE or DELETE answers [rows, affectedCount], a SELECT or INSERT ... RETURNING the rows themselves: the one rule for reading both is dsp-shared/queryRows (written once for all three apps). Kept here under this name for the admin store.
export { rowsOf } from "dsp-shared/queryRows";
