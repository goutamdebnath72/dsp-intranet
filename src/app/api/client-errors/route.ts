// src/app/api/client-errors/route.ts
//
// POST /api/client-errors   { message, stack, page }   the browser's errors, PRODUCTION ONLY: uncaught errors, console.error / console.warn, and API calls that failed (the script is dsp-shared/errorLogClient; in development this answers 204 and keeps nothing).
// The route itself is shared by the three apps (dsp-shared/errorLogRoute): open to a person who has not signed in (an error on the sign-in page matters too), so guarded like a public form: same origin only, 8 KB at most,
// 10 reports a minute per address and 120 a minute in all from this server copy, every text masked before it is stored, and always the same empty answer. The intranet records with its own ranking (src/lib/errorLog/report.ts).

import { createClientErrorsHandler } from "dsp-shared/errorLogRoute";
import { errorLogEnabled, productionDeps } from "@/lib/errorLog/serverHook";
import { reportError } from "@/lib/errorLog/report";

export const dynamic = "force-dynamic";

export const POST = createClientErrorsHandler({ enabled: errorLogEnabled, report: async (raw) => { await reportError(raw, await productionDeps()); } });
