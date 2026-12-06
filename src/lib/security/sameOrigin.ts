// src/lib/security/sameOrigin.ts
//
// Is the request from this site's own pages? The ONE rule lives in dsp-shared (the intranet and ESS had two identical copies); this file keeps the old import path working.
export { sameOrigin } from "dsp-shared/sameOrigin";
