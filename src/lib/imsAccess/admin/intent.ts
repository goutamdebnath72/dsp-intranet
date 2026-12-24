// src/lib/imsAccess/admin/intent.ts
//
// Omnibar intent detection for the IMS access manager: "ims access management", "authorise ims admin", "withdraw ims super admin", "ims admins".
// I take a line only when it names IMS AND says what is wanted with it (access, admin, authorise, withdraw, manage...). A question ("how do I sign in to IMS", "what is IMS") is never taken: it belongs to the ordinary search.

import type { ImsAccessOp, ImsRole } from "./types";

export interface ImsAccessAdminIntent {
  op: ImsAccessOp;
  prefill?: { imsRole?: ImsRole };
}

const EXACT_PHRASES = [
  "ims access",
  "ims access management",
  "ims access manager",
  "ims access admin",
  "ims access authorisation",
  "ims access authorization",
  "ims admin",
  "ims admins",
  "ims super admin",
  "ims super admins",
  "ims administrators",
  "ims admin management",
];

const IMS = /\bims\b/i;
// IMS together with one of these says that somebody is being given or refused IMS's admin rights. "sign-in" alone is NOT here on purpose: "ims sign-in" is how people ask how to sign in.
const WANT = /\b(?:access|admins?|super[\s-]?admins?|sys[\s-]?admins?|administrators?|authori[sz]e|authori[sz]ation|authori[sz]ed|un-?authori[sz]e|withdraw|revoke|delegate|delegating|management|manager|manage)\b/i;
const QUESTION = /^(?:how|what|where|why|who|when|which|is|are|can|could|does|do|did|should|will|i|my|tell|explain)\b/i;

export function detectImsAccessAdminIntent(typed: string): ImsAccessAdminIntent | null {
  const norm = (typed ?? "").toLowerCase().trim().replace(/\s+/g, " ");
  if (!norm || norm.length > 120) return null;
  const exact = EXACT_PHRASES.some((p) => norm === p || norm.startsWith(p + " "));
  if (!exact) {
    if (QUESTION.test(norm)) return null;
    if (!IMS.test(norm) || !WANT.test(norm)) return null;
  }

  let op: ImsAccessOp = "authorise";
  if (/\b(?:delegate|delegating|delegates)\b/.test(norm)) op = "delegate";
  else if (/\b(?:history|audit|recent changes)\b/.test(norm)) op = "history";
  else if (/\b(?:withdraw|withdrawn|revoke|remove|un-?authori[sz]e|un-?authori[sz]ation|deauthori[sz]e)\b/.test(norm)) op = "withdraw";

  const imsRole: ImsRole | undefined = /\b(?:super[\s-]?admins?|sys[\s-]?admins?)\b/.test(norm) ? "sys_admin" : /\badmins?\b/.test(norm) ? "admin" : undefined;
  return { op, ...(imsRole ? { prefill: { imsRole } } : {}) };
}
