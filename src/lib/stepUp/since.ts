// src/lib/stepUp/since.ts
//
// "Since when is this person authorised for this scope?" (the moment his authority began, in ms; the HOD 0; null = not authorised now). The step-up door uses it to kill a pass the moment an authority is withdrawn,
// even if it is given again a minute later: the new authority is a NEW row with a new granted_at, and a pass issued before it is refused. I ask the database on every request.

import { isSuperAdmin } from "@/lib/superAdmin";
import { hasDefaultHolders, type FacilityKey } from "@/lib/facility/registry";
import { defaultSince } from "@/lib/facility/defaultHolders";
import type { QueryFn } from "@/lib/facility/types";

export async function authoritySince(q: QueryFn, ticket: string | null | undefined, facilities: FacilityKey[]): Promise<number | null> {
  const t = String(ticket ?? "").trim();
  if (!t || facilities.length === 0) return null;
  if (isSuperAdmin(t)) return 0;
  const r = await q(`SELECT max(granted_at) AS since FROM public.facility_delegate WHERE ticket_no = $1 AND facility = ANY($2::text[]) AND revoked_at IS NULL`, [t, facilities]);
  const v = r[0]?.since;
  const own = v === null || v === undefined ? null : new Date(v as string | number | Date).getTime();
  const byHand = own !== null && Number.isFinite(own) ? own : null;
  // a tool every IMS admin holds by default (the PAX editor): the right he holds that way counts too; of two rights that are both in force I take the earlier start
  let byDefault: number | null = null;
  for (const f of facilities) {
    if (!hasDefaultHolders(f)) continue;
    const d = await defaultSince(q, f, t);
    if (d !== null && (byDefault === null || d < byDefault)) byDefault = d;
  }
  if (byHand === null) return byDefault;
  return byDefault === null ? byHand : Math.min(byHand, byDefault);
}
