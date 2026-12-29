// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/lib/stepUp/coverage.selftest.ts
// THE FENCE AROUND THE FENCE: a gated tool is safe only if EVERY route that can change it asks for the pass. This scans every route of the app, so a route added later that forgets the guard makes this test fail.
//   1. every route under an /admin/ folder calls the guard, before it reads a body's work or calls the tool's handler;
//   2. every route that touches a tool's authority or write path (its access module, `begin(`, the kit) calls the guard, unless it is on the short, explained list of routes that only READ;
//   3. every tool of the registry is guarded by name in at least one route (so a new tool cannot be added without a door);
//   4. the guard fails closed (no secret, database error, no session) and the door's own route checks its scope and its person.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { FACILITIES } from "@/lib/facility/registry";
import { STEP_UP_SCOPES, facilitiesOfScope, scopeNameOfFacility } from "./scopes";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { if (cond) pass++; else { fail++; console.log(`FAIL ${name} ${extra}`); } };

const routes: string[] = [];
(function walk(dir: string) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n === "route.ts") routes.push(p);
  }
})("src/app/api");
const rel = (p: string) => relative("src/app/api", p);
const src = new Map(routes.map((p) => [p, readFileSync(p, "utf8")]));
const guarded = (s: string) => /\bstepUpGuard\(|\bguardStepUp\(/.test(s);

ok("the scan found the routes", routes.length > 30, String(routes.length));

// 1. every /admin/ route
const admin = routes.filter((p) => /(^|\/)admin\/route\.ts$/.test(rel(p)));
ok("there are admin routes to check (the six tools and the IMS access manager)", admin.length >= 7, admin.map(rel).join(","));
for (const p of admin) {
  const s = src.get(p)!;
  const at = s.search(/\bstepUpGuard\(|\bguardStepUp\(/);
  const work = s.search(/\bhandle[A-Z]\w*Admin\(/);
  ok(`${rel(p)}: the guard is called`, at >= 0);
  ok(`${rel(p)}: the guard comes BEFORE the tool's handler`, at >= 0 && (work < 0 || at < work));
}

// 2. every route that touches a tool's authority or writes
const READ_ONLY: Record<string, string> = {
  "employees/[id]/copy/route.ts": "reads an employee's own record for any signed-in person (no tool authority)",
  "holidays/can-manage/route.ts": "only ANSWERS whether the signed-in person may manage holidays (so the calendar's + can be switched on); it opens, reads and changes nothing of the tool, which asks for the code on every call of /api/holidays/admin",
  "employees/[id]/reveal/route.ts": "reveals a masked field to a signed-in person under its own rules (no tool authority)",
};
const touches = /@\/lib\/(employees|pax|holidays|circulars|announcements|accessLog|imsAccess)\/admin\/(access|api)"|@\/lib\/facility\/(authority|audit)"|\bbegin\(q,/;
for (const p of routes) {
  const s = src.get(p)!;
  if (!touches.test(s)) continue;
  if (READ_ONLY[rel(p)]) continue;
  ok(`${rel(p)}: it touches a tool's authority or write path, so it calls the guard`, guarded(s));
}
for (const key of Object.keys(READ_ONLY)) ok(`the read-only list names a route that exists: ${key}`, routes.some((p) => rel(p) === key));

// 3. every tool of the registry has its door
const all = [...src.values()].join("\n");
for (const f of Object.keys(FACILITIES)) {
  const named = new RegExp(`stepUpGuard\\([^)]*"${f}"`).test(all) || (f === "ims_access" && /STEP_UP_SCOPES\.admin/.test(src.get("src/app/api/ims-access/admin/route.ts") ?? ""));
  ok(`the tool "${f}" is guarded by name in some route`, named);
}
const owned = Object.keys(STEP_UP_SCOPES).flatMap((s) => facilitiesOfScope(s as never));
ok("every tool belongs to exactly one scope", owned.length === Object.keys(FACILITIES).length && new Set(owned).size === owned.length);
ok("every tool, the IMS access manager too, shares the one 'admin' scope (all admin jobs weigh the same)", (Object.keys(FACILITIES) as Array<keyof typeof FACILITIES>).every((f) => scopeNameOfFacility(f) === "admin") && Object.keys(STEP_UP_SCOPES).length === 1);

// 4. the guard and the door's route
const runtime = readFileSync("src/lib/stepUp/runtime.ts", "utf8");
ok("the guard refuses a request with no Origin first", /isStrictSameOrigin\(request\.headers\.get\("origin"\)/.test(runtime));
ok("the guard fails closed: a thrown error answers 503, never 'go on'", /catch \(e\)[\s\S]*status: 503/.test(runtime));
ok("the guard needs a signed-in person (401) and asks the database for his authority every time", /getSessionTicket\(\)/.test(runtime) && /status: 401/.test(runtime) && /sinceFor\(ds, ticket/.test(runtime));
const door = readFileSync("src/app/api/step-up/route.ts", "utf8");
ok("the door's route: strict origin, a known scope only, a limit per person, authority asked of the database", /isStrictSameOrigin/.test(door) && /isScopeName\(body\.scope\)/.test(door) && /pace\.take/.test(door) && /sinceFor\(ds, ticket/.test(door));
ok("the door's route sends the code machinery only to a person authorised NOW (since is not null)", /since !== null && secret/.test(door));
ok("no code is ever read from the person's request except the six typed digits", !/body\.(to|destination|number|mobile)\b/.test(door));

console.log(`step-up coverage selftest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
