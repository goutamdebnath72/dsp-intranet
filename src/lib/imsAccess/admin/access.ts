// src/lib/imsAccess/admin/access.ts
//
// The server side of the IMS access manager: the application's OWN database connection, the signed-in person, and the one-word decision the omnibar needs ("may this person open the tool?").
// It is the same three helpers every tool of the kit has; the person is always the SIGN-IN SESSION's, never anything the browser sends.

import type { DataSource } from "typeorm";
import { getSessionTicket } from "@/lib/apiAuth";
import { authorityOf } from "@/lib/facility/authority";
import type { Actor, Authority, FacilityDb } from "@/lib/facility/types";

export const typeormImsAccessDb = (ds: DataSource): FacilityDb => ({
  run: (fn) =>
    ds.transaction(async (m) => {
      const q = async (sql: string, params?: unknown[]) => m.query(sql, params as never[]);
      return fn(q);
    }),
  cacheKey: ds,
});

/** The name of an employee from the people directory, by ticket; null when there is none or the read fails. The name is only shown, never decided on. */
export async function nameOfTicket(ds: DataSource, ticket: string | null | undefined): Promise<string | null> {
  if (!ticket) return null;
  const { searchEmployeesById } = await import("@/lib/search/employeeSearch");
  const rows = await searchEmployeesById(ds, { kind: "ticket", value: ticket }).catch(() => []);
  return rows.find((r) => String(r.ticketNo).trim() === ticket)?.name?.trim() || null;
}

/** The signed-in person: the ticket comes from the session and the name from the people directory. Null when nobody is signed in. */
export async function sessionActor(ds: DataSource): Promise<Actor | null> {
  const ticket = await getSessionTicket();
  if (!ticket) return null;
  const name = await nameOfTicket(ds, ticket);
  return { ticket, name: name || ticket };
}

/** For the omnibar: HOD, delegate, or null for this ticket. A failing read means null, because I never open the tool on doubt. */
export async function authorityForTicket(ds: DataSource, ticket: string | null | undefined): Promise<Authority | null> {
  try {
    return await typeormImsAccessDb(ds).run((q) => authorityOf(q, "ims_access", ticket));
  } catch {
    return null;
  }
}
