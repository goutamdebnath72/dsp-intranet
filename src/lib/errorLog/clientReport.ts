// src/lib/errorLog/clientReport.ts
//
// THE BROWSER'S HALF OF THE ERROR LOG, PRODUCTION ONLY: the script and the route's address now live ONCE in dsp-shared/errorLogClient (the three apps share it). It sends uncaught errors, console.error and console.warn,
// and API calls that failed (500 or more, or no answer), as method + path only. This file only keeps the old import path.
export { CLIENT_ERROR_SCRIPT, CLIENT_ERROR_URL } from "dsp-shared/errorLogClient";
