// src/app/api/dev/console/route.ts
//
// POST /api/dev/console   DEVELOPMENT ONLY (404 in production): the browser's console goes to `.browser-console.log` in the project folder.
// The one implementation lives in dsp-shared (consoleBridge.ts and devConsoleRoute.ts); this file only mounts it.

import { createConsoleRoute } from "dsp-shared/devConsoleRoute";

export const dynamic = "force-dynamic";
export const POST = createConsoleRoute();
