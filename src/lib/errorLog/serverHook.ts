// src/lib/errorLog/serverHook.ts
//
// THE SERVER'S HALF OF THE ERROR LOG (22 Nov 2026), started by src/instrumentation.ts:
//   * onRequestError of Next: every error a route, a page or a server action THROWS reaches reportServerRequestError;
//   * console.error: the routes of this application catch most failures, log them with console.error and answer with a message, so I wrap console.error in installServerErrorLog and those are recorded too
//     (the original console.error still runs first, the terminal and the host's logs are unchanged).
// ONLY IN PRODUCTION (and not when ERROR_LOG=off): a development run shares the database with production and has its own files (.dev-server.log, .browser-console.log).
// Limits: 30 records a minute from this server copy, whatever happens (an outage cannot flood the table), the model asked at most 20 times an hour (report.ts). On Vercel the write is handed to the platform's
// waitUntil when it is there, so the function is not frozen before the record is saved. The hooks themselves are shared by the three apps (dsp-shared/errorLog createServerErrorLog).

import { fromDataSource } from "./adapter";
import { isReporting, reportError, type Deps, type RawError } from "./report";
import { sendAlert } from "./alert";
import { createServerErrorLog, errorLogEnabled as sharedEnabled, keepAlive as sharedKeepAlive } from "dsp-shared/errorLog";

export const errorLogEnabled = (): boolean => sharedEnabled();
export const keepAlive = sharedKeepAlive;
export { describeArgs } from "dsp-shared/errorLog";

export async function productionDeps(): Promise<Deps> {
  const { getDb } = await import("@/lib/db");
  const ds = await getDb();
  let ask: Deps["ask"] = null;
  if (process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY) {
    const { chatLlm } = await import("@/lib/nl2sql/llm");
    ask = chatLlm({ maxTokens: 400, maxWaitSeconds: 8 });
  }
  return { query: fromDataSource(ds), ask, send: sendAlert };
}

// The hooks themselves (the 30-a-minute limit, console.error, Next's thrown errors) are shared by the three apps; the intranet's way of recording is its own: ranked by pattern or by the model, announced when serious.
const hooks = createServerErrorLog({ report: async (raw: RawError) => { await reportError(raw, await productionDeps()); }, isBusy: isReporting, enabled: errorLogEnabled });

/** Records one error from the server's own code (the two hooks below use it as well). It never throws. */
export const recordServerError = (raw: RawError): Promise<void> => hooks.record(raw);
export const reportServerRequestError = hooks.onRequestError;
export const installServerErrorLog = hooks.install;
