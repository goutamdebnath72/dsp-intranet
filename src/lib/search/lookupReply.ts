// src/lib/search/lookupReply.ts
//
// HOW THE BAR READS THE EMPLOYEE SEARCH ROUTE'S REPLY: the people found, or, for a visitor who asked for something that needs a sign-in (a CUG / mobile number, the last four digits of one, a SAIL P.No.), the sentence to show with the Sign in button (the rule: src/lib/search/signInNeeded.ts). Before, such a reply (401 with an empty list) was read as "nothing found" and the bar stayed silent.
// Pure apart from the reply it is given; tested by lookupReply.selftest.ts. It never throws.
export interface LookupReply {
  results: unknown[];
  /** The sentence for a visitor who must sign in to have this answer, else null. */
  signIn: string | null;
}

interface ReplyBody { results?: unknown; signInNeeded?: unknown; answer?: unknown }

async function bodyOf(r: { json: () => Promise<unknown> }): Promise<ReplyBody> {
  try {
    const b = await r.json();
    return b && typeof b === "object" ? (b as ReplyBody) : {};
  } catch {
    return {};
  }
}

export async function readLookupReply(r: { ok: boolean; status: number; json: () => Promise<unknown> }): Promise<LookupReply> {
  const body = await bodyOf(r);
  if (!r.ok && !(r.status === 401 && body.signInNeeded === true)) return { results: [], signIn: null };
  const signIn = body.signInNeeded === true && typeof body.answer === "string" && body.answer ? body.answer : null;
  return { results: Array.isArray(body.results) ? body.results : [], signIn };
}
